/* Syfour Prep — OET AI: passive, privacy-preserving client telemetry & clinical bug-hunter.
 *
 * Self-contained classic browser script loaded BEFORE app.js (zero bundler, passes `node --check`).
 * Never renders UI, never writes to console, never throws, and never alters the behavior or return
 * values of wrapped browser APIs.
 *
 * Exposes `window.__syfourOetTel`:
 * - Flight-recorder ring buffers: `timeline` (60), `recentApiCalls` (25), `recentErrors` (20), `audioEvents` (12)
 * - Automated Bug-Hunter Detectors: fetch, getUserMedia + MediaRecorder collision, horizontal_overflow,
 *   text_leak_anomaly, collapsed_svg, stuck_busy (>15s), rage_click (>=3/1s), dead_click, js_error,
 *   unhandled_rejection, console_error
 * - Clinical Privacy Guard: NEVER captures keystrokes or draft text from `#wr-editor`, `#sp-scratchpad`,
 *   `#sp-reply-input`, `#pron-input`, `input[type="password"]`, or any editable input/textarea/select.
 * - `buildFlightRecorder()`, `flush()` -> `${apiBase}/api/v1/telemetry`,
 *   `reportBug(...)` -> `${apiBase}/api/v1/bug-report` (with graceful sendBeacon fallback).
 */
