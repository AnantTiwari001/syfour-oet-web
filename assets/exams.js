/**
 * Exam Center ES Module — Dual-Mode OET Exam Simulator:
 * 1) Full Real-Exam Mock (official OET-on-Computer lengths, phase locks, single-play audio, 2-roleplay Speaking)
 * 2) Quick Exam Sprint (6–20 min shift-friendly exams with identical strict marking & 0–500 scale)
 * 3) Save & Pause / Resume In-Progress Exam (`GET /api/v1/exams/:id`)
 * 4) Writing Revision Loop ("Revise & Re-Grade" with Score-Climb Delta)
 * 5) Multi-pack Reading/Listening Exam #1 & #2 selection + post-exam Listening transcripts
 */
import { esc, playClinicalAudio, speakText } from "./learn.js";

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function makeHighlightableHtml(text) {
  return String(text ?? "")
    .split(/\n+/)
    .map((para) => {
      const sentences = para.split(/(?<=[.!?])\s+/);
      return `<p style="margin:0 0 8px;">${sentences.map((s) => `<span class="highlightable">${esc(s)}</span>`).join(" ")}</p>`;
    })
    .join("");
}

function wireHighlighters(container) {
  container.querySelectorAll(".highlightable").forEach((span) => {
    span.addEventListener("click", () => span.classList.toggle("hl-mark"));
  });
}

function blockCopyPaste(container) {
  ["copy", "cut", "paste", "contextmenu"].forEach((ev) => {
    container.addEventListener(ev, (e) => e.preventDefault());
  });
}

