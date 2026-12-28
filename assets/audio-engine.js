/* Syfour Prep — OET AI: Clinical Audio & Recording Engine (v2)
 *
 * Self-contained, zero-dependency classic browser script exposing `window.OetAudioEngine`.
 *
 * Features:
 * 1. Manifest-first CDN resolution (`window.SYFOUR_OET_CONFIG?.audioCdnBase` + `/assets/audio`
 *    or `/audio` fallback) with ZERO `HEAD` probes (`knownMissing` from `manifest.json`).
 * 2. `<audio preload="auto">` metadata warmup + Web Audio API `AudioContext` `decodeAudioData`
 *    8-slot LRU cache (`preload(clipId, accent)`, `prefetchNext(...)`).
 * 3. Instant <10ms word-slice playback from cached `AudioBuffer`
 *    (`playWord(clipId, wordIdx, { rate: 1.0 | 0.75, accent })`) with smooth 10ms linear
 *    gain ramps (`[startMs - 20ms, endMs + 45ms]`, min 80ms) + `playUserWordSlice(...)`.
 * 4. Full Play / Pause / Stop / Seek / Loop / Playback-Rate (`0.85x`, `1x`, `1.15x`) state
 *    machine with monotonic `playbackId` + `AbortController` preventing stale overlaps.
 * 5. Strict `singlePlay: true` lock support for Listening Full Mocks (locks on completion or
 *    `onLock`, blocks replay, handles autoplay-blocked gesture unlock cleanly).
 * 6. Mic-vs-Playback Collision Protection: `prepareForMicrophone()` / `stopAll()` immediately
 *    cancels any active playback, word-slice, or `speechSynthesis` before `getUserMedia` /
 *    `MediaRecorder.start()`, and emits clean `audioEvents` into `window.__syfourOetTel`.
 * 7. Clean fallback to dynamic `/api/v1/audio/synthesize` or `speechSynthesis` ONLY when
 *    `manifest.json` marks a track absent (e.g., live AI patient replies during Speaking).
 */
