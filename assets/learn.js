/**
 * Learn Studio ES Module (Clinical Studio 2.0) — 6 purpose-built OET skill trainers + Mistake Clinic.
 * Exports reusable tactile voice capture (Web Audio VU meter + timer + cancel) and modern clinical
 * audio player controller shared with Exam Center (`exams.js`).
 */

export function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatAudioTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export const SVG_ICONS = {
  mic: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>`,
  stop: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>`,
  play: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.5 5.25a1 1 0 0 1 1.52-.85l10.25 6.25a1 1 0 0 1 0 1.7L9.02 18.6a1 1 0 0 1-1.52-.85V5.25Z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.4"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.4"/></svg>`,
  prev: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>`,
  next: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`,
  volume: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  send: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>`
};

export function speakText(text, rate = 1.0, onEnd) {
  if (!("speechSynthesis" in window)) {
    if (onEnd) onEnd();
    return;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-GB";
  u.rate = rate;
  if (onEnd) {
    u.onend = onEnd;
    u.onerror = onEnd;
  }
  window.speechSynthesis.speak(u);
}

export function speakDialogue(lines, rate = 1.0, onProgress, onDone) {
  if (!("speechSynthesis" in window) || !lines.length) {
    if (onDone) onDone();
    return { stop: () => {} };
  }
  window.speechSynthesis.cancel();
  let stopped = false;
  let idx = 0;

  const next = () => {
    if (stopped || idx >= lines.length) {
      if (!stopped && onDone) onDone();
      return;
    }
    const line = lines[idx];
    if (onProgress) onProgress(idx, lines.length, line);
    const u = new SpeechSynthesisUtterance(`${line.speaker}: ${line.line}`);
    u.lang = "en-GB";
    u.rate = rate;
    u.pitch = idx % 2 === 0 ? 1.0 : 1.08;
    u.onend = () => {
      idx += 1;
      next();
    };
    u.onerror = () => {
      idx += 1;
      next();
    };
    window.speechSynthesis.speak(u);
  };
  next();
  return {
    stop: () => {
      stopped = true;
      window.speechSynthesis.cancel();
    }
  };
}

/**
 * Modern clinical audio controller backed by `/api/v1/audio/synthesize` (cached multi-voice WAV)
 * with seamless fallback to browser speechSynthesis. Exposes toggle/pause/resume/seek/setRate/stop
 * plus rich `onProgress({ state, currentTime, duration, pct, speaker, lineIndex, totalLines })`.
 */
export function playClinicalAudio({ api, trackId, text, dialogue, rate = 1.0, onStatus, onProgress, onDone }) {
  let stopped = false;
  let state = "loading";
  let currentRate = rate;
  let audioEl = null;
  let speechHandle = null;

  const emitProgress = (patch = {}) => {
    if (onProgress) {
      onProgress({
        state,
        currentTime: audioEl?.currentTime ?? 0,
        duration: Number.isFinite(audioEl?.duration) ? audioEl.duration : 0,
        pct: audioEl && Number.isFinite(audioEl.duration) && audioEl.duration > 0
          ? Math.min(100, Math.max(0, (audioEl.currentTime / audioEl.duration) * 100))
          : 0,
        ...patch
      });
    }
  };

  (async () => {
    try {
      emitProgress({ state: "loading" });
      if (onStatus) onStatus("Loading studio audio…");
      const res = await api("/api/v1/audio/synthesize", {
        method: "POST",
        body: { trackId, ...(text ? { text } : {}), ...(dialogue ? { dialogue } : {}) }
      });
      if (stopped) return;
      if (res.audioBase64) {
        audioEl = new Audio(`data:${res.mime || "audio/wav"};base64,${res.audioBase64}`);
        audioEl.playbackRate = currentRate;
        audioEl.addEventListener("loadedmetadata", () => emitProgress());
        audioEl.addEventListener("timeupdate", () => emitProgress());
        audioEl.addEventListener("play", () => {
          state = "playing";
          emitProgress();
        });
        audioEl.addEventListener("pause", () => {
          if (!stopped && !audioEl?.ended) {
            state = "paused";
            emitProgress();
          }
        });
        audioEl.onended = () => {
          if (!stopped) {
            state = "ended";
            emitProgress({ pct: 100 });
            if (onDone) onDone();
          }
        };
        audioEl.onerror = () => {
          if (!stopped) {
            state = "ended";
            emitProgress();
            if (onDone) onDone();
          }
        };
        if (onStatus) onStatus(res.cached ? "Playing studio audio" : "Playing AI studio audio");
        await audioEl.play();
        state = "playing";
        emitProgress();
        return;
      }
    } catch {
      /* fall through cleanly to browser speech synthesis */
    }
    if (stopped) return;
    if (dialogue && dialogue.length) {
      state = "playing";
      speechHandle = speakDialogue(
        dialogue,
        currentRate,
        (i, total, line) => {
          const pct = Math.round(((i + 0.5) / Math.max(1, total)) * 100);
          if (onStatus) onStatus(`${line.speaker} · line ${i + 1} of ${total}`);
          emitProgress({ state: "playing", pct, speaker: line.speaker, lineIndex: i, totalLines: total });
        },
        () => {
          if (!stopped) {
            state = "ended";
            emitProgress({ state: "ended", pct: 100 });
            if (onDone) onDone();
          }
        }
      );
    } else if (text) {
      state = "playing";
      if (onStatus) onStatus("Playing voice prompt");
      emitProgress({ state: "playing", pct: 35 });
      speakText(text, currentRate, () => {
        if (!stopped) {
          state = "ended";
          emitProgress({ state: "ended", pct: 100 });
          if (onDone) onDone();
        }
      });
    } else {
      state = "ended";
      emitProgress({ state: "ended", pct: 100 });
      if (onDone) onDone();
    }
  })();

  const stop = () => {
    stopped = true;
    state = "stopped";
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.currentTime = 0;
      } catch { /* ignore */ }
      audioEl = null;
    }
    if (speechHandle) {
      speechHandle.stop();
      speechHandle = null;
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    emitProgress({ state: "stopped", pct: 0, currentTime: 0 });
  };

  return {
    getState: () => state,
    pause: () => {
      if (audioEl && !audioEl.paused) {
        audioEl.pause();
        state = "paused";
        emitProgress();
        if (onStatus) onStatus("Paused");
      }
    },
    resume: () => {
      if (audioEl && audioEl.paused) {
        audioEl.play().catch(() => {});
        state = "playing";
        emitProgress();
        if (onStatus) onStatus("Playing studio audio");
      }
    },
    toggle: () => {
      if (audioEl) {
        if (audioEl.paused) {
          if (audioEl.ended) audioEl.currentTime = 0;
          audioEl.play().catch(() => {});
          state = "playing";
          if (onStatus) onStatus("Playing studio audio");
        } else {
          audioEl.pause();
          state = "paused";
          if (onStatus) onStatus("Paused");
        }
        emitProgress();
        return true;
      }
      return false;
    },
    seek: (ratio) => {
      if (audioEl && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
        const clamped = Math.min(1, Math.max(0, ratio));
        audioEl.currentTime = clamped * audioEl.duration;
        emitProgress();
      }
    },
    setRate: (newRate) => {
      currentRate = newRate;
      if (audioEl) audioEl.playbackRate = newRate;
    },
    stop
  };
}

function pickSupportedAudioMime() {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4;codecs=mp4a.40.2",
    "audio/mp4",
    "audio/aac"
  ];
  for (const m of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch { /* ignore */ }
  }
  return "";
}

/**
 * Reusable Tactile Voice Capture controller (Mic Orb + Web Audio VU Meter + Live Timer + Cancel +
 * iOS Safari audio/mp4 MIME probing + mobile permission recovery UI + optional VAD silence auto-stop).
 * Shared across Pronunciation, Jargon Translator, and Live Speaking Consultation.
 */