function countBodyWordsClient(text) {
  const paras = String(text ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const body = paras.filter((p) => {
    const first = p.split("\n")[0]?.trim() ?? "";
    if (/^\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(first)) return false;
    if (/^(dear\s+|re:\s*|subject:\s*|yours\s+(sincerely|faithfully|truly)|kind\s+regards|regards,)/i.test(first)) return false;
    const lines = p.split("\n").filter(Boolean);
    if (lines.length <= 4 && !p.includes(".") && p.split(/\s+/).length <= 16) return false;
    return true;
  });
  const src = body.length ? body.join(" ") : text;
  return src.trim() ? src.trim().split(/\s+/).filter(Boolean).length : 0;
}

export function createExamCenter({ api, onDataChanged, onOpenMistakeClinic }) {
  let catalog = null;
  let selectedMode = "full"; // "full" | "quick"
  let timerHandle = null;
  let activeSpeech = null;
  let activeAudioEl = null;
  let mediaRecorder = null;
  let activeStream = null;
  let recordingCanceled = false;
  let recordedChunks = [];
  let activePauseFn = null;

  const launcher = () => document.getElementById("exam-launcher");
  const runner = () => document.getElementById("exam-runner");

  function stopActiveRecording() {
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

  function clearActiveTimers() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
    if (activeSpeech) {
      activeSpeech.stop();
      activeSpeech = null;
    }
    if (activeAudioEl) {
      try {
        activeAudioEl.pause();
      } catch { /* ignore */ }
      activeAudioEl = null;
    }
    stopActiveRecording();
  }

  function playPatientVoice(patientAudio, fallbackText) {
    if (activeAudioEl) {
      try { activeAudioEl.pause(); } catch { /* ignore */ }
      activeAudioEl = null;
    }
    if (patientAudio && patientAudio.audioBase64) {
      try {
        const mime = patientAudio.mime || "audio/wav";
        const audio = new Audio(`data:${mime};base64,${patientAudio.audioBase64}`);
        activeAudioEl = audio;
        audio.play().catch(() => speakText(fallbackText, 0.96));
        return;
      } catch { /* fall through to browser TTS */ }
    }
    speakText(fallbackText, 0.96);
  }

  function renderRunnerError(title, message, onRetry) {
    runner().innerHTML = `
      <div class="card">
        <div class="alert alert-red"><strong>${esc(title)}:</strong> ${esc(message)}</div>
        <div class="row">
          ${onRetry ? `<button class="btn btn-primary btn-sm" id="exam-err-retry">Retry</button>` : ""}
          <button class="btn btn-outline btn-sm" id="exam-err-exit">Back to Exam Center</button>
        </div>
      </div>
    `;
    document.getElementById("exam-err-retry")?.addEventListener("click", onRetry);
    document.getElementById("exam-err-exit")?.addEventListener("click", exitRunner);
  }

  function exitRunner() {
    activePauseFn = null;
    clearActiveTimers();
    runner().classList.add("hidden");
    runner().innerHTML = "";
    launcher().classList.remove("hidden");
  }

  async function pauseAndExit() {
    if (activePauseFn) {
      const fn = activePauseFn;
      activePauseFn = null;
      await fn();
      return;
    }
    exitRunner();
  }

  async function init() {
    document.getElementById("mode-btn-full")?.addEventListener("click", () => setMode("full"));
    document.getElementById("mode-btn-quick")?.addEventListener("click", () => setMode("quick"));
    catalog = await api("/api/v1/exams/catalog");
    renderLauncher();
  }

  function setMode(mode) {
    selectedMode = mode;
    document.getElementById("mode-btn-full")?.classList.toggle("active", mode === "full");
    document.getElementById("mode-btn-quick")?.classList.toggle("active", mode === "quick");
    renderLauncher();
  }

  function renderLauncher() {
    const grid = document.getElementById("exam-subtest-cards");
    if (!grid || !catalog) return;
    const order = ["reading", "listening", "writing", "speaking"];
    const specs = order
      .map((sub) => catalog.specs.find((s) => s.subtest === sub && s.mode === selectedMode))
      .filter(Boolean);

    grid.innerHTML = specs
      .map((sp) => {
        let pickerHtml = "";
        if (sp.subtest === "reading") {
          const packs = catalog.readingExams[selectedMode] ?? [];
          pickerHtml = `
            <div class="field" style="margin-top:8px;">
              <label for="pick-reading-pack">Reading Exam Pack</label>
              <select id="pick-reading-pack">
                ${packs.map((p) => `<option value="${esc(p.baseId ?? p.id)}">${esc(p.title)}</option>`).join("")}
              </select>
            </div>
          `;
        } else if (sp.subtest === "listening") {
          const packs = catalog.listeningExams[selectedMode] ?? [];
          pickerHtml = `
            <div class="field" style="margin-top:8px;">
              <label for="pick-listening-pack">Listening Exam Pack</label>
              <select id="pick-listening-pack">
                ${packs.map((p) => `<option value="${esc(p.baseId ?? p.id)}">${esc(p.title)}</option>`).join("")}
              </select>
            </div>
          `;
        } else if (sp.subtest === "writing") {
          pickerHtml = `
            <div class="field" style="margin-top:8px;">
              <label for="pick-writing-case">Clinical Case Notes (${catalog.writingCases.length} cases)</label>
              <select id="pick-writing-case">
                ${catalog.writingCases.map((c) => `<option value="${esc(c.id)}">[${c.profession.toUpperCase()}] ${esc(c.title)}</option>`).join("")}
              </select>
            </div>
          `;
        } else if (sp.subtest === "speaking") {
          pickerHtml = `
            <div class="field" style="margin-top:8px;">
              <label for="pick-speaking-card">${selectedMode === "full" ? "Roleplay 1 (Roleplay 2 follows automatically)" : "Roleplay Scenario"}</label>
              <select id="pick-speaking-card">
                ${catalog.roleplayCards.map((c) => `<option value="${esc(c.id)}">[${c.profession.toUpperCase()}] ${esc(c.title)}</option>`).join("")}
              </select>
            </div>
          `;
        }
        return `
          <div class="card-soft" style="display:flex; flex-direction:column; justify-content:space-between;">
            <div>
              <div class="row-between" style="margin-bottom:6px;">
                <span class="pill ${selectedMode === "full" ? "red" : ""}">${esc(sp.subtest.toUpperCase())} · ${sp.totalMinutes} MIN</span>
                <span class="pill neutral">${esc(sp.questionCountLabel)}</span>
              </div>
              <h3 style="margin:0 0 6px; font-size:15.5px;">${esc(sp.label)}</h3>
              <ul style="margin:0 0 8px 18px; padding:0; font-size:12.5px; color:var(--muted);">
                ${sp.strictRules.map((r) => `<li style="margin-bottom:3px;">${esc(r)}</li>`).join("")}
              </ul>
              ${pickerHtml}
            </div>
            <button class="btn btn-primary" style="margin-top:10px; width:100%;" data-launch-subtest="${esc(sp.subtest)}">
              Start ${esc(sp.label)}
            </button>
          </div>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-launch-subtest]").forEach((btn) => {
      btn.addEventListener("click", () => launchExam(btn.dataset.launchSubtest, selectedMode));
    });
  }

  async function launchExam(subtest, mode = selectedMode, extra = {}) {
    clearActiveTimers();
    const payload = { subtest, mode, ...extra };
    if (subtest === "reading" && !payload.packId) {
      const sel = document.getElementById("pick-reading-pack");
      if (sel) payload.packId = sel.value;
    }
    if (subtest === "listening" && !payload.packId) {
      const sel = document.getElementById("pick-listening-pack");
      if (sel) payload.packId = sel.value;
    }
    if (subtest === "writing" && !payload.caseId) {
      const sel = document.getElementById("pick-writing-case");
      if (sel) payload.caseId = sel.value;
    }
    if (subtest === "speaking" && !payload.cardIds) {
      const sel = document.getElementById("pick-speaking-card");
      if (sel) payload.cardIds = [sel.value];
    }

    launcher().classList.add("hidden");
    runner().classList.remove("hidden");
    runner().innerHTML = `<div class="card"><div class="muted">Preparing ${esc(mode)} ${esc(subtest)} exam environment…</div></div>`;

    try {
      const data = await api("/api/v1/exams/start", { method: "POST", body: payload });
      openRunnerForPayload(subtest, data);
    } catch (err) {
      renderErrorCard(err.message);
    }
  }

  async function resumeExam(examId) {
    clearActiveTimers();
    launcher().classList.add("hidden");
    runner().classList.remove("hidden");
    runner().innerHTML = `<div class="card"><div class="muted">Restoring your saved exam session…</div></div>`;
    try {
      const data = await api(`/api/v1/exams/${encodeURIComponent(examId)}`);
      openRunnerForPayload(data.session.subtest, data);
    } catch (err) {
      renderErrorCard(err.message);
    }
  }

  function openRunnerForPayload(subtest, data) {
    if (subtest === "reading") startReadingRunner(data);
    else if (subtest === "listening") startListeningRunner(data);
    else if (subtest === "writing") startWritingRunner(data);
    else if (subtest === "speaking") startSpeakingRunner(data);
  }

  function renderErrorCard(msg) {
    runner().innerHTML = `
      <div class="card">
        <div class="alert alert-red">${esc(msg)}</div>
        <button class="btn btn-outline" id="exam-back-err">Back to Exam Center</button>
      </div>
    `;
    document.getElementById("exam-back-err")?.addEventListener("click", exitRunner);
  }

  function startPhaseCountdown(durationSeconds, onTick, onExpire) {
    clearActiveTimers();
    let remaining = durationSeconds;
    onTick(remaining);
    timerHandle = setInterval(() => {
      remaining -= 1;
      onTick(remaining);
      if (remaining <= 0) {
        clearActiveTimers();
        onExpire();
      }
    }, 1000);
  }

  // =========================================================================
  // RUNNER 1: READING (42 Qs Full / 14 Qs Quick, Split-Screen, Highlighter,
  //           Copy-Paste Blocked, Part A Hard Auto-Lock + Save & Pause)
  // =========================================================================
  function startReadingRunner(data) {
    const { session, spec, exam } = data;
    const answers = { ...(data.savedAnswers ?? {}) };
    let phaseIdx = Math.max(0, spec.phases.findIndex((p) => p.id === session.currentPhase));
    let initialRemaining = typeof data.remainingPhaseSeconds === "number" ? data.remainingPhaseSeconds : null;
    let activePartATextIdx = 0;

    const renderReadingPhase = () => {
      const phase = spec.phases[phaseIdx];
      const isPartA = phase.id === "part_a";
      const qs = isPartA
        ? exam.questions.filter((q) => q.part === "A")
        : exam.questions.filter((q) => q.part === "B" || q.part === "C");
      const phaseDuration = initialRemaining ?? phase.durationSeconds;
      initialRemaining = null;

      runner().innerHTML = `
        <div class="exam-bar">
          <div>
            <strong>${esc(spec.label)}</strong>
            <div class="small" style="opacity:0.85;">${esc(phase.label)} · Click any sentence to highlight · Copy/paste disabled</div>
          </div>
          <div class="row">
            <span class="exam-clock" id="rd-clock">--:--</span>
            ${
              isPartA
                ? `<button class="btn btn-amber btn-sm" id="rd-lock-next">Lock Part A &rarr; Parts B &amp; C</button>`
                : `<button class="btn btn-primary btn-sm" id="rd-submit-btn">Submit Reading Exam</button>`
            }
            <button class="btn btn-ghost btn-sm" id="rd-pause-btn">Save &amp; Pause</button>
          </div>
        </div>

        <div class="exam-split">
          <div class="card exam-pane-scroll no-copy" id="rd-texts-pane">
            ${
              isPartA
                ? `
                  <div class="row" style="margin-bottom:10px;">
                    ${exam.partATexts.map((t, i) => `<button class="btn btn-sm ${i === activePartATextIdx ? "btn-primary" : "btn-outline"}" data-text-tab="${i}">${esc(t.label)}</button>`).join("")}
                  </div>
                  <div id="rd-text-body">
                    <h3 style="margin:0 0 8px; font-size:15.5px;">${esc(exam.partATexts[activePartATextIdx].label)}: ${esc(exam.partATexts[activePartATextIdx].title)}</h3>
                    ${makeHighlightableHtml(exam.partATexts[activePartATextIdx].body)}
                  </div>
                `
                : `
                  <h3 style="margin:0 0 8px; font-size:15px;">Part B — Clinical Workplace Extracts</h3>
                  ${exam.partBExtracts.map((b) => `
                    <div class="card-soft" style="margin-bottom:10px;">
                      <strong>${esc(b.title)}</strong>
                      <div class="small" style="margin-top:4px;">${makeHighlightableHtml(b.body)}</div>
                    </div>
                  `).join("")}
                  <h3 style="margin:12px 0 8px; font-size:15px;">Part C — Healthcare Articles</h3>
                  ${exam.partCArticles.map((art) => `
                    <div class="card-soft" style="margin-bottom:12px;">
                      <h4 style="margin:0 0 4px;">${esc(art.title)}</h4>
                      <div class="muted small" style="margin-bottom:8px;">${esc(art.subtitle)}</div>
                      ${art.paragraphs.map((p) => `<div class="small" style="margin-bottom:6px;"><strong>[${esc(p.id)}]</strong> ${makeHighlightableHtml(p.text)}</div>`).join("")}
                    </div>
                  `).join("")}
                `
            }
          </div>

          <div class="card exam-pane-scroll" id="rd-qs-pane">
            <div class="row-between" style="margin-bottom:8px;">
              <h3 class="section-title" style="margin:0;">${isPartA ? `Part A Questions (${qs.length})` : `Parts B & C Questions (${qs.length})`}</h3>
              <span class="pill neutral" id="rd-answered-count">0/${qs.length} answered</span>
            </div>
            ${qs.map((q, idx) => `
              <div class="card-soft" style="margin-bottom:10px;">
                <div class="small" style="font-weight:700; margin-bottom:6px;">Q${idx + 1} [Part ${esc(q.part)}]. ${esc(q.prompt)}</div>
                ${
                  q.inputKind === "choice" && q.options
                    ? `<div class="choice-list">
                        ${q.options.map((o) => `
                          <button type="button" class="choice-btn ${answers[q.id] === o.key ? "selected" : ""}" data-qid="${esc(q.id)}" data-val="${esc(o.key)}">
                            <strong>${esc(o.key)}.</strong><span>${esc(o.text)}</span>
                          </button>
                        `).join("")}
                      </div>`
                    : `<input type="text" data-qinput="${esc(q.id)}" value="${esc(answers[q.id] ?? "")}" placeholder="Type exact short answer / text letter (A-D)..." autocomplete="off" spellcheck="false" />`
                }
              </div>
            `).join("")}
          </div>
        </div>
      `;

      const textsPane = document.getElementById("rd-texts-pane");
      wireHighlighters(textsPane);
      blockCopyPaste(textsPane);

      const updateCount = () => {
        const done = qs.filter((q) => (answers[q.id] ?? "").trim().length > 0).length;
        const cEl = document.getElementById("rd-answered-count");
        if (cEl) cEl.textContent = `${done}/${qs.length} answered`;
      };
      updateCount();

      runner().querySelectorAll("[data-text-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activePartATextIdx = Number(btn.dataset.textTab);
          const t = exam.partATexts[activePartATextIdx];
          runner().querySelectorAll("[data-text-tab]").forEach((b, i) => {
            b.className = `btn btn-sm ${i === activePartATextIdx ? "btn-primary" : "btn-outline"}`;
          });
          const bodyEl = document.getElementById("rd-text-body");
          bodyEl.innerHTML = `<h3 style="margin:0 0 8px; font-size:15.5px;">${esc(t.label)}: ${esc(t.title)}</h3>${makeHighlightableHtml(t.body)}`;
          wireHighlighters(bodyEl);
        });
      });

      runner().querySelectorAll("[data-qid]").forEach((btn) => {
        btn.addEventListener("click", () => {
          answers[btn.dataset.qid] = btn.dataset.val;
          btn.parentElement.querySelectorAll(".choice-btn").forEach((b) => b.classList.remove("selected"));
          btn.classList.add("selected");
          updateCount();
        });
      });
      runner().querySelectorAll("[data-qinput]").forEach((inp) => {
        inp.addEventListener("input", () => {
          answers[inp.dataset.qinput] = inp.value;
          updateCount();
        });
      });

      let currentRemainingSec = phaseDuration;

      const advanceToPartBC = async () => {
        clearActiveTimers();
        try {
          await api(`/api/v1/exams/${session.id}/checkpoint`, {
            method: "POST",
            body: { nextPhase: "part_bc", answers }
          });
          phaseIdx = 1;
          renderReadingPhase();
        } catch (err) {
          renderRunnerError("Could Not Advance Phase", err.message || "Network error.", advanceToPartBC);
        }
      };

      const saveAndPause = async () => {
        activePauseFn = null;
        clearActiveTimers();
        try {
          await api(`/api/v1/exams/${session.id}/checkpoint`, {
            method: "POST",
            body: { nextPhase: phase.id, answers, remainingSeconds: currentRemainingSec }
          });
        } catch { /* ignore */ }
        exitRunner();
        if (onDataChanged) await onDataChanged();
      };
      activePauseFn = saveAndPause;

      const submitReading = async () => {
        activePauseFn = null;
        clearActiveTimers();
        runner().innerHTML = `<div class="card"><div class="muted">Scoring ${exam.questions.length} Reading answers on official 0–500 scale…</div></div>`;
        try {
          const res = await api(`/api/v1/exams/${session.id}/submit`, {
            method: "POST",
            body: { answers }
          });
          renderObjectiveReport(res, spec.label);
          if (onDataChanged) await onDataChanged();
        } catch (err) {
          renderRunnerError("Reading Submission Failed", err.message || "Please check your connection and retry.", submitReading);
        }
      };

      document.getElementById("rd-lock-next")?.addEventListener("click", advanceToPartBC);
      document.getElementById("rd-submit-btn")?.addEventListener("click", submitReading);
      document.getElementById("rd-pause-btn")?.addEventListener("click", saveAndPause);

      startPhaseCountdown(
        phaseDuration,
        (sec) => {
          currentRemainingSec = sec;
          const ck = document.getElementById("rd-clock");
          if (ck) {
            ck.textContent = formatClock(sec);
            ck.classList.toggle("urgent", sec <= 60);
          }
        },
        () => {
          if (isPartA) advanceToPartBC();
          else submitReading();
        }
      );
    };

    renderReadingPhase();
  }

  // =========================================================================
  // RUNNER 2: LISTENING (42 Qs Full / 14 Qs Quick, Cached WAV / TTS Single-Play,
  //           One-Way Next, Save & Pause, Post-Exam Transcript Reveal)
  // =========================================================================
  function startListeningRunner(data) {
    const { session, spec, exam } = data;
    const answers = { ...(data.savedAnswers ?? {}) };
    const playedTracks = new Set(data.playedTracks ?? []);
    let phaseIdx = Math.max(0, spec.phases.findIndex((p) => p.id === session.currentPhase));
    let initialRemaining = typeof data.remainingPhaseSeconds === "number" ? data.remainingPhaseSeconds : null;

    const getPhaseQuestionsAndTracks = (phaseId) => {
      if (phaseId === "part_a1") {
        const ext = exam.partAExtracts[0];
        return {
          questions: exam.questions.filter((q) => q.part === "A" && (!q.sourceRef || q.sourceRef === ext.id)),
          tracks: [{ id: ext.id, title: ext.title, dialogue: ext.dialogue }]
        };
      }
      if (phaseId === "part_a2") {
        const ext = exam.partAExtracts[1];
        return {
          questions: exam.questions.filter((q) => q.part === "A" && q.sourceRef === ext.id),
          tracks: [{ id: ext.id, title: ext.title, dialogue: ext.dialogue }]
        };
      }
      if (phaseId === "part_b") {
        return {
          questions: exam.questions.filter((q) => q.part === "B"),
          tracks: exam.partBExtracts.map((b) => ({ id: b.id, title: b.title, dialogue: b.dialogue }))
        };
      }
      if (phaseId === "part_c") {
        return {
          questions: exam.questions.filter((q) => q.part === "C"),
          tracks: exam.partCExtracts.map((c) => ({ id: c.id, title: c.title, dialogue: c.dialogue }))
        };
      }
      return {
        questions: exam.questions.filter((q) => q.part === "B" || q.part === "C"),
        tracks: [
          ...exam.partBExtracts.map((b) => ({ id: b.id, title: b.title, dialogue: b.dialogue })),
          ...exam.partCExtracts.map((c) => ({ id: c.id, title: c.title, dialogue: c.dialogue }))
        ]
      };
    };

    const renderListeningPhase = () => {
      const phase = spec.phases[phaseIdx];
      const isLast = phaseIdx === spec.phases.length - 1;
      const { questions, tracks } = getPhaseQuestionsAndTracks(phase.id);
      const phaseDuration = initialRemaining ?? phase.durationSeconds;
      initialRemaining = null;

      runner().innerHTML = `
        <div class="exam-bar">
          <div>
            <strong>${esc(spec.label)}</strong>
            <div class="small" style="opacity:0.85;">${esc(phase.label)} · Single-play audio · One-way section lock</div>
          </div>
          <div class="row">
            <span class="exam-clock" id="ls-clock">--:--</span>
            ${
              isLast
                ? `<button class="btn btn-primary btn-sm" id="ls-submit-btn">Submit Listening Exam</button>`
                : `<button class="btn btn-amber btn-sm" id="ls-next-phase">Lock Section &rarr; Next</button>`
            }
            <button class="btn btn-ghost btn-sm" id="ls-pause-btn">Save &amp; Pause</button>
          </div>
        </div>

        <div class="card">
          <div class="alert alert-blue" style="margin-bottom:10px;">
            <strong>Single-Play Audio Control:</strong> Click Play once to hear the clinical consultation/extract. In Full Real-Exam mode, each track plays once with no rewind (full transcripts unlock immediately after submission).
          </div>
          ${tracks.map((tr) => `
            <div class="card-soft" style="margin-bottom:8px;">
              <div class="row-between">
                <strong>${esc(tr.title)}</strong>
                <button class="btn btn-primary btn-sm" data-play-track="${esc(tr.id)}" ${session.mode === "full" && playedTracks.has(tr.id) ? "disabled" : ""}>
                  ${playedTracks.has(tr.id) && session.mode === "full" ? "Played (Single-Play Locked)" : "Play Audio Track"}
                </button>
              </div>
              <div class="muted small" id="track-status-${esc(tr.id)}" style="margin-top:4px;">Ready to play (${tr.dialogue.length} spoken lines).</div>
            </div>
          `).join("")}
        </div>

        <div class="card">
          <h3 class="section-title">${esc(phase.label)} (${questions.length} Questions)</h3>
          ${questions.map((q, idx) => `
            <div class="card-soft" style="margin-bottom:10px;">
              <div class="small" style="font-weight:700; margin-bottom:6px;">Q${idx + 1}. ${esc(q.prompt)}</div>
              ${
                q.inputKind === "choice" && q.options
                  ? `<div class="choice-list">
                      ${q.options.map((o) => `
                        <button type="button" class="choice-btn ${answers[q.id] === o.key ? "selected" : ""}" data-qid="${esc(q.id)}" data-val="${esc(o.key)}">
                          <strong>${esc(o.key)}.</strong><span>${esc(o.text)}</span>
                        </button>
                      `).join("")}
                    </div>`
                  : `<input type="text" data-qinput="${esc(q.id)}" value="${esc(answers[q.id] ?? "")}" placeholder="Type exact word(s)/number you hear..." autocomplete="off" spellcheck="false" />`
              }
            </div>
          `).join("")}
        </div>
      `;

      let currentRemainingSec = phaseDuration;

      runner().querySelectorAll("[data-play-track]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const tid = btn.dataset.playTrack;
          const tr = tracks.find((t) => t.id === tid);
          if (!tr) return;
          playedTracks.add(tid);
          if (session.mode === "full") {
            btn.disabled = true;
            btn.textContent = "Playing (Single-Play)...";
            api(`/api/v1/exams/${session.id}/checkpoint`, {
              method: "POST",
              body: { nextPhase: phase.id, answers, playedTracks: [...playedTracks] }
            }).catch(() => {});
          }
          const st = document.getElementById(`track-status-${tid}`);
          if (activeSpeech) activeSpeech.stop();
          activeSpeech = playClinicalAudio({
            api,
            trackId: tr.id,
            dialogue: tr.dialogue,
            rate: 1.0,
            onStatus: (msg) => {
              if (st) st.textContent = msg;
            },
            onDone: () => {
              if (st) st.textContent = "Track complete.";
              if (session.mode === "full") btn.textContent = "Played (Single-Play Locked)";
            }
          });
        });
      });

      runner().querySelectorAll("[data-qid]").forEach((btn) => {
        btn.addEventListener("click", () => {
          answers[btn.dataset.qid] = btn.dataset.val;
          btn.parentElement.querySelectorAll(".choice-btn").forEach((b) => b.classList.remove("selected"));
          btn.classList.add("selected");
        });
      });
      runner().querySelectorAll("[data-qinput]").forEach((inp) => {
        inp.addEventListener("input", () => {
          answers[inp.dataset.qinput] = inp.value;
        });
      });

      const nextPhase = async () => {
        clearActiveTimers();
        const nextP = spec.phases[phaseIdx + 1];
        try {
          await api(`/api/v1/exams/${session.id}/checkpoint`, {
            method: "POST",
            body: { nextPhase: nextP.id, answers, playedTracks: [...playedTracks] }
          });
          phaseIdx += 1;
          renderListeningPhase();
        } catch (err) {
          renderRunnerError("Could Not Advance Listening Phase", err.message || "Network error.", nextPhase);
        }
      };

      const saveAndPause = async () => {
        activePauseFn = null;
        clearActiveTimers();
        try {
          await api(`/api/v1/exams/${session.id}/checkpoint`, {
            method: "POST",
            body: { nextPhase: phase.id, answers, playedTracks: [...playedTracks], remainingSeconds: currentRemainingSec }
          });
        } catch { /* ignore */ }
        exitRunner();
        if (onDataChanged) await onDataChanged();
      };
      activePauseFn = saveAndPause;

      const submitListening = async () => {
        activePauseFn = null;
        clearActiveTimers();
        runner().innerHTML = `<div class="card"><div class="muted">Scoring ${exam.questions.length} Listening answers…</div></div>`;
        try {
          const res = await api(`/api/v1/exams/${session.id}/submit`, {
            method: "POST",
            body: { answers }
          });
          renderObjectiveReport(res, spec.label);
          if (onDataChanged) await onDataChanged();
        } catch (err) {
          renderRunnerError("Listening Submission Failed", err.message || "Please check your connection and retry.", submitListening);
        }
      };

      document.getElementById("ls-next-phase")?.addEventListener("click", nextPhase);
      document.getElementById("ls-submit-btn")?.addEventListener("click", submitListening);
      document.getElementById("ls-pause-btn")?.addEventListener("click", saveAndPause);

      startPhaseCountdown(
        phaseDuration,
        (sec) => {
          currentRemainingSec = sec;
          const ck = document.getElementById("ls-clock");
          if (ck) {
            ck.textContent = formatClock(sec);
            ck.classList.toggle("urgent", sec <= 60);
          }
        },
        () => {
          if (isLast) submitListening();
          else nextPhase();
        }
      );
    };

    renderListeningPhase();
  }

  function renderObjectiveReport(res, label) {
    const passed = res.bandMeta?.passed;
    runner().innerHTML = `
      <div class="card">
        <div class="row-between" style="margin-bottom:10px;">
          <div>
            <span class="pill ${passed ? "green" : "amber"}">${esc(label)} · Band ${esc(res.band)}</span>
            <h2 class="score-hero-num" style="margin:6px 0 2px; font-size:26px;">${res.scaledScore} / 500 &nbsp;<span class="muted small" style="font-weight:600;">(${res.rawCorrect}/${res.totalQuestions} · ${res.accuracyPct}%)</span></h2>
            <div class="muted">${passed ? "Grade B Ready!" : `${res.pointsToGradeB} points needed for Grade B (350). Missed items added to your Mistake Clinic.`}</div>
          </div>
          <div class="row">
            <button class="btn btn-outline btn-sm" id="obj-open-clinic">Review in Mistake Clinic</button>
            <button class="btn btn-primary btn-sm" id="obj-back-btn">Back to Exam Center</button>
          </div>
        </div>

        <div class="grid-4" style="margin-bottom:12px;">
          ${["A", "B", "C"].map((part) => `
            <div class="subtest-card">
              <div class="muted small">Part ${part}</div>
              <div class="subtest-score">${res.byPart[part].correct}/${res.byPart[part].total}</div>
            </div>
          `).join("")}
          <div class="subtest-card">
            <div class="muted small">OET Grade</div>
            <div class="subtest-score">${esc(res.band)}</div>
          </div>
        </div>

        ${
          res.transcripts?.length
            ? `<details style="margin-bottom:14px;">
                 <summary class="btn btn-outline btn-sm" style="display:inline-flex; cursor:pointer;">Study Post-Exam Listening Transcripts (${res.transcripts.length} extracts)</summary>
                 <div style="margin-top:10px;">
                   ${res.transcripts.map((t) => `
                     <div class="card-soft" style="margin-bottom:8px;">
                       <strong class="small">${esc(t.title)}</strong>
                       ${t.dialogue.map((l) => `<div class="small" style="margin-top:3px;"><strong>${esc(l.speaker)}:</strong> ${esc(l.line)}</div>`).join("")}
                     </div>
                   `).join("")}
                 </div>
               </details>`
            : ""
        }

        <h3 class="section-title">Item-by-Item Answer Key &amp; Rationales</h3>
        ${res.items.map((it, idx) => `
          <div class="card-soft" style="margin-bottom:6px; border-left:4px solid ${it.verdict === "correct" ? "var(--green)" : "var(--red)"};">
            <div class="row-between">
              <strong class="small">Q${idx + 1} [Part ${esc(it.part)}]</strong>
              <span class="pill ${it.verdict === "correct" ? "green" : "red"}">${it.verdict === "correct" ? "1/1" : "0/1"}</span>
            </div>
            <div class="small">Your answer: <code>${esc(it.userAnswer || "(blank)")}</code> &nbsp;|&nbsp; Official key: <strong>${esc(it.correctAnswer)}</strong></div>
            <div class="muted small">${esc(it.rationale)}</div>
          </div>
        `).join("")}
      </div>
    `;
    document.getElementById("obj-back-btn")?.addEventListener("click", exitRunner);
    document.getElementById("obj-open-clinic")?.addEventListener("click", () => {
      exitRunner();
      if (onOpenMistakeClinic) onOpenMistakeClinic();
    });
  }

  // =========================================================================
  // RUNNER 3: WRITING (5m/2m Locked Read Phase -> 40m/18m Split-Screen,
  //           Highlighter, Spellcheck OFF, Body-Only Word Counter,
  //           Save & Pause, AND Revise & Re-Grade Loop!)
  // =========================================================================
  function startWritingRunner(data) {
    const { session, spec, caseNotes, sampleCPlusLetter } = data;
    let isLockedPhase = session.currentPhase === "reading_lock";
    let draft = data.savedDraft ?? "";
    let initialRemaining = typeof data.remainingPhaseSeconds === "number" ? data.remainingPhaseSeconds : null;

    const renderWriting = () => {
      const phase = isLockedPhase ? spec.phases[0] : spec.phases[1];
      const phaseDuration = initialRemaining ?? phase.durationSeconds;
      initialRemaining = null;

      runner().innerHTML = `
        <div class="exam-bar">
          <div>
            <strong>${esc(spec.label)} — ${esc(caseNotes.title)}</strong>
            <div class="small" style="opacity:0.85;">${esc(phase.label)} · Spellcheck OFF · Body-word target 180–200${data.parentAttemptId && typeof data.previousScore === "number" ? ` · Revising previous ${data.previousScore}/500 draft` : data.parentAttemptId ? " · Revising previous draft" : ""}</div>
          </div>
          <div class="row">
            <span class="exam-clock" id="wr-clock">--:--</span>
            ${
              isLockedPhase
                ? `<button class="btn btn-amber btn-sm" id="wr-unlock-now">Finish Reading &rarr; Start Writing</button>`
                : `<button class="btn btn-primary btn-sm" id="wr-submit-btn">Submit Letter for Strict Grading</button>`
            }
            <button class="btn btn-ghost btn-sm" id="wr-pause-btn">Save &amp; Pause</button>
          </div>
        </div>

        ${
          isLockedPhase
            ? `<div class="lock-banner">
                 <strong>Official OET Reading Time Active:</strong> Read the clinical case notes carefully and decide which facts to keep vs. cut. The letter editor and highlighter unlock automatically when the timer reaches 00:00 (or click "Finish Reading &rarr; Start Writing" when ready).
               </div>`
            : ""
        }

        <div class="exam-split">
          <div class="card exam-pane-scroll" id="wr-notes-pane">
            <div class="row-between" style="margin-bottom:8px;">
              <h3 class="section-title" style="margin:0;">Clinical Case Notes</h3>
              <span class="pill ${isLockedPhase ? "amber" : "green"}">${isLockedPhase ? "Highlighter Locked" : "Click lines to highlight"}</span>
            </div>
            <div class="small" style="margin-bottom:8px;"><strong>Patient:</strong> ${esc(caseNotes.patientName)} (${esc(caseNotes.patientAgeSex)}) &nbsp;|&nbsp; <strong>To:</strong> ${esc(caseNotes.recipientRole)}</div>
            <div class="alert alert-blue small">${esc(caseNotes.taskPrompt)}</div>
            ${caseNotes.sections.map((s) => `
              <div class="card-soft" style="margin-bottom:8px;">
                <strong class="small">${esc(s.heading)}</strong>
                <ul style="margin:4px 0 0 18px; padding:0; font-size:13px;">
                  ${s.bullets.map((b) => `<li style="margin-bottom:3px;"><span class="${isLockedPhase ? "" : "highlightable"}">${esc(b)}</span></li>`).join("")}
                </ul>
              </div>
            `).join("")}
          </div>

          <div class="card">
            <div class="row-between" style="margin-bottom:8px;">
              <h3 class="section-title" style="margin:0;">Your Referral Letter</h3>
              <span class="pill neutral" id="wr-word-pill">0 body words (target 180–200)</span>
            </div>
            <div id="wr-inline-alert"></div>
            <textarea
              id="wr-editor"
              rows="18"
              spellcheck="false"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              ${isLockedPhase ? "disabled" : ""}
              placeholder="${isLockedPhase ? "Editor locked during Reading Time..." : "Write your formal OET clinical referral letter here (spellcheck disabled like real OET on Computer)..."}"
            >${esc(draft)}</textarea>
            <div class="row-between" style="margin-top:8px;">
              <div class="muted small">Spellcheck OFF · Body-only count excludes date, address, Re:, Dear, and sign-off.</div>
              ${
                !isLockedPhase && sampleCPlusLetter
                  ? `<button class="btn btn-outline btn-sm" id="wr-load-sample">Load Sample C+ Letter</button>`
                  : ""
              }
            </div>
          </div>
        </div>
      `;

      if (!isLockedPhase) {
        wireHighlighters(document.getElementById("wr-notes-pane"));
      }

      let currentRemainingSec = phaseDuration;
      const editor = document.getElementById("wr-editor");
      const updateWords = () => {
        draft = editor.value;
        const bw = countBodyWordsClient(draft);
        const pill = document.getElementById("wr-word-pill");
        if (pill) {
          pill.textContent = `${bw} body words (target 180–200)`;
          pill.className = `pill ${bw >= 170 && bw <= 215 ? "green" : bw > 240 ? "red" : "neutral"}`;
        }
      };
      editor?.addEventListener("input", updateWords);
      updateWords();

      document.getElementById("wr-load-sample")?.addEventListener("click", () => {
        editor.value = sampleCPlusLetter;
        updateWords();
      });

      const unlockWriting = async () => {
        clearActiveTimers();
        try {
          await api(`/api/v1/exams/${session.id}/checkpoint`, {
            method: "POST",
            body: { nextPhase: "writing_active" }
          });
          isLockedPhase = false;
          renderWriting();
        } catch (err) {
          renderRunnerError("Could Not Unlock Writing", err.message || "Network error.", unlockWriting);
        }
      };

      const saveAndPause = async () => {
        activePauseFn = null;
        clearActiveTimers();
        try {
          await api(`/api/v1/exams/${session.id}/checkpoint`, {
            method: "POST",
            body: { nextPhase: isLockedPhase ? "reading_lock" : "writing_active", draft, remainingSeconds: currentRemainingSec }
          });
        } catch { /* ignore */ }
        exitRunner();
        if (onDataChanged) await onDataChanged();
      };
      activePauseFn = saveAndPause;

      const submitWriting = async (fromTimer = false) => {
        const text = (document.getElementById("wr-editor")?.value ?? draft).trim();
        if (!text) {
          if (fromTimer) {
            activePauseFn = null;
            clearActiveTimers();
            renderRunnerError("Time Expired — Empty Draft", "The writing timer reached 00:00 with no letter written. Return to Exam Center to start a fresh attempt.", null);
          } else {
            const alertBox = document.getElementById("wr-inline-alert");
            if (alertBox) alertBox.innerHTML = `<div class="alert alert-amber small">Write your referral letter before submitting for strict grading.</div>`;
          }
          return;
        }
        activePauseFn = null;
        clearActiveTimers();
        runner().innerHTML = `<div class="card"><div class="muted">Running strict 6-criteria OET Writing rubric + safety omission &amp; copy-paste audit…</div></div>`;
        try {
          const res = await api(`/api/v1/exams/${session.id}/submit`, {
            method: "POST",
            body: { letter: text }
          });
          renderWritingReport(res, spec.label, session.mode);
          if (onDataChanged) await onDataChanged();
        } catch (err) {
          renderRunnerError("Writing Grading Failed", err.message || "Could not grade letter right now.", () => submitWriting(false));
        }
      };

      document.getElementById("wr-unlock-now")?.addEventListener("click", unlockWriting);
      document.getElementById("wr-submit-btn")?.addEventListener("click", () => submitWriting(false));
      document.getElementById("wr-pause-btn")?.addEventListener("click", saveAndPause);

      startPhaseCountdown(
        phaseDuration,
        (sec) => {
          currentRemainingSec = sec;
          const ck = document.getElementById("wr-clock");
          if (ck) {
            ck.textContent = formatClock(sec);
            ck.classList.toggle("urgent", sec <= 60);
          }
        },
        () => {
          if (isLockedPhase) unlockWriting();
          else submitWriting(true);
        }
      );
    };

    renderWriting();
  }

  function renderWritingReport(res, label, mode) {
    const passed = res.bandMeta?.passed;
    const deltaHtml =
      typeof res.scoreDelta === "number" && res.previousScore !== null
        ? `<div class="alert ${res.scoreDelta > 0 ? "alert-green" : "alert-amber"}">
             <strong>Revision Score Progress:</strong> ${res.previousScore}/500 &rarr; <strong>${res.scaledScore}/500</strong> (${res.scoreDelta >= 0 ? `+${res.scoreDelta}` : res.scoreDelta} pts!)
           </div>`
        : "";

    runner().innerHTML = `
      <div class="card">
        <div class="row-between" style="margin-bottom:12px;">
          <div>
            <span class="pill ${passed ? "green" : "amber"}">${esc(label)} · Band ${esc(res.band)}</span>
            <h2 class="score-hero-num" style="margin:6px 0 2px; font-size:26px;">${res.scaledScore} / 500 &nbsp;<span class="muted small" style="font-weight:600;">(${res.rawTotal}/${res.fullMarks} raw · ${res.bodyWordCount} body words)</span></h2>
            <div class="muted">${passed ? "Grade B Ready!" : `${res.pointsToGradeB} points needed for Grade B (350).`}</div>
          </div>
          <div class="row">
            <button class="btn btn-amber btn-sm" id="wr-revise-btn">Revise &amp; Re-Grade This Letter</button>
            <button class="btn btn-outline btn-sm" id="wr-open-clinic">Mistake Clinic</button>
            <button class="btn btn-primary btn-sm" id="wr-back-btn">Back to Exam Center</button>
          </div>
        </div>

        ${deltaHtml}
        ${res.strictCapReason ? `<div class="alert alert-red"><strong>Strict OET Cap Applied:</strong> ${esc(res.strictCapReason)}</div>` : ""}
        ${res.missingSafetyFacts?.length ? `<div class="alert alert-red"><strong>Missing Critical Clinical Safety Fact(s):</strong> ${res.missingSafetyFacts.map((m) => esc(m.label)).join("; ")}</div>` : ""}

        <h3 class="section-title">Official 6-Criteria OET Writing Breakdown (38 Marks)</h3>
        <div class="grid-2" style="margin-bottom:14px;">
          ${res.criteria.map((c) => {
            const pct = Math.min(100, Math.round((c.marks / Math.max(1, c.fullMarks)) * 100));
            return `
            <div class="card-soft">
              <div class="row-between">
                <strong>${esc(c.label)}</strong>
                <span class="pill ${c.marks / c.fullMarks >= 0.7 ? "green" : "amber"}">${c.marks}/${c.fullMarks}</span>
              </div>
              <div class="progress-track" style="height:6px; margin:7px 0;">
                <div class="progress-fill ${c.marks / c.fullMarks >= 0.7 ? "pass" : "warn"}" style="width:${pct}%"></div>
              </div>
              <div class="muted small">${esc(c.reason)}</div>
            </div>
          `;
          }).join("")}
        </div>

        ${res.irrelevantNoise?.length ? `
          <div class="alert alert-amber">
            <strong>Irrelevant Case-Note Clutter Flagged (${res.irrelevantNoise.length}):</strong>
            <ul style="margin:6px 0 0 18px; padding:0;">
              ${res.irrelevantNoise.map((n) => `<li><strong>${esc(n.label)}</strong> — ${esc(n.whyIrrelevant)}</li>`).join("")}
            </ul>
          </div>
        ` : ""}

        <h3 class="section-title">Grade C+ &rarr; Grade B Side-by-Side Rewrite Diff</h3>
        ${res.rewriteDiff.map((d) => `
          <div class="card-soft" style="margin-bottom:10px;">
            <strong>${esc(d.section)}</strong>
            <div class="diff-grid">
              <div class="diff-before"><strong>Before:</strong><br/>${esc(d.before)}</div>
              <div class="diff-after"><strong>Grade B Upgrade:</strong><br/>${esc(d.after)}</div>
            </div>
            <div class="muted small" style="margin-top:6px;">Why: ${esc(d.why)}</div>
          </div>
        `).join("")}
      </div>
    `;
    document.getElementById("wr-revise-btn")?.addEventListener("click", () => {
      launchExam("writing", mode, {
        caseId: res.caseId,
        parentAttemptId: res.attemptId,
        previousScore: res.scaledScore,
        initialDraft: res.submittedLetter ?? ""
      });
    });
    document.getElementById("wr-back-btn")?.addEventListener("click", exitRunner);
    document.getElementById("wr-open-clinic")?.addEventListener("click", () => {
      exitRunner();
      if (onOpenMistakeClinic) onOpenMistakeClinic();
    });
  }

  // =========================================================================
  // RUNNER 4: SPEAKING (Full: 2 Roleplays × Prep+Consult; Quick: 1 Roleplay)
  //           Official 9-Criteria (39 Marks) 50/50 Linguistic + Clinical
  // =========================================================================
  function startSpeakingRunner(data) {
    const { session, spec, cards, maxTurns } = data;
    const savedRps = Array.isArray(data.roleplays) ? data.roleplays : null;
    let rpIdx = Number(data.activeIndex ?? 0);
    let inPrep = session.currentPhase.endsWith("_prep");
    const scratchpads = cards.map((_, i) => savedRps?.[i]?.scratchpad ?? "");
    const histories = cards.map((c, i) => savedRps?.[i]?.history ?? [{ speaker: "patient", text: c.patientOpening }]);
    const turns = cards.map((_, i) => savedRps?.[i]?.turn ?? 0);
    let lastPatientAudio = data.patientAudio ?? null;

    const getPhaseSpec = () => {
      const pid = inPrep ? `rp${rpIdx + 1}_prep` : `rp${rpIdx + 1}_live`;
      return spec.phases.find((p) => p.id === pid) ?? spec.phases[0];
    };
    let activePhaseId = getPhaseSpec().id;
    let phaseRemainingSec =
      typeof data.remainingPhaseSeconds === "number"
        ? data.remainingPhaseSeconds
        : getPhaseSpec().durationSeconds;
    let consultTimeExpired = false;

    const renderSpeaking = () => {
      const card = cards[rpIdx];
      const phase = getPhaseSpec();
      if (phase.id !== activePhaseId) {
        activePhaseId = phase.id;
        phaseRemainingSec = phase.durationSeconds;
        consultTimeExpired = false;
      }
      const tasks = card.nurseTasks ?? card.candidateTasks ?? [];

      runner().innerHTML = `
        <div class="exam-bar">
          <div>
            <strong>${esc(spec.label)} — Roleplay ${rpIdx + 1} of ${cards.length}</strong>
            <div class="small" style="opacity:0.85;">${esc(phase.label)} · Official 9-Criteria (39 Marks · 50/50 Linguistic + Clinical)</div>
          </div>
          <div class="row">
            <span class="exam-clock" id="sp-clock">${formatClock(phaseRemainingSec)}</span>
            ${
              inPrep
                ? `<button class="btn btn-amber btn-sm" id="sp-start-live">End Prep &rarr; Start Consultation</button>`
                : `<span class="pill blue">Turn ${turns[rpIdx]}/${maxTurns}</span>`
            }
            <button class="btn btn-ghost btn-sm" id="sp-pause-btn">Save &amp; Pause</button>
          </div>
        </div>

        <div class="exam-split">
          <div class="card">
            <div class="row-between" style="margin-bottom:6px;">
              <h3 class="section-title" style="margin:0;">Candidate Roleplay Card</h3>
              <span class="pill">${esc(card.setting)}</span>
            </div>
            <div class="small" style="margin-bottom:6px;"><strong>Patient:</strong> ${esc(card.patientName)} (${esc(card.patientAgeSex)})</div>
            <p class="small" style="margin:0 0 8px;">${esc(card.background)}</p>
            <strong class="small">Your Tasks:</strong>
            <ul style="margin:4px 0 10px 18px; padding:0; font-size:13px;">
              ${tasks.map((t) => `<li style="margin-bottom:3px;">${esc(t)}</li>`).join("")}
            </ul>
            <div class="field">
              <label for="sp-scratchpad">3-Minute Prep Scratchpad (kept visible during consultation)</label>
              <textarea id="sp-scratchpad" rows="4" placeholder="Jot empathy opener, key signposts, safety red flags...">${esc(scratchpads[rpIdx])}</textarea>
            </div>
          </div>

          <div class="card">
            ${
              inPrep
                ? `
                  <div class="alert alert-amber">
                    <strong>Prep Time Active:</strong> Review the candidate tasks and write your quick opening cue in the scratchpad. Click <strong>End Prep &rarr; Start Consultation</strong> whenever you're ready to speak to the patient.
                  </div>
                  <div class="muted small">Accent calibration: natural South Asian / Nepali English accents are fully accepted; clarity, empathy, structure, information gathering, and information giving are weighted 50/50.</div>
                `
                : `
                  <div class="row-between" style="margin-bottom:8px;">
                    <h3 class="section-title" style="margin:0;">Live Patient Consultation</h3>
                    <button class="btn btn-outline btn-sm" id="sp-replay-patient">Hear Patient</button>
                  </div>
                  <div id="sp-timeout-banner">${consultTimeExpired ? `<div class="alert alert-amber small"><strong>5-Minute Consultation Clock Reached 00:00:</strong> Wrap up with your concise closing summary and follow-up plan now.</div>` : ""}</div>
                  <div class="chat-box" id="sp-chat">
                    ${histories[rpIdx].map((m) => `<div class="msg ${m.speaker}"><strong>${m.speaker === "patient" ? esc(card.patientName) : "You"}:</strong> ${esc(m.text)}</div>`).join("")}
                  </div>
                  <div class="field">
                    <textarea id="sp-reply-input" rows="3" placeholder="Speak with Push-to-Talk or type your empathetic clinical response..."></textarea>
                  </div>
                  <div class="row">
                    <button class="btn btn-primary" id="sp-send-btn">Send Turn (${turns[rpIdx] + 1}/${maxTurns})</button>
                    <button class="btn btn-outline btn-sm" id="sp-mic-btn">Push-to-Talk Mic</button>
                    <span class="muted small" id="sp-mic-status"></span>
                  </div>
                `
            }
          </div>
        </div>
      `;

      const chatEl = document.getElementById("sp-chat");
      if (chatEl) chatEl.scrollTop = chatEl.scrollHeight;

      document.getElementById("sp-scratchpad")?.addEventListener("input", (e) => {
        scratchpads[rpIdx] = e.target.value;
      });

      const saveAndPause = async () => {
        activePauseFn = null;
        clearActiveTimers();
        try {
          await api(`/api/v1/exams/${session.id}/checkpoint`, {
            method: "POST",
            body: { nextPhase: phase.id, scratchpad: scratchpads[rpIdx], remainingSeconds: phaseRemainingSec }
          });
        } catch { /* ignore */ }
        exitRunner();
        if (onDataChanged) await onDataChanged();
      };
      activePauseFn = saveAndPause;
      document.getElementById("sp-pause-btn")?.addEventListener("click", saveAndPause);

      const enterLive = async () => {
        clearActiveTimers();
        try {
          await api(`/api/v1/exams/${session.id}/checkpoint`, {
            method: "POST",
            body: { nextPhase: `rp${rpIdx + 1}_live`, scratchpad: scratchpads[rpIdx] }
          });
          inPrep = false;
          renderSpeaking();
          playPatientVoice(rpIdx === 0 ? lastPatientAudio : null, card.patientOpening);
        } catch (err) {
          renderRunnerError("Could Not Start Consultation", err.message || "Network error.", enterLive);
        }
      };

      document.getElementById("sp-start-live")?.addEventListener("click", enterLive);
      document.getElementById("sp-replay-patient")?.addEventListener("click", () => {
        const lastP = [...histories[rpIdx]].reverse().find((h) => h.speaker === "patient");
        if (lastP) playPatientVoice(lastPatientAudio, lastP.text);
      });

      const sendTurn = async (extraBody) => {
        const sendBtn = document.getElementById("sp-send-btn");
        if (sendBtn) sendBtn.disabled = true;
        try {
          const res = await api(`/api/v1/exams/${session.id}/speaking-turn`, {
            method: "POST",
            body: extraBody
          });
          turns[rpIdx] = res.turn;
          histories[rpIdx].push({ speaker: "nurse", text: res.nurseTranscript });
          histories[rpIdx].push({ speaker: "patient", text: res.patientReply });
          lastPatientAudio = res.patientAudio ?? null;

          if (res.examDone && res.examReport) {
            activePauseFn = null;
            clearActiveTimers();
            renderSpeakingReport(res.examReport, spec.label);
            if (onDataChanged) await onDataChanged();
            return;
          }
          if (res.roleplayDone && res.nextCard) {
            rpIdx += 1;
            inPrep = true;
            lastPatientAudio = null;
            renderSpeaking();
            return;
          }
          renderSpeaking();
          playPatientVoice(res.patientAudio, res.patientReply);
        } catch (err) {
          if (sendBtn) sendBtn.disabled = false;
          const st = document.getElementById("sp-mic-status");
          if (st) st.textContent = err.message;
        }
      };

      document.getElementById("sp-send-btn")?.addEventListener("click", () => {
        const msg = document.getElementById("sp-reply-input")?.value.trim();
        if (!msg) return;
        sendTurn({ message: msg });
      });

      const micBtn = document.getElementById("sp-mic-btn");
      micBtn?.addEventListener("click", async () => {
        const st = document.getElementById("sp-mic-status");
        if (mediaRecorder && mediaRecorder.state === "recording") {
          recordingCanceled = false;
          mediaRecorder.stop();
          micBtn.classList.remove("is-recording");
          micBtn.textContent = "Push-to-Talk Mic";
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
          recorder.onstop = () => {
            stream.getTracks().forEach((t) => t.stop());
            if (activeStream === stream) activeStream = null;
            if (mediaRecorder === recorder) mediaRecorder = null;
            micBtn.classList.remove("is-recording");
            if (recordingCanceled) return;
            const blob = new Blob(recordedChunks, { type: recorder.mimeType || "audio/webm" });
            const reader = new FileReader();
            reader.onloadend = () => {
              if (recordingCanceled) return;
              const b64 = String(reader.result || "").split(",")[1] || "";
              if (st) st.textContent = "Transcribing in memory (zero disk storage)...";
              sendTurn({ audioBase64: b64, mime: blob.type || "audio/webm" });
            };
            reader.readAsDataURL(blob);
          };
          recorder.start();
          micBtn.classList.add("is-recording");
          micBtn.textContent = "Stop & Send Voice";
          if (st) st.textContent = "Recording... speak naturally now.";
        } catch {
          if (st) st.textContent = "Mic unavailable — type your consultation response above.";
        }
      });

      if (phaseRemainingSec > 0) {
        startPhaseCountdown(
          phaseRemainingSec,
          (sec) => {
            phaseRemainingSec = sec;
            const ck = document.getElementById("sp-clock");
            if (ck) {
              ck.textContent = formatClock(sec);
              ck.classList.toggle("urgent", sec <= 30);
            }
          },
          () => {
            if (inPrep) {
              enterLive();
            } else {
              consultTimeExpired = true;
              const tb = document.getElementById("sp-timeout-banner");
              if (tb) {
                tb.innerHTML = `<div class="alert alert-amber small"><strong>5-Minute Consultation Clock Reached 00:00:</strong> Wrap up with your concise closing summary and follow-up plan now.</div>`;
              }
            }
          }
        );
      }
    };

    renderSpeaking();
  }

  function renderSpeakingReport(report, label) {
    const passed = report.bandMeta?.passed;
    const isCombined = Array.isArray(report.roleplayReports);

    runner().innerHTML = `
      <div class="card">
        <div class="row-between" style="margin-bottom:12px;">
          <div>
            <span class="pill ${passed ? "green" : "amber"}">${esc(label)} · Band ${esc(report.band)}</span>
            <h2 class="score-hero-num" style="margin:6px 0 2px; font-size:26px;">${report.scaledScore} / 500 &nbsp;<span class="muted small" style="font-weight:600;">(${report.rawTotal}/${report.fullMarks} raw)</span></h2>
            <div class="muted">${passed ? "Grade B Ready!" : `${report.pointsToGradeB} points needed for Grade B (350).`}</div>
          </div>
          <div class="row">
            <button class="btn btn-outline btn-sm" id="sp-open-clinic">Mistake Clinic</button>
            <button class="btn btn-primary btn-sm" id="sp-back-btn">Back to Exam Center</button>
          </div>
        </div>

        ${report.strictCapReason ? `<div class="alert alert-red"><strong>Strict Clinical Cap:</strong> ${esc(report.strictCapReason)}</div>` : ""}
        <div class="alert alert-blue small">Accent-tolerant OET Speaking (50% Linguistic / 50% Clinical Communication across all 9 official criteria).</div>

        ${
          isCombined
            ? report.roleplayReports.map((rp, i) => `
                <div class="card-soft" style="margin-bottom:12px;">
                  <div class="row-between" style="margin-bottom:6px;">
                    <strong>Roleplay ${i + 1}: ${esc(rp.cardId)}</strong>
                    <span class="pill ${rp.scaledScore >= 350 ? "green" : "amber"}">${rp.scaledScore}/500 (${rp.rawTotal}/${rp.fullMarks})</span>
                  </div>
                  ${rp.strictCapReason ? `<div class="alert alert-red small" style="margin-bottom:8px;"><strong>Roleplay ${i + 1} Cap:</strong> ${esc(rp.strictCapReason)}</div>` : ""}
                  <div class="small tabular" style="margin-bottom:8px;">Linguistic: ${rp.linguisticScore.marks}/${rp.linguisticScore.fullMarks} (${rp.linguisticScore.pct}%) · Clinical Communication: ${rp.clinicalScore.marks}/${rp.clinicalScore.fullMarks} (${rp.clinicalScore.pct}%)</div>
                  <div class="grid-2">
                    ${rp.criteria.map((c) => `
                      <div class="small" style="padding:9px 11px; background:#fff; border:1px solid var(--line); border-radius:10px;">
                        <div class="row-between"><strong>${esc(c.label)}</strong><span class="pill ${c.marks / c.fullMarks >= 0.67 ? "green" : "amber"}">${c.marks}/${c.fullMarks}</span></div>
                        <div class="muted" style="margin-top:4px;">${esc(c.reason)}</div>
                      </div>
                    `).join("")}
                  </div>
                  ${(rp.phrasingUpgrades ?? []).length ? `
                    <div style="margin-top:10px;">
                      <strong class="small">Roleplay ${i + 1} Clinical Phrasing Upgrades:</strong>
                      ${rp.phrasingUpgrades.map((u) => `
                        <div class="card-soft" style="margin-top:6px; background:#fff;">
                          <div class="diff-grid">
                            <div class="diff-before"><strong>What you said:</strong><br/>"${esc(u.original)}"</div>
                            <div class="diff-after"><strong>Grade B Clinical Upgrade:</strong><br/>"${esc(u.upgraded)}"</div>
                          </div>
                          <div class="muted small" style="margin-top:4px;">Why: ${esc(u.why)}</div>
                        </div>
                      `).join("")}
                    </div>
                  ` : ""}
                </div>
              `).join("")
            : `
              <div class="grid-2" style="margin-bottom:14px;">
                <div class="subtest-card">
                  <div class="muted small">Linguistic (4 Criteria · 50% Weight)</div>
                  <div class="subtest-score">${report.linguisticScore.marks}/${report.linguisticScore.fullMarks} <span class="muted small" style="font-weight:600;">(${report.linguisticScore.pct}%)</span></div>
                </div>
                <div class="subtest-card">
                  <div class="muted small">Clinical Communication (5 Criteria · 50% Weight)</div>
                  <div class="subtest-score">${report.clinicalScore.marks}/${report.clinicalScore.fullMarks} <span class="muted small" style="font-weight:600;">(${report.clinicalScore.pct}%)</span></div>
                </div>
              </div>
              <h3 class="section-title">All 9 Official OET Speaking Criteria (39 Marks)</h3>
              <div class="grid-2" style="margin-bottom:14px;">
                ${report.criteria.map((c) => {
                  const pct = Math.min(100, Math.round((c.marks / Math.max(1, c.fullMarks)) * 100));
                  return `
                  <div class="card-soft">
                    <div class="row-between">
                      <strong>${esc(c.label)}</strong>
                      <span class="pill ${c.marks / c.fullMarks >= 0.67 ? "green" : "amber"}">${c.marks}/${c.fullMarks}</span>
                    </div>
                    <div class="progress-track" style="height:6px; margin:7px 0;">
                      <div class="progress-fill ${c.marks / c.fullMarks >= 0.67 ? "pass" : "warn"}" style="width:${pct}%"></div>
                    </div>
                    <div class="muted small">${esc(c.reason)}</div>
                  </div>
                `;
                }).join("")}
              </div>
              ${(report.phrasingUpgrades ?? []).length ? `
                <h3 class="section-title">3 Clinical Phrasing Upgrades</h3>
                ${report.phrasingUpgrades.map((u) => `
                  <div class="card-soft" style="margin-bottom:8px;">
                    <div class="diff-grid">
                      <div class="diff-before"><strong>What you said:</strong><br/>"${esc(u.original)}"</div>
                      <div class="diff-after"><strong>Grade B Clinical Upgrade:</strong><br/>"${esc(u.upgraded)}"</div>
                    </div>
                    <div class="muted small" style="margin-top:4px;">Why: ${esc(u.why)}</div>
                  </div>
                `).join("")}
              ` : ""}
            `
        }
      </div>
    `;
    document.getElementById("sp-back-btn")?.addEventListener("click", exitRunner);
    document.getElementById("sp-open-clinic")?.addEventListener("click", () => {
      exitRunner();
      if (onOpenMistakeClinic) onOpenMistakeClinic();
    });
  }

  return { init, setMode, launchExam, resumeExam, exitRunner, pauseAndExit };
}