(function (global) {
  "use strict";

  var ENGINE_VERSION = "2.1.0";
  var AUDIO_EVENT_RING_MAX = 12;

  // -------------------------------------------------------------------------
  // Pure Utility Helpers
  // -------------------------------------------------------------------------

  function clamp(n, min, max) {
    if (!Number.isFinite(n)) return min;
    return n < min ? min : n > max ? max : n;
  }

  function roundTo(n, digits) {
    var f = Math.pow(10, digits || 0);
    return Math.round((Number.isFinite(n) ? n : 0) * f) / f;
  }

  function hashString(str) {
    var h = 2166136261;
    var s = String(str || "");
    for (var i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function trimBase(url) {
    return String(url || "").trim().replace(/\/+$/, "");
  }

  function base64ToArrayBuffer(b64) {
    var clean = String(b64 || "").replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
    var binary = typeof atob === "function" ? atob(clean) : "";
    var len = binary.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      if (!blob) {
        resolve("");
        return;
      }
      if (typeof FileReader !== "undefined") {
        var reader = new FileReader();
        reader.onloadend = function () {
          var res = String(reader.result || "");
          var comma = res.indexOf(",");
          resolve(comma >= 0 ? res.slice(comma + 1) : res);
        };
        reader.onerror = function () {
          reject(reader.error || new Error("file_reader_failed"));
        };
        reader.readAsDataURL(blob);
        return;
      }
      if (typeof blob.arrayBuffer === "function") {
        blob.arrayBuffer().then(function (ab) {
          var bytes = new Uint8Array(ab);
          var parts = [];
          var chunk = 0x8000;
          for (var i = 0; i < bytes.length; i += chunk) {
            parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunk)));
          }
          resolve(typeof btoa === "function" ? btoa(parts.join("")) : "");
        }, reject);
        return;
      }
      resolve("");
    });
  }

  function percentile(sorted, p) {
    if (!sorted || sorted.length === 0) return 0;
    var idx = clamp(p, 0, 1) * (sorted.length - 1);
    var lo = Math.floor(idx);
    var hi = Math.ceil(idx);
    if (lo === hi) return sorted[lo];
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
  }

  function tokenizeWords(input) {
    if (Array.isArray(input)) {
      var list = [];
      for (var i = 0; i < input.length; i += 1) {
        var tok = String(input[i] == null ? "" : input[i]).trim();
        if (tok) list.push(tok);
      }
      return list;
    }
    var text = String(input || "").trim();
    if (!text) return [];
    return text.split(/\s+/).filter(Boolean);
  }

  function estimateWordWeight(word) {
    var raw = String(word || "").trim();
    if (!raw) return 1;
    var alpha = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!alpha) return 0.6;
    if (/^\d+$/.test(alpha)) {
      return Math.max(1.2, alpha.length * 0.9);
    }
    var trimmed = alpha.length > 3 ? alpha.replace(/e$/, "") : alpha;
    var vowelGroups = trimmed.match(/[aeiouy]+/g);
    var syllables = Math.max(1, vowelGroups ? vowelGroups.length : 1);
    var weight = syllables * 1.0 + alpha.length * 0.14;
    if (/[,;:]$/.test(raw)) weight += 0.25;
    if (/[.!?]$/.test(raw)) weight += 0.35;
    return Math.max(0.8, weight);
  }

  function detectSpeechIslands(audioBuffer, frameMs) {
    var durationSec = audioBuffer && Number.isFinite(audioBuffer.duration) ? audioBuffer.duration : 0;
    if (!audioBuffer || durationSec <= 0.05) {
      return durationSec > 0 ? [{ startSec: 0, endSec: durationSec }] : [];
    }
    var channel = audioBuffer.getChannelData(0);
    var sr = audioBuffer.sampleRate || 24000;
    var fMs = frameMs || 20;
    var frameLen = Math.max(64, Math.round((sr * fMs) / 1000));
    var frameSec = frameLen / sr;
    var rmsList = [];
    var peakRms = 0;

    for (var offset = 0; offset < channel.length; offset += frameLen) {
      var end = Math.min(channel.length, offset + frameLen);
      var len = end - offset;
      var sum = 0;
      for (var j = offset; j < end; j += 1) {
        var v = channel[j];
        sum += v * v;
      }
      var rms = Math.sqrt(sum / Math.max(1, len));
      if (rms > peakRms) peakRms = rms;
      rmsList.push(rms);
    }

    if (rmsList.length === 0 || peakRms < 0.0015) {
      return [{ startSec: 0, endSec: durationSec }];
    }

    var sorted = rmsList.slice().sort(function (a, b) { return a - b; });
    var noiseFloor = percentile(sorted, 0.15);
    var rawThreshold = Math.max(0.008, noiseFloor * 2.4, peakRms * 0.1);
    var threshold = Math.min(rawThreshold, peakRms * 0.45);

    var rawIslands = [];
    var inSpeech = false;
    var startIdx = 0;
    for (var i = 0; i < rmsList.length; i += 1) {
      var active = rmsList[i] >= threshold;
      if (active && !inSpeech) {
        inSpeech = true;
        startIdx = i;
      } else if (!active && inSpeech) {
        inSpeech = false;
        rawIslands.push({
          startSec: startIdx * frameSec,
          endSec: Math.min(durationSec, i * frameSec)
        });
      }
    }
    if (inSpeech) {
      rawIslands.push({
        startSec: startIdx * frameSec,
        endSec: durationSec
      });
    }

    if (rawIslands.length === 0) {
      return [{ startSec: 0, endSec: durationSec }];
    }

    var bridged = [rawIslands[0]];
    for (var k = 1; k < rawIslands.length; k += 1) {
      var prev = bridged[bridged.length - 1];
      var cur = rawIslands[k];
      if (cur.startSec - prev.endSec < 0.14) {
        prev.endSec = cur.endSec;
      } else {
        bridged.push({ startSec: cur.startSec, endSec: cur.endSec });
      }
    }

    var filtered = bridged.filter(function (isl) {
      return isl.endSec - isl.startSec >= 0.04;
    });
    if (filtered.length === 0) filtered = bridged;
    return filtered;
  }

  function alignWordsToIslands(words, islands, durationSec) {
    var tokens = tokenizeWords(words);
    var durationMs = Math.max(0, Math.round((durationSec || 0) * 1000));
    if (tokens.length === 0 || durationMs <= 0) return [];

    var activeIslands =
      islands && islands.length > 0 ? islands : [{ startSec: 0, endSec: durationSec }];

    var totalSpeechSec = 0;
    for (var a = 0; a < activeIslands.length; a += 1) {
      totalSpeechSec += Math.max(0.01, activeIslands[a].endSec - activeIslands[a].startSec);
    }
    if (totalSpeechSec <= 0.02) {
      activeIslands = [{ startSec: 0, endSec: durationSec }];
      totalSpeechSec = durationSec;
    }

    var islandBounds = [];
    var accSpeech = 0;
    for (var b = 0; b < activeIslands.length; b += 1) {
      var isl = activeIslands[b];
      var span = Math.max(0.01, isl.endSec - isl.startSec);
      islandBounds.push({
        speechStart: accSpeech,
        speechEnd: accSpeech + span,
        audioStart: isl.startSec,
        audioEnd: isl.endSec
      });
      accSpeech += span;
    }

    function mapSpeechTimeToAudio(t) {
      var clamped = clamp(t, 0, totalSpeechSec);
      for (var m = 0; m < islandBounds.length; m += 1) {
        var seg = islandBounds[m];
        if (clamped <= seg.speechEnd || m === islandBounds.length - 1) {
          var local = clamp(clamped - seg.speechStart, 0, seg.speechEnd - seg.speechStart);
          return seg.audioStart + local;
        }
      }
      return durationSec;
    }

    function findIslandIndex(t) {
      var clamped = clamp(t, 0, totalSpeechSec);
      for (var m = 0; m < islandBounds.length; m += 1) {
        if (clamped <= islandBounds[m].speechEnd || m === islandBounds.length - 1) return m;
      }
      return islandBounds.length - 1;
    }

    var weights = [];
    var totalWeight = 0;
    for (var i = 0; i < tokens.length; i += 1) {
      var w = estimateWordWeight(tokens[i]);
      weights.push(w);
      totalWeight += w;
    }
    if (totalWeight <= 0) totalWeight = tokens.length;

    var out = [];
    var cursor = 0;
    for (var idx = 0; idx < tokens.length; idx += 1) {
      var share = (weights[idx] / totalWeight) * totalSpeechSec;
      var speechStart = cursor;
      var speechEnd = idx === tokens.length - 1 ? totalSpeechSec : cursor + share;
      cursor = speechEnd;

      var startIsl = findIslandIndex(speechStart);
      var endIsl = findIslandIndex(Math.max(speechStart, speechEnd - 0.0001));
      var sSec = mapSpeechTimeToAudio(speechStart);
      var eSec = mapSpeechTimeToAudio(speechEnd);

      if (startIsl !== endIsl) {
        var firstPart = islandBounds[startIsl].speechEnd - speechStart;
        var secondPart = speechEnd - islandBounds[endIsl].speechStart;
        if (secondPart > firstPart) {
          sSec = islandBounds[endIsl].audioStart;
          eSec = Math.max(sSec + 0.04, mapSpeechTimeToAudio(speechEnd));
        } else {
          eSec = Math.max(sSec + 0.04, islandBounds[startIsl].audioEnd);
        }
      }

      var sMs = clamp(Math.round(sSec * 1000), 0, durationMs);
      var eMs = clamp(Math.round(eSec * 1000), sMs, durationMs);
      if (eMs - sMs < 35 && sMs + 35 <= durationMs) {
        eMs = sMs + 35;
      }
      out.push({ w: tokens[idx], i: idx, s: sMs, e: eMs });
    }
    return out;
  }

  function normalizeTimingsPayload(raw, fallbackDurationMs) {
    if (!raw || typeof raw !== "object") return null;
    var rawWords = Array.isArray(raw.words) ? raw.words : Array.isArray(raw) ? raw : null;
    if (!rawWords || rawWords.length === 0) return null;
    var words = [];
    var maxEnd = 0;
    for (var i = 0; i < rawWords.length; i += 1) {
      var item = rawWords[i];
      if (!item || typeof item !== "object") continue;
      var w = String(item.w != null ? item.w : item.word != null ? item.word : "").trim();
      if (!w) continue;
      var s = Number(
        item.s != null ? item.s : item.startMs != null ? item.startMs : item.start != null ? item.start * 1000 : NaN
      );
      var e = Number(
        item.e != null ? item.e : item.endMs != null ? item.endMs : item.end != null ? item.end * 1000 : NaN
      );
      if (!Number.isFinite(s) || !Number.isFinite(e)) continue;
      s = Math.max(0, Math.round(s));
      e = Math.max(s, Math.round(e));
      if (e > maxEnd) maxEnd = e;
      words.push({
        i: Number.isFinite(Number(item.i)) ? Number(item.i) : words.length,
        w: w,
        s: s,
        e: e
      });
    }
    if (words.length === 0) return null;
    var dur = Number(raw.durationMs);
    return {
      durationMs: Number.isFinite(dur) && dur > 0 ? Math.round(dur) : Math.max(maxEnd, Math.round(fallbackDurationMs || 0)),
      words: words,
      speakerTurns: Array.isArray(raw.speakerTurns) ? raw.speakerTurns : undefined,
      source: "manifest"
    };
  }

  function findWordIndexAtMs(words, ms) {
    if (!words || words.length === 0) return -1;
    var lo = 0;
    var hi = words.length - 1;
    var best = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      var w = words[mid];
      if (ms < w.s) {
        hi = mid - 1;
      } else if (ms > w.e) {
        best = mid;
        lo = mid + 1;
      } else {
        return mid;
      }
    }
    if (best >= 0 && ms <= words[best].e + 220) return best;
    return -1;
  }

  function findWordEntry(words, wordIdx) {
    if (!words || !words.length) return null;
    var idx = Number(wordIdx);
    if (!Number.isFinite(idx) || idx < 0) return null;
    var direct = words[idx];
    if (direct && direct.i === idx) return direct;
    for (var i = 0; i < words.length; i += 1) {
      if (words[i] && words[i].i === idx) return words[i];
    }
    return direct || null;
  }

  function pickRecorderMime() {
    if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
      return "";
    }
    var candidates = [
      "audio/webm;codecs=opus",
      "audio/mp4;codecs=mp4a.40.2",
      "audio/mp4",
      "audio/ogg;codecs=opus",
      "audio/webm",
      "audio/aac"
    ];
    for (var i = 0; i < candidates.length; i += 1) {
      try {
        if (MediaRecorder.isTypeSupported(candidates[i])) return candidates[i];
      } catch (_err) {}
    }
    return "";
  }

  function isAutoplayBlockedError(err) {
    if (!err) return false;
    var name = String(err.name || "");
    var msg = String(err.message || "");
    return name === "NotAllowedError" || /notallowed|interact|autoplay|user gesture/i.test(msg);
  }

  // -------------------------------------------------------------------------
  // Engine Factory
  // -------------------------------------------------------------------------

  function createEngine(initialConfig) {
    var cfgFromWindow = (global && global.SYFOUR_OET_CONFIG) || {};
    var hasInitialBase = Boolean(cfgFromWindow.audioCdnBase || cfgFromWindow.audioBase);
    var config = {
      audioCdnBase: cfgFromWindow.audioCdnBase ? trimBase(cfgFromWindow.audioCdnBase) : null,
      audioBase: trimBase(cfgFromWindow.audioCdnBase || cfgFromWindow.audioBase || "/assets/audio"),
      explicitAudioBase: hasInitialBase,
      apiBase: trimBase(cfgFromWindow.apiBase || ""),
      ttsEndpoint: "/api/v1/audio/synthesize",
      manifestUrl: cfgFromWindow.manifestUrl || null,
      cacheSize: 8,
      userRecordingCacheSize: 8,
      volume: 0.9,
      learnerId: null,
      getAuthHeaders: null
    };

    var manifestData = null;
    var manifestPromise = null;
    var manifestTargetUrl = null;
    var manifestLoadAttempted = false;

    function applyConfig(opts) {
      if (!opts || typeof opts !== "object") return;
      var prevTarget = config.manifestUrl || (config.audioBase + "/manifest.json");
      if (typeof opts.audioCdnBase === "string" && opts.audioCdnBase.trim()) {
        config.audioCdnBase = trimBase(opts.audioCdnBase);
        config.audioBase = config.audioCdnBase;
        config.explicitAudioBase = true;
      } else if (typeof opts.audioBase === "string" && opts.audioBase.trim()) {
        config.audioBase = trimBase(opts.audioBase);
        config.explicitAudioBase = true;
      }
      if (typeof opts.apiBase === "string") config.apiBase = trimBase(opts.apiBase);
      if (typeof opts.ttsEndpoint === "string") config.ttsEndpoint = opts.ttsEndpoint;
      if (typeof opts.manifestUrl === "string" || opts.manifestUrl === null) config.manifestUrl = opts.manifestUrl;
      if (Number.isFinite(Number(opts.cacheSize)) && Number(opts.cacheSize) >= 1) {
        config.cacheSize = Math.floor(Number(opts.cacheSize));
      }
      if (Number.isFinite(Number(opts.userRecordingCacheSize)) && Number(opts.userRecordingCacheSize) >= 1) {
        config.userRecordingCacheSize = Math.floor(Number(opts.userRecordingCacheSize));
      }
      if (Number.isFinite(Number(opts.volume))) {
        setVolume(Number(opts.volume));
      }
      if (typeof opts.learnerId === "string" || opts.learnerId === null) config.learnerId = opts.learnerId;
      if (typeof opts.getAuthHeaders === "function" || opts.getAuthHeaders === null) {
        config.getAuthHeaders = opts.getAuthHeaders;
      }
      var nextTarget = config.manifestUrl || (config.audioBase + "/manifest.json");
      if (nextTarget !== prevTarget) {
        manifestData = null;
        manifestPromise = null;
        manifestTargetUrl = null;
        manifestLoadAttempted = false;
      }
    }

    // -----------------------------------------------------------------------
    // 1. Telemetry & AudioEvents Ring Buffer (`window.__syfourOetTel`)
    // -----------------------------------------------------------------------

    var audioEvents = [];

    function emitAudioEvent(eventName, detail, telKind) {
      var d = detail && typeof detail === "object" ? detail : {};
      var entry = {
        clipId: d.clipId || state.clipId || null,
        event: String(eventName || "audio_event"),
        ms: Number.isFinite(Number(d.ms)) ? Math.round(Number(d.ms)) : Math.round((state.offsetSec || 0) * 1000),
        state: d.state || state.status || "idle",
        at: new Date().toISOString()
      };
      audioEvents.push(entry);
      if (audioEvents.length > AUDIO_EVENT_RING_MAX) {
        audioEvents.splice(0, audioEvents.length - AUDIO_EVENT_RING_MAX);
      }

      var tel = global && global.__syfourOetTel;
      if (tel && typeof tel === "object") {
        if (telKind && typeof tel.emit === "function") {
          try {
            tel.emit(telKind, {
              clipId: entry.clipId,
              event: entry.event,
              ms: entry.ms,
              state: entry.state,
              detail: d.detail || undefined
            });
          } catch (_e) {}
        }
      }
    }

    function getAudioEvents() {
      return audioEvents.slice();
    }

    // -----------------------------------------------------------------------
    // 2. Shared Singleton AudioContext + Unlock + playBeep
    // -----------------------------------------------------------------------

    var sharedCtx = null;
    var masterGain = null;
    var gestureBound = false;

    function getAudioContext() {
      if (sharedCtx && sharedCtx.state !== "closed") return sharedCtx;
      var Ctx = global && (global.AudioContext || global.webkitAudioContext);
      if (!Ctx) return null;
      try {
        sharedCtx = new Ctx();
        masterGain = sharedCtx.createGain();
        masterGain.gain.value = clamp(config.volume, 0, 1);
        masterGain.connect(sharedCtx.destination);
        bindUnlockGestures();
        return sharedCtx;
      } catch (_err) {
        return null;
      }
    }

    function bindUnlockGestures() {
      if (gestureBound || typeof document === "undefined" || !document.addEventListener) return;
      gestureBound = true;
      var onGesture = function () {
        if (!sharedCtx) return;
        if (sharedCtx.state === "suspended" || sharedCtx.state === "interrupted") {
          try {
            sharedCtx.resume().catch(function () {});
          } catch (_e) {}
        }
      };
      var events = ["pointerdown", "touchstart", "keydown"];
      for (var i = 0; i < events.length; i += 1) {
        try {
          document.addEventListener(events[i], onGesture, { passive: true, capture: true });
        } catch (_e) {}
      }
    }

    async function unlockAudio() {
      var ctx = getAudioContext();
      if (!ctx) return false;
      if (ctx.state === "running") return true;
      try {
        await ctx.resume();
      } catch (_err) {}
      if (ctx.state === "running") return true;
      try {
        var silent = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
        var src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
        if (ctx.state !== "running") await ctx.resume();
      } catch (_err) {}
      return ctx.state === "running";
    }

    function decodeAudioBuffer(ctx, arrayBuffer) {
      return new Promise(function (resolve, reject) {
        if (!ctx || !arrayBuffer) {
          reject(new Error("decode_unavailable"));
          return;
        }
        var copy = arrayBuffer.slice(0);
        var settled = false;
        var ok = function (decoded) {
          if (settled) return;
          settled = true;
          resolve(decoded);
        };
        var fail = function (err) {
          if (settled) return;
          settled = true;
          reject(err || new Error("decode_failed"));
        };
        try {
          var maybePromise = ctx.decodeAudioData(copy, ok, fail);
          if (maybePromise && typeof maybePromise.then === "function") {
            maybePromise.then(ok, fail);
          }
        } catch (err) {
          fail(err);
        }
      });
    }

    function playBeep(freq, durationMs, options) {
      var hz = Number.isFinite(Number(freq)) && Number(freq) > 40 ? Number(freq) : 880;
      var durMs = Number.isFinite(Number(durationMs)) && Number(durationMs) >= 30 ? Number(durationMs) : 260;
      var opts = options && typeof options === "object" ? options : {};
      var decayMs =
        Number.isFinite(Number(opts.decayBufferMs)) && Number(opts.decayBufferMs) >= 0
          ? Number(opts.decayBufferMs)
          : 80;
      var peakGain = Number.isFinite(Number(opts.gain)) ? clamp(Number(opts.gain), 0.01, 0.5) : 0.12;

      return new Promise(function (resolve) {
        var ctx = getAudioContext();
        if (!ctx || !masterGain) {
          setTimeout(resolve, durMs + decayMs);
          return;
        }

        var startBeep = function () {
          if (!ctx || ctx.state !== "running") {
            setTimeout(resolve, durMs + decayMs);
            return;
          }
          try {
            var now = ctx.currentTime;
            var durSec = durMs / 1000;
            var attackSec = Math.min(0.008, durSec * 0.15);
            var releaseSec = Math.min(0.035, durSec * 0.3);

            var osc = ctx.createOscillator();
            var g = ctx.createGain();
            osc.type = opts.type || "sine";
            osc.frequency.setValueAtTime(hz, now);

            g.gain.setValueAtTime(0.0001, now);
            g.gain.linearRampToValueAtTime(peakGain, now + attackSec);
            g.gain.setValueAtTime(peakGain, now + Math.max(attackSec, durSec - releaseSec));
            g.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

            osc.connect(g);
            g.connect(masterGain);

            var done = false;
            var finish = function () {
              if (done) return;
              done = true;
              try { osc.disconnect(); } catch (_e) {}
              try { g.disconnect(); } catch (_e) {}
              setTimeout(resolve, decayMs);
            };
            osc.onended = finish;
            osc.start(now);
            osc.stop(now + durSec + 0.012);
            setTimeout(finish, durMs + 60);
          } catch (_err) {
            setTimeout(resolve, durMs + decayMs);
          }
        };

        if (ctx.state === "running") {
          startBeep();
        } else {
          unlockAudio().then(startBeep, function () {
            setTimeout(resolve, durMs + decayMs);
          });
        }
      });
    }

    // -----------------------------------------------------------------------
    // 3. Manifest-First CDN Resolution + <audio preload="auto"> Warmup + 8-Slot LRU
    // -----------------------------------------------------------------------

    var bufferCache = new Map();     // Map<string, AudioBuffer> (8-slot LRU)
    var bufferInFlight = new Map();  // Map<string, Promise<AudioBuffer>>
    var timingsCache = new Map();    // Map<string, TimingManifest>
    var timingsInFlight = new Map(); // Map<string, Promise<TimingManifest|null>>
    var warmupMediaMap = new Map();  // Map<string, HTMLAudioElement>
    var cacheHits = 0;
    var cacheMisses = 0;

    function cacheGet(key) {
      if (!key || !bufferCache.has(key)) return null;
      var buf = bufferCache.get(key);
      bufferCache.delete(key);
      bufferCache.set(key, buf);
      cacheHits += 1;
      return buf;
    }

    function cacheSet(key, buffer) {
      if (!key || !buffer) return;
      if (bufferCache.has(key)) bufferCache.delete(key);
      bufferCache.set(key, buffer);
      while (bufferCache.size > config.cacheSize) {
        var oldestKey = bufferCache.keys().next().value;
        if (oldestKey === undefined) break;
        bufferCache.delete(oldestKey);
      }
    }

    function releaseWarmupElement(el) {
      if (!el) return;
      try {
        if (typeof el.pause === "function") el.pause();
        if (typeof el.removeAttribute === "function") el.removeAttribute("src");
        else el.src = "";
        if (typeof el.load === "function") el.load();
      } catch (_e) {}
    }

    function warmupAudioMetadata(url) {
      if (!url || !isDirectUrl(url) || /^(?:blob:|data:)/i.test(url)) return;
      if (typeof Audio === "undefined" && (typeof document === "undefined" || !document.createElement)) return;
      if (warmupMediaMap.has(url)) {
        var existing = warmupMediaMap.get(url);
        warmupMediaMap.delete(url);
        warmupMediaMap.set(url, existing);
        return;
      }
      try {
        var el = typeof Audio === "function" ? new Audio() : document.createElement("audio");
        el.preload = "auto";
        el.src = url;
        if (typeof el.load === "function") el.load();
        warmupMediaMap.set(url, el);
        while (warmupMediaMap.size > config.cacheSize) {
          var oldestUrl = warmupMediaMap.keys().next().value;
          if (oldestUrl === undefined) break;
          var oldEl = warmupMediaMap.get(oldestUrl);
          warmupMediaMap.delete(oldestUrl);
          releaseWarmupElement(oldEl);
        }
      } catch (_e) {}
    }

    function clearAllWarmupMedia() {
      warmupMediaMap.forEach(function (el) {
        releaseWarmupElement(el);
      });
      warmupMediaMap.clear();
    }

    function isDirectUrl(str) {
      return /^(?:https?:\/\/|\/|blob:|data:)/i.test(String(str || ""));
    }

    function joinAudioPath(relPath) {
      if (!relPath) return null;
      if (isDirectUrl(relPath)) return relPath;
      return config.audioBase + "/" + String(relPath).replace(/^\/+/, "");
    }

    function fetchManifestCandidate(url) {
      return fetch(url, { cache: "default" })
        .then(function (res) {
          if (!res.ok) return null;
          return res.json();
        })
        .then(function (json) {
          if (json && typeof json === "object" && json.clips && typeof json.clips === "object") {
            return json;
          }
          return null;
        })
        .catch(function () {
          return null;
        });
    }

    function loadManifest(customUrl) {
      var liveTarget = customUrl || config.manifestUrl || (config.audioBase + "/manifest.json");
      if (manifestData && !customUrl && manifestTargetUrl === liveTarget) {
        return Promise.resolve(manifestData);
      }
      if (manifestPromise && !customUrl && manifestTargetUrl === liveTarget) {
        return manifestPromise;
      }

      manifestLoadAttempted = true;
      var candidates = [];
      if (customUrl) {
        candidates.push({ url: customUrl, base: null });
      } else if (config.manifestUrl) {
        candidates.push({ url: config.manifestUrl, base: null });
      } else if (config.explicitAudioBase) {
        candidates.push({ url: config.audioBase + "/manifest.json", base: config.audioBase });
        if (config.audioBase !== "/assets/audio") {
          candidates.push({ url: "/assets/audio/manifest.json", base: "/assets/audio" });
        }
        if (config.audioBase !== "/audio") {
          candidates.push({ url: "/audio/manifest.json", base: "/audio" });
        }
      } else {
        candidates.push({ url: "/assets/audio/manifest.json", base: "/assets/audio" });
        candidates.push({ url: "/audio/manifest.json", base: "/audio" });
      }

      var p = (async function () {
        for (var i = 0; i < candidates.length; i += 1) {
          var cand = candidates[i];
          var json = await fetchManifestCandidate(cand.url);
          if (json) {
            manifestData = json;
            manifestTargetUrl = cand.base ? cand.base + "/manifest.json" : cand.url;
            if (cand.base) config.audioBase = cand.base;
            return manifestData;
          }
        }
        return null;
      })().finally(function () {
        if (!customUrl && !manifestData) manifestPromise = null;
      });

      if (!customUrl) {
        manifestTargetUrl = liveTarget;
        manifestPromise = p;
      }
      return p;
    }

    function getManifest() {
      return manifestData;
    }

    function lookupManifestClipId(rawId) {
      if (!manifestData || !manifestData.clips || !rawId) return null;
      if (manifestData.clips[rawId]) return rawId;
      if (rawId.slice(-6) === ":model") {
        var baseModel = rawId.slice(0, -6);
        if (manifestData.clips[baseModel]) return baseModel;
      }
      if (rawId.slice(-4) === ":cue") {
        var baseCue = rawId.slice(0, -4) + "-cue";
        if (manifestData.clips[baseCue]) return baseCue;
      }
      return null;
    }

    function pickManifestAccentVariant(entry, accent) {
      if (!entry || !entry.accents || !accent) return null;
      if (entry.accents[accent]) return entry.accents[accent];
      var lower = String(accent).toLowerCase();
      var keys = Object.keys(entry.accents);
      for (var i = 0; i < keys.length; i += 1) {
        if (keys[i].toLowerCase() === lower) return entry.accents[keys[i]];
      }
      return null;
    }

    function hasStaticClip(clipId, accent) {
      var mapped = lookupManifestClipId(clipId);
      if (!mapped) return false;
      var entry = manifestData.clips[mapped];
      if (!entry) return false;
      var variant = pickManifestAccentVariant(entry, accent);
      if (variant) return Boolean(variant.mp3 || variant.wav);
      return Boolean(entry.mp3 || entry.wav);
    }

    function resolveClipUrl(clipIdOrUrl, accent) {
      var input = String(clipIdOrUrl || "").trim();
      if (!input) {
        return { clipId: null, url: null, fallbackUrl: null, timingsUrl: null, inManifest: false, knownMissing: false };
      }
      if (isDirectUrl(input)) {
        var timingsGuess = /\.(?:mp3|wav|ogg|m4a)(?:\?.*)?$/i.test(input)
          ? input.replace(/\.(?:mp3|wav|ogg|m4a)(\?.*)?$/i, ".timings.json$1")
          : null;
        return {
          clipId: null,
          url: input,
          fallbackUrl: /\.mp3(?:\?.*)?$/i.test(input) ? input.replace(/\.mp3(\?.*)?$/i, ".wav$1") : null,
          timingsUrl: timingsGuess,
          inManifest: false,
          knownMissing: false
        };
      }

      if (manifestData && manifestData.clips) {
        var mappedId = lookupManifestClipId(input);
        var entry = mappedId ? manifestData.clips[mappedId] : null;
        if (!entry) {
          // Manifest is loaded and does not list this clipId — ZERO static 404 or HEAD probes!
          return {
            clipId: input,
            url: null,
            fallbackUrl: null,
            timingsUrl: null,
            inManifest: false,
            knownMissing: true
          };
        }
        var variant = pickManifestAccentVariant(entry, accent);
        var primaryFile = (variant && (variant.mp3 || variant.wav)) || entry.mp3 || entry.wav || null;
        var secondaryFile =
          variant && variant.mp3 && variant.wav
            ? variant.wav
            : !variant && entry.mp3 && entry.wav
              ? entry.wav
              : null;
        var timingsFile = (variant && variant.timings) || entry.timings || null;
        return {
          clipId: mappedId,
          url: joinAudioPath(primaryFile),
          fallbackUrl: joinAudioPath(secondaryFile),
          timingsUrl: joinAudioPath(timingsFile),
          inManifest: Boolean(primaryFile),
          knownMissing: !primaryFile
        };
      }

      // Manifest not loaded yet: normalize legacy suffix & prefer .mp3 with .wav fallback (zero HEAD probes)
      var normId = input;
      if (normId.slice(-6) === ":model") normId = normId.slice(0, -6);
      else if (normId.slice(-4) === ":cue") normId = normId.slice(0, -4) + "-cue";
      var encoded = encodeURIComponent(normId);
      return {
        clipId: normId,
        url: config.audioBase + "/" + encoded + ".mp3",
        fallbackUrl: config.audioBase + "/" + encoded + ".wav",
        timingsUrl: config.audioBase + "/" + encoded + ".timings.json",
        inManifest: false,
        knownMissing: false
      };
    }

    function raceWithAbort(promise, signal) {
      if (!signal) return promise;
      if (signal.aborted) {
        var earlyErr = new Error("aborted");
        earlyErr.name = "AbortError";
        return Promise.reject(earlyErr);
      }
      return new Promise(function (resolve, reject) {
        var onAbort = function () {
          var err = new Error("aborted");
          err.name = "AbortError";
          reject(err);
        };
        if (typeof signal.addEventListener === "function") {
          signal.addEventListener("abort", onAbort, { once: true });
        }
        promise.then(
          function (val) {
            if (typeof signal.removeEventListener === "function") {
              signal.removeEventListener("abort", onAbort);
            }
            if (signal.aborted) {
              onAbort();
              return;
            }
            resolve(val);
          },
          function (err) {
            if (typeof signal.removeEventListener === "function") {
              signal.removeEventListener("abort", onAbort);
            }
            reject(err);
          }
        );
      });
    }

    function fetchAndDecodeUrl(url, signal) {
      var cached = cacheGet(url);
      if (cached) return Promise.resolve(cached);

      if (bufferInFlight.has(url)) {
        return raceWithAbort(bufferInFlight.get(url), signal);
      }

      cacheMisses += 1;
      var ctx = getAudioContext();
      if (!ctx) {
        return Promise.reject(new Error("audio_context_unavailable"));
      }

      var sharedWork = fetch(url)
        .then(function (res) {
          if (!res.ok) {
            var err = new Error("audio_http_" + res.status);
            err.status = res.status;
            throw err;
          }
          return res.arrayBuffer();
        })
        .then(function (ab) {
          return decodeAudioBuffer(ctx, ab);
        })
        .then(function (decoded) {
          cacheSet(url, decoded);
          return decoded;
        });

      bufferInFlight.set(url, sharedWork);
      sharedWork
        .finally(function () {
          if (bufferInFlight.get(url) === sharedWork) bufferInFlight.delete(url);
        })
        .catch(function () {});

      return raceWithAbort(sharedWork, signal);
    }

    /**
     * Preload a clip into `<audio preload="auto">` metadata cache AND the 8-slot Web Audio
     * `AudioBuffer` LRU cache. Accepts either `preload(clipId, accent)` or `preload({ clipId, url, accent })`.
     */
    async function preload(urlOrClipOrOpts, maybeAccentOrOpts) {
      var opts;
      if (typeof urlOrClipOrOpts === "string") {
        var extra =
          typeof maybeAccentOrOpts === "string"
            ? { accent: maybeAccentOrOpts }
            : (maybeAccentOrOpts && typeof maybeAccentOrOpts === "object" ? maybeAccentOrOpts : {});
        opts = Object.assign(
          {},
          extra,
          isDirectUrl(urlOrClipOrOpts) ? { url: urlOrClipOrOpts } : { clipId: urlOrClipOrOpts }
        );
      } else {
        opts = urlOrClipOrOpts && typeof urlOrClipOrOpts === "object" ? urlOrClipOrOpts : {};
      }

      if (!manifestData && opts.clipId && !opts.url) {
        if (manifestPromise) {
          await Promise.race([manifestPromise, new Promise(function (r) { setTimeout(r, 250); })]);
        } else if (!manifestLoadAttempted) {
          await Promise.race([loadManifest(), new Promise(function (r) { setTimeout(r, 250); })]);
        }
      }

      var resolved = opts.url
        ? resolveClipUrl(opts.url, opts.accent)
        : opts.clipId
          ? resolveClipUrl(opts.clipId, opts.accent)
          : { url: null, fallbackUrl: null, timingsUrl: null, inManifest: false, knownMissing: false };

      if (resolved.knownMissing || !resolved.url) return null;

      var primaryUrl = resolved.url;
      var fallbackUrl = opts.fallbackUrl !== undefined ? opts.fallbackUrl : resolved.fallbackUrl;

      var cached = cacheGet(primaryUrl) || (fallbackUrl ? cacheGet(fallbackUrl) : null);
      if (cached) {
        if (opts.withTimings !== false && resolved.timingsUrl && !timingsCache.has(resolved.timingsUrl)) {
          loadTimings(resolved.timingsUrl).catch(function () {});
        }
        return cached;
      }

      if (resolved.inManifest || isDirectUrl(opts.url)) {
        warmupAudioMetadata(primaryUrl);
      }
      if (opts.withTimings !== false && resolved.timingsUrl && !timingsCache.has(resolved.timingsUrl)) {
        loadTimings(resolved.timingsUrl).catch(function () {});
      }

      try {
        return await fetchAndDecodeUrl(primaryUrl, opts.signal);
      } catch (err) {
        if (err && err.name === "AbortError") {
          if (opts.throwOnError) throw err;
          return null;
        }
        if (fallbackUrl && fallbackUrl !== primaryUrl && (!err || err.status === 404 || err.status === 415)) {
          try {
            var fbBuf = await fetchAndDecodeUrl(fallbackUrl, opts.signal);
            cacheSet(primaryUrl, fbBuf);
            return fbBuf;
          } catch (err2) {
            if (opts.throwOnError) throw err2;
            return null;
          }
        }
        if (opts.throwOnError) throw err;
        return null;
      }
    }

    function prefetchNext(urlOrClipId, optsOrAccent) {
      if (!urlOrClipId) return;
      var o =
        typeof optsOrAccent === "string"
          ? { accent: optsOrAccent }
          : (optsOrAccent && typeof optsOrAccent === "object" ? optsOrAccent : {});

      var kick = function () {
        var resolved = resolveClipUrl(urlOrClipId, o.accent);
        if (resolved.knownMissing) return;
        if (resolved.url && !bufferCache.has(resolved.url) && !bufferInFlight.has(resolved.url)) {
          preload({ url: resolved.url, fallbackUrl: resolved.fallbackUrl, withTimings: false }).catch(function () {});
        }
        var tUrl = o.timingsUrl || resolved.timingsUrl;
        if (tUrl && !timingsCache.has(tUrl) && !timingsInFlight.has(tUrl)) {
          loadTimings(tUrl).catch(function () {});
        }
      };

      if (!manifestData && !isDirectUrl(urlOrClipId)) {
        var loader = manifestPromise || (!manifestLoadAttempted ? loadManifest() : null);
        if (loader) {
          loader.then(kick, function () {});
          return;
        }
      }
      kick();
    }

    function buildFallbackTimings(audioBuffer, text) {
      if (!audioBuffer || !text) return null;
      var words = tokenizeWords(text);
      if (words.length === 0) return null;
      var islands = detectSpeechIslands(audioBuffer, 20);
      var aligned = alignWordsToIslands(words, islands, audioBuffer.duration);
      return {
        durationMs: Math.round(audioBuffer.duration * 1000),
        words: aligned,
        source: "estimated"
      };
    }

    async function loadTimings(timingsUrl, fallbackAudioBuffer, fallbackText) {
      if (timingsUrl && timingsCache.has(timingsUrl)) {
        var cached = timingsCache.get(timingsUrl);
        if (cached) return cached;
        if (fallbackAudioBuffer && fallbackText) {
          return buildFallbackTimings(fallbackAudioBuffer, fallbackText);
        }
        return null;
      }

      if (timingsUrl) {
        var req = timingsInFlight.get(timingsUrl);
        if (!req) {
          req = fetch(timingsUrl, { cache: "default" })
            .then(function (res) {
              if (!res.ok) return null;
              return res.json();
            })
            .then(function (json) {
              var normalized = normalizeTimingsPayload(
                json,
                fallbackAudioBuffer ? fallbackAudioBuffer.duration * 1000 : 0
              );
              timingsCache.set(timingsUrl, normalized);
              return normalized;
            })
            .catch(function () {
              timingsCache.set(timingsUrl, null);
              return null;
            })
            .finally(function () {
              if (timingsInFlight.get(timingsUrl) === req) timingsInFlight.delete(timingsUrl);
            });
          timingsInFlight.set(timingsUrl, req);
        }
        var loaded = await req;
        if (loaded) return loaded;
      }

      if (fallbackAudioBuffer && fallbackText) {
        return buildFallbackTimings(fallbackAudioBuffer, fallbackText);
      }
      return null;
    }

    function getCachedBuffer(key) {
      return cacheGet(key);
    }

    function clearCache() {
      bufferCache.clear();
      timingsCache.clear();
      clearAllWarmupMedia();
    }

    function getCacheStats() {
      return {
        size: bufferCache.size,
        maxSize: config.cacheSize,
        keys: Array.from(bufferCache.keys()),
        timingsCached: timingsCache.size,
        warmupCount: warmupMediaMap.size,
        hits: cacheHits,
        misses: cacheMisses
      };
    }

    // -----------------------------------------------------------------------
    // 4. Single-Play Lock Registry (OET Listening Full Mock)
    // -----------------------------------------------------------------------

    var singlePlayLocks = new Map(); // Map<string, { lockedAt: number, reason: string }>

    function isLocked(clipIdOrLockKey) {
      if (!clipIdOrLockKey) return false;
      return singlePlayLocks.has(String(clipIdOrLockKey));
    }

    function lockTrack(clipIdOrLockKey, reason) {
      if (!clipIdOrLockKey) return false;
      var k = String(clipIdOrLockKey);
      singlePlayLocks.set(k, { lockedAt: Date.now(), reason: reason || "manual" });
      if (state.lockKey === k || state.clipId === k) {
        state.locked = true;
      }
      return true;
    }

    function unlockSinglePlay(clipIdOrLockKey) {
      if (!clipIdOrLockKey) return false;
      return singlePlayLocks.delete(String(clipIdOrLockKey));
    }

    function clearSinglePlayLocks(prefix) {
      if (!prefix) {
        singlePlayLocks.clear();
        return;
      }
      var p = String(prefix);
      Array.from(singlePlayLocks.keys()).forEach(function (k) {
        if (k.indexOf(p) === 0) singlePlayLocks.delete(k);
      });
    }

    // -----------------------------------------------------------------------
    // 5. Passage Playback State Machine (True Pause/Resume, Monotonic Cancellation)
    // -----------------------------------------------------------------------

    var playbackId = 0;
    var activeAbortController = null;
    var activeSource = null;
    var activePassageGain = null;
    var activeBuffer = null;
    var activeCallbacks = null;
    var activeBeepEnding = false;
    var activeLoopGapMs = 800;
    var activeSpeechUtterance = null;
    var activeSpeechStopped = false;
    var activeRafId = null;
    var activeLoopTimer = null;
    var activeFallbackTimer = null;
    var sourceStartCtxTime = 0;
    var sourceStartOffsetSec = 0;
    var sourceRate = 1.0;

    var state = {
      status: "idle", // "idle" | "loading" | "playing" | "paused"
      clipId: null,
      accent: null,
      url: null,
      offsetSec: 0,
      durationSec: 0,
      rate: 1.0,
      volume: config.volume,
      loop: false,
      singlePlay: false,
      lockKey: null,
      locked: false,
      activeWordIdx: -1,
      playbackId: 0,
      timings: null,
      error: null
    };

    var listeners = new Set();

    function getState() {
      return {
        status: state.status,
        clipId: state.clipId,
        accent: state.accent,
        url: state.url,
        offsetSec: state.offsetSec,
        durationSec: state.durationSec,
        rate: state.rate,
        volume: state.volume,
        loop: state.loop,
        singlePlay: state.singlePlay,
        lockKey: state.lockKey,
        locked: state.locked,
        activeWordIdx: state.activeWordIdx,
        playbackId: state.playbackId,
        timings: state.timings,
        error: state.error
      };
    }

    function notifyState() {
      var snap = getState();
      if (activeCallbacks && typeof activeCallbacks.onStateChange === "function") {
        try { activeCallbacks.onStateChange(snap); } catch (_e) {}
      }
      listeners.forEach(function (fn) {
        try { fn(snap); } catch (_e) {}
      });
    }

    function subscribe(listener) {
      if (typeof listener !== "function") return function () {};
      listeners.add(listener);
      return function () {
        listeners.delete(listener);
      };
    }

    function cancelAnimationLoop() {
      if (activeRafId != null) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(activeRafId);
        else clearTimeout(activeRafId);
        activeRafId = null;
      }
    }

    function clearPlaybackTimers() {
      cancelAnimationLoop();
      if (activeLoopTimer != null) {
        clearTimeout(activeLoopTimer);
        activeLoopTimer = null;
      }
      if (activeFallbackTimer != null) {
        clearTimeout(activeFallbackTimer);
        activeFallbackTimer = null;
      }
    }

    function stopActiveBufferSource() {
      var src = activeSource;
      var gainNode = activePassageGain;
      activeSource = null;
      activePassageGain = null;
      if (!src) return;
      try { src.onended = null; } catch (_e) {}
      var ctx = sharedCtx;
      if (gainNode && ctx && ctx.state === "running") {
        try {
          var now = ctx.currentTime;
          gainNode.gain.cancelScheduledValues(now);
          gainNode.gain.setValueAtTime(Math.max(0.0001, gainNode.gain.value), now);
          gainNode.gain.linearRampToValueAtTime(0.0001, now + 0.008);
          src.stop(now + 0.012);
          setTimeout(function () {
            try { src.disconnect(); } catch (_e) {}
            try { gainNode.disconnect(); } catch (_e) {}
          }, 30);
          return;
        } catch (_err) {}
      }
      try { src.stop(0); } catch (_e) {}
      try { src.disconnect(); } catch (_e) {}
      if (gainNode) {
        try { gainNode.disconnect(); } catch (_e) {}
      }
    }

    function stopBrowserSpeechIfActive() {
      activeSpeechStopped = true;
      if (!activeSpeechUtterance) {
        if (global && "speechSynthesis" in global && global.speechSynthesis && global.speechSynthesis.speaking) {
          try { global.speechSynthesis.cancel(); } catch (_e) {}
        }
        return;
      }
      activeSpeechUtterance = null;
      if (global && "speechSynthesis" in global && global.speechSynthesis) {
        try { global.speechSynthesis.cancel(); } catch (_e) {}
      }
    }

    function computeCurrentOffsetSec() {
      if (state.status === "playing" && activeSource && sharedCtx) {
        var elapsed = (sharedCtx.currentTime - sourceStartCtxTime) * sourceRate;
        return clamp(sourceStartOffsetSec + Math.max(0, elapsed), 0, state.durationSec || 0);
      }
      return clamp(state.offsetSec, 0, state.durationSec || 0);
    }

    function startProgressLoop(myId) {
      cancelAnimationLoop();
      var schedule =
        typeof requestAnimationFrame === "function"
          ? requestAnimationFrame
          : function (cb) { return setTimeout(cb, 33); };

      var tick = function () {
        if (myId !== playbackId || state.status !== "playing") {
          activeRafId = null;
          return;
        }
        var cur = computeCurrentOffsetSec();
        var dur = state.durationSec || (activeBuffer ? activeBuffer.duration : 0);
        var frac = dur > 0 ? clamp(cur / dur, 0, 1) : 0;
        state.offsetSec = cur;

        if (activeCallbacks && typeof activeCallbacks.onProgress === "function") {
          try { activeCallbacks.onProgress(frac, cur, dur); } catch (_e) {}
        }

        if (state.timings && state.timings.words && state.timings.words.length > 0) {
          var wIdx = findWordIndexAtMs(state.timings.words, cur * 1000);
          if (wIdx !== state.activeWordIdx) {
            state.activeWordIdx = wIdx;
            if (activeCallbacks && typeof activeCallbacks.onWordChange === "function") {
              try {
                activeCallbacks.onWordChange(wIdx, frac, wIdx >= 0 ? state.timings.words[wIdx] : null);
              } catch (_e) {}
            }
          }
        }

        activeRafId = schedule(tick);
      };
      activeRafId = schedule(tick);
    }

    function applySinglePlayCompletionLock() {
      if (!state.singlePlay || !state.lockKey) return false;
      var already = singlePlayLocks.has(state.lockKey);
      if (!already) {
        singlePlayLocks.set(state.lockKey, { lockedAt: Date.now(), reason: "ended" });
      }
      state.locked = true;
      emitAudioEvent("single_play_locked", { clipId: state.clipId, state: "idle" }, "audio_playback_summary");
      if (!already && activeCallbacks && typeof activeCallbacks.onLock === "function") {
        try {
          activeCallbacks.onLock({ clipId: state.clipId, lockKey: state.lockKey, phase: "ended" });
        } catch (_e) {}
      }
      return true;
    }

    function startSourceAt(offsetSec, myId) {
      if (myId !== playbackId || !activeBuffer) return false;
      var ctx = getAudioContext();
      if (!ctx || !masterGain) return false;

      clearPlaybackTimers();
      stopActiveBufferSource();

      var dur = activeBuffer.duration || 0;
      var startAt = clamp(offsetSec, 0, Math.max(0, dur - 0.01));
      var src = ctx.createBufferSource();
      var pGain = ctx.createGain();
      src.buffer = activeBuffer;
      src.playbackRate.value = state.rate;

      var now = ctx.currentTime;
      pGain.gain.setValueAtTime(0.0001, now);
      pGain.gain.linearRampToValueAtTime(1.0, now + 0.006);

      src.connect(pGain);
      pGain.connect(masterGain);

      activeSource = src;
      activePassageGain = pGain;
      sourceStartCtxTime = now;
      sourceStartOffsetSec = startAt;
      sourceRate = state.rate;

      state.status = "playing";
      state.offsetSec = startAt;
      state.durationSec = dur;
      state.error = null;

      src.onended = function () {
        if (myId !== playbackId || src !== activeSource || state.status !== "playing") return;
        activeSource = null;
        try { src.disconnect(); } catch (_e) {}
        if (activePassageGain === pGain) {
          activePassageGain = null;
          try { pGain.disconnect(); } catch (_e) {}
        }
        cancelAnimationLoop();

        if (activeCallbacks && typeof activeCallbacks.onProgress === "function") {
          try { activeCallbacks.onProgress(1, dur, dur); } catch (_e) {}
        }

        if (state.loop && !state.singlePlay) {
          state.offsetSec = 0;
          state.activeWordIdx = -1;
          notifyState();
          activeLoopTimer = setTimeout(function () {
            activeLoopTimer = null;
            if (myId !== playbackId || !state.loop || !activeBuffer || state.status !== "playing") return;
            startSourceAt(0, myId);
          }, activeLoopGapMs);
          return;
        }

        var finishPassage = function () {
          if (myId !== playbackId) return;
          state.status = "idle";
          state.offsetSec = 0;
          state.activeWordIdx = -1;
          var lockedNow = applySinglePlayCompletionLock();
          emitAudioEvent("play_end", { clipId: state.clipId, ms: Math.round(dur * 1000) }, "audio_playback_summary");
          notifyState();
          if (activeCallbacks && typeof activeCallbacks.onEnd === "function") {
            try {
              activeCallbacks.onEnd({ completed: true, locked: lockedNow, durationSec: dur });
            } catch (_e) {}
          }
        };

        if (activeBeepEnding) {
          playBeep().then(finishPassage);
        } else {
          finishPassage();
        }
      };

      src.start(now, startAt);
      emitAudioEvent("play_start", { clipId: state.clipId, ms: Math.round(startAt * 1000) }, "audio_playback_summary");
      notifyState();
      startProgressLoop(myId);
      return true;
    }

    async function fetchLiveTtsBuffer(opts, signal) {
      var clipId = opts.clipId || opts.trackId || "";
      var text = String(opts.text || "").trim();
      var dialogue = Array.isArray(opts.dialogue) && opts.dialogue.length > 0 ? opts.dialogue : null;
      if (!clipId && !text && !dialogue) return null;

      var accent = opts.accent || "en-AU";
      var voice = opts.voice || "";
      var sigSrc = clipId || text || JSON.stringify(dialogue);
      var cacheKey = "tts::" + accent + "::" + (voice || "default") + "::" + hashString(sigSrc);

      var cached = cacheGet(cacheKey);
      if (cached) return cached;

      var ctx = getAudioContext();
      if (!ctx) return null;

      var payload = {};
      if (clipId) payload.trackId = clipId;
      if (text) payload.text = text;
      if (dialogue) payload.dialogue = dialogue;
      if (accent) payload.accent = accent;
      if (voice) payload.voice = voice;
      var learnerId = opts.learnerId || config.learnerId;
      if (learnerId) payload.learner = learnerId;

      var data;
      if (typeof opts.ttsFetcher === "function") {
        data = await opts.ttsFetcher(payload, signal);
      } else {
        var headers = { "Content-Type": "application/json" };
        if (typeof config.getAuthHeaders === "function") {
          var extra = config.getAuthHeaders() || {};
          var keys = Object.keys(extra);
          for (var i = 0; i < keys.length; i += 1) {
            headers[keys[i]] = extra[keys[i]];
          }
        }
        var endpoint = config.apiBase + config.ttsEndpoint;
        var res = await fetch(endpoint, {
          method: "POST",
          headers: headers,
          body: JSON.stringify(payload),
          signal: signal
        });
        if (!res.ok) return null;
        data = await res.json().catch(function () { return null; });
      }

      if (signal && signal.aborted) return null;
      if (!data || !data.audioBase64) return null;

      var ab = base64ToArrayBuffer(data.audioBase64);
      if (signal && signal.aborted) return null;
      var decoded = await decodeAudioBuffer(ctx, ab);
      if (signal && signal.aborted) return null;

      cacheSet(cacheKey, decoded);
      return decoded;
    }

    function playGuardedBrowserTts(opts, myId) {
      var lines =
        Array.isArray(opts.dialogue) && opts.dialogue.length > 0
          ? opts.dialogue.map(function (d) {
              return { speaker: d.speaker || "Speaker", line: String(d.line || "").trim() };
            }).filter(function (d) { return d.line.length > 0; })
          : opts.text
            ? [{ speaker: "", line: String(opts.text).trim() }]
            : [];

      if (!global || !("speechSynthesis" in global) || !global.speechSynthesis || lines.length === 0) {
        state.status = "idle";
        state.error = "browser_tts_unavailable";
        emitAudioEvent("play_error", { clipId: state.clipId, detail: "browser_tts_unavailable" }, "media_play_error");
        notifyState();
        if (activeCallbacks && typeof activeCallbacks.onError === "function") {
          try { activeCallbacks.onError(new Error("Browser speech synthesis is unavailable.")); } catch (_e) {}
        }
        return { status: "error", error: "browser_tts_unavailable" };
      }

      stopBrowserSpeechIfActive();
      activeSpeechStopped = false;

      try {
        var totalWords = lines.reduce(function (sum, l) { return sum + tokenizeWords(l.line).length; }, 0);
        var estSec = Math.max(1.5, Math.min(180, (totalWords * 0.44) / Math.max(0.5, state.rate)));
        var startedMs = Date.now();
        state.status = "playing";
        state.durationSec = estSec;
        state.offsetSec = 0;
        emitAudioEvent("play_start", { clipId: state.clipId, detail: "speechSynthesis" }, "audio_playback_summary");
        notifyState();

        if (activeCallbacks && typeof activeCallbacks.onStart === "function") {
          try { activeCallbacks.onStart(estSec, null); } catch (_e) {}
        }
        if (state.singlePlay && opts.lockOnStart && state.lockKey && !singlePlayLocks.has(state.lockKey)) {
          singlePlayLocks.set(state.lockKey, { lockedAt: Date.now(), reason: "started" });
          state.locked = true;
          if (activeCallbacks && typeof activeCallbacks.onLock === "function") {
            try { activeCallbacks.onLock({ clipId: state.clipId, lockKey: state.lockKey, phase: "started" }); } catch (_e) {}
          }
        }

        var done = false;
        var finishAll = function () {
          if (done || myId !== playbackId || activeSpeechStopped) return;
          done = true;
          activeSpeechUtterance = null;
          clearPlaybackTimers();
          if (activeCallbacks && typeof activeCallbacks.onProgress === "function") {
            try { activeCallbacks.onProgress(1, estSec, estSec); } catch (_e) {}
          }
          var complete = function () {
            if (myId !== playbackId) return;
            state.status = "idle";
            state.offsetSec = 0;
            state.activeWordIdx = -1;
            var lockedNow = applySinglePlayCompletionLock();
            emitAudioEvent("play_end", { clipId: state.clipId, detail: "speechSynthesis" }, "audio_playback_summary");
            notifyState();
            if (activeCallbacks && typeof activeCallbacks.onEnd === "function") {
              try {
                activeCallbacks.onEnd({
                  completed: true,
                  locked: lockedNow,
                  durationSec: estSec,
                  via: "speechSynthesis"
                });
              } catch (_e) {}
            }
          };
          if (activeBeepEnding) playBeep().then(complete);
          else complete();
        };

        var speakLineAt = function (lineIdx) {
          if (done || myId !== playbackId || activeSpeechStopped) return;
          if (lineIdx >= lines.length) {
            finishAll();
            return;
          }
          var cur = lines[lineIdx];
          var spokenText = cur.speaker ? cur.speaker + ": " + cur.line : cur.line;
          var u = new SpeechSynthesisUtterance(spokenText);
          u.lang = opts.accent || "en-AU";
          u.rate = state.rate;
          u.volume = state.volume;
          u.pitch = lineIdx % 2 === 0 ? 1.0 : 1.06;
          activeSpeechUtterance = u;

          if (activeCallbacks && typeof activeCallbacks.onStatus === "function" && cur.speaker) {
            try {
              activeCallbacks.onStatus(cur.speaker + " \u00b7 line " + (lineIdx + 1) + " of " + lines.length);
            } catch (_e) {}
          }

          var advanced = false;
          var advance = function () {
            if (advanced || done || myId !== playbackId || activeSpeechStopped) return;
            advanced = true;
            speakLineAt(lineIdx + 1);
          };
          u.onend = advance;
          u.onerror = advance;
          global.speechSynthesis.speak(u);
        };

        speakLineAt(0);

        var poll = function () {
          if (done || myId !== playbackId || activeSpeechStopped) return;
          var elapsedSec = (Date.now() - startedMs) / 1000;
          state.offsetSec = Math.min(estSec, elapsedSec);
          if (activeCallbacks && typeof activeCallbacks.onProgress === "function") {
            try { activeCallbacks.onProgress(clamp(elapsedSec / estSec, 0, 0.98), elapsedSec, estSec); } catch (_e) {}
          }
          var synthActive = Boolean(
            global.speechSynthesis && (global.speechSynthesis.speaking || global.speechSynthesis.pending)
          );
          if ((synthActive || elapsedSec < 0.8) && elapsedSec < estSec + 20) {
            activeFallbackTimer = setTimeout(poll, 200);
            return;
          }
          finishAll();
        };
        activeFallbackTimer = setTimeout(poll, 350);
        return { status: "playing", via: "speechSynthesis" };
      } catch (err) {
        if (myId !== playbackId) return { status: "cancelled" };
        state.status = "idle";
        state.error = String((err && err.message) || "browser_tts_failed");
        emitAudioEvent("play_error", { clipId: state.clipId, detail: state.error }, "media_play_error");
        notifyState();
        if (activeCallbacks && typeof activeCallbacks.onError === "function") {
          try { activeCallbacks.onError(err); } catch (_e) {}
        }
        return { status: "error", error: state.error };
      }
    }

    /**
     * Play a clinical stimulus / dialogue / live reply with manifest-first CDN resolution,
     * zero HEAD probes, strict cancellation, 8-slot LRU cache, and `singlePlay` lock support.
     */
    async function playPassage(options) {
      var opts = options && typeof options === "object" ? options : {};

      // Enforce single-play lock before cancelling/starting anything
      var candidateLockKey = opts.singlePlay
        ? String(opts.lockKey || opts.clipId || opts.url || "")
        : "";
      if (opts.singlePlay && candidateLockKey && singlePlayLocks.has(candidateLockKey)) {
        state.error = "single_play_locked";
        state.locked = true;
        emitAudioEvent("single_play_blocked", { clipId: opts.clipId || candidateLockKey }, "audio_playback_summary");
        notifyState();
        if (typeof opts.onLocked === "function") {
          try { opts.onLocked({ clipId: opts.clipId || candidateLockKey, lockKey: candidateLockKey, reason: "already_played" }); } catch (_e) {}
        }
        return { status: "locked", error: "single_play_locked" };
      }

      if (
        opts.resumeIfPaused &&
        !opts.singlePlay &&
        state.status === "paused" &&
        activeBuffer &&
        ((opts.clipId && state.clipId === opts.clipId) || (opts.url && state.url === opts.url))
      ) {
        var resumed = await resume();
        return resumed
          ? { status: "playing", resumed: true, durationSec: state.durationSec, buffer: activeBuffer, timings: state.timings }
          : { status: "idle" };
      }

      if (opts.cancelRecording !== false && isRecording()) {
        cancelRecording();
      }
      stopWordSlice();

      stop();
      playbackId += 1;
      var myId = playbackId;
      var ac =
        typeof AbortController !== "undefined"
          ? new AbortController()
          : { signal: { aborted: false }, abort: function () { this.signal.aborted = true; } };
      activeAbortController = ac;

      var isStale = function () {
        return myId !== playbackId || ac.signal.aborted;
      };

      // Manifest-first resolution: wait briefly for manifest.json so we know `knownMissing` upfront
      if (!manifestData && opts.clipId && !opts.url && !opts.audioBuffer && !opts.audioBase64) {
        if (manifestPromise) {
          await Promise.race([manifestPromise, new Promise(function (r) { setTimeout(r, 300); })]);
        } else if (!manifestLoadAttempted) {
          await Promise.race([loadManifest(), new Promise(function (r) { setTimeout(r, 300); })]);
        }
        if (isStale()) return { status: "cancelled" };
      }

      var resolved = opts.url
        ? resolveClipUrl(opts.url, opts.accent)
        : opts.clipId
          ? resolveClipUrl(opts.clipId, opts.accent)
          : { clipId: null, url: null, fallbackUrl: null, timingsUrl: null, inManifest: false, knownMissing: true };

      var primaryUrl = resolved.url;
      var fallbackUrl = opts.fallbackUrl !== undefined ? opts.fallbackUrl : resolved.fallbackUrl;
      var timingsUrl = opts.timingsUrl !== undefined ? opts.timingsUrl : resolved.timingsUrl;

      activeCallbacks = {
        onStateChange: opts.onStateChange,
        onLoading: opts.onLoading,
        onStatus: opts.onStatus,
        onStart: opts.onStart,
        onProgress: opts.onProgress,
        onWordChange: opts.onWordChange,
        onEnd: opts.onEnd,
        onBlocked: opts.onBlocked,
        onLocked: opts.onLocked,
        onLock: opts.onLock,
        onError: opts.onError
      };
      activeBeepEnding = Boolean(opts.beepEnding);
      activeLoopGapMs =
        Number.isFinite(Number(opts.loopGapMs)) && Number(opts.loopGapMs) >= 0 ? Number(opts.loopGapMs) : 800;

      state.status = "loading";
      state.clipId = opts.clipId || resolved.clipId || null;
      state.accent = opts.accent || null;
      state.url = primaryUrl || null;
      state.offsetSec = Number.isFinite(Number(opts.startOffsetSec)) ? Math.max(0, Number(opts.startOffsetSec)) : 0;
      state.durationSec = 0;
      state.rate = clamp(Number(opts.rate != null ? opts.rate : state.rate || 1.0), 0.5, 2.0);
      if (opts.volume != null) setVolume(Number(opts.volume));
      state.loop = opts.singlePlay ? false : Boolean(opts.loop);
      state.singlePlay = Boolean(opts.singlePlay);
      state.lockKey = candidateLockKey || null;
      state.locked = false;
      state.activeWordIdx = -1;
      state.playbackId = myId;
      state.timings = null;
      state.error = null;
      notifyState();

      if (typeof opts.onLoading === "function") {
        try { opts.onLoading("Loading clinical audio\u2026"); } catch (_e) {}
      }

      var timingsPromise = timingsUrl ? loadTimings(timingsUrl) : Promise.resolve(null);

      // Unlock AudioContext — if autoplay blocked, return cleanly WITHOUT locking singlePlay!
      var unlocked = await unlockAudio();
      if (isStale()) return { status: "cancelled" };

      var ctx = getAudioContext();
      if (ctx && !unlocked && ctx.state !== "running") {
        state.status = "idle";
        state.error = "autoplay_blocked";
        emitAudioEvent("autoplay_blocked", { clipId: state.clipId }, "media_play_error");
        notifyState();
        if (typeof opts.onBlocked === "function") {
          try { opts.onBlocked(new Error("autoplay_blocked")); } catch (_e) {}
        }
        return { status: "blocked" };
      }

      var buffer = null;
      var static404 = Boolean(resolved.knownMissing);

      try {
        // 1. Direct AudioBuffer
        if (opts.audioBuffer) {
          buffer = opts.audioBuffer;
        }
        // 2. Inline audioBase64 (e.g. live AI Speaking roleplay turn patientAudio)
        else if (opts.audioBase64 && ctx) {
          var inlineKey = "b64::" + hashString(opts.audioBase64.slice(0, 64) + ":" + opts.audioBase64.length);
          buffer = cacheGet(inlineKey);
          if (!buffer) {
            var inlineAb = base64ToArrayBuffer(opts.audioBase64);
            if (isStale()) return { status: "cancelled" };
            buffer = await decodeAudioBuffer(ctx, inlineAb);
            if (isStale()) return { status: "cancelled" };
            cacheSet(inlineKey, buffer);
          }
        }
        // 3. Static pre-generated CDN/local audio (only when manifest doesn't mark it absent)
        else if (primaryUrl && !resolved.knownMissing) {
          buffer = cacheGet(primaryUrl) || (fallbackUrl ? cacheGet(fallbackUrl) : null);
          if (!buffer) {
            if (resolved.inManifest || isDirectUrl(opts.url)) {
              warmupAudioMetadata(primaryUrl);
            }
            try {
              buffer = await fetchAndDecodeUrl(primaryUrl, ac.signal);
            } catch (err) {
              if (isStale()) return { status: "cancelled" };
              if (isAutoplayBlockedError(err)) {
                state.status = "idle";
                state.error = "autoplay_blocked";
                emitAudioEvent("autoplay_blocked", { clipId: state.clipId }, "media_play_error");
                notifyState();
                if (typeof opts.onBlocked === "function") {
                  try { opts.onBlocked(err); } catch (_e) {}
                }
                return { status: "blocked" };
              }
              if (err && err.status === 404) static404 = true;
              if (fallbackUrl && fallbackUrl !== primaryUrl) {
                try {
                  buffer = await fetchAndDecodeUrl(fallbackUrl, ac.signal);
                  if (buffer) {
                    cacheSet(primaryUrl, buffer);
                    static404 = false;
                  }
                } catch (err2) {
                  if (isStale()) return { status: "cancelled" };
                  if (err2 && err2.status === 404) static404 = true;
                }
              }
            }
          }
        }
        if (isStale()) return { status: "cancelled" };

        // 4. Fallback to `/api/v1/audio/synthesize` ONLY when manifest marks track absent (or no static URL)
        var allowTts = opts.ttsEnabled !== false;
        var trackAbsentInManifest = !primaryUrl || resolved.knownMissing || static404;
        if (!buffer && allowTts && trackAbsentInManifest && (opts.clipId || opts.trackId || opts.text || opts.dialogue)) {
          if (typeof opts.onLoading === "function") {
            try { opts.onLoading("Generating clinical audio\u2026"); } catch (_e) {}
          }
          try {
            buffer = await fetchLiveTtsBuffer(opts, ac.signal);
            if (isStale()) return { status: "cancelled" };
            if (buffer && primaryUrl) {
              cacheSet(primaryUrl, buffer);
            }
          } catch (_ttsErr) {
            if (isStale()) return { status: "cancelled" };
            buffer = null;
          }
        }
        if (isStale()) return { status: "cancelled" };

        // 5. Fallback to guarded `speechSynthesis` ONLY when track is absent and no synthesized audio returned
        if (!buffer) {
          if (opts.allowBrowserTtsFallback !== false && trackAbsentInManifest && (opts.text || (opts.dialogue && opts.dialogue.length))) {
            return playGuardedBrowserTts(opts, myId);
          }
          state.status = "idle";
          state.error = "audio_unavailable";
          emitAudioEvent("play_error", { clipId: state.clipId, detail: "audio_unavailable" }, "media_play_error");
          notifyState();
          if (typeof opts.onError === "function") {
            try { opts.onError(new Error("audio_unavailable")); } catch (_e) {}
          }
          return { status: "error", error: "audio_unavailable" };
        }

        // Resolve word timings
        var loadedTimings = null;
        try {
          loadedTimings = await timingsPromise;
        } catch (_e) {
          loadedTimings = null;
        }
        if (isStale()) return { status: "cancelled" };

        if (!loadedTimings && opts.timings) {
          loadedTimings = normalizeTimingsPayload(opts.timings, buffer.duration * 1000);
        }
        if (!loadedTimings && opts.text) {
          loadedTimings = buildFallbackTimings(buffer, opts.text);
        }

        activeBuffer = buffer;
        state.timings = loadedTimings;
        state.durationSec = buffer.duration;

        if (typeof opts.onStart === "function") {
          try { opts.onStart(buffer.duration, buffer); } catch (_e) {}
        }
        if (state.singlePlay && opts.lockOnStart && state.lockKey && !singlePlayLocks.has(state.lockKey)) {
          singlePlayLocks.set(state.lockKey, { lockedAt: Date.now(), reason: "started" });
          state.locked = true;
          if (typeof opts.onLock === "function") {
            try { opts.onLock({ clipId: state.clipId, lockKey: state.lockKey, phase: "started" }); } catch (_e) {}
          }
        }

        var started = startSourceAt(state.offsetSec, myId);
        if (!started) {
          if (isStale()) return { status: "cancelled" };
          state.status = "idle";
          state.error = "playback_start_failed";
          emitAudioEvent("play_error", { clipId: state.clipId, detail: "playback_start_failed" }, "media_play_error");
          notifyState();
          return { status: "error", error: "playback_start_failed" };
        }
        return { status: "playing", durationSec: buffer.duration, buffer: buffer, timings: loadedTimings };
      } catch (err) {
        if (isStale()) return { status: "cancelled" };
        state.status = "idle";
        state.error = String((err && err.message) || "playback_failed");
        emitAudioEvent("play_error", { clipId: state.clipId, detail: state.error }, "media_play_error");
        notifyState();
        if (typeof opts.onError === "function") {
          try { opts.onError(err); } catch (_e) {}
        }
        return { status: "error", error: state.error };
      }
    }

    function pause() {
      if (state.status === "loading") {
        stop();
        return false;
      }
      if (state.status !== "playing") return false;
      if (state.singlePlay && !state.allowPause) return false;

      if (activeSpeechUtterance) {
        stop();
        return false;
      }

      var cur = computeCurrentOffsetSec();
      state.offsetSec = cur;
      state.status = "paused";
      clearPlaybackTimers();
      stopActiveBufferSource();
      emitAudioEvent("play_pause", { clipId: state.clipId, ms: Math.round(cur * 1000) });
      notifyState();
      return true;
    }

    async function resume() {
      if (state.status !== "paused" || !activeBuffer) return false;
      var myId = playbackId;
      var ok = await unlockAudio();
      if (myId !== playbackId || state.status !== "paused") return false;
      var ctx = getAudioContext();
      if (ctx && !ok && ctx.state !== "running") return false;

      var resumeAt = state.offsetSec >= state.durationSec - 0.05 ? 0 : state.offsetSec;
      return startSourceAt(resumeAt, myId);
    }

    function togglePause() {
      if (state.status === "playing") return Promise.resolve(pause());
      if (state.status === "paused") return resume();
      return Promise.resolve(false);
    }

    function seek(offsetSec) {
      if (!activeBuffer) return false;
      if (state.singlePlay) return false;
      var clamped = clamp(Number(offsetSec) || 0, 0, activeBuffer.duration);
      state.offsetSec = clamped;
      if (state.timings && state.timings.words) {
        state.activeWordIdx = findWordIndexAtMs(state.timings.words, clamped * 1000);
      }
      if (state.status === "playing") {
        return startSourceAt(clamped, playbackId);
      }
      notifyState();
      if (activeCallbacks && typeof activeCallbacks.onProgress === "function") {
        var dur = state.durationSec || activeBuffer.duration;
        try { activeCallbacks.onProgress(dur > 0 ? clamped / dur : 0, clamped, dur); } catch (_e) {}
      }
      return true;
    }

    function seekRatio(ratio) {
      if (!activeBuffer) return false;
      var dur = state.durationSec || activeBuffer.duration || 0;
      if (dur <= 0) return false;
      return seek(clamp(Number(ratio) || 0, 0, 1) * dur);
    }

    function stop() {
      playbackId += 1;
      if (activeAbortController) {
        try { activeAbortController.abort(); } catch (_e) {}
        activeAbortController = null;
      }
      clearPlaybackTimers();
      stopActiveBufferSource();
      stopBrowserSpeechIfActive();
      activeBuffer = null;
      activeCallbacks = null;
      activeBeepEnding = false;

      var wasActive = state.status !== "idle" || state.offsetSec !== 0 || state.activeWordIdx !== -1;
      state.status = "idle";
      state.offsetSec = 0;
      state.durationSec = 0;
      state.singlePlay = false;
      state.lockKey = null;
      state.locked = false;
      state.activeWordIdx = -1;
      state.playbackId = playbackId;
      state.error = null;
      if (wasActive) {
        emitAudioEvent("play_stop", { clipId: state.clipId });
        notifyState();
      }
    }

    function stopAll() {
      var wasActive =
        state.status === "playing" ||
        state.status === "loading" ||
        Boolean(activeSliceSource) ||
        Boolean(global && global.speechSynthesis && global.speechSynthesis.speaking);
      stop();
      stopWordSlice();
      stopBrowserSpeechIfActive();
      warmupMediaMap.forEach(function (el) {
        try {
          if (el && typeof el.pause === "function") el.pause();
        } catch (_e) {}
      });
      return { stopped: true, wasActive: wasActive };
    }

    function setRate(rate) {
      var nextRate = clamp(Number(rate) || 1.0, 0.5, 2.0);
      if (state.status === "playing" && activeSource && sharedCtx) {
        var cur = computeCurrentOffsetSec();
        sourceStartOffsetSec = cur;
        sourceStartCtxTime = sharedCtx.currentTime;
        sourceRate = nextRate;
        try {
          activeSource.playbackRate.setValueAtTime(nextRate, sharedCtx.currentTime);
        } catch (_e) {
          activeSource.playbackRate.value = nextRate;
        }
      }
      state.rate = nextRate;
      notifyState();
      return nextRate;
    }

    function setVolume(vol) {
      var v = clamp(Number(vol), 0, 1);
      config.volume = v;
      state.volume = v;
      if (masterGain && sharedCtx) {
        try {
          masterGain.gain.setTargetAtTime(v, sharedCtx.currentTime, 0.015);
        } catch (_e) {
          masterGain.gain.value = v;
        }
      }
      notifyState();
      return v;
    }

    function setLoop(enabled) {
      if (state.singlePlay && enabled) return false;
      state.loop = Boolean(enabled);
      if (!state.loop && activeLoopTimer != null) {
        clearTimeout(activeLoopTimer);
        activeLoopTimer = null;
        if (state.status === "playing" && !activeSource) {
          state.status = "idle";
          state.offsetSec = 0;
          state.activeWordIdx = -1;
        }
      }
      notifyState();
      return state.loop;
    }

    // -----------------------------------------------------------------------
    // 6. Instant <10ms Word-Level Slicing (10ms Anti-Click Linear Ramps)
    // -----------------------------------------------------------------------

    var sliceToken = 0;
    var activeSliceSource = null;
    var activeSliceGain = null;
    var activeSliceResolve = null;

    function stopWordSlice() {
      sliceToken += 1;
      var src = activeSliceSource;
      var g = activeSliceGain;
      var resFn = activeSliceResolve;
      activeSliceSource = null;
      activeSliceGain = null;
      activeSliceResolve = null;

      if (src) {
        try { src.onended = null; } catch (_e) {}
        if (g && sharedCtx && sharedCtx.state === "running") {
          try {
            var now = sharedCtx.currentTime;
            g.gain.cancelScheduledValues(now);
            g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
            g.gain.linearRampToValueAtTime(0.0001, now + 0.008);
            src.stop(now + 0.012);
            setTimeout(function () {
              try { src.disconnect(); } catch (_e) {}
              try { g.disconnect(); } catch (_e) {}
            }, 25);
          } catch (_e) {
            try { src.stop(0); } catch (_e2) {}
          }
        } else {
          try { src.stop(0); } catch (_e) {}
          try { src.disconnect(); } catch (_e) {}
          if (g) {
            try { g.disconnect(); } catch (_e) {}
          }
        }
      }
      if (resFn) {
        try { resFn({ played: false, cancelled: true }); } catch (_e) {}
      }
    }

    async function playBufferSliceInternal(audioBuffer, startMs, endMs, rate, options) {
      var opts = options && typeof options === "object" ? options : {};
      if (!audioBuffer || !Number.isFinite(audioBuffer.duration) || audioBuffer.duration <= 0) {
        return { played: false, error: "invalid_audio_buffer" };
      }

      if (opts.pausePassage !== false && state.status === "playing") {
        pause();
      }

      stopWordSlice();
      var mySlice = sliceToken;

      var ctx = getAudioContext();
      if (!ctx || !masterGain) {
        return { played: false, error: "audio_context_unavailable" };
      }
      if (ctx.state !== "running") {
        var ok = await unlockAudio();
        if (mySlice !== sliceToken) return { played: false, cancelled: true };
        if (!ok && ctx.state !== "running") {
          return { played: false, blocked: true };
        }
      }

      var clampedRate = clamp(Number(rate != null ? rate : 1.0), 0.5, 2.0);
      var padBefore = Number.isFinite(Number(opts.padBeforeSec)) ? Number(opts.padBeforeSec) : 0.02;
      var padAfter = Number.isFinite(Number(opts.padAfterSec)) ? Number(opts.padAfterSec) : 0.045;
      var sSec = Math.max(0, (Number(startMs) || 0) / 1000 - padBefore);
      var eSec = Math.min(audioBuffer.duration, (Number(endMs) || 0) / 1000 + padAfter);
      if (eSec <= sSec + 0.04) {
        eSec = Math.min(audioBuffer.duration, sSec + 0.08);
      }
      var sliceDur = Math.max(0.02, eSec - sSec);
      var realPlaybackDur = sliceDur / clampedRate;
      var rampSec = Math.min(0.01, realPlaybackDur * 0.25);

      emitAudioEvent("word_slice", {
        clipId: opts.clipId || state.clipId,
        ms: Math.round(sSec * 1000)
      });

      return new Promise(function (resolve) {
        if (mySlice !== sliceToken) {
          resolve({ played: false, cancelled: true });
          return;
        }
        try {
          var src = ctx.createBufferSource();
          var g = ctx.createGain();
          src.buffer = audioBuffer;
          src.playbackRate.value = clampedRate;

          var now = ctx.currentTime;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(1.0, now + rampSec);
          g.gain.setValueAtTime(1.0, now + Math.max(rampSec, realPlaybackDur - rampSec));
          g.gain.linearRampToValueAtTime(0.0001, now + realPlaybackDur);

          src.connect(g);
          g.connect(masterGain);

          activeSliceSource = src;
          activeSliceGain = g;
          activeSliceResolve = resolve;

          var settled = false;
          var done = function () {
            if (settled) return;
            settled = true;
            if (activeSliceSource === src) {
              activeSliceSource = null;
              activeSliceGain = null;
              activeSliceResolve = null;
            }
            try { src.disconnect(); } catch (_e) {}
            try { g.disconnect(); } catch (_e) {}
            resolve({
              played: true,
              startSec: sSec,
              endSec: eSec,
              durationSec: realPlaybackDur
            });
          };

          src.onended = done;
          src.start(now, sSec, sliceDur);
          setTimeout(done, Math.ceil(realPlaybackDur * 1000) + 120);
        } catch (err) {
          resolve({ played: false, error: String((err && err.message) || "slice_failed") });
        }
      });
    }

    async function playWordSlice(urlOrClipOrBuffer, startMs, endMs, rate, options) {
      if (urlOrClipOrBuffer && typeof urlOrClipOrBuffer.getChannelData === "function") {
        return playBufferSliceInternal(urlOrClipOrBuffer, startMs, endMs, rate, options);
      }
      var opts = options && typeof options === "object" ? options : {};
      var key = String(urlOrClipOrBuffer || "").trim();
      if (!key) return { played: false, error: "missing_url" };

      var resolved = resolveClipUrl(key, opts.accent);
      var buf =
        cacheGet(key) ||
        (resolved.url ? cacheGet(resolved.url) : null) ||
        (resolved.fallbackUrl ? cacheGet(resolved.fallbackUrl) : null) ||
        (activeBuffer && (state.url === key || state.url === resolved.url || state.clipId === key) ? activeBuffer : null);

      if (!buf && resolved.url) {
        buf = await preload({ url: resolved.url, fallbackUrl: resolved.fallbackUrl, accent: opts.accent });
      }
      if (!buf) {
        return { played: false, error: "buffer_not_loaded" };
      }
      return playBufferSliceInternal(buf, startMs, endMs, rate, Object.assign({}, opts, { clipId: opts.clipId || key }));
    }

    /**
     * Play a specific word index from a clip's `.timings.json` and cached `AudioBuffer`
     * with sub-10ms latency and 10ms anti-click ramps:
     * `playWord(clipId, wordIdx, { rate: 1.0 | 0.75, accent })`.
     */
    async function playWord(clipId, wordIdx, options) {
      var opts =
        typeof options === "number"
          ? { rate: options }
          : (options && typeof options === "object" ? options : {});
      var key = String(clipId || "").trim();
      if (!key) return { played: false, error: "missing_clip_id" };

      if (!manifestData && !isDirectUrl(key)) {
        if (manifestPromise) await Promise.race([manifestPromise, new Promise(function (r) { setTimeout(r, 250); })]);
        else if (!manifestLoadAttempted) await Promise.race([loadManifest(), new Promise(function (r) { setTimeout(r, 250); })]);
      }

      var resolved = resolveClipUrl(key, opts.accent);
      var buf =
        cacheGet(key) ||
        (resolved.url ? cacheGet(resolved.url) : null) ||
        (resolved.fallbackUrl ? cacheGet(resolved.fallbackUrl) : null) ||
        (activeBuffer && (state.clipId === key || state.url === resolved.url) ? activeBuffer : null);

      if (!buf && resolved.url) {
        buf = await preload({ url: resolved.url, fallbackUrl: resolved.fallbackUrl, accent: opts.accent });
      }
      if (!buf) {
        return { played: false, error: "buffer_not_loaded" };
      }

      var timings = opts.timings
        ? normalizeTimingsPayload(opts.timings, buf.duration * 1000)
        : state.timings && (state.clipId === key || state.url === resolved.url)
          ? state.timings
          : null;
      if (!timings && resolved.timingsUrl) {
        timings = await loadTimings(resolved.timingsUrl, buf, opts.text);
      } else if (!timings && opts.text) {
        timings = buildFallbackTimings(buf, opts.text);
      }

      var entry = timings && timings.words ? findWordEntry(timings.words, wordIdx) : null;
      if (!entry) {
        return { played: false, error: "word_timing_not_found" };
      }
      var rate = opts.rate != null ? Number(opts.rate) : 1.0;
      return playBufferSliceInternal(
        buf,
        entry.s,
        entry.e,
        rate,
        Object.assign({}, opts, { clipId: key })
      );
    }

    async function playUserWordSlice(userAudioBufferOrResult, startMsOrWordIdx, endMsOrOpts, rate, options) {
      var buf = null;
      if (!userAudioBufferOrResult) {
        return { played: false, error: "missing_user_audio" };
      }
      if (typeof userAudioBufferOrResult.getChannelData === "function") {
        buf = userAudioBufferOrResult;
      } else if (typeof userAudioBufferOrResult === "string") {
        var entry = userRecordings.get(userAudioBufferOrResult);
        if (entry) {
          buf = entry.audioBuffer || (entry.audioBufferPromise ? await entry.audioBufferPromise : null);
        }
      } else if (typeof userAudioBufferOrResult === "object") {
        if (userAudioBufferOrResult.audioBuffer && typeof userAudioBufferOrResult.audioBuffer.getChannelData === "function") {
          buf = userAudioBufferOrResult.audioBuffer;
        } else if (userAudioBufferOrResult.audioBufferPromise) {
          buf = await userAudioBufferOrResult.audioBufferPromise;
        } else if (typeof userAudioBufferOrResult.arrayBuffer === "function") {
          var ctx = getAudioContext();
          if (ctx) {
            try {
              var ab = await userAudioBufferOrResult.arrayBuffer();
              buf = await decodeAudioBuffer(ctx, ab);
            } catch (_e) {}
          }
        }
      }
      if (!buf) {
        return { played: false, error: "user_buffer_unavailable" };
      }

      if (typeof endMsOrOpts === "number") {
        return playBufferSliceInternal(buf, startMsOrWordIdx, endMsOrOpts, rate, options);
      }

      var opts = endMsOrOpts && typeof endMsOrOpts === "object" ? endMsOrOpts : {};
      var wordIdx = Number(startMsOrWordIdx);
      var timings = opts.timings
        ? normalizeTimingsPayload(opts.timings, buf.duration * 1000)
        : opts.spokenText
          ? { words: estimateUserWordTimestamps(buf, opts.spokenText) }
          : null;
      var wordEntry = timings && timings.words ? findWordEntry(timings.words, wordIdx) : null;
      if (!wordEntry) {
        return { played: false, error: "user_word_timing_not_found" };
      }
      return playBufferSliceInternal(buf, wordEntry.s, wordEntry.e, opts.rate != null ? opts.rate : rate, opts);
    }

    function estimateUserWordTimestamps(audioBuffer, spokenWords) {
      var tokens = tokenizeWords(spokenWords);
      if (!audioBuffer || tokens.length === 0) return [];
      var islands = detectSpeechIslands(audioBuffer, 20);
      return alignWordsToIslands(tokens, islands, audioBuffer.duration);
    }

    // -----------------------------------------------------------------------
    // 7. Mic-vs-Playback Collision Protection + Hardened VAD Recorder
    // -----------------------------------------------------------------------

    var recordingToken = 0;
    var activeRec = null;
    var activeStopPromise = null;
    var recordingSeq = 0;
    var userRecordings = new Map();
    var trackedObjectUrls = [];

    function prepareForMicrophone() {
      var res = stopAll();
      emitAudioEvent(
        res.wasActive ? "mic_collision_prevented" : "mic_prepare",
        { clipId: state.clipId, detail: res.wasActive ? "cancelled_active_playback" : "clean" },
        "recording_diagnostic"
      );
      return Promise.resolve({ ready: true, stoppedPlayback: res.wasActive });
    }

    function trackUserRecording(recId, entry) {
      if (userRecordings.has(recId)) userRecordings.delete(recId);
      userRecordings.set(recId, entry);
      if (entry.audioUrl) trackedObjectUrls.push(entry.audioUrl);
      while (userRecordings.size > config.userRecordingCacheSize) {
        var oldestId = userRecordings.keys().next().value;
        if (oldestId === undefined) break;
        var evicted = userRecordings.get(oldestId);
        userRecordings.delete(oldestId);
        if (evicted && evicted.audioUrl) {
          revokeAudioUrl(evicted.audioUrl);
        }
      }
    }

    function revokeAudioUrl(url) {
      if (!url) return;
      var idx = trackedObjectUrls.indexOf(url);
      if (idx >= 0) trackedObjectUrls.splice(idx, 1);
      if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        try { URL.revokeObjectURL(url); } catch (_e) {}
      }
    }

    function getUserRecording(recordingId) {
      return userRecordings.get(recordingId) || null;
    }

    function clearUserSessionData() {
      try { stopAll(); } catch (_e) {}
      try { cancelRecording(); } catch (_e) {}
      var urls = trackedObjectUrls.slice();
      urls.forEach(function (u) { revokeAudioUrl(u); });
      userRecordings.clear();
      clearSinglePlayLocks();
    }

    function isRecording() {
      return Boolean(activeRec && (activeRec.status === "requesting" || activeRec.status === "recording"));
    }

    function getRecordingState() {
      if (!activeRec) {
        return {
          status: "idle",
          elapsedSec: 0,
          heardSpeech: false,
          silenceMs: 0,
          level: 0,
          noiseFloor: 0
        };
      }
      return {
        status: activeRec.status,
        elapsedSec: activeRec.startMs ? roundTo((Date.now() - activeRec.startMs) / 1000, 2) : 0,
        heardSpeech: activeRec.vad ? activeRec.vad.heardSpeech : false,
        silenceMs: activeRec.vad ? activeRec.vad.silenceMs : 0,
        level: activeRec.vad ? activeRec.vad.lastLevel : 0,
        noiseFloor: activeRec.vad ? roundTo(activeRec.vad.noiseFloor, 4) : 0
      };
    }

    function whenRecordingSettled() {
      return activeStopPromise ? activeStopPromise : Promise.resolve(null);
    }

    function cleanupVadNodes(rec) {
      if (!rec) return;
      if (rec.vadTimer != null) {
        clearInterval(rec.vadTimer);
        rec.vadTimer = null;
      }
      if (rec.micSource) {
        try { rec.micSource.disconnect(); } catch (_e) {}
        rec.micSource = null;
      }
      if (rec.analyser) {
        try { rec.analyser.disconnect(); } catch (_e) {}
        rec.analyser = null;
      }
      if (rec.silentGain) {
        try { rec.silentGain.disconnect(); } catch (_e) {}
        rec.silentGain = null;
      }
    }

    function stopMediaTracks(stream) {
      if (!stream || typeof stream.getTracks !== "function") return;
      try {
        var tracks = stream.getTracks();
        for (var i = 0; i < tracks.length; i += 1) {
          try { tracks[i].stop(); } catch (_e) {}
        }
      } catch (_e) {}
    }

    function buildLiveAcousticMetrics(rec, totalDurationSec, stopReason) {
      var vad = rec.vad;
      var frameSec = 0.05;
      var durSec = roundTo(Math.max(0.3, totalDurationSec), 2);
      if (!vad || vad.totalFrames === 0) {
        return {
          durationSec: durSec,
          speakingSec: 0,
          spokenDurationSec: 0,
          silenceRatio: 1,
          continuityPct: 0,
          longPauses: 0,
          cutoffGaps: stopReason === "silence_cutoff" || stopReason === "initial_silence" ? 1 : 0,
          longestPauseSec: 0,
          energyVariation: 0,
          pauseTimestampsSec: [],
          noiseFloor: 0,
          heardSpeech: false,
          stopReason: stopReason
        };
      }

      var spokenSec = roundTo(Math.min(durSec, vad.speechFrames * frameSec), 2);
      var activeFrames =
        vad.firstSpeechFrame >= 0 && vad.lastSpeechFrame >= vad.firstSpeechFrame
          ? vad.lastSpeechFrame - vad.firstSpeechFrame + 1
          : vad.totalFrames;
      var silenceRatio =
        vad.heardSpeech && activeFrames > 0
          ? roundTo(clamp(1 - vad.speechFrames / activeFrames, 0, 1), 3)
          : 1;
      var continuityPct = Math.round(clamp((1 - silenceRatio) * 100, 0, 100));

      var cutoffGaps = vad.cutoffGaps;
      var longestPauseSec = vad.longestPauseSec;
      var trailingSilenceSec = vad.silenceMs / 1000;
      if (stopReason === "silence_cutoff" && trailingSilenceSec >= 2.8) {
        cutoffGaps = Math.max(1, cutoffGaps);
        if (trailingSilenceSec > longestPauseSec) longestPauseSec = trailingSilenceSec;
      }

      var energyVariation = 0;
      if (vad.speechRmsCount >= 2) {
        var mean = vad.speechRmsSum / vad.speechRmsCount;
        var variance = Math.max(0, vad.speechRmsSqSum / vad.speechRmsCount - mean * mean);
        energyVariation = roundTo(clamp(Math.sqrt(variance) / Math.max(0.001, mean), 0, 1.5), 3);
      }

      return {
        durationSec: durSec,
        speakingSec: spokenSec,
        spokenDurationSec: spokenSec,
        silenceRatio: silenceRatio,
        continuityPct: continuityPct,
        longPauses: vad.longPauses,
        cutoffGaps: cutoffGaps,
        longestPauseSec: roundTo(longestPauseSec, 2),
        energyVariation: energyVariation,
        pauseTimestampsSec: vad.pauseTimestampsSec.slice(0, 12),
        noiseFloor: roundTo(vad.noiseFloor, 4),
        heardSpeech: vad.heardSpeech,
        stopReason: stopReason
      };
    }

    function createVadTracker() {
      return {
        totalFrames: 0,
        calibrationSamples: [],
        calibrated: false,
        noiseFloor: 0.008,
        threshold: 0.022,
        consecutiveSpeechFrames: 0,
        heardSpeech: false,
        firstSpeechFrame: -1,
        lastSpeechFrame: -1,
        speechFrames: 0,
        midSilenceFrames: 0,
        silenceMs: 0,
        warningActive: false,
        longPauses: 0,
        cutoffGaps: 0,
        longestPauseSec: 0,
        pauseTimestampsSec: [],
        speechRmsSum: 0,
        speechRmsSqSum: 0,
        speechRmsCount: 0,
        lastLevel: 0
      };
    }

    function finalizeRecordingInternal(rec, reason) {
      if (!rec) return Promise.resolve(null);
      if (rec.stopPromise) return rec.stopPromise;

      rec.stopReason = reason || rec.stopReason || "manual";
      rec.status = "stopping";
      cleanupVadNodes(rec);

      var stopPromise = new Promise(function (resolve) {
        var settled = false;
        var finishAssembly = function () {
          if (settled) return;
          settled = true;
          stopMediaTracks(rec.stream);

          if (rec.cancelled) {
            if (activeRec === rec) activeRec = null;
            resolve(null);
            return;
          }

          var elapsedSec = rec.startMs ? Math.max(0.2, (Date.now() - rec.startMs) / 1000) : 0.2;
          var actualMime = rec.actualMime || (rec.recorder && rec.recorder.mimeType) || "audio/webm";
          var blob = new Blob(rec.chunks, { type: actualMime });
          var audioUrl =
            typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
              ? URL.createObjectURL(blob)
              : null;
          var acousticMetrics = buildLiveAcousticMetrics(rec, elapsedSec, rec.stopReason);
          var tooShort = blob.size < 600 || elapsedSec < 0.4;

          recordingSeq += 1;
          var recId = "rec-" + recordingSeq + "-" + Date.now().toString(36);

          var ctx = getAudioContext();
          var audioBufferPromise =
            ctx && blob.size >= 400 && typeof blob.arrayBuffer === "function"
              ? blob
                  .arrayBuffer()
                  .then(function (ab) { return decodeAudioBuffer(ctx, ab); })
                  .catch(function () { return null; })
              : Promise.resolve(null);

          blobToBase64(blob)
            .catch(function () { return ""; })
            .then(function (base64) {
              return Promise.race([
                audioBufferPromise,
                new Promise(function (r) { setTimeout(function () { r(null); }, 250); })
              ]).then(function (maybeDecoded) {
                var result = {
                  recordingId: recId,
                  blob: blob,
                  base64: base64,
                  mimeType: blob.type || actualMime,
                  bytes: blob.size,
                  durationSec: acousticMetrics.durationSec,
                  spokenDurationSec: acousticMetrics.spokenDurationSec,
                  audioUrl: audioUrl,
                  audioBuffer: maybeDecoded,
                  audioBufferPromise: audioBufferPromise,
                  acousticMetrics: acousticMetrics,
                  stopReason: rec.stopReason,
                  heardSpeech: acousticMetrics.heardSpeech,
                  tooShort: tooShort
                };

                var cacheEntry = {
                  audioUrl: audioUrl,
                  blob: blob,
                  audioBuffer: maybeDecoded,
                  audioBufferPromise: audioBufferPromise
                };
                trackUserRecording(recId, cacheEntry);

                audioBufferPromise.then(function (decoded) {
                  if (decoded) {
                    result.audioBuffer = decoded;
                    cacheEntry.audioBuffer = decoded;
                  }
                });

                rec.status = "stopped";
                if (activeRec === rec) activeRec = null;
                emitAudioEvent("mic_stop", { ms: Math.round(elapsedSec * 1000), detail: rec.stopReason });
                resolve(result);
              });
            });
        };

        var recorder = rec.recorder;
        if (!recorder || recorder.state === "inactive") {
          finishAssembly();
          return;
        }

        recorder.onstop = finishAssembly;
        recorder.onerror = finishAssembly;
        try {
          if (typeof recorder.requestData === "function") {
            try { recorder.requestData(); } catch (_e) {}
          }
          recorder.stop();
        } catch (_err) {
          finishAssembly();
          return;
        }
        setTimeout(finishAssembly, 8000);
      });

      rec.stopPromise = stopPromise;
      activeStopPromise = stopPromise;
      stopPromise.finally(function () {
        if (activeStopPromise === stopPromise) activeStopPromise = null;
      });
      return stopPromise;
    }

    async function startRecording(options) {
      var opts = options && typeof options === "object" ? options : {};

      // Strictly cancel any active playback, word slice, or browser TTS BEFORE opening mic!
      await prepareForMicrophone();

      if (activeRec) {
        cancelRecording();
      }

      recordingToken += 1;
      var myRecToken = recordingToken;

      if (
        !global ||
        !global.navigator ||
        !global.navigator.mediaDevices ||
        typeof global.navigator.mediaDevices.getUserMedia !== "function" ||
        typeof MediaRecorder === "undefined"
      ) {
        var unsup = new Error("Microphone recording is not supported in this browser.");
        unsup.name = "NotSupportedError";
        throw unsup;
      }

      var rec = {
        token: myRecToken,
        status: "requesting",
        cancelled: false,
        stream: null,
        recorder: null,
        chunks: [],
        actualMime: "",
        startMs: 0,
        stopReason: "manual",
        stopPromise: null,
        micSource: null,
        analyser: null,
        silentGain: null,
        vadTimer: null,
        vad: createVadTracker()
      };
      activeRec = rec;

      if (opts.playBeepFirst) {
        await playBeep(opts.beepFreq, opts.beepDurationMs, { decayBufferMs: opts.beepDecayMs });
        if (myRecToken !== recordingToken || rec.cancelled) {
          if (activeRec === rec) activeRec = null;
          return { cancelled: true };
        }
      }

      var stream;
      try {
        var audioConstraints = opts.audioConstraints || {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        };
        stream = await global.navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      } catch (err) {
        if (activeRec === rec) activeRec = null;
        throw err;
      }

      if (myRecToken !== recordingToken || rec.cancelled) {
        stopMediaTracks(stream);
        if (activeRec === rec) activeRec = null;
        return { cancelled: true };
      }

      rec.stream = stream;

      var prefMime = pickRecorderMime();
      var bitsPerSec = Number.isFinite(Number(opts.audioBitsPerSecond)) ? Number(opts.audioBitsPerSecond) : 32000;
      var recorder;
      try {
        var mrOpts = { audioBitsPerSecond: bitsPerSec };
        if (prefMime) mrOpts.mimeType = prefMime;
        recorder = new MediaRecorder(stream, mrOpts);
      } catch (_err) {
        try {
          recorder = prefMime ? new MediaRecorder(stream, { mimeType: prefMime }) : new MediaRecorder(stream);
        } catch (_err2) {
          recorder = new MediaRecorder(stream);
        }
      }

      rec.recorder = recorder;
      rec.actualMime = prefMime || recorder.mimeType || "audio/webm";
      recorder.ondataavailable = function (ev) {
        if (ev && ev.data && ev.data.size > 0) {
          rec.chunks.push(ev.data);
          if (ev.data.type) rec.actualMime = ev.data.type;
        }
      };

      await unlockAudio();
      if (myRecToken !== recordingToken || rec.cancelled) {
        stopMediaTracks(stream);
        if (activeRec === rec) activeRec = null;
        return { cancelled: true };
      }

      var ctx = getAudioContext();
      var floatBuf = null;
      var byteBuf = null;
      if (ctx) {
        try {
          var micSrc = ctx.createMediaStreamSource(stream);
          var analyser = ctx.createAnalyser();
          analyser.fftSize = 1024;
          analyser.smoothingTimeConstant = 0.2;
          var zeroGain = ctx.createGain();
          zeroGain.gain.value = 0;
          micSrc.connect(analyser);
          analyser.connect(zeroGain);
          zeroGain.connect(ctx.destination);
          rec.micSource = micSrc;
          rec.analyser = analyser;
          rec.silentGain = zeroGain;
          if (typeof analyser.getFloatTimeDomainData === "function") {
            floatBuf = new Float32Array(analyser.fftSize);
          } else {
            byteBuf = new Uint8Array(analyser.fftSize);
          }
        } catch (_e) {}
      }

      var maxSec = Number.isFinite(Number(opts.maxDurationSec)) && Number(opts.maxDurationSec) > 0 ? Number(opts.maxDurationSec) : 0;
      var silenceAutoStopMs =
        Number.isFinite(Number(opts.silenceAutoStopMs)) && Number(opts.silenceAutoStopMs) > 0
          ? Number(opts.silenceAutoStopMs)
          : 0;
      var initialSilenceAutoStopMs =
        opts.initialSilenceAutoStopMs !== undefined
          ? Math.max(0, Number(opts.initialSilenceAutoStopMs) || 0)
          : opts.autoStopInitialSilence === false
            ? 0
            : silenceAutoStopMs;
      var silenceWarningMs =
        Number.isFinite(Number(opts.silenceWarningMs)) && Number(opts.silenceWarningMs) > 0
          ? Number(opts.silenceWarningMs)
          : 1500;
      var vadSensitivity = clamp(Number(opts.vadSensitivity != null ? opts.vadSensitivity : 1.0), 0.5, 2.0);
      var calibrationFrames = 5;

      // Guarantee zero playback remained active right at MediaRecorder.start()
      stopAll();

      rec.startMs = Date.now();
      rec.status = "recording";
      var timesliceMs =
        Number.isFinite(Number(opts.timesliceMs)) && Number(opts.timesliceMs) >= 250 ? Number(opts.timesliceMs) : 1000;
      recorder.start(timesliceMs);
      emitAudioEvent("mic_start", { detail: rec.actualMime });

      var triggerAutoStop = function (reason) {
        if (myRecToken !== recordingToken || rec.status !== "recording") return;
        finalizeRecordingInternal(rec, reason).then(function (result) {
          if (result && typeof opts.onAutoStop === "function") {
            try { opts.onAutoStop(result, reason); } catch (_e) {}
          }
        });
      };

      rec.vadTimer = setInterval(function () {
        if (myRecToken !== recordingToken || rec.status !== "recording") return;

        var vad = rec.vad;
        var elapsedMs = Date.now() - rec.startMs;
        var elapsedSec = elapsedMs / 1000;
        var rms = 0;

        if (rec.analyser) {
          if (floatBuf) {
            rec.analyser.getFloatTimeDomainData(floatBuf);
            var sumF = 0;
            for (var i = 0; i < floatBuf.length; i += 1) {
              var s = floatBuf[i];
              sumF += s * s;
            }
            rms = Math.sqrt(sumF / floatBuf.length);
          } else if (byteBuf) {
            rec.analyser.getByteTimeDomainData(byteBuf);
            var sumB = 0;
            for (var j = 0; j < byteBuf.length; j += 1) {
              var n = (byteBuf[j] - 128) / 128;
              sumB += n * n;
            }
            rms = Math.sqrt(sumB / byteBuf.length);
          }
        }

        vad.totalFrames += 1;
        var frameIdx = vad.totalFrames - 1;

        if (!vad.calibrated) {
          vad.calibrationSamples.push(rms);
          if (vad.calibrationSamples.length >= calibrationFrames) {
            var sortedCal = vad.calibrationSamples.slice().sort(function (a, b) { return a - b; });
            vad.noiseFloor = clamp(percentile(sortedCal, 0.5), 0.002, 0.08);
            vad.threshold = clamp((Math.max(0.014, vad.noiseFloor * 2.6 + 0.006)) / vadSensitivity, 0.01, 0.16);
            vad.calibrated = true;
          }
        } else if (rms < vad.noiseFloor) {
          vad.noiseFloor = vad.noiseFloor * 0.92 + rms * 0.08;
          vad.threshold = clamp((Math.max(0.014, vad.noiseFloor * 2.6 + 0.006)) / vadSensitivity, 0.01, 0.16);
        }

        var isSpeechFrame = rms >= vad.threshold;
        if (isSpeechFrame) {
          vad.consecutiveSpeechFrames += 1;
        } else {
          vad.consecutiveSpeechFrames = 0;
        }

        var speechConfirmed = vad.heardSpeech ? isSpeechFrame : vad.consecutiveSpeechFrames >= 2;

        if (speechConfirmed) {
          if (!vad.heardSpeech) {
            vad.heardSpeech = true;
            vad.firstSpeechFrame = Math.max(0, frameIdx - 1);
            vad.speechFrames += 1;
          }
          if (vad.midSilenceFrames > 0) {
            var pauseSec = vad.midSilenceFrames * 0.05;
            if (pauseSec > vad.longestPauseSec) vad.longestPauseSec = pauseSec;
            if (pauseSec >= 3.0) {
              vad.cutoffGaps += 1;
              if (vad.pauseTimestampsSec.length < 12) vad.pauseTimestampsSec.push(roundTo(elapsedSec - pauseSec, 1));
            } else if (pauseSec >= 1.2) {
              vad.longPauses += 1;
              if (vad.pauseTimestampsSec.length < 12) vad.pauseTimestampsSec.push(roundTo(elapsedSec - pauseSec, 1));
            }
            vad.midSilenceFrames = 0;
          }
          vad.lastSpeechFrame = frameIdx;
          vad.speechFrames += 1;
          vad.speechRmsSum += rms;
          vad.speechRmsSqSum += rms * rms;
          vad.speechRmsCount += 1;
          vad.silenceMs = 0;

          if (vad.warningActive) {
            vad.warningActive = false;
            if (typeof opts.onSilenceCleared === "function") {
              try { opts.onSilenceCleared(); } catch (_e) {}
            }
          }
        } else {
          vad.silenceMs += 50;
          if (vad.heardSpeech) {
            vad.midSilenceFrames += 1;
          }
        }

        var aboveFloor = Math.max(0, rms - vad.noiseFloor * 1.1);
        var level = clamp(Math.sqrt(aboveFloor / 0.18), 0, 1);
        vad.lastLevel = level;

        if (typeof opts.onLevel === "function") {
          try {
            opts.onLevel(level, {
              rms: rms,
              noiseFloor: vad.noiseFloor,
              threshold: vad.threshold,
              isSpeech: speechConfirmed,
              heardSpeech: vad.heardSpeech,
              silenceMs: vad.silenceMs,
              elapsedSec: elapsedSec
            });
          } catch (_e) {}
        }

        if (typeof opts.onTick === "function") {
          try {
            opts.onTick(elapsedSec, maxSec, maxSec > 0 ? clamp(elapsedSec / maxSec, 0, 1) : 0);
          } catch (_e) {}
        }

        if (maxSec > 0 && elapsedSec >= maxSec) {
          triggerAutoStop("max_duration");
          return;
        }

        var activeLimitMs = vad.heardSpeech ? silenceAutoStopMs : initialSilenceAutoStopMs;
        if (activeLimitMs > 0) {
          var phase = vad.heardSpeech ? "trailing" : "initial";
          if (vad.silenceMs >= activeLimitMs) {
            triggerAutoStop(vad.heardSpeech ? "silence_cutoff" : "initial_silence");
            return;
          }
          if (vad.silenceMs >= silenceWarningMs) {
            vad.warningActive = true;
            if (typeof opts.onSilenceWarning === "function") {
              try {
                opts.onSilenceWarning(vad.silenceMs, Math.max(0, activeLimitMs - vad.silenceMs), phase);
              } catch (_e) {}
            }
          }
        }
      }, 50);

      if (typeof opts.onStart === "function") {
        try { opts.onStart({ mimeType: rec.actualMime, maxDurationSec: maxSec }); } catch (_e) {}
      }

      return {
        started: true,
        mimeType: rec.actualMime,
        token: myRecToken
      };
    }

    function stopRecording(reason) {
      if (activeStopPromise) return activeStopPromise;
      if (!activeRec) return Promise.resolve(null);
      if (activeRec.status === "requesting") {
        cancelRecording();
        return Promise.resolve(null);
      }
      return finalizeRecordingInternal(activeRec, reason || "manual");
    }

    function cancelRecording() {
      recordingToken += 1;
      var rec = activeRec;
      activeRec = null;
      if (!rec) return;
      rec.cancelled = true;
      rec.status = "cancelled";
      cleanupVadNodes(rec);
      if (rec.recorder && rec.recorder.state !== "inactive") {
        try { rec.recorder.onstop = null; } catch (_e) {}
        try { rec.recorder.onerror = null; } catch (_e) {}
        try { rec.recorder.stop(); } catch (_e) {}
      }
      stopMediaTracks(rec.stream);
      emitAudioEvent("mic_cancel");
    }

    applyConfig(initialConfig);

    return {
      VERSION: ENGINE_VERSION,

      // Config & AudioContext
      configure: applyConfig,
      getAudioContext: getAudioContext,
      unlockAudio: unlockAudio,
      playBeep: playBeep,

      // Manifest, Preload & 8-Slot LRU Cache
      loadManifest: loadManifest,
      getManifest: getManifest,
      hasStaticClip: hasStaticClip,
      resolveClipUrl: resolveClipUrl,
      preload: preload,
      prefetchNext: prefetchNext,
      loadTimings: loadTimings,
      buildFallbackTimings: buildFallbackTimings,
      getCachedBuffer: getCachedBuffer,
      clearCache: clearCache,
      getCacheStats: getCacheStats,

      // Passage Playback & Observable State
      play: playPassage,
      playPassage: playPassage,
      pause: pause,
      resume: resume,
      togglePause: togglePause,
      seek: seek,
      seekRatio: seekRatio,
      stop: stop,
      stopAll: stopAll,
      setRate: setRate,
      setVolume: setVolume,
      setLoop: setLoop,
      getState: getState,
      subscribe: subscribe,

      // Single-Play Lock (Listening Full Mock)
      isLocked: isLocked,
      lockTrack: lockTrack,
      unlockSinglePlay: unlockSinglePlay,
      clearSinglePlayLocks: clearSinglePlayLocks,

      // Instant Word-Level Slicing & Alignment
      playWord: playWord,
      playWordSlice: playWordSlice,
      playUserWordSlice: playUserWordSlice,
      stopWordSlice: stopWordSlice,
      estimateUserWordTimestamps: estimateUserWordTimestamps,

      // Mic-vs-Playback Collision Protection & Hardened VAD Recorder
      prepareForMicrophone: prepareForMicrophone,
      pickRecorderMime: pickRecorderMime,
      startRecording: startRecording,
      stopRecording: stopRecording,
      cancelRecording: cancelRecording,
      isRecording: isRecording,
      getRecordingState: getRecordingState,
      whenRecordingSettled: whenRecordingSettled,
      getUserRecording: getUserRecording,
      revokeAudioUrl: revokeAudioUrl,
      clearUserSessionData: clearUserSessionData,

      // Telemetry & Diagnostics
      getAudioEvents: getAudioEvents,

      // Factory for isolated instances/tests
      createEngine: createEngine
    };
  }

  var singleton = createEngine();

  if (global) {
    global.OetAudioEngine = singleton;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = singleton;
  }
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : this);