export function createVoiceCapture({
  buttonEl,
  labelEl,
  subEl,
  liveStripEl,
  vuBarsEl,
  timerEl,
  cancelBtnEl,
  recoveryHostEl,
  fallbackInputEl,
  idleLabel = "Tap to Speak",
  recordingLabel = "Stop & Transcribe",
  idleSub = "Private · transcribed in memory, never saved",
  autoStopOnSilence = false,
  silenceMs = 2300,
  minSpeechMs = 850,
  onStart,
  onAudioReady,
  onCancel,
  onError
}) {
  let mediaRecorder = null;
  let activeStream = null;
  let audioCtx = null;
  let rafId = null;
  let timerInterval = null;
  let recordingCanceled = false;
  let chunks = [];
  let startedAt = 0;
  let vadEnabled = Boolean(autoStopOnSilence);

  const clearRecovery = () => {
    if (recoveryHostEl) recoveryHostEl.innerHTML = "";
  };

  const renderMicRecovery = (errName) => {
    let headline = "Microphone access is blocked";
    let tip = "Tap the lock/Aa icon in your browser address bar, set Microphone to Allow, then tap Retry Mic.";
    if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
      headline = "No microphone detected";
      tip = "Connect a headset or built-in mic, or type your clinical response below.";
    } else if (errName === "NotReadableError") {
      headline = "Microphone is busy in another app";
      tip = "Close any active call or voice recorder app and tap Retry Mic.";
    } else if (errName === "Unsupported") {
      headline = "Voice recording is not supported in this browser";
      tip = "Use Chrome or Safari for voice drills, or type your response directly below.";
    }
    if (!recoveryHostEl) return;
    recoveryHostEl.innerHTML = `
      <div class="mic-recovery-box" role="alert">
        <div style="font-weight:700; margin-bottom:4px;">${esc(headline)}</div>
        <div style="margin-bottom:8px;">${esc(tip)}</div>
        <div class="row">
          ${errName !== "Unsupported" ? `<button type="button" class="btn btn-primary btn-sm" data-mic-retry>Retry Mic</button>` : ""}
          ${fallbackInputEl ? `<button type="button" class="btn btn-outline btn-sm" data-mic-type>Type Instead</button>` : ""}
        </div>
      </div>
    `;
    recoveryHostEl.querySelector("[data-mic-retry]")?.addEventListener("click", () => {
      clearRecovery();
      start();
    });
    recoveryHostEl.querySelector("[data-mic-type]")?.addEventListener("click", () => {
      clearRecovery();
      fallbackInputEl?.focus();
    });
  };

  const setIdleUI = (customSub) => {
    if (buttonEl) {
      buttonEl.classList.remove("is-recording");
      buttonEl.setAttribute("aria-pressed", "false");
      buttonEl.setAttribute("aria-label", idleLabel);
      buttonEl.innerHTML = SVG_ICONS.mic;
    }
    if (labelEl) labelEl.textContent = idleLabel;
    if (subEl && customSub !== undefined) subEl.textContent = customSub;
    if (liveStripEl) liveStripEl.classList.remove("active");
    if (vuBarsEl) {
      vuBarsEl.classList.remove("fallback-anim");
      vuBarsEl.querySelectorAll(".vu-bar").forEach((bar) => {
        bar.style.height = "5px";
      });
    }
    if (timerEl) timerEl.textContent = "00:00";
  };

  const cleanupMeters = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
  };

  const startMeters = (stream) => {
    startedAt = Date.now();
    if (timerEl) timerEl.textContent = "00:00";
    timerInterval = setInterval(() => {
      if (timerEl) timerEl.textContent = formatAudioTime((Date.now() - startedAt) / 1000);
    }, 250);

    const bars = vuBarsEl ? [...vuBarsEl.querySelectorAll(".vu-bar")] : [];
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) throw new Error("no AudioContext");
      audioCtx = new Ctx();
      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let heardSpeech = false;
      let speechStartAt = 0;
      let lastLoudAt = Date.now();

      const tick = () => {
        if (!mediaRecorder || mediaRecorder.state !== "recording") return;
        analyser.getByteFrequencyData(data);
        let energy = 0;
        for (let i = 0; i < data.length; i += 1) energy += data[i];
        const avg = data.length ? energy / data.length : 0;

        for (let i = 0; i < bars.length; i += 1) {
          const sample = data[i * 2 + 1] ?? data[i] ?? 0;
          const h = Math.max(4, Math.min(20, Math.round(4 + (sample / 255) * 16)));
          bars[i].style.height = `${h}px`;
        }

        if (vadEnabled) {
          const nowTs = Date.now();
          if (avg >= 18) {
            if (!heardSpeech) {
              heardSpeech = true;
              speechStartAt = nowTs;
            }
            lastLoudAt = nowTs;
          } else if (heardSpeech && nowTs - speechStartAt >= minSpeechMs && nowTs - lastLoudAt >= silenceMs) {
            stop(false);
            return;
          }
        }
        rafId = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      vuBarsEl?.classList.add("fallback-anim");
    }
  };

  const stop = (cancel = false) => {
    recordingCanceled = cancel;
    cleanupMeters();
    if (mediaRecorder) {
      try {
        if (mediaRecorder.state !== "inactive") mediaRecorder.stop();
      } catch { /* ignore */ }
    }
    if (cancel) {
      if (activeStream) {
        activeStream.getTracks().forEach((t) => t.stop());
        activeStream = null;
      }
      mediaRecorder = null;
      setIdleUI(idleSub);
      if (onCancel) onCancel();
    }
  };

  const start = async () => {
    clearRecovery();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      const msg = "Voice recording unavailable — type your response below.";
      setIdleUI(msg);
      renderMicRecovery("Unsupported");
      if (onError) onError(msg);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      activeStream = stream;
      chunks = [];
      recordingCanceled = false;
      const chosenMime = pickSupportedAudioMime();
      const recorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
      mediaRecorder = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        cleanupMeters();
        stream.getTracks().forEach((t) => t.stop());
        if (activeStream === stream) activeStream = null;
        if (mediaRecorder === recorder) mediaRecorder = null;
        if (recordingCanceled) {
          setIdleUI(idleSub);
          return;
        }
        const finalMime = recorder.mimeType || chosenMime || "audio/webm";
        const blob = new Blob(chunks, { type: finalMime });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (recordingCanceled) return;
          const b64 = String(reader.result || "").split(",")[1] || "";
          setIdleUI("Transcribing in memory…");
          if (onAudioReady) onAudioReady({ audioBase64: b64, mime: finalMime, blob });
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      if (buttonEl) {
        buttonEl.classList.add("is-recording");
        buttonEl.setAttribute("aria-pressed", "true");
        buttonEl.setAttribute("aria-label", recordingLabel);
        buttonEl.innerHTML = SVG_ICONS.stop;
      }
      if (labelEl) labelEl.textContent = recordingLabel;
      if (subEl) subEl.textContent = vadEnabled ? "Hands-free listening — pause when finished" : "Listening — speak clearly, then tap stop";
      if (liveStripEl) liveStripEl.classList.add("active");
      startMeters(stream);
      if (onStart) onStart();
    } catch (err) {
      const errName = err && typeof err === "object" && "name" in err ? String(err.name) : "NotAllowedError";
      const msg = "Microphone unavailable — see recovery tips or type below.";
      setIdleUI(msg);
      renderMicRecovery(errName);
      if (onError) onError(msg);
    }
  };

  const toggle = () => {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      stop(false);
    } else {
      start();
    }
  };

  buttonEl?.addEventListener("click", toggle);
  cancelBtnEl?.addEventListener("click", () => stop(true));

  return {
    start,
    toggle,
    stop: () => stop(false),
    cancel: () => stop(true),
    dispose: () => {
      clearRecovery();
      stop(true);
    },
    setAutoStopOnSilence: (enabled) => {
      vadEnabled = Boolean(enabled);
    },
    setSubText: (txt) => {
      if (subEl) subEl.textContent = txt;
    },
    isRecording: () => Boolean(mediaRecorder && mediaRecorder.state === "recording")
  };
}

