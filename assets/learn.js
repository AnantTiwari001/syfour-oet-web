/**
 * Learn Studio ES Module — 6 purpose-built OET skill trainers + Mistake Clinic.
 * Clean, zero-bundler vanilla JS using `/api/v1/learn/*`.
 */

export function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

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
 * Plays real multi-voice cached WAV audio via `/api/v1/audio/synthesize` when live TTS
 * is enabled, and seamlessly falls back to distinct-pitch browser speechSynthesis offline.
 */
export function playClinicalAudio({ api, trackId, text, dialogue, rate = 1.0, onStatus, onDone }) {
  let stopped = false;
  let audioEl = null;
  let speechHandle = null;

  (async () => {
    try {
      if (onStatus) onStatus("Loading clinical audio…");
      const res = await api("/api/v1/audio/synthesize", {
        method: "POST",
        body: { trackId, ...(text ? { text } : {}), ...(dialogue ? { dialogue } : {}) }
      });
      if (stopped) return;
      if (res.audioBase64) {
        audioEl = new Audio(`data:${res.mime || "audio/wav"};base64,${res.audioBase64}`);
        audioEl.playbackRate = rate;
        audioEl.onended = () => {
          if (!stopped && onDone) onDone();
        };
        audioEl.onerror = () => {
          if (!stopped && onDone) onDone();
        };
        if (onStatus) onStatus(res.cached ? "Playing cached studio audio…" : "Playing AI studio audio…");
        await audioEl.play();
        return;
      }
    } catch {
      /* fallback cleanly to browser speech synthesis */
    }
    if (stopped) return;
    if (dialogue && dialogue.length) {
      speechHandle = speakDialogue(
        dialogue,
        rate,
        (i, total, line) => {
          if (onStatus) onStatus(`Playing line ${i + 1}/${total} (${line.speaker})…`);
        },
        () => {
          if (!stopped && onDone) onDone();
        }
      );
    } else if (text) {
      if (onStatus) onStatus("Playing voice prompt…");
      speakText(text, rate, () => {
        if (!stopped && onDone) onDone();
      });
    } else if (onDone) {
      onDone();
    }
  })();

  return {
    stop: () => {
      stopped = true;
      if (audioEl) {
        audioEl.pause();
        audioEl = null;
      }
      if (speechHandle) speechHandle.stop();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    }
  };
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
  let mediaRecorder = null;
  let activeStream = null;
  let recordingCanceled = false;
  let recordedChunks = [];

  function stopActiveMedia() {
    if (activeSpeech) {
      activeSpeech.stop();
      activeSpeech = null;
    }
    if (mediaRecorder) {
      recordingCanceled = true;
      try {
        if (mediaRecorder.state !== "inactive") mediaRecorder.stop();
      } catch { /* ignore */ }
      mediaRecorder = null;
    }
    if (activeStream) {
      activeStream.getTracks().forEach((t) => t.stop());
      activeStream = null;
    }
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
      btn.classList.toggle("active", btn.dataset.trainer === name);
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
      root.innerHTML = `<div class="card"><div class="muted">Loading Learn Studio…</div></div>`;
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
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <h3 class="section-title">Pronunciation, Medical Word Stress &amp; Empathy Openers</h3>
            <div class="muted">Accent-tolerant for Nepali &amp; South Asian English — focuses on clear syllable stress and warm patient openings.</div>
          </div>
          <select id="pron-select" style="width:auto; max-width:100%;">
            ${drills.map((item, i) => `<option value="${i}" ${i === selectedIdx.pronunciation ? "selected" : ""}>${esc(item.title)}</option>`).join("")}
          </select>
        </div>

        <div class="audio-deck">
          <div class="row" style="margin-bottom:8px;">
            <span class="pill ${d.kind === "medical_stress" ? "blue" : "amber"}">${d.kind === "medical_stress" ? "Medical Word Stress" : "10-Second Empathy Opener"}</span>
            ${d.ipaHint ? `<span class="pill neutral">${esc(d.ipaHint)}</span>` : ""}
          </div>
          <div style="font-size:15.5px; font-weight:700; margin-bottom:8px; color:var(--ink);">${esc(d.termOrPrompt)}</div>
          ${d.stressGuide ? `<div class="stress-guide-box">Stress guide: ${esc(d.stressGuide)}</div>` : ""}
          ${d.targetSentence ? `<div class="muted" style="margin-bottom:10px;"><strong>Target sentence to speak aloud:</strong> "${esc(d.targetSentence)}"</div>` : ""}
          ${d.patientCue ? `<div class="alert alert-amber" style="margin-bottom:10px;"><strong>Patient says:</strong> "${esc(d.patientCue)}"</div>` : ""}
          <div class="row">
            <button class="btn btn-primary btn-sm" id="pron-listen-btn">Listen to Audio Prompt</button>
            <button class="btn btn-outline btn-sm" id="pron-mic-btn">Record Voice (Zero-Disk)</button>
            <span class="muted small" id="pron-mic-status"></span>
          </div>
          <div class="muted small" style="margin-top:9px;">Clinical Tip: ${esc(d.clinicalTip)}</div>
        </div>

        <div class="field">
          <label for="pron-input">${d.kind === "medical_stress" ? "Spoken transcript (record or type to practice)" : "Your 10-second empathetic opening response"}</label>
          <textarea id="pron-input" rows="3" placeholder="${d.kind === "medical_stress" ? "Speak aloud or type the target sentence..." : "Validate their emotion first before giving medical facts..."}"></textarea>
        </div>
        <div class="row">
          <button class="btn btn-primary" id="pron-check-btn">Check Clarity &amp; Stress</button>
          <button class="btn btn-outline btn-sm" id="pron-next-btn">Next Drill &rarr;</button>
        </div>
        <div id="pron-result" style="margin-top:12px;"></div>
      </div>
    `;

    root.querySelector("#pron-select").addEventListener("change", (e) => {
      selectedIdx.pronunciation = Number(e.target.value);
      render();
    });
    root.querySelector("#pron-next-btn").addEventListener("click", () => {
      selectedIdx.pronunciation = (selectedIdx.pronunciation + 1) % drills.length;
      render();
    });
    root.querySelector("#pron-listen-btn").addEventListener("click", () => {
      if (activeSpeech) activeSpeech.stop();
      activeSpeech = playClinicalAudio({
        api,
        trackId: d.patientCue ? d.id : `${d.id}:model`,
        text: d.targetSentence || d.patientCue || d.termOrPrompt,
        rate: 0.92
      });
    });

    const micBtn = root.querySelector("#pron-mic-btn");
    const micStatus = root.querySelector("#pron-mic-status");
    micBtn.addEventListener("click", async () => {
      if (mediaRecorder && mediaRecorder.state === "recording") {
        recordingCanceled = false;
        mediaRecorder.stop();
        micBtn.classList.remove("is-recording");
        micBtn.textContent = "Record Voice (Zero-Disk)";
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        activeStream = stream;
        recordedChunks = [];
        recordingCanceled = false;
        const recorder = new MediaRecorder(stream);
        mediaRecorder = recorder;
        recorder.ondataavailable = (ev) => {
          if (ev.data.size) recordedChunks.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          if (activeStream === stream) activeStream = null;
          if (mediaRecorder === recorder) mediaRecorder = null;
          micBtn.classList.remove("is-recording");
          if (recordingCanceled) return;
          const blob = new Blob(recordedChunks, { type: recorder.mimeType || "audio/webm" });
          const reader = new FileReader();
          reader.onloadend = async () => {
            if (recordingCanceled) return;
            const b64 = String(reader.result || "").split(",")[1] || "";
            if (micStatus) micStatus.textContent = "Transcribing in memory (zero disk storage)...";
            try {
              const res = await api("/api/v1/learn/pronunciation/check", {
                method: "POST",
                body: { drillId: d.id, audioBase64: b64, mime: blob.type || "audio/webm" }
              });
              const inp = root.querySelector("#pron-input");
              const resBox = root.querySelector("#pron-result");
              if (!inp || !resBox) return;
              inp.value = res.transcript;
              if (micStatus) micStatus.textContent = "Transcribed safely (not saved on disk).";
              renderPronResult(resBox, res);
              await afterDrill();
            } catch (err) {
              if (micStatus) micStatus.textContent = err.message;
            }
          };
          reader.readAsDataURL(blob);
        };
        recorder.start();
        micBtn.classList.add("is-recording");
        micBtn.textContent = "Stop Recording";
        micStatus.textContent = "Listening... speak clearly now.";
      } catch {
        micStatus.textContent = "Microphone unavailable — type your spoken sentence below to check.";
      }
    });

    root.querySelector("#pron-check-btn").addEventListener("click", async () => {
      const transcript = root.querySelector("#pron-input").value.trim();
      const box = root.querySelector("#pron-result");
      if (!transcript) {
        box.innerHTML = `<div class="alert alert-amber">Record your voice or type your spoken phrase first.</div>`;
        return;
      }
      box.innerHTML = `<div class="muted">Checking...</div>`;
      try {
        const res = await api("/api/v1/learn/pronunciation/check", {
          method: "POST",
          body: { drillId: d.id, transcript }
        });
        renderPronResult(box, res);
        await afterDrill();
      } catch (err) {
        box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
      }
    });
  }

  function renderPronResult(el, res) {
    el.innerHTML = `
      <div class="alert ${res.passed ? "alert-green" : "alert-amber"}">
        <div class="row-between" style="margin-bottom:5px;">
          <strong class="tabular">${res.passed ? "Clear & Ready!" : "Needs Another Rep"} — Clarity ${res.clarityPct}%</strong>
          <span class="pill ${res.passed ? "green" : "amber"}">${res.passed ? "PASS" : "Added to Mistake Clinic"}</span>
        </div>
        <div>${esc(res.feedback)}</div>
        ${res.missingTerms?.length ? `<div class="small" style="margin-top:6px;"><strong>Focus on:</strong> ${esc(res.missingTerms.join(", "))}</div>` : ""}
      </div>
      <div class="coach-card">
        <div class="coach-card-head">AI Clinical Coach</div>
        <div class="small">${esc(res.aiCoachTip || res.feedback)}</div>
        <div class="coach-upgrade-quote">
          <div class="muted small" style="font-weight:700; margin-bottom:2px;">Model / Grade B Upgraded Phrase</div>
          "${esc(res.upgradedPhrase || res.modelPhrase)}"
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
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <h3 class="section-title">Listening &rarr; Writing Lab (Clinical Dictation)</h3>
            <div class="muted">${esc(d.focus)}</div>
          </div>
          <select id="dict-select" style="width:auto; max-width:100%;">
            ${drills.map((item, i) => `<option value="${i}" ${i === selectedIdx.dictation ? "selected" : ""}>${esc(item.title)}</option>`).join("")}
          </select>
        </div>

        <div class="audio-deck">
          <div style="font-weight:700; margin-bottom:8px; color:var(--ink);">${esc(d.context)}</div>
          <div class="row" style="margin-bottom:8px;">
            <button class="btn btn-primary btn-sm" id="dict-play-btn">Play Clinical Audio (${dictationSpeed}x)</button>
            <button class="btn btn-outline btn-sm" id="dict-stop-btn">Stop</button>
            <div class="speed-group" role="group" aria-label="Playback speed">
              ${[0.85, 1.0, 1.15].map((sp) => `<button class="tag-btn ${dictationSpeed === sp ? "active-relevant" : ""}" data-speed="${sp}">${sp}x</button>`).join("")}
            </div>
            <button class="btn btn-outline btn-sm" id="dict-toggle-script">Toggle Transcript</button>
          </div>
          <div class="muted small" id="dict-play-status">Press Play and type exact doses, units, and timings into the notes below.</div>
          <div id="dict-script" class="hidden" style="margin-top:10px; border-top:1px solid var(--line); padding-top:10px;">
            ${d.dialogue.map((l) => `<div class="small" style="margin-bottom:4px;"><strong>${esc(l.speaker)}:</strong> ${esc(l.line)}</div>`).join("")}
          </div>
        </div>

        <div class="grid-2">
          ${d.blanks.map((b, idx) => `
            <div class="field">
              <label for="dict-ans-${esc(b.id)}">${idx + 1}. ${esc(b.label)} ${b.unitRequired ? `<span class="pill neutral">Include unit (${esc(b.unitRequired)})</span>` : ""}</label>
              <input type="text" id="dict-ans-${esc(b.id)}" data-blank-id="${esc(b.id)}" placeholder="Type exact clinical note..." autocomplete="off" />
            </div>
          `).join("")}
        </div>

        <div class="row" style="margin-top:6px;">
          <button class="btn btn-primary" id="dict-check-btn">Check Spelling &amp; Units</button>
          <button class="btn btn-outline btn-sm" id="dict-next-btn">Next Dictation &rarr;</button>
        </div>
        <div id="dict-result" style="margin-top:12px;"></div>
      </div>
    `;

    root.querySelector("#dict-select").addEventListener("change", (e) => {
      selectedIdx.dictation = Number(e.target.value);
      render();
    });
    root.querySelector("#dict-next-btn").addEventListener("click", () => {
      selectedIdx.dictation = (selectedIdx.dictation + 1) % drills.length;
      render();
    });
    root.querySelectorAll("[data-speed]").forEach((btn) => {
      btn.addEventListener("click", () => {
        dictationSpeed = Number(btn.dataset.speed);
        root.querySelectorAll("[data-speed]").forEach((b) => {
          b.classList.toggle("active-relevant", Number(b.dataset.speed) === dictationSpeed);
        });
        const playBtn = root.querySelector("#dict-play-btn");
        if (playBtn) playBtn.textContent = `Play Clinical Audio (${dictationSpeed}x)`;
      });
    });
    root.querySelector("#dict-toggle-script").addEventListener("click", () => {
      root.querySelector("#dict-script").classList.toggle("hidden");
    });
    root.querySelector("#dict-play-btn").addEventListener("click", () => {
      const st = root.querySelector("#dict-play-status");
      if (activeSpeech) activeSpeech.stop();
      activeSpeech = playClinicalAudio({
        api,
        trackId: d.id,
        dialogue: d.dialogue,
        rate: dictationSpeed,
        onStatus: (msg) => {
          st.textContent = msg;
        },
        onDone: () => {
          st.textContent = "Audio finished. Check your spelling and units below.";
        }
      });
    });
    root.querySelector("#dict-stop-btn").addEventListener("click", () => {
      if (activeSpeech) activeSpeech.stop();
      root.querySelector("#dict-play-status").textContent = "Playback stopped.";
    });

    root.querySelector("#dict-check-btn").addEventListener("click", async () => {
      const answers = {};
      root.querySelectorAll("[data-blank-id]").forEach((inp) => {
        answers[inp.dataset.blankId] = inp.value;
      });
      const box = root.querySelector("#dict-result");
      box.innerHTML = `<div class="muted">Checking dictation...</div>`;
      try {
        const res = await api("/api/v1/learn/dictation/check", {
          method: "POST",
          body: { drillId: d.id, answers }
        });
        box.innerHTML = `
          <div class="alert ${res.scorePct >= 75 ? "alert-green" : "alert-amber"}">
            <strong>Dictation Score: ${res.correct}/${res.total} (${res.scorePct}%)</strong>
          </div>
          ${res.items.map((it) => {
            const badge =
              it.status === "exact"
                ? `<span class="pill green">Exact Match</span>`
                : it.status === "missing_unit"
                  ? `<span class="pill amber">Missing Unit!</span>`
                  : it.status === "close_spelling"
                    ? `<span class="pill amber">Close Spelling</span>`
                    : `<span class="pill red">Missed</span>`;
            return `
              <div class="card-soft" style="margin-bottom:8px;">
                <div class="row-between">
                  <strong>${esc(it.label)}</strong>
                  ${badge}
                </div>
                <div class="small" style="margin-top:4px;">Your answer: <code>${esc(it.userAnswer || "(blank)")}</code> &nbsp;|&nbsp; Accepted: <strong>${esc(it.canonical)}</strong></div>
                <div class="muted small" style="margin-top:3px;">${esc(it.tip)}</div>
              </div>
            `;
          }).join("")}
        `;
        await afterDrill();
      } catch (err) {
        box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
      }
    });
  }

  // -------------------------------------------------------------------------
  // 3. Writing Craft Lab (Keep-vs-Cut Triage, Opening Purpose, Register Clinic)
  // -------------------------------------------------------------------------
  function renderWritingCraft(root) {
    root.innerHTML = `
      <div class="card">
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <h3 class="section-title">Writing Craft Lab</h3>
            <div class="muted">Master the 3 exact skills that move letters from Grade C+ (320) to Grade B (380+).</div>
          </div>
          <div class="row">
            <button class="btn btn-sm ${writingCraftMode === "triage" ? "btn-primary" : "btn-outline"}" data-wc="triage">A. Keep vs. Cut Triage</button>
            <button class="btn btn-sm ${writingCraftMode === "purpose" ? "btn-primary" : "btn-outline"}" data-wc="purpose">B. Opening Purpose</button>
            <button class="btn btn-sm ${writingCraftMode === "register" ? "btn-primary" : "btn-outline"}" data-wc="register">C. Register &amp; Grammar</button>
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
      <div class="row-between" style="margin-bottom:10px;">
        <div><strong>${esc(d.title)}</strong><div class="muted small">Recipient: ${esc(d.recipient)}</div></div>
        <select id="triage-select" style="width:auto; max-width:100%;">
          ${drills.map((item, i) => `<option value="${i}" ${i === selectedIdx.triage ? "selected" : ""}>${esc(item.title)}</option>`).join("")}
        </select>
      </div>
      <div id="triage-list">
        ${d.bullets.map((b) => `
          <div class="triage-row" data-bullet="${esc(b.id)}">
            <div style="font-size:13.5px;">${esc(b.text)}</div>
            <div class="triage-actions">
              <button class="tag-btn" data-bid="${esc(b.id)}" data-cat="safety_critical">Safety-Critical (Must Include)</button>
              <button class="tag-btn" data-bid="${esc(b.id)}" data-cat="relevant">Relevant Context</button>
              <button class="tag-btn" data-bid="${esc(b.id)}" data-cat="cut_irrelevant">Cut (Irrelevant Noise)</button>
            </div>
          </div>
        `).join("")}
      </div>
      <div class="row" style="margin-top:10px;">
        <button class="btn btn-primary" id="triage-check-btn">Grade My Triage</button>
      </div>
      <div id="triage-result" style="margin-top:12px;"></div>
    `;
    el.querySelector("#triage-select").addEventListener("change", (e) => {
      selectedIdx.triage = Number(e.target.value);
      render();
    });
    el.querySelectorAll("[data-bid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bid = btn.dataset.bid;
        const cat = btn.dataset.cat;
        picks[bid] = cat;
        const row = el.querySelector(`[data-bullet="${bid}"]`);
        row.querySelectorAll(".tag-btn").forEach((b) => b.classList.remove("active-safety", "active-relevant", "active-cut"));
        btn.classList.add(cat === "safety_critical" ? "active-safety" : cat === "relevant" ? "active-relevant" : "active-cut");
      });
    });
    el.querySelector("#triage-check-btn").addEventListener("click", async () => {
      const box = el.querySelector("#triage-result");
      box.innerHTML = `<div class="muted">Scoring triage...</div>`;
      try {
        const res = await api("/api/v1/learn/triage/check", {
          method: "POST",
          body: { drillId: d.id, picks }
        });
        box.innerHTML = `
          <div class="alert ${res.passed ? "alert-green" : "alert-amber"}">
            <strong>Triage Accuracy: ${res.correct}/${res.total} (${res.scorePct}%)</strong> — ${res.passed ? "Sharp clinical filtering!" : "Missed items added to your Mistake Clinic."}
          </div>
          ${res.items.map((it) => `
            <div class="card-soft" style="margin-bottom:6px; border-left:4px solid ${it.correct ? "var(--green)" : "var(--red)"};">
              <div class="small"><strong>${it.correct ? "Correct" : "Missed"}</strong> · Expected: <code>${esc(it.expected)}</code> ${it.picked ? `(You picked: ${esc(it.picked)})` : "(Unclassified)"}</div>
              <div class="muted small">${esc(it.why)}</div>
            </div>
          `).join("")}
        `;
        await afterDrill();
      } catch (err) {
        box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
      }
    });
  }

  function renderPurpose(el) {
    const drills = catalog.purposeDrills;
    const d = drills[selectedIdx.purpose] ?? drills[0];
    el.innerHTML = `
      <div class="row-between" style="margin-bottom:10px;">
        <strong>${esc(d.title)}</strong>
        <select id="purp-select" style="width:auto; max-width:100%;">
          ${drills.map((item, i) => `<option value="${i}" ${i === selectedIdx.purpose ? "selected" : ""}>${esc(item.title)}</option>`).join("")}
        </select>
      </div>
      <div class="card-soft" style="margin-bottom:10px;">
        <div class="small"><strong>Recipient:</strong> ${esc(d.recipient)}</div>
        <div class="small" style="margin-top:4px;"><strong>Clinical Brief:</strong> ${esc(d.patientSummary)}</div>
      </div>
      <div class="field">
        <label for="purp-input">Write Paragraph 1 (25–45 words, lead immediately with the requested clinical action)</label>
        <textarea id="purp-input" rows="3" placeholder="I am writing to request..."></textarea>
      </div>
      <button class="btn btn-primary" id="purp-check-btn">Grade Opening Purpose (0–3)</button>
      <div id="purp-result" style="margin-top:12px;"></div>
    `;
    el.querySelector("#purp-select").addEventListener("change", (e) => {
      selectedIdx.purpose = Number(e.target.value);
      render();
    });
    el.querySelector("#purp-check-btn").addEventListener("click", async () => {
      const opening = el.querySelector("#purp-input").value.trim();
      const box = el.querySelector("#purp-result");
      if (!opening) {
        box.innerHTML = `<div class="alert alert-amber">Write your opening paragraph first.</div>`;
        return;
      }
      try {
        const res = await api("/api/v1/learn/purpose/check", {
          method: "POST",
          body: { drillId: d.id, opening }
        });
        box.innerHTML = `
          <div class="alert ${res.passed ? "alert-green" : "alert-amber"}">
            <strong>Purpose Score: ${res.marks}/${res.fullMarks}</strong> (${res.wordCount} words)
            <ul style="margin:6px 0 6px 18px; padding:0;">${res.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
            <div class="small"><strong>Model Grade B Opening:</strong> ${esc(res.modelOpening)}</div>
          </div>
        `;
        await afterDrill();
      } catch (err) {
        box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
      }
    });
  }

  function renderRegister(el) {
    const items = catalog.registerDrills;
    const item = items[selectedIdx.register] ?? items[0];
    el.innerHTML = `
      <div class="row-between" style="margin-bottom:8px;">
        <span class="pill amber">Item ${selectedIdx.register + 1} of ${items.length} · ${esc(item.issue)}</span>
        <button class="btn btn-outline btn-sm" id="reg-next-btn">Next Sentence &rarr;</button>
      </div>
      <div class="alert alert-red" style="margin-bottom:10px;">
        <strong>Flawed C+ Sentence:</strong> "${esc(item.flawed)}"
      </div>
      <div class="muted small" style="margin-bottom:8px;">Pick the Grade B clinical upgrade:</div>
      <div class="choice-list" id="reg-choices">
        ${item.options.map((o) => `
          <button class="choice-btn" data-key="${esc(o.key)}">
            <strong>${esc(o.key)}.</strong>
            <span>${esc(o.text)}</span>
          </button>
        `).join("")}
      </div>
      <div id="reg-result" style="margin-top:12px;"></div>
    `;
    el.querySelector("#reg-next-btn").addEventListener("click", () => {
      selectedIdx.register = (selectedIdx.register + 1) % items.length;
      render();
    });
    el.querySelectorAll("#reg-choices .choice-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pick = btn.dataset.key;
        const box = el.querySelector("#reg-result");
        try {
          const res = await api("/api/v1/learn/register/check", {
            method: "POST",
            body: { itemId: item.id, pick }
          });
          el.querySelectorAll("#reg-choices .choice-btn").forEach((b) => {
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
          box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
        }
      });
    });
  }

  // -------------------------------------------------------------------------
  // 4. Medical Jargon -> Layperson Translation Trainer
  // -------------------------------------------------------------------------
  function renderTranslation(root) {
    const drills = catalog.translationDrills;
    const d = drills[selectedIdx.translation] ?? drills[0];
    root.innerHTML = `
      <div class="card">
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <h3 class="section-title">Medical Jargon &rarr; Layperson Translator</h3>
            <div class="muted">Convert chart terminology into warm, jargon-free patient English for OET Speaking.</div>
          </div>
          <select id="tr-select" style="width:auto; max-width:100%;">
            ${drills.map((item, i) => `<option value="${i}" ${i === selectedIdx.translation ? "selected" : ""}>Case ${i + 1}: ${esc(item.clinicalTerm.slice(0, 38))}…</option>`).join("")}
          </select>
        </div>

        <div class="card-soft" style="margin-bottom:12px;">
          <div class="pill red" style="margin-bottom:6px;">Chart Terminology (Do NOT read verbatim to patient)</div>
          <div style="font-size:15px; font-weight:800; margin-bottom:6px;">${esc(d.clinicalTerm)}</div>
          <div class="muted small"><strong>Scenario:</strong> ${esc(d.patientContext)}</div>
        </div>

        <div class="field">
          <label for="tr-input">Explain this to the patient in plain, reassuring everyday English:</label>
          <textarea id="tr-input" rows="3" placeholder="e.g. This gentle daily injection under the skin of your tummy helps prevent blood clots while your hip heals..."></textarea>
        </div>
        <div class="row">
          <button class="btn btn-primary" id="tr-check-btn">Check Plain-English Clarity</button>
          <button class="btn btn-outline btn-sm" id="tr-next-btn">Next Term &rarr;</button>
        </div>
        <div id="tr-result" style="margin-top:12px;"></div>
      </div>
    `;
    root.querySelector("#tr-select").addEventListener("change", (e) => {
      selectedIdx.translation = Number(e.target.value);
      render();
    });
    root.querySelector("#tr-next-btn").addEventListener("click", () => {
      selectedIdx.translation = (selectedIdx.translation + 1) % drills.length;
      render();
    });
    root.querySelector("#tr-check-btn").addEventListener("click", async () => {
      const response = root.querySelector("#tr-input").value.trim();
      const box = root.querySelector("#tr-result");
      if (!response) {
        box.innerHTML = `<div class="alert alert-amber">Write your plain-English explanation first.</div>`;
        return;
      }
      try {
        const res = await api("/api/v1/learn/translation/check", {
          method: "POST",
          body: { drillId: d.id, response }
        });
        box.innerHTML = `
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
              "${esc(res.upgradedPhrase || res.modelPlainEnglish)}"
            </div>
          </div>
        `;
        await afterDrill();
      } catch (err) {
        box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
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
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <h3 class="section-title">Reading Distractor-Trap Trainer (Parts B &amp; C)</h3>
            <div class="muted">Spot how OET writers build traps (Quoted Critic, Wrong Scope, Extreme Words) and prove your answer with the exact evidence line.</div>
          </div>
          <select id="trap-select" style="width:auto; max-width:100%;">
            ${drills.map((item, i) => `<option value="${i}" ${i === selectedIdx.readingTraps ? "selected" : ""}>${esc(item.title)}</option>`).join("")}
          </select>
        </div>

        <div class="card-soft" style="margin-bottom:12px;">
          <span class="pill blue" style="margin-bottom:6px;">OET Reading Part ${esc(d.part)}</span>
          <p id="trap-passage" style="margin:6px 0 0; font-size:14.5px; line-height:1.6;">${esc(d.passage)}</p>
        </div>

        <div style="font-weight:700; margin-bottom:8px;">${esc(d.question)}</div>
        <div class="choice-list" id="trap-choices">
          ${d.options.map((o) => `
            <button class="choice-btn" data-key="${esc(o.key)}">
              <strong>${esc(o.key)}.</strong>
              <span>${esc(o.text)}</span>
            </button>
          `).join("")}
        </div>
        <div class="row" style="margin-top:10px;">
          <button class="btn btn-outline btn-sm" id="trap-next-btn">Next Trap Drill &rarr;</button>
        </div>
        <div id="trap-result" style="margin-top:12px;"></div>
      </div>
    `;
    root.querySelector("#trap-select").addEventListener("change", (e) => {
      selectedIdx.readingTraps = Number(e.target.value);
      render();
    });
    root.querySelector("#trap-next-btn").addEventListener("click", () => {
      selectedIdx.readingTraps = (selectedIdx.readingTraps + 1) % drills.length;
      render();
    });
    root.querySelectorAll("#trap-choices .choice-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pick = btn.dataset.key;
        const box = root.querySelector("#trap-result");
        try {
          const res = await api("/api/v1/learn/reading-trap/check", {
            method: "POST",
            body: { drillId: d.id, pick }
          });
          // Highlight exact evidence quote inside passage
          const pEl = root.querySelector("#trap-passage");
          const safePass = esc(d.passage);
          const safeQuote = esc(res.evidenceQuote);
          pEl.innerHTML = safePass.replace(safeQuote, `<span class="evidence-hl">${safeQuote}</span>`);

          root.querySelectorAll("#trap-choices .choice-btn").forEach((b) => {
            b.classList.remove("correct", "wrong");
            if (b.dataset.key === res.correctKey) b.classList.add("correct");
            else if (b.dataset.key === pick && !res.correct) b.classList.add("wrong");
          });
          box.innerHTML = `
            <div class="alert ${res.correct ? "alert-green" : "alert-amber"}">
              <strong>${res.correct ? "Trap Avoided!" : "Distractor Trap Caught You"}</strong> — ${esc(res.chosenFeedback)}
            </div>
            <div class="card-soft">
              <div class="small" style="font-weight:700; margin-bottom:6px;">Option-by-Option Trap Breakdown:</div>
              ${res.allOptions.map((o) => `
                <div class="small" style="margin-bottom:5px;">
                  <strong>${esc(o.key)}</strong> ${o.trapType ? `<span class="pill red">${esc(o.trapType)}</span>` : `<span class="pill green">Correct Evidence</span>`} — ${esc(o.trapWhy)}
                </div>
              `).join("")}
            </div>
          `;
          await afterDrill();
        } catch (err) {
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
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <h3 class="section-title">2-Minute Concept Explainers</h3>
            <div class="muted">Learn the real rules behind OET strict marking, then lock it in with one crux check.</div>
          </div>
          <select id="lesson-select" style="width:auto; max-width:100%;">
            ${lessons.map((item, i) => `<option value="${i}" ${i === selectedIdx.lessons ? "selected" : ""}>[${item.subtest.toUpperCase()}] ${esc(item.title)}</option>`).join("")}
          </select>
        </div>

        <div class="card-soft" style="margin-bottom:12px;">
          <div class="row" style="margin-bottom:6px;">
            <span class="pill">${esc(l.subtest.toUpperCase())}</span>
            <span class="pill neutral">${l.minutes} min read</span>
          </div>
          <h4 style="margin:0 0 6px; font-size:15.5px;">${esc(l.title)}</h4>
          <p style="margin:0 0 8px; font-size:13.5px;"><strong>Core Rule:</strong> ${esc(l.coreRule)}</p>
          <ul style="margin:0 0 10px 18px; padding:0; font-size:13.5px;">
            ${l.bullets.map((b) => `<li style="margin-bottom:4px;">${esc(b)}</li>`).join("")}
          </ul>
          <div class="diff-grid">
            <div class="diff-before"><strong>Common C+ Mistake:</strong><br/>${esc(l.beforeAfter.before)}</div>
            <div class="diff-after"><strong>Grade B Strategy:</strong><br/>${esc(l.beforeAfter.after)}</div>
          </div>
        </div>

        <div style="font-weight:700; margin-bottom:8px;">Crux Check: ${esc(l.checkQuestion)}</div>
        <div class="choice-list" id="lesson-choices">
          ${l.checkOptions.map((o) => `
            <button class="choice-btn" data-key="${esc(o.key)}">
              <strong>${esc(o.key)}.</strong>
              <span>${esc(o.text)}</span>
            </button>
          `).join("")}
        </div>
        <div class="row" style="margin-top:10px;">
          <button class="btn btn-outline btn-sm" id="lesson-next-btn">Next Mini-Lesson &rarr;</button>
        </div>
        <div id="lesson-result" style="margin-top:12px;"></div>
      </div>
    `;
    root.querySelector("#lesson-select").addEventListener("change", (e) => {
      selectedIdx.lessons = Number(e.target.value);
      render();
    });
    root.querySelector("#lesson-next-btn").addEventListener("click", () => {
      selectedIdx.lessons = (selectedIdx.lessons + 1) % lessons.length;
      render();
    });
    root.querySelectorAll("#lesson-choices .choice-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pick = btn.dataset.key;
        const box = root.querySelector("#lesson-result");
        try {
          const res = await api("/api/v1/learn/lesson/check", {
            method: "POST",
            body: { lessonId: l.id, pick }
          });
          root.querySelectorAll("#lesson-choices .choice-btn").forEach((b) => {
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
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <h3 class="section-title">Personal Mistake Clinic</h3>
            <div class="muted">Review every missed item, safety omission, or distractor trap. Mark each item repaired once you've internalized the fix.</div>
          </div>
          <span class="pill ${open.length ? "amber" : "green"}">${open.length} Open · ${repaired.length} Repaired</span>
        </div>

        ${
          open.length === 0
            ? `<div class="alert alert-green">Zero open mistakes! Take a Quick Exam Sprint or Learn Studio drill to keep testing your edges.</div>`
            : open.map((m) => `
                <div class="card-soft" style="margin-bottom:10px; border-left:4px solid var(--amber);">
                  <div class="row-between" style="margin-bottom:4px;">
                    <div class="row">
                      <span class="pill">${esc(m.subtest.toUpperCase())}</span>
                      <span class="pill neutral">${esc(m.mistakeType.replace(/_/g, " "))}</span>
                      ${m.timesSeen > 1 ? `<span class="pill red">Seen ${m.timesSeen}x</span>` : ""}
                    </div>
                    <button class="btn btn-primary btn-sm" data-repair-id="${esc(m.id)}">Mark Repaired</button>
                  </div>
                  <div style="font-weight:700; font-size:13.5px; margin-bottom:4px;">${esc(m.prompt)}</div>
                  <div class="small"><strong>Your response:</strong> ${esc(m.userResponse)}</div>
                  <div class="small" style="color:var(--green);"><strong>Grade B Fix:</strong> ${esc(m.correction)}</div>
                  <div class="muted small" style="margin-top:4px;">${esc(m.explanation)}</div>
                </div>
              `).join("")
        }

        ${
          repaired.length > 0
            ? `<details style="margin-top:12px;">
                 <summary class="muted small" style="cursor:pointer; font-weight:700;">View ${repaired.length} Repaired Mistake(s)</summary>
                 <div style="margin-top:8px;">
                   ${repaired.slice(0, 10).map((m) => `
                     <div class="card-soft small" style="margin-bottom:6px; opacity:0.85;">
                       <span class="pill green">Repaired</span> <strong>${esc(m.prompt)}</strong> &rarr; ${esc(m.correction)}
                     </div>
                   `).join("")}
                 </div>
               </details>`
            : ""
        }
      </div>
    `;

    root.querySelectorAll("[data-repair-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          await api(`/api/v1/learn/mistakes/${btn.dataset.repairId}/repair`, { method: "POST", body: {} });
          await afterDrill();
          render();
        } catch (err) {
          btn.disabled = false;
          alert(err.message || "Could not mark mistake repaired right now.");
        }
      });
    });
  }

  async function afterDrill() {
    mistakesData = await api("/api/v1/learn/mistakes");
    updateMistakeCountBadge();
    if (onDataChanged) await onDataChanged();
  }

  return { init, refresh, setTrainer };
}