(function () {
  "use strict";
  try {
    if (window.__syfourOetTel && window.__syfourOetTel.__initialized) return;
  } catch (_e) {
    return;
  }

  var VERSION = "oet-v2";
  var BUG_SENT_COPY = "Thanks! Your report was sent.";
  var FLUSH_MS = 10000;
  var MAX_BATCH = 50;
  var MAX_BYTES = 60000;
  var MAX_QUEUE = 300;
  var MAX_SAME_ERROR = 20;

  var MAX_TIMELINE_RING = 60;
  var MAX_API_RING = 25;
  var MAX_ERROR_RING = 20;
  var MAX_AUDIO_RING = 12;

  var W = window;
  var D = document;
  var queue = [];
  var errorCounts = {};
  var pendingErrors = {};
  var origFetch = null;
  var startedAt = Date.now();
  var counters = {
    clicks: 0,
    errors: 0,
    apiCalls: 0,
    apiFailures: 0,
    views: 0,
    rage: 0,
    dead: 0,
    suppressed: 0
  };
  var viewsVisited = {};
  var currentView = null;
  var viewSince = Date.now();
  var currentStudio = null;
  var currentHash = "";
  var examSig = null;
  var lastExamLocked = false;
  var lastLockedAudioCount = 0;
  var lastToastText = null;
  var activeMs = 0;
  var lastInteraction = Date.now();
  var sessionEnded = false;

  var recentCrumbs = [];
  var timelineRing = [];
  var apiRing = [];
  var errorRing = [];
  var audioRing = [];
  var lastActiveClipId = null;

  var SENSITIVE_SELECTOR =
    "#wr-editor, #sp-scratchpad, #sp-reply-input, #pron-input, #tr-input, #purp-input, " +
    "#cycle-response-input, #check-answer-input, #mistake-repair-input, [data-clinical-draft], " +
    "#auth-password, #auth-contact, input[type='password'], [data-sensitive='true'], " +
    "input, textarea, select, [contenteditable='true'], [contenteditable='']";
  var PROTECTED_IDS = {
    "wr-editor": 1,
    "sp-scratchpad": 1,
    "sp-reply-input": 1,
    "pron-input": 1,
    "tr-input": 1,
    "purp-input": 1,
    "cycle-response-input": 1,
    "check-answer-input": 1,
    "mistake-repair-input": 1,
    "auth-password": 1,
    "auth-contact": 1
  };
  var SENSITIVE_KEY_RE = /^(?:password|secret|token|authorization|authToken|accessToken|refreshToken|draft|letter|transcript|scratchpad|keystrokes|rawText|userInput|responseText|studentText|value)$/i;

  function nowIso() {
    try {
      return new Date().toISOString();
    } catch (_e) {
      return null;
    }
  }

  function trunc(s, n) {
    try {
      if (s === null || s === undefined) return null;
      s = String(s);
      return s.length > n ? s.slice(0, n) : s;
    } catch (_e) {
      return null;
    }
  }

  function randomId() {
    try {
      var a = new Uint8Array(10);
      W.crypto.getRandomValues(a);
      var out = "";
      for (var i = 0; i < a.length; i++) out += ("0" + a[i].toString(16)).slice(-2);
      return out;
    } catch (_e) {
      return Math.random().toString(36).slice(2) + Date.now().toString(36);
    }
  }

  var sessionId = (function () {
    try {
      var k = "syfour_oet_tel_sid";
      var v = W.sessionStorage.getItem(k);
      if (v && /^[a-z0-9_-]{8,48}$/i.test(v)) return v;
      v = randomId();
      W.sessionStorage.setItem(k, v);
      return v;
    } catch (_e) {
      return randomId();
    }
  })();

  function cleanFlowSlug(raw) {
    try {
      if (typeof raw !== "string") return null;
      var s = raw.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
      return s ? trunc(s, 48) : null;
    } catch (_e) {
      return null;
    }
  }

  function readFlowFromLocation() {
    try {
      if (W.location && W.location.search) {
        var sp = new URLSearchParams(W.location.search);
        var fromSearch = cleanFlowSlug(sp.get("flow"));
        if (fromSearch) return fromSearch;
      }
      var hash = (W.location && W.location.hash) || "";
      var qIdx = hash.indexOf("?");
      if (qIdx !== -1) {
        var hp = new URLSearchParams(hash.slice(qIdx + 1));
        var fromHash = cleanFlowSlug(hp.get("flow"));
        if (fromHash) return fromHash;
      }
    } catch (_e) {}
    return null;
  }

  var entryFlow = (function () {
    var flowKey = "syfour_oet_entry_flow";
    var fromUrl = readFlowFromLocation();
    if (fromUrl) {
      try {
        W.sessionStorage.setItem(flowKey, fromUrl);
      } catch (_e) {}
      return fromUrl;
    }
    try {
      var saved = cleanFlowSlug(W.sessionStorage.getItem(flowKey));
      if (saved) return saved;
    } catch (_e) {}
    return null;
  })();

  function flowTrackOf(flow) {
    if (!flow) return "direct";
    return flow === "bundle" ? "bundle" : "feature";
  }

  function refreshEntryFlow() {
    var fromUrl = readFlowFromLocation();
    if (fromUrl && fromUrl !== entryFlow) {
      entryFlow = fromUrl;
      try {
        W.sessionStorage.setItem("syfour_oet_entry_flow", fromUrl);
      } catch (_e) {}
    }
    return entryFlow;
  }

  function learnerId() {
    try {
      var keys = ["syfour_oet_learner_id", "syfour_oet_student_id", "syfour_oet_guest_id"];
      for (var i = 0; i < keys.length; i++) {
        var v = W.localStorage.getItem(keys[i]);
        if (v && /^[a-z0-9_-]{2,48}$/i.test(v)) return v;
      }
    } catch (_e) {}
    return null;
  }

  function apiBase() {
    try {
      var c = W.SYFOUR_OET_CONFIG;
      return ((c && c.apiBase) || "").replace(/\/+$/, "");
    } catch (_e) {
      return "";
    }
  }

  function appVersion() {
    try {
      var c = W.SYFOUR_OET_CONFIG;
      if (c && c.appVersion) return trunc(c.appVersion, 40);
      var m = D.querySelector('meta[name="app-version"]');
      if (m && m.content) return trunc(m.content, 40);
    } catch (_e) {}
    return VERSION;
  }

  function isTelemetryUrl(u) {
    return (
      typeof u === "string" &&
      (u.indexOf("/api/v1/telemetry") !== -1 ||
        u.indexOf("/api/telemetry") !== -1 ||
        u.indexOf("/api/v1/bug-report") !== -1 ||
        u.indexOf("/api/bug-report") !== -1)
    );
  }

  function pushRing(arr, item, limit) {
    arr.push(item);
    if (arr.length > limit) arr.splice(0, arr.length - limit);
  }

  function sanitizeObject(value, depth, preserveTopScreenshot) {
    try {
      if (value === null || value === undefined) return null;
      if (typeof value === "string") return value;
      if (typeof value === "number") return Number.isFinite(value) ? value : null;
      if (typeof value === "boolean") return value;
      if (depth >= 6) return null;
      if (Array.isArray(value)) {
        var outArr = [];
        for (var i = 0; i < value.length && i < 65; i++) {
          outArr.push(sanitizeObject(value[i], depth + 1, false));
        }
        return outArr;
      }
      if (typeof value === "object") {
        var outObj = {};
        var keys = Object.keys(value);
        for (var j = 0; j < keys.length && j < 50; j++) {
          var k = keys[j];
          if (preserveTopScreenshot && depth === 0 && k === "screenshotBase64") {
            outObj[k] = value[k];
            continue;
          }
          if (SENSITIVE_KEY_RE.test(k)) continue;
          if (k === "id" && typeof value[k] === "string" && PROTECTED_IDS[value[k]]) {
            outObj[k] = value[k];
            outObj.redacted = true;
            continue;
          }
          if (
            (k === "text" || k === "value") &&
            ((typeof value.id === "string" && PROTECTED_IDS[value.id]) ||
              value.tag === "textarea" ||
              value.tag === "input" ||
              value.tag === "select" ||
              value.redacted === true)
          ) {
            continue;
          }
          outObj[k] = sanitizeObject(value[k], depth + 1, false);
        }
        return outObj;
      }
      return null;
    } catch (_e) {
      return null;
    }
  }

  function isProtectedElement(el) {
    try {
      if (!el || !el.tagName) return false;
      var tag = el.tagName.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || tag === "option") return true;
      if (el.isContentEditable) return true;
      if (el.id && PROTECTED_IDS[el.id]) return true;
      if (el.closest && el.closest(SENSITIVE_SELECTOR)) return true;
    } catch (_e) {}
    return false;
  }

  function safeElementText(el) {
    try {
      if (!el || isProtectedElement(el)) return null;
      if (el.querySelector && el.querySelector(SENSITIVE_SELECTOR)) return null;
      var txt = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
      return txt ? trunc(txt, 40) : null;
    } catch (_e) {
      return null;
    }
  }

  function elDesc(el) {
    var d = {};
    try {
      if (!el || !el.tagName) return d;
      var tag = el.tagName.toLowerCase();
      d.tag = tag;
      if (el.id) d.id = trunc(el.id, 60);
      var role = el.getAttribute && el.getAttribute("role");
      if (role) d.role = trunc(role, 30);
      var cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 4).join(" ") : "";
      if (cls) d.cls = trunc(cls, 80);
      if (el.attributes) {
        var data = {};
        var n = 0;
        for (var i = 0; i < el.attributes.length && n < 8; i++) {
          var a = el.attributes[i];
          if (a.name.indexOf("data-") === 0 && !/draft|letter|transcript|secret|token|password/i.test(a.name)) {
            data[trunc(a.name.slice(5), 30)] = trunc(a.value, 40);
            n++;
          }
        }
        if (n) d.data = data;
      }
      var aria = el.getAttribute && el.getAttribute("aria-label");
      if (aria && !isProtectedElement(el)) d.aria = trunc(aria, 40);

      if (isProtectedElement(el)) {
        if (tag === "input") d.type = trunc(el.type, 20);
        if ((el.id && PROTECTED_IDS[el.id]) || (tag === "input" && el.type === "password")) {
          d.redacted = true;
        }
      } else {
        var txt = safeElementText(el);
        if (txt) d.text = txt;
      }
    } catch (_e) {}
    return d;
  }

  function summarizeEvent(kind, payload) {
    if (!payload) return "";
    if (kind === "view_change") return (payload.from || "init") + " -> " + (payload.to || "?") + (payload.hash ? " (" + payload.hash + ")" : "");
    if (kind === "studio_change") return (payload.from || "hub") + " -> " + (payload.to || "?");
    if (kind === "exam_step") return (payload.title || "exam") + " · " + (payload.phase || "?") + (payload.locked ? " [LOCKED]" : "");
    if (kind === "click" || kind === "rage_click" || kind === "dead_click") {
      var tg = payload.target || {};
      return [tg.tag, tg.id ? "#" + tg.id : "", tg.text || tg.aria || ""].filter(Boolean).join(" ").slice(0, 80);
    }
    if (kind === "ui_toast") return (payload.tone || "info") + ": " + (payload.message || "");
    if (kind === "mic_permission") return "mic: " + (payload.outcome || "?");
    if (kind === "audio_stalled" || kind === "audio_mic_collision") return (payload.reason || kind) + " " + (payload.clipId || payload.src || "");
    if (kind === "audio_event") return (payload.event || "audio") + " " + (payload.clipId || "") + " (" + (payload.state || "") + ")";
    if (payload.path) return (payload.method || "GET") + " " + payload.path + " (" + (payload.status || "?") + ")";
    return trunc(payload.message || payload.reason || payload.type || "", 80) || "";
  }

  var TIMELINE_KINDS = {
    view_change: 1,
    studio_change: 1,
    exam_step: 1,
    click: 1,
    rage_click: 1,
    dead_click: 1,
    ui_toast: 1,
    auth_event: 1,
    visibility: 1,
    network: 1,
    mic_permission: 1,
    recorder_created: 1,
    recorder_stopped: 1,
    audio_playback_summary: 1,
    audio_stalled: 1,
    audio_mic_collision: 1,
    studio_check_outcome: 1,
    exam_item_outcome: 1
  };

  function recordAudioRing(clipId, event, ms, state, extra) {
    try {
      var ts = nowIso();
      if (clipId && clipId !== "mic") lastActiveClipId = trunc(clipId, 80);
      var entry = {
        clipId: trunc(clipId || lastActiveClipId || null, 80),
        event: trunc(event || "unknown", 40),
        ms: typeof ms === "number" && Number.isFinite(ms) ? Math.round(ms) : null,
        state: trunc(state || "unknown", 30),
        at: ts
      };
      if (extra && typeof extra === "object") {
        if (extra.reason) entry.reason = trunc(extra.reason, 40);
        if (extra.mime) entry.mime = trunc(extra.mime, 40);
      }
      pushRing(audioRing, entry, MAX_AUDIO_RING);
    } catch (_e) {}
  }

  function addCrumb(kind, payload) {
    try {
      var sum = kind;
      if (payload) {
        if (payload.to) sum += ":" + payload.to;
        else if (payload.phase) sum += ":" + payload.phase;
        else if (payload.target && (payload.target.id || payload.target.text)) sum += ":" + (payload.target.id || payload.target.text);
        else if (payload.path) sum += ":" + payload.path + "(" + (payload.status || "") + ")";
        else if (payload.tone) sum += ":" + payload.tone + ":" + trunc(payload.message, 40);
      }
      recentCrumbs.push(trunc(sum, 72));
      if (recentCrumbs.length > 20) recentCrumbs.shift();
    } catch (_e) {}
  }

  function push(kind, payload) {
    try {
      var tsMs = Date.now();
      var ts = nowIso();
      var safePayload = sanitizeObject(payload || {}, 0, false) || {};
      var ev = { k: kind, t: ts, v: currentView, p: safePayload };
      queue.push(ev);
      if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
      if (kind !== "web_vitals" && kind !== "visibility") addCrumb(kind, safePayload);
      if (TIMELINE_KINDS[kind]) {
        pushRing(
          timelineRing,
          {
            at: ts,
            t: ts,
            atMs: tsMs,
            kind: kind,
            k: kind,
            view: currentView,
            v: currentView,
            studio: currentStudio,
            s: currentStudio,
            summary: trunc(summarizeEvent(kind, safePayload), 140)
          },
          MAX_TIMELINE_RING
        );
      }
      if (kind === "audio_event") {
        recordAudioRing(safePayload.clipId, safePayload.event, safePayload.ms, safePayload.state, safePayload);
      }
      return ev;
    } catch (_e) {
      return null;
    }
  }

  function pushError(kind, payload, key) {
    try {
      counters.errors++;
      var pl = sanitizeObject(payload || {}, 0, false) || {};
      var ts = nowIso();
      var src = trunc(pl.source || pl.src || pl.path || (currentView ? currentView + (currentStudio ? ":" + currentStudio : "") : null), 120);
      pushRing(
        errorRing,
        {
          kind: trunc(kind, 40),
          k: trunc(kind, 40),
          message: trunc(pl.message || pl.error || pl.reason || kind, 300),
          source: src,
          view: currentView,
          v: currentView,
          studio: currentStudio,
          line: pl.line || null,
          col: pl.col || null,
          at: ts,
          t: ts
        },
        MAX_ERROR_RING
      );
      key = trunc(kind + "|" + (key || ""), 300);
      var seen = errorCounts[key] || 0;
      errorCounts[key] = seen + 1;
      var pending = pendingErrors[key];
      if (pending && queue.indexOf(pending) !== -1) {
        pending.p.count = (pending.p.count || 1) + 1;
        return;
      }
      if (seen >= MAX_SAME_ERROR) {
        counters.suppressed++;
        return;
      }
      pl.count = 1;
      pl.seenBefore = seen;
      pl.crumbs = recentCrumbs.slice(-8);
      pendingErrors[key] = push(kind, pl);
    } catch (_e) {}
  }

  // ---------- Transport ----------

  function send(body) {
    var url = apiBase() + "/api/v1/telemetry";
    try {
      if (navigator.sendBeacon) {
        var blob = new Blob([body], { type: "text/plain;charset=UTF-8" });
        if (navigator.sendBeacon(url, blob)) return;
      }
    } catch (_e) {}
    try {
      var f = origFetch || W.fetch;
      if (typeof f === "function") {
        var p = f.call(W, url, {
          method: "POST",
          body: body,
          keepalive: true,
          credentials: "omit",
          headers: { "Content-Type": "text/plain;charset=UTF-8" }
        });
        if (p && p.catch) p.catch(function () {});
      }
    } catch (_e) {}
  }

  function flush() {
    try {
      var rounds = 0;
      while (queue.length && rounds < 6) {
        rounds++;
        var n = Math.min(MAX_BATCH, queue.length);
        var body = null;
        while (n > 0) {
          var lidVal = learnerId();
          body = JSON.stringify({
            v: 2,
            sid: sessionId,
            lid: lidVal,
            studentId: lidVal,
            app: appVersion(),
            flow: refreshEntryFlow(),
            sentAt: nowIso(),
            events: queue.slice(0, n)
          });
          if (body.length <= MAX_BYTES) break;
          if (n === 1) {
            queue.shift();
            body = null;
            break;
          }
          n = Math.max(1, Math.floor(n / 2));
        }
        if (!body) continue;
        queue.splice(0, n);
        send(body);
      }
    } catch (_e) {}
  }

  // ---------- Path & Audio State Helpers ----------

  function cleanApiPath(u) {
    try {
      var url = new URL(String(u), W.location.href);
      var p = url.pathname
        .replace(/^\/functions\/v1\/[a-z0-9_-]+/i, "")
        .replace(/^\/api\/v1\/exams\/(?!catalog$|start$|sessions$)[^/]+/, "/api/v1/exams/:id")
        .replace(/^\/api\/v1\/recordings\/[^/]+/, "/api/v1/recordings/:id")
        .replace(/^\/api\/v1\/learn\/mistakes\/[^/]+/, "/api/v1/learn/mistakes/:id")
        .replace(/^\/api\/v1\/admin\/students\/[^/]+/, "/api/v1/admin/students/:id")
        .replace(/^\/storage\/v1\/object\/(?:public|sign)\/[a-z0-9_-]+\/.*/i, "/storage/:file");
      var host = url.host === W.location.host ? "self" : /supabase\.co$/.test(url.hostname) ? "supabase" : trunc(url.hostname, 60);
      return { path: trunc(p || "/", 120), host: host };
    } catch (_e) {
      return { path: "?", host: "?" };
    }
  }

  function mediaSrc(el) {
    try {
      var s = el.currentSrc || el.src || "";
      if (!s) return null;
      if (s.indexOf("blob:") === 0) return "blob";
      if (s.indexOf("data:") === 0) return "data";
      var u = new URL(s, W.location.href);
      return trunc(u.pathname.split("/").slice(-1)[0], 80);
    } catch (_e) {
      return null;
    }
  }

  var activeMediaEls = [];
  function trackMediaPlaying(el, playing) {
    try {
      var idx = activeMediaEls.indexOf(el);
      if (playing && idx === -1) activeMediaEls.push(el);
      if (!playing && idx !== -1) activeMediaEls.splice(idx, 1);
    } catch (_e) {}
  }

  function isOetAudioEnginePlaying() {
    try {
      var eng = W.OetAudioEngine || W.SyfourAudioEngine;
      if (!eng) return false;
      if (typeof eng.isPlaying === "function" && eng.isPlaying()) return true;
      if (typeof eng.getState === "function") {
        var st = eng.getState();
        if (st && (st.status === "playing" || st.playing === true || st.isPlaying === true || st.slicePlaying === true)) return true;
      }
      if (eng.state && (eng.state.status === "playing" || eng.state.playing === true)) return true;
    } catch (_e) {}
    return false;
  }

  function readAudioEngineStateSafe() {
    try {
      var eng = W.OetAudioEngine || W.SyfourAudioEngine;
      var st = null;
      if (eng && typeof eng.getState === "function") st = eng.getState();
      else if (eng && eng.state && typeof eng.state === "object") st = eng.state;
      if (st && typeof st === "object") {
        return {
          status: trunc(st.status || (st.playing || st.isPlaying ? "playing" : "idle"), 30),
          clipId: trunc(st.clipId || st.trackId || lastActiveClipId || null, 80),
          accent: trunc(st.accent || null, 20),
          offsetSec:
            typeof st.offsetSec === "number"
              ? Math.round(st.offsetSec * 100) / 100
              : typeof st.currentTime === "number"
                ? Math.round(st.currentTime * 100) / 100
                : 0,
          durationSec:
            typeof st.durationSec === "number"
              ? Math.round(st.durationSec * 100) / 100
              : typeof st.duration === "number"
                ? Math.round(st.duration * 100) / 100
                : 0,
          rate: typeof st.rate === "number" ? st.rate : 1,
          loop: Boolean(st.loop),
          locked: Boolean(st.locked || st.singlePlayLocked),
          error: st.error ? trunc(String(st.error), 160) : null
        };
      }
    } catch (_e) {}

    var playingMedia = 0;
    try {
      var domMedia = D.querySelectorAll ? D.querySelectorAll("audio, video") : [];
      for (var i = 0; i < domMedia.length; i++) {
        if (domMedia[i] && !domMedia[i].paused && !domMedia[i].ended) playingMedia++;
      }
      for (var j = 0; j < activeMediaEls.length; j++) {
        if (activeMediaEls[j] && !activeMediaEls[j].paused && !activeMediaEls[j].ended) playingMedia++;
      }
    } catch (_e) {}
    var ttsSpeaking = false;
    try {
      ttsSpeaking = !!(W.speechSynthesis && W.speechSynthesis.speaking);
    } catch (_e) {}
    return {
      status: playingMedia > 0 || ttsSpeaking ? "playing" : "idle",
      clipId: lastActiveClipId,
      offsetSec: 0,
      durationSec: 0,
      rate: 1,
      ttsSpeaking: ttsSpeaking
    };
  }

  var lastCollisionAt = 0;
  function checkAudioMicCollision(trigger) {
    try {
      var playingSrcs = [];
      var i;
      for (i = 0; i < activeMediaEls.length; i++) {
        var m = activeMediaEls[i];
        if (m && !m.paused && !m.ended) playingSrcs.push(mediaSrc(m) || "audio");
      }
      try {
        var domMedia = D.querySelectorAll ? D.querySelectorAll("audio, video") : [];
        for (i = 0; i < domMedia.length; i++) {
          var dm = domMedia[i];
          if (dm && !dm.paused && !dm.ended) {
            var s = mediaSrc(dm) || "audio";
            if (playingSrcs.indexOf(s) === -1) playingSrcs.push(s);
          }
        }
      } catch (_e) {}

      var enginePlaying = isOetAudioEnginePlaying();
      var engineState = enginePlaying ? readAudioEngineStateSafe() : null;
      var ttsSpeaking = false;
      try {
        ttsSpeaking = !!(W.speechSynthesis && W.speechSynthesis.speaking);
      } catch (_e) {}

      if (playingSrcs.length > 0 || enginePlaying || ttsSpeaking) {
        var nowMs = Date.now();
        if (nowMs - lastCollisionAt < 800) return;
        lastCollisionAt = nowMs;
        var clipLabel = (engineState && engineState.clipId) || playingSrcs[0] || (ttsSpeaking ? "speechSynthesis" : "audio");
        recordAudioRing(clipLabel, "audio_mic_collision", 0, "collision", { reason: trigger });
        pushError(
          "audio_mic_collision",
          {
            trigger: trigger,
            activeMedia: playingSrcs.slice(0, 4),
            oetAudioEnginePlaying: enginePlaying,
            clipId: clipLabel,
            ttsSpeaking: ttsSpeaking,
            studio: currentStudio,
            exam: examSnapshot(),
            message: "Microphone started while clinical audio was active (" + clipLabel + ")"
          },
          clipLabel + "|" + currentView
        );
      }
    } catch (_e) {}
  }

  // ---------- View, Studio & Exam Snapshot ----------

  function examSnapshot() {
    try {
      var runner = D.getElementById("exam-runner");
      var ov = D.getElementById("examOverlay");
      var root =
        runner && !runner.classList.contains("hidden")
          ? runner
          : ov && !ov.classList.contains("hidden")
            ? ov
            : null;
      if (!root) return null;
      var titleEl = root.querySelector(".exam-bar-title, #examTopbar strong");
      var subEl = root.querySelector(".exam-bar-sub, .exam-part-pill");
      var clockEl = root.querySelector(".exam-clock");
      var lockEl = root.querySelector(".lock-banner, [data-exam-locked='true']");
      var lockedAudio = root.querySelectorAll("[data-state='locked'], .audio-play-orb[disabled]").length;
      var subText = subEl && subEl.textContent ? subEl.textContent.replace(/\s+/g, " ").trim() : "";
      var phasePart = subText ? subText.split("·")[0].trim() : null;
      return {
        title: trunc(titleEl && titleEl.textContent ? titleEl.textContent.replace(/\s+/g, " ").trim() : null, 80),
        phase: trunc(phasePart, 60),
        clock: trunc(clockEl && clockEl.textContent ? clockEl.textContent.trim() : null, 16),
        locked: !!lockEl,
        lockedAudioCount: lockedAudio || 0
      };
    } catch (_e) {
      return null;
    }
  }

  function computeView() {
    try {
      var runner = D.getElementById("exam-runner");
      var examsSpace = D.getElementById("space-exams");
      if (runner && !runner.classList.contains("hidden") && (!examsSpace || examsSpace.classList.contains("active"))) {
        return "exam";
      }
      var ov = D.getElementById("examOverlay");
      if (ov && !ov.classList.contains("hidden")) return "exam";

      var spacePanels = D.querySelectorAll(".space-panel");
      for (var i = 0; i < spacePanels.length; i++) {
        if (spacePanels[i].classList.contains("active")) {
          return trunc((spacePanels[i].id || "").replace(/^space-/, "") || "unknown", 40);
        }
      }

      var secs = D.querySelectorAll(".view-section");
      for (var j = 0; j < secs.length; j++) {
        if (!secs[j].classList.contains("hidden")) {
          return trunc((secs[j].id || "").replace(/^view-/, "") || "unknown", 40);
        }
      }
    } catch (_e) {}
    return currentView;
  }

  function detectStudioSession() {
    try {
      var tab = D.querySelector(
        ".studio-tab.active, [data-studio].active, [data-learn-session].active, [data-active-session], [data-learn-workspace][data-session-id]"
      );
      if (tab) {
        var attr =
          tab.getAttribute("data-trainer") ||
          tab.getAttribute("data-studio") ||
          tab.getAttribute("data-learn-session") ||
          tab.getAttribute("data-active-session") ||
          tab.getAttribute("data-session-id") ||
          (tab.textContent || "").trim();
        if (attr) return trunc(attr, 40);
      }
      var h = (W.location && W.location.hash) || "";
      var m = /^#\/?(?:learn|studio)\/([a-z0-9_-]+)/i.exec(h.split("?")[0]);
      if (m && m[1]) return trunc(m[1].toLowerCase(), 40);
    } catch (_e) {}
    return null;
  }

  var INTERACTIVE =
    "button,a[href],input,select,textarea,label,summary,option,[role=button],[role=tab],[role=link],[role=menuitem]," +
    "[role=checkbox],[role=radio],[role=switch],[role=option],[data-space],[data-trainer],[data-studio],[data-view]," +
    "[data-nav],[data-learn-session],[data-session-id],[data-go-view],[data-flow],[data-mode],[data-prof-filter]," +
    "[data-resume-exam],[data-min-preset],[data-repair-id],[data-word-idx],[data-blank-id],[data-inspect-id]," +
    ".highlightable,[onclick],[contenteditable=true]";

  // ---------- Session Start & Device Context ----------

  try {
    var nav = navigator;
    var conn = nav.connection || nav.mozConnection || nav.webkitConnection;
    var mr = W.MediaRecorder;
    var mrTypes = {};
    try {
      if (mr && mr.isTypeSupported) {
        ["audio/webm", "audio/webm;codecs=opus", "audio/mp4", "audio/ogg", "audio/wav"].forEach(function (t) {
          mrTypes[t] = !!mr.isTypeSupported(t);
        });
      }
    } catch (_e) {}
    var navType = null;
    try {
      var ne = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
      navType = ne ? ne.type : null;
    } catch (_e) {}
    var standalone = false;
    try {
      standalone = !!(W.matchMedia && W.matchMedia("(display-mode: standalone)").matches) || nav.standalone === true;
    } catch (_e) {}
    var tz = null;
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch (_e) {}
    var ref = null;
    try {
      if (D.referrer) {
        var ru = new URL(D.referrer);
        ref = ru.host === W.location.host ? "self" : trunc(ru.host, 80);
      }
    } catch (_e) {}
    var startFlow = refreshEntryFlow();
    currentHash = trunc((W.location && W.location.hash) || "", 120) || "";
    push("session_start", {
      ua: trunc(nav.userAgent, 300),
      vw: W.innerWidth,
      vh: W.innerHeight,
      sw: W.screen ? W.screen.width : null,
      sh: W.screen ? W.screen.height : null,
      dpr: W.devicePixelRatio || 1,
      touch: "ontouchstart" in W || (nav.maxTouchPoints || 0) > 0,
      maxTouchPoints: nav.maxTouchPoints || 0,
      conn: conn
        ? { type: trunc(conn.effectiveType, 10), downlink: conn.downlink, rtt: conn.rtt, saveData: !!conn.saveData }
        : null,
      lang: trunc(nav.language, 20),
      langs: nav.languages ? Array.prototype.slice.call(nav.languages, 0, 4) : null,
      tz: trunc(tz, 60),
      referrer: ref,
      path: trunc(W.location.pathname, 120),
      hasQuery: !!W.location.search,
      entryFlow: startFlow,
      flowTrack: flowTrackOf(startFlow),
      utm: (function () {
        try {
          var sp = new URLSearchParams(W.location.search);
          var u = {};
          ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].forEach(function (k) {
            if (sp.get(k)) u[k] = trunc(sp.get(k), 40);
          });
          if (startFlow) u.flow = startFlow;
          return u;
        } catch (_e) {
          return null;
        }
      })(),
      navType: navType,
      standalone: standalone,
      deviceMemory: nav.deviceMemory || null,
      cores: nav.hardwareConcurrency || null,
      cookies: !!nav.cookieEnabled,
      returning: !!learnerId(),
      mediaDevices: !!(nav.mediaDevices && nav.mediaDevices.getUserMedia),
      mediaRecorder: !!mr,
      mediaRecorderTypes: mrTypes,
      speechSynthesis: "speechSynthesis" in W,
      audioContext: !!(W.AudioContext || W.webkitAudioContext),
      secure: !!W.isSecureContext,
      beacon: !!nav.sendBeacon
    });
  } catch (_e) {}

  // ---------- fetch Interceptor ----------

  try {
    if (typeof W.fetch === "function") {
      origFetch = W.fetch;
      var wrappedFetch = function (input, init) {
        var p;
        var urlStr = "";
        var shouldTrack = false;
        var t0 = 0;
        var method = "GET";
        var info = { path: "?", host: "?" };
        var bodyLen = null;

        try {
          urlStr = typeof input === "string" ? input : input && input.url ? input.url : String(input);
          shouldTrack = !isTelemetryUrl(urlStr);
          if (shouldTrack) {
            t0 = performance.now();
            method = trunc(
              ((init && init.method) || (input && typeof input === "object" && input.method) || "GET").toUpperCase(),
              10
            );
            info = cleanApiPath(urlStr);
            if (init && typeof init.body === "string") bodyLen = init.body.length;
          }
        } catch (_e) {
          shouldTrack = false;
        }

        p = origFetch.apply(this, arguments);

        if (shouldTrack && p && typeof p.then === "function") {
          try {
            p.then(
              function (res) {
                try {
                  counters.apiCalls++;
                  var ms = Math.round(performance.now() - t0);
                  var ts = nowIso();
                  var ev = {
                    path: info.path,
                    host: info.host,
                    method: method,
                    status: res.status,
                    ok: !!res.ok,
                    ms: ms,
                    latencyMs: ms,
                    reqBytes: bodyLen
                  };
                  var pushApiEntry = function (errorCode, errMsg) {
                    pushRing(
                      apiRing,
                      {
                        method: method,
                        path: info.path,
                        status: res.status,
                        ms: ms,
                        latencyMs: ms,
                        ok: !!res.ok,
                        errorCode: errorCode ? trunc(errorCode, 60) : null,
                        at: ts
                      },
                      MAX_API_RING
                    );
                    if (!res.ok) {
                      ev.errorCode = errorCode ? trunc(errorCode, 60) : "HTTP_" + res.status;
                      if (errMsg) ev.error = trunc(errMsg, 220);
                      if (res.status >= 500 || res.status === 429) {
                        pushRing(
                          errorRing,
                          {
                            kind: "api_error",
                            k: "api_error",
                            message: trunc((errorCode || "HTTP " + res.status) + (errMsg ? ": " + errMsg : ""), 300),
                            source: info.path,
                            view: currentView,
                            v: currentView,
                            at: ts,
                            t: ts
                          },
                          MAX_ERROR_RING
                        );
                      }
                    }
                    push("api_call", ev);
                  };

                  if (!res.ok) {
                    counters.apiFailures++;
                    var lenHeader = res.headers && res.headers.get ? res.headers.get("content-length") : null;
                    var len = lenHeader ? Number(lenHeader) : 0;
                    if (len <= 4096 && typeof res.clone === "function") {
                      res
                        .clone()
                        .text()
                        .then(function (txt) {
                          var code = "HTTP_" + res.status;
                          var msg = "";
                          try {
                            var j = JSON.parse(txt);
                            if (j && typeof j === "object") {
                              code = j.error || j.code || code;
                              msg = j.message || "";
                            }
                          } catch (_e) {
                            msg = trunc(txt, 160) || "";
                          }
                          pushApiEntry(code, msg);
                        })
                        .catch(function () {
                          pushApiEntry("HTTP_" + res.status, null);
                        });
                      return;
                    }
                    pushApiEntry("HTTP_" + res.status, null);
                    return;
                  }
                  pushApiEntry(null, null);
                } catch (_e) {}
              },
              function (err) {
                try {
                  counters.apiCalls++;
                  counters.apiFailures++;
                  var msErr = Math.round(performance.now() - t0);
                  var ts = nowIso();
                  var errCode = trunc((err && err.name) || "network_error", 60);
                  var errStr = trunc((err && (err.name + ": " + err.message)) || String(err), 240);
                  pushRing(
                    apiRing,
                    {
                      method: method,
                      path: info.path,
                      status: 0,
                      ms: msErr,
                      latencyMs: msErr,
                      ok: false,
                      errorCode: errCode,
                      at: ts
                    },
                    MAX_API_RING
                  );
                  pushRing(
                    errorRing,
                    {
                      kind: "api_error",
                      k: "api_error",
                      message: errStr,
                      source: info.path,
                      view: currentView,
                      v: currentView,
                      at: ts,
                      t: ts
                    },
                    MAX_ERROR_RING
                  );
                  push("api_call", {
                    path: info.path,
                    host: info.host,
                    method: method,
                    status: 0,
                    ok: false,
                    ms: msErr,
                    latencyMs: msErr,
                    errorCode: errCode,
                    reqBytes: bodyLen,
                    error: errStr,
                    online: navigator.onLine
                  });
                } catch (_e) {}
              }
            );
          } catch (_e) {}
        }

        return p;
      };
      W.fetch = wrappedFetch;
    }
  } catch (_e) {}

  // ---------- getUserMedia ----------

  try {
    var md = navigator.mediaDevices;
    if (md && typeof md.getUserMedia === "function") {
      var origGum = md.getUserMedia;
      md.getUserMedia = function (constraints) {
        var c = { audio: !!(constraints && constraints.audio), video: !!(constraints && constraints.video) };
        if (c.audio) checkAudioMicCollision("getUserMedia");
        var p = origGum.apply(this, arguments);
        try {
          var t0 = performance.now();
          if (p && typeof p.then === "function") {
            p.then(
              function (stream) {
                try {
                  var ms = Math.round(performance.now() - t0);
                  var tracks = stream && stream.getAudioTracks ? stream.getAudioTracks() : [];
                  var settings = {};
                  try {
                    var s = tracks[0] && tracks[0].getSettings ? tracks[0].getSettings() : {};
                    settings = { sampleRate: s.sampleRate || null, channelCount: s.channelCount || null };
                  } catch (_e) {}
                  recordAudioRing("mic", "mic_granted", ms, "granted", null);
                  push("mic_permission", {
                    outcome: "granted",
                    ms: ms,
                    constraints: c,
                    audioTracks: tracks.length,
                    settings: settings
                  });
                } catch (_e) {}
              },
              function (err) {
                try {
                  var ms = Math.round(performance.now() - t0);
                  var outcome = trunc((err && err.name) || "Error", 40);
                  recordAudioRing("mic", "mic_denied", ms, outcome, null);
                  push("mic_permission", {
                    outcome: outcome,
                    message: trunc(err && err.message, 200),
                    ms: ms,
                    constraints: c
                  });
                } catch (_e) {}
              }
            );
          }
        } catch (_e) {}
        return p;
      };
    } else {
      push("mic_permission", { outcome: "unsupported", secure: !!W.isSecureContext });
    }
  } catch (_e) {}

  // ---------- MediaRecorder + Audio-Mic Collision Detector ----------

  try {
    var MR = W.MediaRecorder;
    if (typeof MR === "function" && typeof Proxy === "function" && typeof Reflect === "object") {
      W.MediaRecorder = new Proxy(MR, {
        construct: function (target, args, newTarget) {
          var rec = Reflect.construct(target, args, newTarget === W.MediaRecorder ? target : newTarget);
          try {
            var opts = args && args[1];
            var t0 = 0;
            var mime = trunc(rec.mimeType || (opts && opts.mimeType), 60);
            recordAudioRing("mic", "recorder_created", 0, "ready", { mime: mime });
            push("recorder_created", {
              requestedMime: trunc(opts && opts.mimeType, 60),
              mime: mime
            });
            rec.addEventListener("start", function () {
              t0 = performance.now();
              recordAudioRing("mic", "recorder_start", 0, "recording", { mime: trunc(rec.mimeType, 60) });
              checkAudioMicCollision("MediaRecorder.start");
            });
            rec.addEventListener("stop", function () {
              try {
                var dur = t0 ? Math.round(performance.now() - t0) : null;
                recordAudioRing("mic", "recorder_stopped", dur, "stopped", { mime: trunc(rec.mimeType, 60) });
                push("recorder_stopped", { ms: dur, mime: trunc(rec.mimeType, 60) });
              } catch (_e) {}
            });
            rec.addEventListener("error", function (e) {
              try {
                var er = e && e.error;
                recordAudioRing("mic", "recorder_error", t0 ? Math.round(performance.now() - t0) : 0, "error", null);
                pushError("recorder_error", { name: trunc(er && er.name, 40), message: trunc(er && er.message, 200) }, er && er.name);
              } catch (_e) {}
            });
          } catch (_e) {}
          return rec;
        }
      });
    }
  } catch (_e) {}

  // ---------- Media Playback + Stall Watchdog ----------

  function onMediaError(el) {
    try {
      trackMediaPlaying(el, false);
      var me = el.error;
      var src = mediaSrc(el);
      recordAudioRing(src || "media", "media_error", 0, "error", null);
      pushError(
        "media_error",
        { tag: el.tagName ? el.tagName.toLowerCase() : "audio", code: me ? me.code : null, message: trunc(me && me.message, 200), src: src },
        (me ? me.code : "?") + "|" + src
      );
    } catch (_e) {}
  }

  try {
    var HME = W.HTMLMediaElement;
    if (HME && HME.prototype && typeof HME.prototype.play === "function") {
      var origPlay = HME.prototype.play;
      HME.prototype.play = function () {
        var el = this;
        var playCallMs = performance.now();
        var r = origPlay.apply(this, arguments);
        try {
          if (!el.__sfOetTel) {
            el.__sfOetTel = true;
            var meta = { ttfpMs: null, stalled: 0, timer: null };
            el.__sfOetTelMeta = meta;
            if (!el.isConnected) {
              el.addEventListener("error", function () {
                if (meta.timer) clearTimeout(meta.timer);
                onMediaError(el);
              });
            }
            el.addEventListener("playing", function () {
              trackMediaPlaying(el, true);
              if (meta.timer) {
                clearTimeout(meta.timer);
                meta.timer = null;
              }
              var clip = mediaSrc(el) || "audio";
              if (meta.ttfpMs === null && el.__sfPlayCallMs) {
                meta.ttfpMs = Math.round(performance.now() - el.__sfPlayCallMs);
                recordAudioRing(clip, "playing", meta.ttfpMs, "playing", null);
                if (meta.ttfpMs > 2500) {
                  push("audio_stalled", { clipId: clip, src: clip, reason: "slow_start", ttfpMs: meta.ttfpMs });
                }
              } else {
                recordAudioRing(clip, "playing", 0, "playing", null);
              }
            });
            el.addEventListener("stalled", function () {
              meta.stalled++;
            });
            el.addEventListener("pause", function () {
              trackMediaPlaying(el, false);
              if (meta.timer) {
                clearTimeout(meta.timer);
                meta.timer = null;
              }
              recordAudioRing(mediaSrc(el) || "audio", "pause", Math.round((el.currentTime || 0) * 1000), "paused", null);
            });
            el.addEventListener("ended", function () {
              trackMediaPlaying(el, false);
              if (meta.timer) {
                clearTimeout(meta.timer);
                meta.timer = null;
              }
              try {
                var dur = Number.isFinite(el.duration) ? Math.round(el.duration * 10) / 10 : null;
                var cur = Number.isFinite(el.currentTime) ? Math.round(el.currentTime * 10) / 10 : null;
                var src = mediaSrc(el) || "audio";
                recordAudioRing(src, "ended", dur !== null ? Math.round(dur * 1000) : null, "ended", null);
                push("audio_playback_summary", {
                  clipId: src,
                  src: src,
                  ttfpMs: meta.ttfpMs,
                  durationSec: dur,
                  playedSec: cur,
                  stalled: meta.stalled
                });
                if ((dur !== null && dur > 1 && cur !== null && cur < 0.25) || meta.stalled >= 2) {
                  push("audio_stalled", { clipId: src, src: src, reason: "short_or_stalled", durationSec: dur, playedSec: cur, stalled: meta.stalled });
                }
              } catch (_e) {}
            });
          }
          el.__sfPlayCallMs = playCallMs;
          var m0 = el.__sfOetTelMeta;
          if (m0) {
            m0.ttfpMs = null;
            if (m0.timer) clearTimeout(m0.timer);
            m0.timer = setTimeout(function () {
              try {
                if (m0.ttfpMs === null && !el.paused && !el.ended && el.readyState < 3) {
                  var clip = mediaSrc(el) || "audio";
                  recordAudioRing(clip, "stalled", 3000, "stalled", { reason: "timeout_3s" });
                  push("audio_stalled", { clipId: clip, src: clip, reason: "timeout_3s", readyState: el.readyState, networkState: el.networkState });
                }
              } catch (_e) {}
            }, 3000);
          }
          if (r && typeof r.then === "function") {
            r.then(null, function (err) {
              try {
                trackMediaPlaying(el, false);
                if (m0 && m0.timer) {
                  clearTimeout(m0.timer);
                  m0.timer = null;
                }
                var src = mediaSrc(el) || "audio";
                recordAudioRing(src, "play_error", 0, "error", null);
                pushError(
                  "media_play_error",
                  { name: trunc(err && err.name, 40), message: trunc(err && err.message, 200), src: src },
                  (err && err.name) + "|" + src
                );
              } catch (_e) {}
            });
          }
        } catch (_e) {}
        return r;
      };
    }
  } catch (_e) {}

  // ---------- speechSynthesis ----------

  try {
    var ss = W.speechSynthesis;
    if (ss && typeof ss.speak === "function") {
      var origSpeak = ss.speak;
      ss.speak = function (utt) {
        try {
          var voices = 0;
          try {
            voices = ss.getVoices().length;
          } catch (_e) {}
          recordAudioRing("speechSynthesis", "tts_speak", 0, "speaking", null);
          push("browser_tts", { chars: utt && utt.text ? String(utt.text).length : 0, voices: voices, lang: trunc(utt && utt.lang, 12) });
          if (utt && utt.addEventListener) {
            utt.addEventListener("end", function () {
              recordAudioRing("speechSynthesis", "tts_end", 0, "idle", null);
            });
            utt.addEventListener("error", function (e) {
              try {
                recordAudioRing("speechSynthesis", "tts_error", 0, "error", null);
                pushError("browser_tts_error", { error: trunc(e && e.error, 60) }, e && e.error);
              } catch (_e) {}
            });
          }
        } catch (_e) {}
        return origSpeak.apply(this, arguments);
      };
    }
  } catch (_e) {}

  // ---------- JS Errors, Unhandled Rejections, Console Errors ----------

  try {
    W.addEventListener(
      "error",
      function (e) {
        try {
          var t = e && e.target;
          if (t && t !== W && t.tagName) {
            var tag = t.tagName.toLowerCase();
            if (tag === "audio" || tag === "video") {
              onMediaError(t);
              return;
            }
            var src = t.src || t.href || "";
            var p = cleanApiPath(src);
            pushError("resource_error", { tag: tag, host: p.host, source: p.path, path: p.path }, tag + "|" + p.path);
            return;
          }
          var stack = e && e.error && e.error.stack;
          var file = null;
          try {
            if (e.filename) {
              var fu = new URL(e.filename, W.location.href);
              file = trunc(fu.host === W.location.host ? fu.pathname : fu.host + fu.pathname, 120);
            }
          } catch (_e) {}
          pushError(
            "js_error",
            {
              message: trunc(e && e.message, 500),
              source: file,
              line: e && e.lineno,
              col: e && e.colno,
              stack: trunc(stack, 800)
            },
            (e && e.message) + "|" + file + "|" + (e && e.lineno)
          );
        } catch (_e) {}
      },
      true
    );
  } catch (_e) {}

  try {
    W.addEventListener("unhandledrejection", function (e) {
      try {
        var r = e && e.reason;
        var msg = r && r.message ? (r.name ? r.name + ": " : "") + r.message : String(r);
        pushError("unhandled_rejection", { message: trunc(msg, 500), stack: trunc(r && r.stack, 800) }, msg);
      } catch (_e) {}
    });
  } catch (_e) {}

  function argsToText(args) {
    try {
      var parts = [];
      for (var i = 0; i < args.length && i < 5; i++) {
        var a = args[i];
        if (a instanceof Error) parts.push((a.name || "Error") + ": " + a.message);
        else if (typeof a === "string") parts.push(a);
        else if (a && typeof a === "object") {
          try {
            parts.push(JSON.stringify(sanitizeObject(a, 0, false)).slice(0, 200));
          } catch (_e) {
            parts.push(Object.prototype.toString.call(a));
          }
        } else parts.push(String(a));
      }
      return trunc(parts.join(" "), 500);
    } catch (_e) {
      return null;
    }
  }

  ["error", "warn"].forEach(function (level) {
    try {
      var c = W.console;
      if (!c || typeof c[level] !== "function") return;
      var orig = c[level];
      c[level] = function () {
        try {
          var msg = argsToText(arguments);
          var errArg = null;
          for (var i = 0; i < arguments.length; i++) if (arguments[i] instanceof Error) errArg = arguments[i];
          var stack = errArg && errArg.stack;
          if (!stack && level === "error") {
            try {
              stack = new Error().stack;
            } catch (_e) {}
          }
          pushError("console_" + level, { message: msg, stack: trunc(stack, 800) }, msg);
        } catch (_e) {}
        return orig.apply(this, arguments);
      };
    } catch (_e) {}
  });

  // ---------- Clicks, Rage Clicks, Dead Clicks & Interaction (Privacy-Safe) ----------

  var clickHist = [];
  var lastRageKey = null;
  var lastRageAt = 0;

  try {
    D.addEventListener(
      "click",
      function (e) {
        try {
          var t = e.target;
          if (!t || !t.tagName) t = t && t.parentElement;
          if (!t) return;
          counters.clicks++;
          lastInteraction = Date.now();
          var inter = t.closest ? t.closest(INTERACTIVE) : null;
          var target = inter || t;
          var desc = elDesc(target);
          var key = (desc.id || "") + "|" + (desc.tag || "") + "|" + (desc.cls || "") + "|" + (desc.text || "");
          var now = Date.now();
          clickHist.push({ key: key, at: now });
          while (clickHist.length && now - clickHist[0].at > 1000) clickHist.shift();
          var same = 0;
          for (var i = 0; i < clickHist.length; i++) if (clickHist[i].key === key) same++;
          if (same >= 3 && !(lastRageKey === key && now - lastRageAt < 1500)) {
            counters.rage++;
            lastRageKey = key;
            lastRageAt = now;
            push("rage_click", { target: desc, clicks: same });
          }
          var disabled = !!(inter && (inter.disabled || inter.getAttribute("aria-disabled") === "true"));
          push("click", { target: desc, interactive: !!inter, disabled: disabled || undefined, x: Math.round(e.clientX), y: Math.round(e.clientY) });
          if (!inter) {
            var looks = false;
            try {
              looks = W.getComputedStyle(t).cursor === "pointer";
            } catch (_e) {}
            if (!looks && typeof t.className === "string") looks = /\b(btn|chip|tile|tab|link|nav|card-btn|mode-card|seg-btn)\b/i.test(t.className);
            if (looks) {
              counters.dead++;
              push("dead_click", { target: desc });
            }
          } else if (disabled) {
            counters.dead++;
            push("dead_click", { target: desc, reason: "disabled" });
          }
        } catch (_e) {}
      },
      true
    );
    ["pointerdown", "keydown", "scroll", "touchstart"].forEach(function (evt) {
      D.addEventListener(
        evt,
        function () {
          // Clinical Privacy Guard: NEVER read key/target/value on keydown!
          lastInteraction = Date.now();
        },
        { capture: true, passive: true }
      );
    });
  } catch (_e) {}

  // ---------- Views, Hash, Studios, Exam Locks & Toasts ----------

  function checkState() {
    try {
      refreshEntryFlow();
      var h = trunc((W.location && W.location.hash) || "", 120) || "";
      var hashChanged = h !== currentHash;
      if (hashChanged) currentHash = h;

      var v = computeView();
      if (v && (v !== currentView || hashChanged)) {
        var from = currentView;
        var dwell = Date.now() - viewSince;
        if (v !== currentView) {
          counters.views++;
          currentView = v;
          viewSince = Date.now();
          viewsVisited[v] = (viewsVisited[v] || 0) + 1;
        }
        var vcPayload = { from: from, to: v, dwellMs: from ? dwell : null };
        if (h) vcPayload.hash = h;
        if (entryFlow) vcPayload.entryFlow = entryFlow;
        push("view_change", vcPayload);
        if (v !== "exam") {
          examSig = null;
          lastExamLocked = false;
          lastLockedAudioCount = 0;
        }
        if (v !== "learn") currentStudio = null;
      }

      var studio = detectStudioSession();
      if (studio && studio !== currentStudio) {
        var prev = currentStudio;
        currentStudio = studio;
        if (prev !== null || currentView === "learn") {
          push("studio_change", { from: prev, to: studio });
        }
      } else if (!studio && currentView !== "learn") {
        currentStudio = null;
      }

      if (currentView === "exam") {
        var snap = examSnapshot();
        if (snap) {
          var sig = (snap.title || "") + "|" + (snap.phase || "") + "|" + (snap.locked ? "1" : "0") + "|" + (snap.lockedAudioCount || 0);
          if (sig !== examSig) {
            var lockJustTriggered = (snap.locked && !lastExamLocked) || snap.lockedAudioCount > lastLockedAudioCount;
            examSig = sig;
            lastExamLocked = !!snap.locked;
            lastLockedAudioCount = snap.lockedAudioCount || 0;
            if (lockJustTriggered) snap.lockEvent = true;
            push("exam_step", snap);
          }
        }
      }
    } catch (_e) {}
  }

  var lastScanAt = 0;
  var checkScheduled = false;
  var scanTimer = null;

  function scheduleCheck(immediateScan) {
    if (!checkScheduled) {
      checkScheduled = true;
      try {
        setTimeout(function () {
          checkScheduled = false;
          checkState();
        }, 250);
      } catch (_e) {
        checkScheduled = false;
      }
    }
    try {
      var nowMs = Date.now();
      if (immediateScan || nowMs - lastScanAt >= 2500) {
        if (scanTimer) clearTimeout(scanTimer);
        scanTimer = setTimeout(runDomBugScan, 650);
      }
    } catch (_e) {}
  }

  function observeToasts() {
    try {
      var hosts = [D.getElementById("toast-region"), D.getElementById("toastHost"), D.getElementById("appToast")];
      hosts.forEach(function (host) {
        if (!host || host.__sfOetToastObserved || typeof MutationObserver !== "function") return;
        host.__sfOetToastObserved = true;
        var tmo = new MutationObserver(function (muts) {
          try {
            for (var i = 0; i < muts.length; i++) {
              var added = muts[i].addedNodes || [];
              for (var j = 0; j < added.length; j++) {
                var node = added[j];
                if (!node || node.nodeType !== 1) continue;
                var msg = trunc((node.textContent || "").replace(/\s+/g, " ").trim(), 120);
                if (!msg) continue;
                var tone = node.classList && node.classList.contains("toast-error") ? "error" : "info";
                lastToastText = msg;
                push("ui_toast", { tone: tone, message: msg });
              }
            }
          } catch (_e) {}
        });
        tmo.observe(host, { childList: true });
      });
    } catch (_e) {}
  }

  function startObserver() {
    try {
      observeToasts();
      if (typeof MutationObserver !== "function" || !D.body) return;
      var mo = new MutationObserver(function () {
        scheduleCheck(false);
      });
      mo.observe(D.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "disabled", "aria-busy"] });
      scheduleCheck(true);
    } catch (_e) {}
  }

  try {
    W.addEventListener("hashchange", function () {
      checkState();
      scheduleCheck(true);
    });
    W.addEventListener("resize", function () {
      scheduleCheck(true);
    });
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", startObserver);
    else startObserver();
  } catch (_e) {}

  // ---------- Web Vitals ----------

  var vitals = { ttfbMs: null, fcpMs: null, lcpMs: null, cls: 0, inpMs: null, fidMs: null, longTasks: 0, longTaskMs: 0 };
  var vitalsSentSig = null;

  function observe(type, cb, opts) {
    try {
      if (typeof PerformanceObserver !== "function") return;
      var supported = PerformanceObserver.supportedEntryTypes || [];
      if (supported.indexOf(type) === -1) return;
      var po = new PerformanceObserver(function (list) {
        try {
          list.getEntries().forEach(cb);
        } catch (_e) {}
      });
      var o = { type: type, buffered: true };
      if (opts) for (var k in opts) o[k] = opts[k];
      po.observe(o);
    } catch (_e) {}
  }

  observe("largest-contentful-paint", function (en) {
    vitals.lcpMs = Math.round(en.startTime);
  });
  observe("layout-shift", function (en) {
    if (!en.hadRecentInput) vitals.cls = Math.round((vitals.cls + en.value) * 10000) / 10000;
  });
  observe("paint", function (en) {
    if (en.name === "first-contentful-paint") vitals.fcpMs = Math.round(en.startTime);
  });
  observe("first-input", function (en) {
    vitals.fidMs = Math.round(en.processingStart - en.startTime);
  });
  observe(
    "event",
    function (en) {
      if (en.interactionId && (vitals.inpMs === null || en.duration > vitals.inpMs)) vitals.inpMs = Math.round(en.duration);
    },
    { durationThreshold: 40 }
  );
  var longTaskSpikes = 0;
  observe("longtask", function (en) {
    vitals.longTasks++;
    vitals.longTaskMs += Math.round(en.duration);
    if (en.duration >= 250 && longTaskSpikes < 10) {
      longTaskSpikes++;
      push("long_task", { ms: Math.round(en.duration), studio: currentStudio });
    }
  });

  // ---------- Deep Bug-Hunter Scanners (Overflow, Text Leaks, Collapsed SVGs, Stuck Busy) ----------

  var reportedAnomalies = {};
  function reportAnomalyOnce(kind, sig, payload) {
    try {
      var full = kind + "|" + sig;
      if (reportedAnomalies[full]) return;
      reportedAnomalies[full] = true;
      var safePayload = sanitizeObject(payload || {}, 0, false) || {};
      safePayload.vw = W.innerWidth;
      safePayload.vh = W.innerHeight;
      safePayload.studio = currentStudio;
      safePayload.entryFlow = entryFlow;
      safePayload.crumbs = recentCrumbs.slice(-8);
      var ts = nowIso();
      pushRing(
        errorRing,
        {
          kind: trunc(kind, 40),
          k: trunc(kind, 40),
          message: trunc(safePayload.reason || safePayload.message || safePayload.text || sig || kind, 240),
          source: trunc((currentView || "") + (currentStudio ? ":" + currentStudio : ""), 80),
          view: currentView,
          v: currentView,
          at: ts,
          t: ts
        },
        MAX_ERROR_RING
      );
      push(kind, safePayload);
    } catch (_e) {}
  }

  function classifyTextLeak(txt) {
    if (!txt) return null;
    if (/\b(?:pron|dict|triage|purp|trap|lesson)-[a-z0-9-]{2,}\b|\btr-[a-z]+-[a-z0-9-]+\b|\breg-\d+\b|\b(?:es|ln|ms)_[a-f0-9]{6,}\b/i.test(txt)) {
      return "internal_slug";
    }
    if (/\b(?:undefined|NaN)\b|\[object Object\]|^\s*null\s*$/.test(txt)) {
      return "js_value_leak";
    }
    return null;
  }

  function isElementVisible(el) {
    try {
      if (!el) return false;
      if (el.closest && el.closest(".hidden, .sr-only, #view-admin, .space-panel:not(.active), [aria-hidden='true']")) return false;
      var style = W.getComputedStyle ? W.getComputedStyle(el) : null;
      if (style && (style.display === "none" || style.visibility === "hidden" || style.opacity === "0")) return false;
      if (el.getClientRects && el.getClientRects().length === 0) return false;
      return true;
    } catch (_e) {
      return false;
    }
  }

  function runDomBugScan() {
    lastScanAt = Date.now();
    try {
      var docEl = D.documentElement;
      if (docEl && W.innerWidth > 0 && docEl.scrollWidth > W.innerWidth + 2) {
        var overflowPx = Math.round(docEl.scrollWidth - W.innerWidth);
        var worst = null;
        var worstRight = W.innerWidth;
        var nodes = D.querySelectorAll("header *, main *, #exam-runner *, #examOverlay *, .modal-backdrop.open *");
        for (var i = 0; i < nodes.length && i < 600; i++) {
          var el = nodes[i];
          if (!el || !el.getBoundingClientRect || !isElementVisible(el)) continue;
          var r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.right > worstRight + 2) {
            worstRight = r.right;
            worst = el;
          }
        }
        var target = worst ? elDesc(worst) : null;
        reportAnomalyOnce(
          "layout_anomaly",
          "overflow|" + currentView + "|" + (currentStudio || "") + "|" + (target && (target.id || target.cls || target.tag)),
          {
            reason: "horizontal_overflow",
            overflowPx: overflowPx,
            target: target,
            exam: currentView === "exam" ? examSnapshot() : null
          }
        );
      }

      // Check chart/ring/diagram SVGs (<20x20) + any visible SVG with 0x0 dimensions
      var stageSvgs = D.querySelectorAll(".trend-chart-wrap svg, .chart-box svg, .di-svg-stage svg, .readiness-ring, .goal-ring, svg[data-chart], svg.illustration-svg");
      for (var s = 0; s < stageSvgs.length; s++) {
        var svg = stageSvgs[s];
        if (!isElementVisible(svg)) continue;
        var sr = svg.getBoundingClientRect();
        if (sr.width < 20 || sr.height < 20) {
          reportAnomalyOnce("layout_anomaly", "collapsed_svg|" + currentView + "|" + (currentStudio || "") + "|" + (svg.id || s), {
            reason: "collapsed_svg",
            w: Math.round(sr.width),
            h: Math.round(sr.height),
            target: elDesc(svg),
            exam: currentView === "exam" ? examSnapshot() : null
          });
        }
      }
      var allSvgs = D.querySelectorAll("main svg, #exam-runner svg");
      for (var a = 0; a < allSvgs.length && a < 200; a++) {
        var asvg = allSvgs[a];
        if (!isElementVisible(asvg)) continue;
        var ar = asvg.getBoundingClientRect();
        if (ar.width === 0 || ar.height === 0) {
          reportAnomalyOnce("layout_anomaly", "zero_svg|" + currentView + "|" + (currentStudio || "") + "|" + (asvg.id || a), {
            reason: "collapsed_svg",
            w: Math.round(ar.width),
            h: Math.round(ar.height),
            target: elDesc(asvg),
            exam: currentView === "exam" ? examSnapshot() : null
          });
        }
      }

      // TreeWalker scanning visible non-code learner UI for raw internal slugs, [object Object], undefined, NaN
      var roots = [];
      var candidateIds = [
        "space-hub",
        "space-learn",
        "space-exams",
        "exam-runner",
        "examOverlay",
        "auth-modal",
        "confirm-modal",
        "view-onboarding",
        "view-home",
        "view-learn",
        "view-exams",
        "view-progress",
        "view-profile",
        "authModal",
        "guideDrawer",
        "bugReportModal",
        "profileModal",
        "toast-region",
        "toastHost",
        "appToast"
      ];
      for (var ci = 0; ci < candidateIds.length; ci++) {
        var rootNode = D.getElementById(candidateIds[ci]);
        if (rootNode) roots.push(rootNode);
      }
      if (roots.length === 0) {
        var mainEl = D.querySelector("main");
        if (mainEl) roots.push(mainEl);
      }

      for (var ri = 0; ri < roots.length; ri++) {
        var root = roots[ri];
        if (!root || root.classList.contains("hidden")) continue;
        if (root.classList.contains("space-panel") && !root.classList.contains("active")) continue;
        if (root.classList.contains("modal-backdrop") && !root.classList.contains("open")) continue;

        var tw = D.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
        var tn;
        var checked = 0;
        while ((tn = tw.nextNode()) && checked < 1200) {
          checked++;
          var txt = (tn.nodeValue || "").trim();
          if (!txt || txt.length > 1000) continue;
          var leakType = classifyTextLeak(txt);
          if (!leakType) continue;
          var pe = tn.parentElement;
          if (!pe) continue;
          var tag = (pe.tagName || "").toLowerCase();
          if (tag === "script" || tag === "style" || tag === "noscript" || tag === "code" || tag === "pre" || tag === "kbd" || tag === "samp") continue;
          if (isProtectedElement(pe)) continue;
          if (pe.closest && pe.closest("code, pre, kbd, samp, .hidden, .sr-only, #view-admin, .space-panel:not(.active), [data-no-scan]")) continue;
          if (!isElementVisible(pe)) continue;
          var dsc = elDesc(pe);
          reportAnomalyOnce("text_leak_anomaly", currentView + "|" + leakType + "|" + txt.slice(0, 40), {
            leakType: leakType,
            text: trunc(txt, 140),
            target: dsc,
            exam: currentView === "exam" ? examSnapshot() : null
          });
        }
      }
    } catch (_e) {}
  }

  // Stuck busy watchdog (>15s continuously busy on .is-busy / loading buttons)
  var busySince = {};
  try {
    setInterval(function () {
      try {
        var now = Date.now();
        var activeKeys = {};
        var busyList = [];
        var i;
        var direct = D.querySelectorAll(".is-busy, #scoringOverlay, [aria-busy='true'], [data-busy='true']");
        for (i = 0; i < direct.length; i++) busyList.push(direct[i]);
        var spinners = D.querySelectorAll("button:disabled .spinner, button .spinner");
        for (i = 0; i < spinners.length; i++) {
          var btn = spinners[i].closest ? spinners[i].closest("button") : null;
          if (btn && busyList.indexOf(btn) === -1) busyList.push(btn);
        }

        for (i = 0; i < busyList.length; i++) {
          var el = busyList[i];
          if (!isElementVisible(el)) continue;
          var k = el.id || trunc((el.textContent || "").replace(/\s+/g, " ").trim(), 40) || "busy_" + i;
          activeKeys[k] = true;
          if (!busySince[k]) busySince[k] = now;
          else if (now - busySince[k] > 15000) {
            reportAnomalyOnce("stuck_busy", k + "|" + currentView, {
              target: elDesc(el),
              stuckMs: now - busySince[k],
              exam: currentView === "exam" ? examSnapshot() : null
            });
          }
        }
        for (var bk in busySince) if (!activeKeys[bk]) delete busySince[bk];
      } catch (_e) {}
    }, 4000);
  } catch (_e) {}

  // ---------- Flight Recorder Builder & Bug Reporter ----------

  function buildFlightRecorder() {
    var flow = refreshEntryFlow();
    var activeView = computeView() || currentView;
    var activeStudio = currentStudio || detectStudioSession();
    var vv = null;
    try {
      if (W.visualViewport) {
        vv = {
          width: Math.round(W.visualViewport.width || 0),
          height: Math.round(W.visualViewport.height || 0),
          scale: Math.round((W.visualViewport.scale || 1) * 100) / 100,
          offsetTop: Math.round(W.visualViewport.offsetTop || 0)
        };
      }
    } catch (_e) {}
    var scr = W.screen || {};
    var sessionAgeSec = null;
    try {
      if (W.performance && typeof W.performance.now === "function") {
        sessionAgeSec = Math.round(W.performance.now() / 1000);
      } else {
        sessionAgeSec = Math.round((Date.now() - startedAt) / 1000);
      }
    } catch (_e) {}
    var activeSecVal = Math.round(activeMs / 1000);

    return {
      sid: sessionId,
      entryFlow: flow,
      flowTrack: flowTrackOf(flow),
      view: activeView,
      studio: activeStudio,
      hash: trunc((W.location && W.location.hash) || "", 120),
      appVersion: appVersion(),
      exam: activeView === "exam" ? examSnapshot() : null,
      audioState: readAudioEngineStateSafe(),
      environment: {
        vw: W.innerWidth,
        vh: W.innerHeight,
        screenW: scr.width || null,
        screenH: scr.height || null,
        scrollX: Math.round(W.scrollX || 0),
        scrollY: Math.round(W.scrollY || 0),
        visualViewport: vv,
        dpr: W.devicePixelRatio || 1,
        online: navigator.onLine !== false,
        sessionAgeSec: sessionAgeSec,
        activeSec: activeSecVal
      },
      vitals: {
        ttfbMs: vitals.ttfbMs != null ? vitals.ttfbMs : null,
        fcpMs: vitals.fcpMs != null ? vitals.fcpMs : null,
        lcpMs: vitals.lcpMs != null ? vitals.lcpMs : null,
        cls: vitals.cls != null ? vitals.cls : null,
        inpMs: vitals.inpMs != null ? vitals.inpMs : null
      },
      counters: {
        errors: counters.errors || 0,
        apiCalls: counters.apiCalls || 0,
        apiFailures: counters.apiFailures || 0,
        clicks: counters.clicks || 0,
        views: counters.views || 0
      },
      audioEvents: audioRing.slice(-MAX_AUDIO_RING),
      timeline: timelineRing.slice(-MAX_TIMELINE_RING),
      recentApiCalls: apiRing.slice(-MAX_API_RING),
      recentErrors: errorRing.slice(-MAX_ERROR_RING),
      crumbs: recentCrumbs.slice(-20)
    };
  }

  function attachBugContext(p) {
    var flow = refreshEntryFlow();
    var activeView = computeView() || currentView;
    var activeStudio = currentStudio || detectStudioSession();
    p.entryFlow = p.entryFlow !== undefined ? p.entryFlow : flow;
    p.flowTrack = p.flowTrack || flowTrackOf(p.entryFlow);
    p.view = p.view || activeView;
    p.studio = p.studio !== undefined ? p.studio : activeStudio;
    p.crumbs = p.crumbs || recentCrumbs.slice(-20);
    p.vw = p.vw || W.innerWidth;
    p.vh = p.vh || W.innerHeight;
    p.dpr = p.dpr || W.devicePixelRatio || 1;
    p.overflowPx =
      p.overflowPx != null
        ? p.overflowPx
        : D.documentElement
          ? Math.max(0, Math.round(D.documentElement.scrollWidth - W.innerWidth))
          : 0;
    p.exam = p.exam !== undefined ? p.exam : activeView === "exam" ? examSnapshot() : null;
    p.hash = p.hash !== undefined ? p.hash : trunc((W.location && W.location.hash) || "", 120);
    p.path = p.path !== undefined ? p.path : trunc((W.location && W.location.pathname) || "/", 120);
    p.appVersion = p.appVersion || appVersion();
    p.lastToast = p.lastToast !== undefined ? p.lastToast : lastToastText;
    p.counters = p.counters || { errors: counters.errors, apiFailures: counters.apiFailures };
    p.online = p.online !== undefined ? p.online : navigator.onLine !== false;
    return p;
  }

  function reportBug(details) {
    try {
      var src = typeof details === "string" ? { note: details } : details && typeof details === "object" ? details : {};
      var noteText = trunc((src.note != null ? src.note : src.message) || "", 2000) || "";
      if (!noteText.trim()) {
        return Promise.resolve({ ok: false, error: "note_required", message: "Please share a quick note about what happened." });
      }
      var payload = {};
      for (var k in src) {
        if (Object.prototype.hasOwnProperty.call(src, k) && k !== "statusEl" && k !== "onSent") {
          payload[k] = src[k];
        }
      }
      payload = sanitizeObject(payload, 0, true) || {};
      var lidVal = learnerId();
      payload.category = trunc(src.category || "other", 40);
      payload.note = noteText;
      payload.learnerId = lidVal;
      payload.studentId = lidVal;
      payload.sid = sessionId;
      payload.clientTs = nowIso();
      attachBugContext(payload);
      if (!payload.flightRecorder) {
        payload.flightRecorder = buildFlightRecorder();
      }

      var sendFallbackBeacon = function () {
        try {
          var slim = {};
          for (var bk in payload) {
            if (Object.prototype.hasOwnProperty.call(payload, bk) && bk !== "screenshotBase64") {
              slim[bk] = payload[bk];
            }
          }
          push("tester_feedback", slim);
          flush();
        } catch (_be) {}
      };

      var resolvedResult = {
        ok: true,
        viaBeacon: true,
        message: BUG_SENT_COPY,
        confirmationMessage: BUG_SENT_COPY,
        entryFlow: payload.entryFlow,
        flowTrack: payload.flowTrack
      };

      var base = apiBase();
      var reqPromise;
      var f = origFetch || W.fetch;
      if (typeof f === "function") {
        var headers = { "Content-Type": "application/json" };
        try {
          var tok = W.localStorage.getItem("syfour_oet_session_token");
          if (tok) headers["Authorization"] = "Bearer " + tok;
        } catch (_e) {}
        reqPromise = f
          .call(W, base + "/api/v1/bug-report", {
            method: "POST",
            headers: headers,
            body: JSON.stringify(payload)
          })
          .then(function (res) {
            if (!res || !res.ok) {
              sendFallbackBeacon();
              return resolvedResult;
            }
            return res
              .json()
              .then(function (data) {
                if (data && data.ok !== false) {
                  return {
                    ok: true,
                    reportId: data.reportId || null,
                    hasScreenshot: Boolean(data.hasScreenshot),
                    message: data.message || BUG_SENT_COPY,
                    confirmationMessage: data.message || BUG_SENT_COPY,
                    entryFlow: payload.entryFlow,
                    flowTrack: payload.flowTrack
                  };
                }
                sendFallbackBeacon();
                return resolvedResult;
              })
              .catch(function () {
                return resolvedResult;
              });
          })
          .catch(function () {
            sendFallbackBeacon();
            return resolvedResult;
          });
      } else {
        sendFallbackBeacon();
        reqPromise = Promise.resolve(resolvedResult);
      }

      reqPromise.then(function (finalRes) {
        try {
          if (src.statusEl && typeof src.statusEl === "object" && "textContent" in src.statusEl) {
            src.statusEl.textContent = (finalRes && finalRes.message) || BUG_SENT_COPY;
          }
          if (typeof src.onSent === "function") src.onSent(finalRes);
        } catch (_ce) {}
      });

      reqPromise.ok = true;
      reqPromise.message = BUG_SENT_COPY;
      reqPromise.confirmationMessage = BUG_SENT_COPY;
      reqPromise.entryFlow = payload.entryFlow;
      reqPromise.flowTrack = payload.flowTrack;
      return reqPromise;
    } catch (_e) {
      var errP = Promise.resolve({ ok: true, message: BUG_SENT_COPY, confirmationMessage: BUG_SENT_COPY });
      errP.ok = true;
      errP.message = BUG_SENT_COPY;
      errP.confirmationMessage = BUG_SENT_COPY;
      return errP;
    }
  }

  // Expose public OET telemetry singleton
  try {
    W.__syfourOetTel = {
      __initialized: true,
      BUG_CONFIRMATION_MESSAGE: BUG_SENT_COPY,
      bugConfirmationMessage: BUG_SENT_COPY,
      entryFlow: entryFlow,
      getEntryFlow: function () {
        return refreshEntryFlow();
      },
      buildFlightRecorder: buildFlightRecorder,
      buildBugContext: buildFlightRecorder,
      recordAudioEvent: function (info) {
        try {
          if (!info || typeof info !== "object") return;
          recordAudioRing(info.clipId, info.event, info.ms, info.state, info);
          push("audio_playback_summary", {
            clipId: trunc(info.clipId, 80),
            event: trunc(info.event, 40),
            ms: typeof info.ms === "number" ? Math.round(info.ms) : null,
            state: trunc(info.state, 30)
          });
        } catch (_e) {}
      },
      emit: function (kind, payload, immediateFlush) {
        try {
          if (!kind) return;
          var p = payload && typeof payload === "object" ? payload : {};
          if (kind === "tester_feedback") {
            attachBugContext(p);
          }
          push(String(kind), p);
          if (immediateFlush) flush();
        } catch (_e) {}
      },
      reportBug: reportBug,
      snapshot: function () {
        var flow = refreshEntryFlow();
        return {
          sid: sessionId,
          entryFlow: flow,
          flowTrack: flowTrackOf(flow),
          view: computeView() || currentView,
          studio: currentStudio || detectStudioSession(),
          hash: trunc((W.location && W.location.hash) || "", 120),
          crumbs: recentCrumbs.slice(-20),
          exam: currentView === "exam" ? examSnapshot() : null,
          audioState: readAudioEngineStateSafe()
        };
      },
      flush: flush
    };
  } catch (_e) {}

  // ---------- Page Load, Vitals & Session Lifecycle ----------

  function navTiming() {
    try {
      var ne = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
      if (!ne) return null;
      return {
        ttfb: Math.round(ne.responseStart),
        dcl: Math.round(ne.domContentLoadedEventEnd),
        load: Math.round(ne.loadEventEnd),
        transfer: ne.transferSize || null,
        proto: trunc(ne.nextHopProtocol, 10)
      };
    } catch (_e) {
      return null;
    }
  }

  try {
    W.addEventListener("load", function () {
      setTimeout(function () {
        try {
          var nt = navTiming();
          if (nt) vitals.ttfbMs = nt.ttfb;
          var res = [];
          try {
            res = performance.getEntriesByType("resource") || [];
          } catch (_e) {}
          var slow = res
            .filter(function (r) {
              return r.duration > 1500;
            })
            .slice(0, 5)
            .map(function (r) {
              return { path: cleanApiPath(r.name).path, ms: Math.round(r.duration), type: r.initiatorType };
            });
          push("page_load", {
            nav: nt,
            fcp: vitals.fcpMs,
            lcp: vitals.lcpMs,
            resources: res.length,
            slowResources: slow,
            entryFlow: refreshEntryFlow()
          });
        } catch (_e) {}
      }, 1000);
    });
  } catch (_e) {}

  function pushVitals(reason) {
    try {
      var sig = JSON.stringify(vitals);
      if (sig === vitalsSentSig) return;
      vitalsSentSig = sig;
      var v = {};
      for (var k in vitals) v[k] = vitals[k];
      v.reason = reason;
      push("web_vitals", v);
    } catch (_e) {}
  }

  try {
    setInterval(function () {
      try {
        if (D.visibilityState === "visible" && Date.now() - lastInteraction < 60000) activeMs += 5000;
      } catch (_e) {}
    }, 5000);
  } catch (_e) {}

  function sessionSummary(reason) {
    var flow = refreshEntryFlow();
    return {
      reason: reason,
      entryFlow: flow,
      flowTrack: flowTrackOf(flow),
      durationMs: Date.now() - startedAt,
      activeMs: activeMs,
      views: viewsVisited,
      lastView: currentView,
      counters: counters
    };
  }

  try {
    D.addEventListener("visibilitychange", function () {
      try {
        push("visibility", { state: D.visibilityState, sinceStartMs: Date.now() - startedAt });
        if (D.visibilityState === "hidden") {
          pushVitals("hidden");
          flush();
        }
      } catch (_e) {}
    });
    W.addEventListener("pagehide", function (e) {
      try {
        if (!sessionEnded) {
          sessionEnded = true;
          pushVitals("pagehide");
          push("session_end", sessionSummary(e && e.persisted ? "bfcache" : "pagehide"));
        }
        flush();
      } catch (_e) {}
    });
    W.addEventListener("pageshow", function (e) {
      try {
        if (e && e.persisted) {
          sessionEnded = false;
          push("session_resume", { sinceStartMs: Date.now() - startedAt, entryFlow: refreshEntryFlow() });
        }
      } catch (_e) {}
    });
    W.addEventListener("online", function () {
      push("network", { online: true });
    });
    W.addEventListener("offline", function () {
      push("network", { online: false });
    });
  } catch (_e) {}

  try {
    setInterval(function () {
      try {
        if (queue.length) flush();
      } catch (_e) {}
    }, FLUSH_MS);
  } catch (_e) {}
})();