function setBtnBusy(btn, busy, busyLabel) {
  if (!btn) return;
  if (busy) {
    if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${esc(busyLabel)}</span>`;
  } else {
    btn.disabled = false;
    if (btn.dataset.origHtml) {
      btn.innerHTML = btn.dataset.origHtml;
      delete btn.dataset.origHtml;
    }
  }
}

function renderSyllableChips(stressGuide) {
  if (!stressGuide) return "";
  const raw = String(stressGuide).trim();
  const mainPart = raw.split(/\s*\(/)[0].trim();
  const notePart = raw.includes("(") ? `(${raw.split("(").slice(1).join("(")}` : "";
  const tokens = mainPart.split(/[-·•]+/).map((t) => t.trim()).filter(Boolean);
  if (tokens.length < 2) {
    return `<div class="syllable-row"><span class="syllable-chip stressed">${esc(raw)}</span></div>`;
  }
  return `
    <div class="syllable-row" aria-label="Syllable stress guide">
      <span class="meta-eyebrow" style="margin-right:4px;">Stress</span>
      ${tokens.map((tok) => {
        const letters = tok.replace(/[^A-Za-z]/g, "");
        const isStressed = letters.length > 0 && letters === letters.toUpperCase();
        return `<span class="syllable-chip ${isStressed ? "stressed" : ""}">${esc(tok)}</span>`;
      }).join("")}
      ${notePart ? `<span class="muted small" style="margin-left:4px;">${esc(notePart)}</span>` : ""}
    </div>
  `;
}

function renderDrillNavBar({ title, subtitle, selectId, prevId, nextId, items, selectedIndex, optionLabel, counterPrefix = "Drill" }) {
  return `
    <div class="drill-nav-bar">
      <div style="min-width:0; flex:1 1 260px;">
        <div class="meta-eyebrow">${esc(counterPrefix)} ${selectedIndex + 1} of ${items.length}</div>
        <h3 class="section-title" style="margin-top:2px;">${title}</h3>
        ${subtitle ? `<div class="muted small">${subtitle}</div>` : ""}
      </div>
      <div class="drill-picker-group">
        <button type="button" class="icon-btn" id="${prevId}" aria-label="Previous ${esc(counterPrefix.toLowerCase())}" title="Previous">${SVG_ICONS.prev}</button>
        <select id="${selectId}" aria-label="Select ${esc(counterPrefix.toLowerCase())}">
          ${items.map((item, i) => `<option value="${i}" ${i === selectedIndex ? "selected" : ""}>${esc(optionLabel(item, i))}</option>`).join("")}
        </select>
        <button type="button" class="icon-btn" id="${nextId}" aria-label="Next ${esc(counterPrefix.toLowerCase())}" title="Next">${SVG_ICONS.next}</button>
      </div>
    </div>
  `;
}

function renderVuBarsHtml() {
  return `<div class="vu-bars" aria-hidden="true">${Array.from({ length: 7 }, () => `<span class="vu-bar"></span>`).join("")}</div>`;
}

export function createLearnStudio({ api, onDataChanged }) {
  let catalog = null;
  let mistakesData = { open: [], repaired: [], totalOpen: 0 };
  let activeTrainer = "pronunciation";
  let writingCraftMode = "triage"; // triage | purpose | register
  let selectedIdx = {
    pronunciation: 0,
    dictation: 0,
    triage: 0,
    purpose: 0,
    register: 0,
    translation: 0,
    readingTraps: 0,
    lessons: 0
  };
  let dictationSpeed = 1.0;
  let activeSpeech = null;
  let activeVoiceCapture = null;
  let lastSelfAudioUrl = null;
  let selfAudioEl = null;

  function revokeSelfAudio() {
    if (selfAudioEl) {
      try { selfAudioEl.pause(); } catch { /* ignore */ }
      selfAudioEl = null;
    }
    if (lastSelfAudioUrl) {
      try { URL.revokeObjectURL(lastSelfAudioUrl); } catch { /* ignore */ }
      lastSelfAudioUrl = null;
    }
  }

  function stopActiveMedia() {
    if (activeSpeech) {
      activeSpeech.stop();
      activeSpeech = null;
    }
    if (activeVoiceCapture) {
      activeVoiceCapture.dispose();
      activeVoiceCapture = null;
    }
    revokeSelfAudio();
  }

  const workspace = () => document.getElementById("learn-workspace");

  async function loadCatalog() {
    catalog = await api("/api/v1/learn/catalog");
    mistakesData = await api("/api/v1/learn/mistakes");
    updateMistakeCountBadge();
  }

  function updateMistakeCountBadge() {
    const el = document.getElementById("learn-mistakes-count");
    if (el) el.textContent = String(mistakesData.totalOpen ?? 0);
  }

  function setTrainer(name) {
    activeTrainer = name;
    stopActiveMedia();
    document.querySelectorAll("#learn-tabs .studio-tab").forEach((btn) => {
      const isActive = btn.dataset.trainer === name;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
      if (isActive) {
        btn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
      }
    });
    render();
  }

  async function init() {
    document.querySelectorAll("#learn-tabs .studio-tab").forEach((btn) => {
      btn.addEventListener("click", () => setTrainer(btn.dataset.trainer));
    });
    await loadCatalog();
    render();
  }

  async function refresh() {
    await loadCatalog();
    render();
  }

  function render() {
    stopActiveMedia();
    const root = workspace();
    if (!root) return;
    if (!catalog) {
      root.innerHTML = `<div class="card"><div class="skeleton" style="height:26px;width:45%;margin-bottom:14px;"></div><div class="skeleton" style="height:140px;width:100%;"></div></div>`;
      return;
    }
    if (activeTrainer === "pronunciation") return renderPronunciation(root);
    if (activeTrainer === "dictation") return renderDictation(root);
    if (activeTrainer === "writing-craft") return renderWritingCraft(root);
    if (activeTrainer === "translation") return renderTranslation(root);
    if (activeTrainer === "reading-traps") return renderReadingTraps(root);
    if (activeTrainer === "lessons") return renderLessons(root);
    if (activeTrainer === "mistakes") return renderMistakes(root);
  }

  // -------------------------------------------------------------------------
  // 1. Pronunciation, Medical Word Stress & 10-Second Empathy Openers
  // -------------------------------------------------------------------------
  function renderPronunciation(root) {
    const drills = catalog.pronunciationDrills;
    const d = drills[selectedIdx.pronunciation] ?? drills[0];
    root.innerHTML = `
      <div class="card">
        ${renderDrillNavBar({
          title: "Pronunciation &amp; Empathy Openers",
          subtitle: "Accent-tolerant for Nepali &amp; South Asian English — clear syllable stress and warm patient openings.",
          selectId: "pron-select",
          prevId: "pron-prev-btn",
          nextId: "pron-next-top",
          items: drills,
          selectedIndex: selectedIdx.pronunciation,
          optionLabel: (item) => item.title
        })}

        <div class="voice-stage">
          <div class="row" style="margin-bottom:8px;">
            <span class="pill ${d.kind === "medical_stress" ? "blue" : "amber"}">${d.kind === "medical_stress" ? "Medical Word Stress" : "10-Second Empathy Opener"}</span>
            ${d.ipaHint ? `<span class="pill neutral">${esc(d.ipaHint)}</span>` : ""}
          </div>
          <div style="font-family:var(--font-display); font-size:17px; font-weight:800; margin-bottom:6px; color:var(--ink);">${esc(d.termOrPrompt)}</div>
          ${renderSyllableChips(d.stressGuide)}
          ${d.targetSentence ? `<div style="margin:8px 0 12px; font-size:14px; color:var(--ink-secondary);"><strong>Say aloud:</strong> &ldquo;${esc(d.targetSentence)}&rdquo;</div>` : ""}
          ${d.patientCue ? `<div class="alert alert-amber" style="margin:8px 0 12px;"><strong>Patient says:</strong> &ldquo;${esc(d.patientCue)}&rdquo;</div>` : ""}

          <div class="audio-player" style="margin-bottom:14px;">
            <button type="button" class="audio-play-orb" id="pron-listen-btn" aria-label="Listen to clinical audio prompt">${SVG_ICONS.play}</button>
            <div class="audio-center">
              <div class="audio-top-meta">
                <span class="audio-title-line" id="pron-audio-status">Listen to model audio</span>
                <span class="row" style="gap:6px;">
                  <span class="eq-bars" id="pron-eq"><span></span><span></span><span></span></span>
                  <span class="tabular" id="pron-audio-time">00:00</span>
                </span>
              </div>
              <div class="audio-track-bar" id="pron-track-bar">
                <div class="audio-track-fill" id="pron-track-fill"></div>
              </div>
            </div>
          </div>

          <div class="voice-controls-bar">
            <div class="mic-orb-wrap">
              <button type="button" class="mic-orb" id="pron-mic-btn" aria-label="Tap to speak" aria-pressed="false">${SVG_ICONS.mic}</button>
              <div class="mic-meta">
                <span class="mic-label" id="pron-mic-label">Tap to Speak</span>
                <span class="mic-sub" id="pron-mic-status">Private · transcribed in memory, never saved</span>
              </div>
            </div>
            <div class="voice-live-strip" id="pron-live-strip">
              ${renderVuBarsHtml()}
              <span class="rec-timer" id="pron-rec-timer">00:00</span>
              <button type="button" class="btn btn-outline btn-sm" id="pron-rec-cancel" style="min-height:30px;padding:0 10px;">Cancel</button>
            </div>
            <div id="pron-self-replay-wrap"></div>
          </div>
          <div id="pron-mic-recovery"></div>
          <div class="muted small" style="margin-top:12px;"><strong>Clinical tip:</strong> ${esc(d.clinicalTip)}</div>
        </div>

        <div class="field">
          <label for="pron-input">${d.kind === "medical_stress" ? "Or type / edit your spoken transcript" : "Or type / edit your 10-second empathetic opening"}</label>
          <textarea id="pron-input" rows="3" placeholder="${d.kind === "medical_stress" ? "Speak using the mic above or type the target sentence…" : "Validate their emotion first before giving medical facts…"}"></textarea>
        </div>
        <div class="row-between">
          <button type="button" class="btn btn-primary" id="pron-check-btn">Check Clarity &amp; Stress</button>
          <button type="button" class="btn btn-outline btn-sm" id="pron-next-btn">Next Drill &rarr;</button>
        </div>
        <div id="pron-result" style="margin-top:14px;"></div>
      </div>
    `;

    const go = (delta) => {
      selectedIdx.pronunciation = (selectedIdx.pronunciation + delta + drills.length) % drills.length;
      render();
    };
    root.querySelector("#pron-select").addEventListener("change", (e) => {
      selectedIdx.pronunciation = Number(e.target.value);
      render();
    });
    root.querySelector("#pron-prev-btn").addEventListener("click", () => go(-1));
    root.querySelector("#pron-next-top").addEventListener("click", () => go(1));
    root.querySelector("#pron-next-btn").addEventListener("click", () => go(1));

    const playBtn = root.querySelector("#pron-listen-btn");
    const audioStatus = root.querySelector("#pron-audio-status");
    const audioTime = root.querySelector("#pron-audio-time");
    const eqBars = root.querySelector("#pron-eq");
    const trackBar = root.querySelector("#pron-track-bar");
    const trackFill = root.querySelector("#pron-track-fill");

    playBtn.addEventListener("click", () => {
      if (activeSpeech && activeSpeech.getState() === "playing") {
        if (!activeSpeech.toggle()) activeSpeech.stop();
        return;
      }
      if (activeSpeech && activeSpeech.getState() === "paused") {
        activeSpeech.resume();
        return;
      }
      if (activeSpeech) activeSpeech.stop();
      activeSpeech = playClinicalAudio({
        api,
        trackId: d.patientCue ? d.id : `${d.id}:model`,
        text: d.targetSentence || d.patientCue || d.termOrPrompt,
        rate: 0.92,
        onStatus: (msg) => {
          if (audioStatus) audioStatus.textContent = msg;
        },
        onProgress: ({ state, currentTime, duration, pct }) => {
          const playing = state === "playing";
          if (playBtn) playBtn.innerHTML = playing ? SVG_ICONS.pause : SVG_ICONS.play;
          eqBars?.classList.toggle("playing", playing);
          if (trackFill) trackFill.style.width = `${pct}%`;
          if (audioTime) {
            audioTime.textContent = duration > 0
              ? `${formatAudioTime(currentTime)} / ${formatAudioTime(duration)}`
              : formatAudioTime(currentTime);
          }
        },
        onDone: () => {
          if (playBtn) playBtn.innerHTML = SVG_ICONS.play;
          eqBars?.classList.remove("playing");
          if (audioStatus) audioStatus.textContent = "Replay model audio";
        }
      });
    });

    trackBar?.addEventListener("click", (ev) => {
      if (!activeSpeech) return;
      const rect = trackBar.getBoundingClientRect();
      if (rect.width > 0) activeSpeech.seek((ev.clientX - rect.left) / rect.width);
    });

    const resBox = root.querySelector("#pron-result");
    const checkBtn = root.querySelector("#pron-check-btn");
    const inputEl = root.querySelector("#pron-input");
    const selfReplayWrap = root.querySelector("#pron-self-replay-wrap");

    const mountSelfReplay = (blob) => {
      if (!blob || !selfReplayWrap) return;
      revokeSelfAudio();
      lastSelfAudioUrl = URL.createObjectURL(blob);
      selfReplayWrap.innerHTML = `
        <button type="button" class="replay-self-bar" id="pron-replay-self-btn" title="In-memory playback only — never saved to disk">
          ${SVG_ICONS.volume}
          <span>Replay Yourself</span>
        </button>
      `;
      const btn = selfReplayWrap.querySelector("#pron-replay-self-btn");
      btn?.addEventListener("click", () => {
        if (!lastSelfAudioUrl) return;
        if (activeSpeech) activeSpeech.stop();
        if (selfAudioEl) {
          selfAudioEl.pause();
          selfAudioEl = null;
        }
        selfAudioEl = new Audio(lastSelfAudioUrl);
        btn.querySelector("span").textContent = "Playing You…";
        selfAudioEl.onended = () => {
          const sp = btn.querySelector("span");
          if (sp) sp.textContent = "Replay Yourself";
        };
        selfAudioEl.onerror = () => {
          const sp = btn.querySelector("span");
          if (sp) sp.textContent = "Replay Yourself";
        };
        selfAudioEl.play().catch(() => {});
      });
    };

    activeVoiceCapture = createVoiceCapture({
      buttonEl: root.querySelector("#pron-mic-btn"),
      labelEl: root.querySelector("#pron-mic-label"),
      subEl: root.querySelector("#pron-mic-status"),
      liveStripEl: root.querySelector("#pron-live-strip"),
      vuBarsEl: root.querySelector("#pron-live-strip .vu-bars"),
      timerEl: root.querySelector("#pron-rec-timer"),
      cancelBtnEl: root.querySelector("#pron-rec-cancel"),
      recoveryHostEl: root.querySelector("#pron-mic-recovery"),
      fallbackInputEl: inputEl,
      idleLabel: "Tap to Speak",
      recordingLabel: "Stop & Analyze",
      onStart: () => {
        if (activeSpeech) activeSpeech.stop();
        if (selfAudioEl) selfAudioEl.pause();
      },
      onAudioReady: async ({ audioBase64, mime, blob }) => {
        mountSelfReplay(blob);
        setBtnBusy(checkBtn, true, "Analyzing voice…");
        try {
          const res = await api("/api/v1/learn/pronunciation/check", {
            method: "POST",
            body: { drillId: d.id, audioBase64, mime }
          });
          if (inputEl) inputEl.value = res.transcript;
          activeVoiceCapture?.setSubText("Transcribed safely · in-memory replay ready");
          renderPronResult(resBox, res, d);
          await afterDrill();
        } catch (err) {
          activeVoiceCapture?.setSubText(err.message);
          window.showOetToast?.(err.message || "Voice check failed.", "error");
        } finally {
          setBtnBusy(checkBtn, false);
        }
      }
    });

    const runCheck = async () => {
      const transcript = inputEl.value.trim();
      if (!transcript) {
        resBox.innerHTML = `<div class="alert alert-amber">Tap the mic to speak or type your phrase first.</div>`;
        return;
      }
      setBtnBusy(checkBtn, true, "Checking…");
      try {
        const res = await api("/api/v1/learn/pronunciation/check", {
          method: "POST",
          body: { drillId: d.id, transcript }
        });
        renderPronResult(resBox, res, d);
        await afterDrill();
      } catch (err) {
        resBox.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
      } finally {
        setBtnBusy(checkBtn, false);
      }
    };

    checkBtn.addEventListener("click", runCheck);
    inputEl.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        runCheck();
      }
    });
  }

  function renderWordDiffHtml(targetSentence, spokenTranscript) {
    if (!targetSentence || !spokenTranscript) return "";
    const norm = (w) => String(w).toLowerCase().replace(/[^a-z0-9]/g, "");
    const spokenSet = new Set(spokenTranscript.split(/\s+/).map(norm).filter(Boolean));
    const targetWords = targetSentence.split(/\s+/).filter(Boolean);
    if (!targetWords.length) return "";
    const chips = targetWords.map((w) => {
      const clean = norm(w);
      const hit = !clean || spokenSet.has(clean);
      return `<span class="diff-word ${hit ? "ok" : "miss"}" title="${hit ? "Heard clearly" : "Missed or unclear"}">${esc(w)}</span>`;
    });
    return `
      <div style="margin-top:8px;">
        <div class="meta-eyebrow" style="margin-bottom:4px;">Word-by-Word Clarity Map (Green = Clear · Red = Repeat)</div>
        <div class="word-diff-box">${chips.join("")}</div>
      </div>
    `;
  }

  function renderPronResult(el, res, drill) {
    const diffHtml = drill?.targetSentence ? renderWordDiffHtml(drill.targetSentence, res.transcript) : "";
    el.innerHTML = `
      <div class="alert ${res.passed ? "alert-green" : "alert-amber"}">
        <div class="row-between" style="margin-bottom:5px;">
          <strong class="tabular">${res.passed ? "Clear &amp; Ready!" : "Needs Another Rep"} — Clarity ${res.clarityPct}%</strong>
          <span class="pill ${res.passed ? "green" : "amber"}">${res.passed ? "PASS" : "Added to Mistake Clinic"}</span>
        </div>
        <div>${esc(res.feedback)}</div>
        ${res.missingTerms?.length ? `<div class="small" style="margin-top:6px;"><strong>Focus on:</strong> ${esc(res.missingTerms.join(", "))}</div>` : ""}
      </div>
      ${diffHtml}
      <div class="coach-card">
        <div class="coach-card-head">AI Clinical Coach</div>
        <div class="small">${esc(res.aiCoachTip || res.feedback)}</div>
        <div class="coach-upgrade-quote">
          <div class="muted small" style="font-weight:700; margin-bottom:2px;">Model / Grade B Upgraded Phrase</div>
          &ldquo;${esc(res.upgradedPhrase || res.modelPhrase)}&rdquo;
        </div>
      </div>
    `;
  }

  // -------------------------------------------------------------------------
  // 2. Listening-to-Writing Lab (Clinical Dictation & Rapid Note-Taking)
  // -------------------------------------------------------------------------
  function renderDictation(root) {
    const drills = catalog.dictationDrills;
    const d = drills[selectedIdx.dictation] ?? drills[0];
    root.innerHTML = `
      <div class="card">
        ${renderDrillNavBar({
          title: "Clinical Dictation Lab",
          subtitle: esc(d.focus),
          selectId: "dict-select",
          prevId: "dict-prev-btn",
          nextId: "dict-next-top",
          items: drills,
          selectedIndex: selectedIdx.dictation,
          optionLabel: (item) => item.title
        })}

        <div class="voice-stage">
          <div style="font-weight:700; margin-bottom:10px; color:var(--ink);">${esc(d.context)}</div>
          <div class="audio-player" style="margin-bottom:10px;">
            <button type="button" class="audio-play-orb" id="dict-play-btn" aria-label="Play clinical dictation">${SVG_ICONS.play}</button>
            <div class="audio-center">
              <div class="audio-top-meta">
                <span class="audio-title-line" id="dict-play-status">Press Play and record exact doses, units, and timings</span>
                <span class="row" style="gap:6px;">
                  <span class="eq-bars" id="dict-eq"><span></span><span></span><span></span></span>
                  <span class="tabular" id="dict-audio-time">00:00</span>
                </span>
              </div>
              <div class="audio-track-bar" id="dict-track-bar">
                <div class="audio-track-fill" id="dict-track-fill"></div>
              </div>
            </div>
            <button type="button" class="icon-btn" id="dict-stop-btn" aria-label="Stop playback" title="Stop">${SVG_ICONS.stop}</button>
          </div>

          <div class="row-between">
            <div class="speed-group" role="group" aria-label="Playback speed">
              ${[0.85, 1.0, 1.15].map((sp) => `<button type="button" class="tag-btn ${dictationSpeed === sp ? "active-relevant" : ""}" data-speed="${sp}">${sp}x</button>`).join("")}
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="dict-toggle-script">Show Transcript</button>
          </div>

          <div id="dict-script" class="hidden" style="margin-top:12px; border-top:1px solid var(--line); padding-top:10px;">
            ${d.dialogue.map((l) => `<div class="small" style="margin-bottom:5px;"><strong>${esc(l.speaker)}:</strong> ${esc(l.line)}</div>`).join("")}
          </div>
        </div>

        <div class="grid-2">
          ${d.blanks.map((b, idx) => `
            <div class="field">
              <label for="dict-ans-${esc(b.id)}">${idx + 1}. ${esc(b.label)} ${b.unitRequired ? `<span class="pill neutral">Unit: ${esc(b.unitRequired)}</span>` : ""}</label>
              <input type="text" id="dict-ans-${esc(b.id)}" data-blank-id="${esc(b.id)}" placeholder="Type exact clinical note…" autocomplete="off" />
            </div>
          `).join("")}
        </div>

        <div class="row-between" style="margin-top:8px;">
          <button type="button" class="btn btn-primary" id="dict-check-btn">Check Spelling &amp; Units</button>
          <button type="button" class="btn btn-outline btn-sm" id="dict-next-btn">Next Dictation &rarr;</button>
        </div>
        <div id="dict-result" style="margin-top:14px;"></div>
      </div>
    `;

    const go = (delta) => {
      selectedIdx.dictation = (selectedIdx.dictation + delta + drills.length) % drills.length;
      render();
    };
    root.querySelector("#dict-select").addEventListener("change", (e) => {
      selectedIdx.dictation = Number(e.target.value);
      render();
    });
    root.querySelector("#dict-prev-btn").addEventListener("click", () => go(-1));
    root.querySelector("#dict-next-top").addEventListener("click", () => go(1));
    root.querySelector("#dict-next-btn").addEventListener("click", () => go(1));

    const playBtn = root.querySelector("#dict-play-btn");
    const st = root.querySelector("#dict-play-status");
    const timeEl = root.querySelector("#dict-audio-time");
    const eqEl = root.querySelector("#dict-eq");
    const trackBar = root.querySelector("#dict-track-bar");
    const trackFill = root.querySelector("#dict-track-fill");

    root.querySelectorAll("[data-speed]").forEach((btn) => {
      btn.addEventListener("click", () => {
        dictationSpeed = Number(btn.dataset.speed);
        root.querySelectorAll("[data-speed]").forEach((b) => {
          b.classList.toggle("active-relevant", Number(b.dataset.speed) === dictationSpeed);
        });
        if (activeSpeech) activeSpeech.setRate(dictationSpeed);
      });
    });

    const toggleScriptBtn = root.querySelector("#dict-toggle-script");
    toggleScriptBtn.addEventListener("click", () => {
      const box = root.querySelector("#dict-script");
      const hidden = box.classList.toggle("hidden");
      toggleScriptBtn.textContent = hidden ? "Show Transcript" : "Hide Transcript";
    });

    playBtn.addEventListener("click", () => {
      if (activeSpeech && activeSpeech.getState() === "playing") {
        if (!activeSpeech.toggle()) activeSpeech.stop();
        return;
      }
      if (activeSpeech && activeSpeech.getState() === "paused") {
        activeSpeech.resume();
        return;
      }
      if (activeSpeech) activeSpeech.stop();
      activeSpeech = playClinicalAudio({
        api,
        trackId: d.id,
        dialogue: d.dialogue,
        rate: dictationSpeed,
        onStatus: (msg) => {
          if (st) st.textContent = msg;
        },
        onProgress: ({ state, currentTime, duration, pct }) => {
          const playing = state === "playing";
          playBtn.innerHTML = playing ? SVG_ICONS.pause : SVG_ICONS.play;
          eqEl?.classList.toggle("playing", playing);
          if (trackFill) trackFill.style.width = `${pct}%`;
          if (timeEl) {
            timeEl.textContent = duration > 0
              ? `${formatAudioTime(currentTime)} / ${formatAudioTime(duration)}`
              : formatAudioTime(currentTime);
          }
        },
        onDone: () => {
          playBtn.innerHTML = SVG_ICONS.play;
          eqEl?.classList.remove("playing");
          if (st) st.textContent = "Audio finished — check your spelling and units below";
        }
      });
    });

    trackBar?.addEventListener("click", (ev) => {
      if (!activeSpeech) return;
      const rect = trackBar.getBoundingClientRect();
      if (rect.width > 0) activeSpeech.seek((ev.clientX - rect.left) / rect.width);
    });

    root.querySelector("#dict-stop-btn").addEventListener("click", () => {
      if (activeSpeech) activeSpeech.stop();
      playBtn.innerHTML = SVG_ICONS.play;
      eqEl?.classList.remove("playing");
      if (trackFill) trackFill.style.width = "0%";
      if (timeEl) timeEl.textContent = "00:00";
      if (st) st.textContent = "Playback stopped";
    });

    const checkBtn = root.querySelector("#dict-check-btn");
    checkBtn.addEventListener("click", async () => {
      const answers = {};
      root.querySelectorAll("[data-blank-id]").forEach((inp) => {
        answers[inp.dataset.blankId] = inp.value;
      });
      const box = root.querySelector("#dict-result");
      setBtnBusy(checkBtn, true, "Checking…");
      try {
        const res = await api("/api/v1/learn/dictation/check", {
          method: "POST",
          body: { drillId: d.id, answers }
        });
        box.innerHTML = `
          <div class="alert ${res.scorePct >= 75 ? "alert-green" : "alert-amber"}">
            <strong class="tabular">Dictation Score: ${res.correct}/${res.total} (${res.scorePct}%)</strong>
          </div>
          <div>
            ${res.items.map((it) => {
              const badge =
                it.status === "exact"
                  ? `<span class="pill green">Exact Match</span>`
                  : it.status === "missing_unit"
                    ? `<span class="pill amber">Missing Unit</span>`
                    : it.status === "close_spelling"
                      ? `<span class="pill amber">Close Spelling</span>`
                      : `<span class="pill red">Missed</span>`;
              return `
                <div class="list-row-col">
                  <div class="row-between">
                    <strong>${esc(it.label)}</strong>
                    ${badge}
                  </div>
                  <div class="small">Your answer: <code>${esc(it.userAnswer || "(blank)")}</code> · Accepted: <strong>${esc(it.canonical)}</strong></div>
                  <div class="muted small">${esc(it.tip)}</div>
                </div>
              `;
            }).join("")}
          </div>
        `;
        await afterDrill();
      } catch (err) {
        box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
      } finally {
        setBtnBusy(checkBtn, false);
      }
    });
  }

  // -------------------------------------------------------------------------
  // 3. Writing Craft Lab (Keep-vs-Cut Triage, Opening Purpose, Register Clinic)
  // -------------------------------------------------------------------------
  function renderWritingCraft(root) {
    root.innerHTML = `
      <div class="card">
        <div class="row-between" style="margin-bottom:14px;">
          <div>
            <h3 class="section-title">Writing Craft Lab</h3>
            <div class="muted small">The 3 exact clinical writing skills that lift letters from Grade C+ (320) to Grade B (380+).</div>
          </div>
          <div class="segmented-control" role="tablist" aria-label="Writing craft modules" style="min-width:270px; max-width:100%;">
            <button type="button" class="seg-btn ${writingCraftMode === "triage" ? "active" : ""}" data-wc="triage" role="tab" aria-selected="${writingCraftMode === "triage"}">Triage</button>
            <button type="button" class="seg-btn ${writingCraftMode === "purpose" ? "active" : ""}" data-wc="purpose" role="tab" aria-selected="${writingCraftMode === "purpose"}">Opening</button>
            <button type="button" class="seg-btn ${writingCraftMode === "register" ? "active" : ""}" data-wc="register" role="tab" aria-selected="${writingCraftMode === "register"}">Register</button>
          </div>
        </div>
        <div id="wc-body"></div>
      </div>
    `;
    root.querySelectorAll("[data-wc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        writingCraftMode = btn.dataset.wc;
        render();
      });
    });

    const body = root.querySelector("#wc-body");
    if (writingCraftMode === "triage") renderTriage(body);
    else if (writingCraftMode === "purpose") renderPurpose(body);
    else renderRegister(body);
  }

  function renderTriage(el) {
    const drills = catalog.triageDrills;
    const d = drills[selectedIdx.triage] ?? drills[0];
    const picks = {};
    el.innerHTML = `
      ${renderDrillNavBar({
        title: esc(d.title),
        subtitle: `Recipient: ${esc(d.recipient)}`,
        selectId: "triage-select",
        prevId: "triage-prev-btn",
        nextId: "triage-next-btn",
        items: drills,
        selectedIndex: selectedIdx.triage,
        optionLabel: (item) => item.title,
        counterPrefix: "Case"
      })}
      <div class="row-between" style="margin-bottom:10px;">
        <div class="muted small">Classify every bullet as <strong>Safety</strong> (must include), <strong>Relevant</strong>, or <strong>Cut</strong> (noise).</div>
        <span class="pill neutral" id="triage-progress-pill">Classified 0/${d.bullets.length}</span>
      </div>
      <div id="triage-list">
        ${d.bullets.map((b) => `
          <div class="triage-row" data-bullet="${esc(b.id)}">
            <div style="font-size:13.5px; line-height:1.45;">${esc(b.text)}</div>
            <div class="triage-actions" role="group" aria-label="Classify bullet">
              <button type="button" class="tag-btn" data-bid="${esc(b.id)}" data-cat="safety_critical">Safety</button>
              <button type="button" class="tag-btn" data-bid="${esc(b.id)}" data-cat="relevant">Relevant</button>
              <button type="button" class="tag-btn" data-bid="${esc(b.id)}" data-cat="cut_irrelevant">Cut</button>
            </div>
          </div>
        `).join("")}
      </div>
      <div class="row" style="margin-top:12px;">
        <button type="button" class="btn btn-primary" id="triage-check-btn">Grade My Triage</button>
      </div>
      <div id="triage-result" style="margin-top:14px;"></div>
    `;
    const go = (delta) => {
      selectedIdx.triage = (selectedIdx.triage + delta + drills.length) % drills.length;
      render();
    };
    el.querySelector("#triage-select").addEventListener("change", (e) => {
      selectedIdx.triage = Number(e.target.value);
      render();
    });
    el.querySelector("#triage-prev-btn").addEventListener("click", () => go(-1));
    el.querySelector("#triage-next-btn").addEventListener("click", () => go(1));

    const progressPill = el.querySelector("#triage-progress-pill");
    el.querySelectorAll("[data-bid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bid = btn.dataset.bid;
        const cat = btn.dataset.cat;
        picks[bid] = cat;
        const row = el.querySelector(`[data-bullet="${bid}"]`);
        row.classList.remove("state-safety", "state-relevant", "state-cut");
        row.classList.add(cat === "safety_critical" ? "state-safety" : cat === "relevant" ? "state-relevant" : "state-cut");
        row.querySelectorAll(".tag-btn").forEach((b) => b.classList.remove("active-safety", "active-relevant", "active-cut"));
        btn.classList.add(cat === "safety_critical" ? "active-safety" : cat === "relevant" ? "active-relevant" : "active-cut");
        const count = Object.keys(picks).length;
        if (progressPill) {
          progressPill.textContent = `Classified ${count}/${d.bullets.length}`;
          progressPill.className = `pill ${count === d.bullets.length ? "green" : "neutral"}`;
        }
      });
    });

    const checkBtn = el.querySelector("#triage-check-btn");
    checkBtn.addEventListener("click", async () => {
      const box = el.querySelector("#triage-result");
      setBtnBusy(checkBtn, true, "Scoring triage…");
      try {
        const res = await api("/api/v1/learn/triage/check", {
          method: "POST",
          body: { drillId: d.id, picks }
        });
        box.innerHTML = `
          <div class="alert ${res.passed ? "alert-green" : "alert-amber"}">
            <strong class="tabular">Triage Accuracy: ${res.correct}/${res.total} (${res.scorePct}%)</strong> — ${res.passed ? "Sharp clinical filtering!" : "Missed items added to your Mistake Clinic."}
          </div>
          <div>
            ${res.items.map((it) => `
              <div class="list-row-col" style="padding-left:10px; border-left:3px solid ${it.correct ? "var(--green)" : "var(--red)"};">
                <div class="small"><strong>${it.correct ? "Correct" : "Missed"}</strong> · Expected: <code>${esc(it.expected)}</code> ${it.picked ? `(You picked: ${esc(it.picked)})` : "(Unclassified)"}</div>
                <div class="muted small">${esc(it.why)}</div>
              </div>
            `).join("")}
          </div>
        `;
        await afterDrill();
      } catch (err) {
        box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
      } finally {
        setBtnBusy(checkBtn, false);
      }
    });
  }

  function renderPurpose(el) {
    const drills = catalog.purposeDrills;
    const d = drills[selectedIdx.purpose] ?? drills[0];
    el.innerHTML = `
      ${renderDrillNavBar({
        title: esc(d.title),
        subtitle: `Recipient: ${esc(d.recipient)}`,
        selectId: "purp-select",
        prevId: "purp-prev-btn",
        nextId: "purp-next-btn",
        items: drills,
        selectedIndex: selectedIdx.purpose,
        optionLabel: (item) => item.title,
        counterPrefix: "Prompt"
      })}
      <div class="card-soft" style="margin-bottom:12px;">
        <div class="small"><strong>Clinical Brief:</strong> ${esc(d.patientSummary)}</div>
      </div>
      <div class="field">
        <div class="row-between">
          <label for="purp-input">Write Paragraph 1 (lead immediately with the requested clinical action)</label>
          <span class="pill neutral" id="purp-word-pill">0 words · target 25–45</span>
        </div>
        <textarea id="purp-input" rows="3" placeholder="I am writing to request…"></textarea>
      </div>
      <button type="button" class="btn btn-primary" id="purp-check-btn">Grade Opening Purpose (0–3)</button>
      <div id="purp-result" style="margin-top:14px;"></div>
    `;
    const go = (delta) => {
      selectedIdx.purpose = (selectedIdx.purpose + delta + drills.length) % drills.length;
      render();
    };
    el.querySelector("#purp-select").addEventListener("change", (e) => {
      selectedIdx.purpose = Number(e.target.value);
      render();
    });
    el.querySelector("#purp-prev-btn").addEventListener("click", () => go(-1));
    el.querySelector("#purp-next-btn").addEventListener("click", () => go(1));

    const inp = el.querySelector("#purp-input");
    const wordPill = el.querySelector("#purp-word-pill");
    inp.addEventListener("input", () => {
      const w = inp.value.trim() ? inp.value.trim().split(/\s+/).length : 0;
      if (wordPill) {
        wordPill.textContent = `${w} words · target 25–45`;
        wordPill.className = `pill ${w >= 25 && w <= 45 ? "green" : w > 55 ? "amber" : "neutral"}`;
      }
    });

    const checkBtn = el.querySelector("#purp-check-btn");
    const runCheck = async () => {
      const opening = inp.value.trim();
      const box = el.querySelector("#purp-result");
      if (!opening) {
        box.innerHTML = `<div class="alert alert-amber">Write your opening paragraph first.</div>`;
        return;
      }
      setBtnBusy(checkBtn, true, "Grading…");
      try {
        const res = await api("/api/v1/learn/purpose/check", {
          method: "POST",
          body: { drillId: d.id, opening }
        });
        box.innerHTML = `
          <div class="alert ${res.passed ? "alert-green" : "alert-amber"}">
            <strong class="tabular">Purpose Score: ${res.marks}/${res.fullMarks}</strong> (${res.wordCount} words)
            <ul style="margin:6px 0 6px 18px; padding:0;">${res.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
            <div class="small"><strong>Model Grade B Opening:</strong> ${esc(res.modelOpening)}</div>
          </div>
        `;
        await afterDrill();
      } catch (err) {
        box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
      } finally {
        setBtnBusy(checkBtn, false);
      }
    };
    checkBtn.addEventListener("click", runCheck);
    inp.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        runCheck();
      }
    });
  }

  function renderRegister(el) {
    const items = catalog.registerDrills;
    const item = items[selectedIdx.register] ?? items[0];
    el.innerHTML = `
      ${renderDrillNavBar({
        title: esc(item.issue),
        subtitle: "Pick the formal, natural Grade B clinical upgrade.",
        selectId: "reg-select",
        prevId: "reg-prev-btn",
        nextId: "reg-next-btn",
        items,
        selectedIndex: selectedIdx.register,
        optionLabel: (it, i) => `Sentence ${i + 1}: ${it.issue}`,
        counterPrefix: "Sentence"
      })}
      <div class="alert alert-red" style="margin-bottom:12px;">
        <strong>Flawed C+ Sentence:</strong> &ldquo;${esc(item.flawed)}&rdquo;
      </div>
      <div class="choice-list" id="reg-choices">
        ${item.options.map((o) => `
          <button type="button" class="choice-btn" data-key="${esc(o.key)}">
            <strong>${esc(o.key)}</strong>
            <span>${esc(o.text)}</span>
          </button>
        `).join("")}
      </div>
      <div id="reg-result" style="margin-top:14px;"></div>
    `;
    const go = (delta) => {
      selectedIdx.register = (selectedIdx.register + delta + items.length) % items.length;
      render();
    };
    el.querySelector("#reg-select").addEventListener("change", (e) => {
      selectedIdx.register = Number(e.target.value);
      render();
    });
    el.querySelector("#reg-prev-btn").addEventListener("click", () => go(-1));
    el.querySelector("#reg-next-btn").addEventListener("click", () => go(1));

    const choiceBtns = [...el.querySelectorAll("#reg-choices .choice-btn")];
    choiceBtns.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pick = btn.dataset.key;
        const box = el.querySelector("#reg-result");
        choiceBtns.forEach((b) => { b.disabled = true; });
        box.innerHTML = `<div class="muted small row"><span class="spinner"></span> Checking…</div>`;
        try {
          const res = await api("/api/v1/learn/register/check", {
            method: "POST",
            body: { itemId: item.id, pick }
          });
          choiceBtns.forEach((b) => {
            b.disabled = false;
            b.classList.remove("correct", "wrong");
            if (b.dataset.key === res.correctKey) b.classList.add("correct");
            else if (b.dataset.key === pick && !res.correct) b.classList.add("wrong");
          });
          box.innerHTML = `
            <div class="alert ${res.correct ? "alert-green" : "alert-amber"}">
              <strong>${res.correct ? "Spot on!" : `Best upgrade is ${esc(res.correctKey)}.`}</strong> ${esc(res.why)}
            </div>
          `;
          await afterDrill();
        } catch (err) {
          choiceBtns.forEach((b) => { b.disabled = false; });
          box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
        }
      });
    });
  }

  // -------------------------------------------------------------------------
  // 4. Medical Jargon -> Layperson Translation Trainer (Now Voice-First!)
  // -------------------------------------------------------------------------
  function renderTranslation(root) {
    const drills = catalog.translationDrills;
    const d = drills[selectedIdx.translation] ?? drills[0];
    root.innerHTML = `
      <div class="card">
        ${renderDrillNavBar({
          title: "Medical Jargon &rarr; Layperson",
          subtitle: "Translate chart terminology into warm, plain patient English for OET Speaking.",
          selectId: "tr-select",
          prevId: "tr-prev-btn",
          nextId: "tr-next-top",
          items: drills,
          selectedIndex: selectedIdx.translation,
          optionLabel: (item, i) => `Case ${i + 1}: ${item.clinicalTerm.slice(0, 38)}${item.clinicalTerm.length > 38 ? "…" : ""}`,
          counterPrefix: "Case"
        })}

        <div class="voice-stage">
          <span class="pill red" style="margin-bottom:8px;">Chart Terminology</span>
          <div style="font-family:var(--font-display); font-size:16.5px; font-weight:800; margin-bottom:6px; color:var(--ink);">${esc(d.clinicalTerm)}</div>
          <div class="muted small" style="margin-bottom:12px;"><strong>Scenario:</strong> ${esc(d.patientContext)}</div>

          <div class="voice-controls-bar" style="margin-top:0;">
            <div class="mic-orb-wrap">
              <button type="button" class="mic-orb mic-orb-sm" id="tr-mic-btn" aria-label="Speak your plain-English explanation" aria-pressed="false">${SVG_ICONS.mic}</button>
              <div class="mic-meta">
                <span class="mic-label" id="tr-mic-label">Speak to Patient</span>
                <span class="mic-sub" id="tr-mic-status">Practice aloud or type below</span>
              </div>
            </div>
            <div class="voice-live-strip" id="tr-live-strip">
              ${renderVuBarsHtml()}
              <span class="rec-timer" id="tr-rec-timer">00:00</span>
              <button type="button" class="btn btn-outline btn-sm" id="tr-rec-cancel" style="min-height:30px;padding:0 10px;">Cancel</button>
            </div>
          </div>
          <div id="tr-mic-recovery"></div>
        </div>

        <div class="field">
          <label for="tr-input">Your plain, reassuring everyday English explanation</label>
          <textarea id="tr-input" rows="3" placeholder="e.g. This gentle daily injection under the skin of your tummy helps prevent blood clots while your hip heals…"></textarea>
        </div>
        <div class="row-between">
          <button type="button" class="btn btn-primary" id="tr-check-btn">Check Plain-English Clarity</button>
          <button type="button" class="btn btn-outline btn-sm" id="tr-next-btn">Next Term &rarr;</button>
        </div>
        <div id="tr-result" style="margin-top:14px;"></div>
      </div>
    `;
    const go = (delta) => {
      selectedIdx.translation = (selectedIdx.translation + delta + drills.length) % drills.length;
      render();
    };
    root.querySelector("#tr-select").addEventListener("change", (e) => {
      selectedIdx.translation = Number(e.target.value);
      render();
    });
    root.querySelector("#tr-prev-btn").addEventListener("click", () => go(-1));
    root.querySelector("#tr-next-top").addEventListener("click", () => go(1));
    root.querySelector("#tr-next-btn").addEventListener("click", () => go(1));

    const inp = root.querySelector("#tr-input");
    const checkBtn = root.querySelector("#tr-check-btn");
    const resBox = root.querySelector("#tr-result");

    const runCheck = async () => {
      const response = inp.value.trim();
      if (!response) {
        resBox.innerHTML = `<div class="alert alert-amber">Speak or write your plain-English explanation first.</div>`;
        return;
      }
      setBtnBusy(checkBtn, true, "Checking clarity…");
      try {
        const res = await api("/api/v1/learn/translation/check", {
          method: "POST",
          body: { drillId: d.id, response }
        });
        resBox.innerHTML = `
          <div class="alert ${res.passed ? "alert-green" : "alert-amber"}">
            <div class="row-between"><strong class="tabular">Plain-English Score: ${res.scorePct}%</strong><span class="pill ${res.passed ? "green" : "amber"}">${res.passed ? "Jargon-Free" : "Refine"}</span></div>
            <div style="margin-top:5px;">${esc(res.feedback)}</div>
            ${res.jargonLeft?.length ? `<div class="small" style="margin-top:7px;"><strong>Flagged Jargon:</strong> ${res.jargonLeft.map((j) => `<span class="pill red">${esc(j)}</span>`).join(" ")}</div>` : ""}
          </div>
          <div class="coach-card">
            <div class="coach-card-head">AI Clinical Coach</div>
            <div class="small">${esc(res.aiCoachTip || res.feedback)}</div>
            <div class="coach-upgrade-quote">
              <div class="muted small" style="font-weight:700; margin-bottom:2px;">Model Patient Explanation</div>
              &ldquo;${esc(res.upgradedPhrase || res.modelPlainEnglish)}&rdquo;
            </div>
          </div>
        `;
        await afterDrill();
      } catch (err) {
        resBox.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
      } finally {
        setBtnBusy(checkBtn, false);
      }
    };

    activeVoiceCapture = createVoiceCapture({
      buttonEl: root.querySelector("#tr-mic-btn"),
      labelEl: root.querySelector("#tr-mic-label"),
      subEl: root.querySelector("#tr-mic-status"),
      liveStripEl: root.querySelector("#tr-live-strip"),
      vuBarsEl: root.querySelector("#tr-live-strip .vu-bars"),
      timerEl: root.querySelector("#tr-rec-timer"),
      cancelBtnEl: root.querySelector("#tr-rec-cancel"),
      recoveryHostEl: root.querySelector("#tr-mic-recovery"),
      fallbackInputEl: inp,
      idleLabel: "Speak to Patient",
      recordingLabel: "Stop & Transcribe",
      idleSub: "Practice aloud or type below",
      onAudioReady: async ({ audioBase64, mime }) => {
        try {
          const tr = await api("/api/v1/speaking/transcribe", {
            method: "POST",
            body: { audioBase64, mime }
          });
          if (inp && tr.transcript) inp.value = tr.transcript;
          activeVoiceCapture?.setSubText("Transcribed safely — checking plain English…");
          await runCheck();
        } catch (err) {
          activeVoiceCapture?.setSubText(err.message || "Could not transcribe.");
          window.showOetToast?.(err.message || "Transcription failed.", "error");
        }
      }
    });

    checkBtn.addEventListener("click", runCheck);
    inp.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        runCheck();
      }
    });
  }

  // -------------------------------------------------------------------------
  // 5. Reading Speed & Distractor-Trap Trainer
  // -------------------------------------------------------------------------
  function renderReadingTraps(root) {
    const drills = catalog.readingTrapDrills;
    const d = drills[selectedIdx.readingTraps] ?? drills[0];
    root.innerHTML = `
      <div class="card">
        ${renderDrillNavBar({
          title: "Reading Distractor-Trap Trainer",
          subtitle: "Spot OET Part B &amp; C traps (Quoted Critic, Wrong Scope, Extreme Words) and prove the exact evidence line.",
          selectId: "trap-select",
          prevId: "trap-prev-btn",
          nextId: "trap-next-top",
          items: drills,
          selectedIndex: selectedIdx.readingTraps,
          optionLabel: (item) => item.title
        })}

        <div class="card-soft" style="margin-bottom:14px;">
          <span class="pill blue" style="margin-bottom:8px;">OET Reading Part ${esc(d.part)}</span>
          <p id="trap-passage" style="margin:4px 0 0; font-size:14.5px; line-height:1.65;">${esc(d.passage)}</p>
        </div>

        <div style="font-weight:700; margin-bottom:10px;">${esc(d.question)}</div>
        <div class="choice-list" id="trap-choices">
          ${d.options.map((o) => `
            <button type="button" class="choice-btn" data-key="${esc(o.key)}">
              <strong>${esc(o.key)}</strong>
              <span>${esc(o.text)}</span>
            </button>
          `).join("")}
        </div>
        <div class="row" style="margin-top:12px;">
          <button type="button" class="btn btn-outline btn-sm" id="trap-next-btn">Next Trap Drill &rarr;</button>
        </div>
        <div id="trap-result" style="margin-top:14px;"></div>
      </div>
    `;
    const go = (delta) => {
      selectedIdx.readingTraps = (selectedIdx.readingTraps + delta + drills.length) % drills.length;
      render();
    };
    root.querySelector("#trap-select").addEventListener("change", (e) => {
      selectedIdx.readingTraps = Number(e.target.value);
      render();
    });
    root.querySelector("#trap-prev-btn").addEventListener("click", () => go(-1));
    root.querySelector("#trap-next-top").addEventListener("click", () => go(1));
    root.querySelector("#trap-next-btn").addEventListener("click", () => go(1));

    const choiceBtns = [...root.querySelectorAll("#trap-choices .choice-btn")];
    choiceBtns.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pick = btn.dataset.key;
        const box = root.querySelector("#trap-result");
        choiceBtns.forEach((b) => { b.disabled = true; });
        box.innerHTML = `<div class="muted small row"><span class="spinner"></span> Checking evidence…</div>`;
        try {
          const res = await api("/api/v1/learn/reading-trap/check", {
            method: "POST",
            body: { drillId: d.id, pick }
          });
          const pEl = root.querySelector("#trap-passage");
          const safePass = esc(d.passage);
          const safeQuote = esc(res.evidenceQuote);
          pEl.innerHTML = safePass.replace(safeQuote, `<span class="evidence-hl">${safeQuote}</span>`);

          choiceBtns.forEach((b) => {
            b.disabled = false;
            b.classList.remove("correct", "wrong");
            if (b.dataset.key === res.correctKey) b.classList.add("correct");
            else if (b.dataset.key === pick && !res.correct) b.classList.add("wrong");
          });
          box.innerHTML = `
            <div class="alert ${res.correct ? "alert-green" : "alert-amber"}">
              <strong>${res.correct ? "Trap Avoided!" : "Distractor Trap Caught You"}</strong> — ${esc(res.chosenFeedback)}
            </div>
            <div>
              ${res.allOptions.map((o) => `
                <div class="list-row-col">
                  <div class="row">
                    <strong>${esc(o.key)}</strong>
                    ${o.trapType ? `<span class="pill red">${esc(o.trapType)}</span>` : `<span class="pill green">Correct Evidence</span>`}
                  </div>
                  <div class="muted small">${esc(o.trapWhy)}</div>
                </div>
              `).join("")}
            </div>
          `;
          await afterDrill();
        } catch (err) {
          choiceBtns.forEach((b) => { b.disabled = false; });
          box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
        }
      });
    });
  }

  // -------------------------------------------------------------------------
  // 6. Concept Explainers (2-Min Guided Mini-Lessons + Crux Checks)
  // -------------------------------------------------------------------------
  function renderLessons(root) {
    const lessons = catalog.conceptLessons;
    const l = lessons[selectedIdx.lessons] ?? lessons[0];
    root.innerHTML = `
      <div class="card">
        ${renderDrillNavBar({
          title: "2-Minute OET Rules",
          subtitle: "Master how official OET assessors award Grade B, then lock it in with one crux check.",
          selectId: "lesson-select",
          prevId: "lesson-prev-btn",
          nextId: "lesson-next-top",
          items: lessons,
          selectedIndex: selectedIdx.lessons,
          optionLabel: (item) => `[${item.subtest.toUpperCase()}] ${item.title}`,
          counterPrefix: "Lesson"
        })}

        <div class="card-soft" style="margin-bottom:14px;">
          <div class="row" style="margin-bottom:8px;">
            <span class="pill">${esc(l.subtest.toUpperCase())}</span>
            <span class="pill neutral">${l.minutes} min read</span>
          </div>
          <h4 style="margin:0 0 6px; font-family:var(--font-display); font-size:16px;">${esc(l.title)}</h4>
          <p style="margin:0 0 8px; font-size:14px;"><strong>Core Rule:</strong> ${esc(l.coreRule)}</p>
          <ul style="margin:0 0 10px 18px; padding:0; font-size:13.5px;">
            ${l.bullets.map((b) => `<li style="margin-bottom:4px;">${esc(b)}</li>`).join("")}
          </ul>
          <div class="diff-grid">
            <div class="diff-before"><strong>Common C+ Mistake:</strong><br/>${esc(l.beforeAfter.before)}</div>
            <div class="diff-after"><strong>Grade B Strategy:</strong><br/>${esc(l.beforeAfter.after)}</div>
          </div>
        </div>

        <div style="font-weight:700; margin-bottom:10px;">Crux Check: ${esc(l.checkQuestion)}</div>
        <div class="choice-list" id="lesson-choices">
          ${l.checkOptions.map((o) => `
            <button type="button" class="choice-btn" data-key="${esc(o.key)}">
              <strong>${esc(o.key)}</strong>
              <span>${esc(o.text)}</span>
            </button>
          `).join("")}
        </div>
        <div class="row" style="margin-top:12px;">
          <button type="button" class="btn btn-outline btn-sm" id="lesson-next-btn">Next Mini-Lesson &rarr;</button>
        </div>
        <div id="lesson-result" style="margin-top:14px;"></div>
      </div>
    `;
    const go = (delta) => {
      selectedIdx.lessons = (selectedIdx.lessons + delta + lessons.length) % lessons.length;
      render();
    };
    root.querySelector("#lesson-select").addEventListener("change", (e) => {
      selectedIdx.lessons = Number(e.target.value);
      render();
    });
    root.querySelector("#lesson-prev-btn").addEventListener("click", () => go(-1));
    root.querySelector("#lesson-next-top").addEventListener("click", () => go(1));
    root.querySelector("#lesson-next-btn").addEventListener("click", () => go(1));

    const choiceBtns = [...root.querySelectorAll("#lesson-choices .choice-btn")];
    choiceBtns.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pick = btn.dataset.key;
        const box = root.querySelector("#lesson-result");
        choiceBtns.forEach((b) => { b.disabled = true; });
        box.innerHTML = `<div class="muted small row"><span class="spinner"></span> Checking…</div>`;
        try {
          const res = await api("/api/v1/learn/lesson/check", {
            method: "POST",
            body: { lessonId: l.id, pick }
          });
          choiceBtns.forEach((b) => {
            b.disabled = false;
            b.classList.remove("correct", "wrong");
            if (b.dataset.key === res.correctKey) b.classList.add("correct");
            else if (b.dataset.key === pick && !res.correct) b.classList.add("wrong");
          });
          box.innerHTML = `
            <div class="alert ${res.correct ? "alert-green" : "alert-amber"}">
              <strong>${res.correct ? "Concept Mastered!" : `Correct answer: ${esc(res.correctKey)}`}</strong> — ${esc(res.explanation)}
            </div>
          `;
          await afterDrill();
        } catch (err) {
          choiceBtns.forEach((b) => { b.disabled = false; });
          box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
        }
      });
    });
  }

  // -------------------------------------------------------------------------
  // 7. Mistake Clinic (Auto-populated across every drill & mock)
  // -------------------------------------------------------------------------
  function renderMistakes(root) {
    const open = mistakesData.open ?? [];
    const repaired = mistakesData.repaired ?? [];
    root.innerHTML = `
      <div class="card">
        <div class="row-between" style="margin-bottom:14px;">
          <div>
            <h3 class="section-title">Personal Mistake Clinic</h3>
            <div class="muted small">Every missed item, safety omission, or distractor trap lands here until you repair it.</div>
          </div>
          <span class="pill ${open.length ? "amber" : "green"}">${open.length} Open · ${repaired.length} Repaired</span>
        </div>

        ${
          open.length === 0
            ? `<div class="alert alert-green" style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px;">
                 <span>Zero open mistakes! Keep sharpening your edges with a quick studio drill.</span>
                 <div class="row">
                   <button type="button" class="btn btn-primary btn-sm" id="clinic-go-pron">Practice Pronunciation</button>
                   <button type="button" class="btn btn-outline btn-sm" id="clinic-go-traps">Try Reading Traps</button>
                 </div>
               </div>`
            : `<div>
                ${open.map((m) => `
                  <div class="list-row-col" style="padding-left:12px; border-left:3.5px solid var(--amber);">
                    <div class="row-between">
                      <div class="row">
                        <span class="pill">${esc(m.subtest.toUpperCase())}</span>
                        <span class="meta-eyebrow">${esc(m.mistakeType.replace(/_/g, " "))}</span>
                        ${m.timesSeen > 1 ? `<span class="pill red">Seen ${m.timesSeen}x</span>` : ""}
                      </div>
                      <button type="button" class="btn btn-primary btn-sm" data-repair-id="${esc(m.id)}">Mark Repaired</button>
                    </div>
                    <div style="font-weight:700; font-size:14px;">${esc(m.prompt)}</div>
                    <div class="small"><strong>Your response:</strong> ${esc(m.userResponse)}</div>
                    <div class="small" style="color:var(--green);"><strong>Grade B Fix:</strong> ${esc(m.correction)}</div>
                    <div class="muted small">${esc(m.explanation)}</div>
                  </div>
                `).join("")}
              </div>`
        }

        ${
          repaired.length > 0
            ? `<details style="margin-top:14px;">
                 <summary class="muted small" style="cursor:pointer; font-weight:700;">View ${repaired.length} Repaired Mistake(s)</summary>
                 <div style="margin-top:8px;">
                   ${repaired.slice(0, 10).map((m) => `
                     <div class="list-row-col small" style="opacity:0.85;">
                       <div><span class="pill green">Repaired</span> <strong>${esc(m.prompt)}</strong></div>
                       <div class="muted">${esc(m.correction)}</div>
                     </div>
                   `).join("")}
                 </div>
               </details>`
            : ""
        }
      </div>
    `;

    root.querySelector("#clinic-go-pron")?.addEventListener("click", () => setTrainer("pronunciation"));
    root.querySelector("#clinic-go-traps")?.addEventListener("click", () => setTrainer("reading-traps"));

    root.querySelectorAll("[data-repair-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        setBtnBusy(btn, true, "Saving…");
        try {
          await api(`/api/v1/learn/mistakes/${btn.dataset.repairId}/repair`, { method: "POST", body: {} });
          window.showOetToast?.("Marked repaired!");
          await afterDrill();
          render();
        } catch (err) {
          setBtnBusy(btn, false);
          window.showOetToast?.(err.message || "Could not mark mistake repaired right now.", "error");
        }
      });
    });
  }

  async function afterDrill() {
    mistakesData = await api("/api/v1/learn/mistakes");
    updateMistakeCountBadge();
    if (onDataChanged) await onDataChanged();
  }

  function openSkill(nodeOrSpec) {
    const node = typeof nodeOrSpec === "string" ? nodeOrSpec : String(nodeOrSpec?.node ?? "");
    if (!catalog) {
      setTrainer("pronunciation");
      return;
    }
    if (node === "writing-purpose") {
      writingCraftMode = "purpose";
      setTrainer("writing-craft");
      return;
    }
    if (node === "writing-case-note-selection" || node === "writing-conciseness") {
      writingCraftMode = "triage";
      setTrainer("writing-craft");
      return;
    }
    if (node === "writing-clinical-tone") {
      writingCraftMode = "register";
      setTrainer("writing-craft");
      return;
    }
    if (node === "speaking-jargon" || node === "unexplained_jargon") {
      setTrainer("translation");
      return;
    }
    if (node === "speaking-relationship-empathy") {
      const idx = catalog.pronunciationDrills.findIndex((p) => p.kind === "empathy_opener");
      if (idx >= 0) selectedIdx.pronunciation = idx;
      setTrainer("pronunciation");
      return;
    }
    if (node.startsWith("speaking-")) {
      const idx = catalog.pronunciationDrills.findIndex((p) => p.kind === "medical_stress");
      if (idx >= 0) selectedIdx.pronunciation = idx;
      setTrainer("pronunciation");
      return;
    }
    if (node === "reading-part-a-scanning") {
      const idx = catalog.conceptLessons.findIndex((l) => l.subtest === "reading");
      if (idx >= 0) selectedIdx.lessons = idx;
      setTrainer("lessons");
      return;
    }
    if (node === "reading-part-b-workplace-gist" || node === "reading-part-c-inference") {
      const targetPart = node.includes("part-b") ? "B" : "C";
      const idx = catalog.readingTrapDrills.findIndex((t) => t.part === targetPart);
      if (idx >= 0) selectedIdx.readingTraps = idx;
      setTrainer("reading-traps");
      return;
    }
    if (node === "listening-part-a-consultation-notes") {
      setTrainer("dictation");
      return;
    }
    if (node.startsWith("listening-")) {
      const idx = catalog.conceptLessons.findIndex((l) => l.subtest === "listening");
      if (idx >= 0) selectedIdx.lessons = idx;
      setTrainer("lessons");
      return;
    }
    if (node === "mistakes") {
      setTrainer("mistakes");
      return;
    }
    setTrainer("pronunciation");
  }

  return { init, refresh, setTrainer, openSkill };
}
