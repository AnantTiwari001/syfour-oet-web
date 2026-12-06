/**
 * Exam Center ES Module (Clinical Studio 2.0) — Dual-Mode OET Exam Simulator:
 * 1) Full Real-Exam Mock (official OET-on-Computer lengths, phase locks, single-play audio, 2-roleplay Speaking)
 * 2) Quick Exam Sprint (shift-friendly exams with identical strict marking & 0–500 scale)
 * 3) Exam Focus Mode (hides global header & bottom nav mid-exam, zero scroll bleed-through)
 * 4) Mobile Pane Switcher (<920px) + Full-Height Desktop Split-Screen
 * 5) Save & Pause / Resume In-Progress Exam (`GET /api/v1/exams/:id`)
 * 6) Writing Revision Loop ("Revise & Re-Grade" with Score-Climb Delta)
 */
import {
  createVoiceCapture,
  esc,
  formatAudioTime,
  playClinicalAudio,
  speakText,
  SVG_ICONS
} from "./learn.js?v=20261206-studio2c";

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
      return `<p style="margin:0 0 9px; line-height:1.65;">${sentences.map((s) => `<span class="highlightable">${esc(s)}</span>`).join(" ")}</p>`;
    })
    .join("");
}

function wireHighlighters(container) {
  container?.querySelectorAll(".highlightable").forEach((span) => {
    span.addEventListener("click", () => span.classList.toggle("hl-mark"));
  });
}

function blockCopyPaste(container) {
  if (!container) return;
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

function setFocusMode(active) {
  document.body.classList.toggle("exam-focus-mode", Boolean(active));
}

function capitalize(str) {
  const s = String(str ?? "");
  return s ? s[0].toUpperCase() + s.slice(1) : "";
}

function renderVuBarsHtml() {
  return `<div class="vu-bars" aria-hidden="true">${Array.from({ length: 7 }, () => `<span class="vu-bar"></span>`).join("")}</div>`;
}

const BACKUP_PREFIX = "syfour_oet_backup_";

function readLocalBackup(sessionId) {
  try {
    const raw = localStorage.getItem(`${BACKUP_PREFIX}${sessionId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveLocalBackup(sessionId, payload) {
  try {
    localStorage.setItem(`${BACKUP_PREFIX}${sessionId}`, JSON.stringify({ updatedAt: Date.now(), ...payload }));
  } catch { /* ignore quota / private mode */ }
}

function clearLocalBackup(sessionId) {
  try {
    localStorage.removeItem(`${BACKUP_PREFIX}${sessionId}`);
  } catch { /* ignore */ }
}

function countNonEmptyValues(obj) {
  return Object.values(obj ?? {}).filter((v) => String(v ?? "").trim().length > 0).length;
}

function renderRecoveryBanner(hostEl, detailText, onRestore, onDismiss) {
  if (!hostEl) return;
  hostEl.innerHTML = `
    <div class="recovery-banner" role="status">
      <div>
        <strong>Unsaved offline work found on this device</strong>
        <div class="muted small">${esc(detailText)}</div>
      </div>
      <div class="row">
        <button type="button" class="btn btn-amber btn-sm" id="rec-restore-btn">Restore Local Draft</button>
        <button type="button" class="btn btn-outline btn-sm" id="rec-dismiss-btn">Dismiss</button>
      </div>
    </div>
  `;
  hostEl.querySelector("#rec-restore-btn")?.addEventListener("click", () => {
    hostEl.innerHTML = "";
    onRestore();
  });
  hostEl.querySelector("#rec-dismiss-btn")?.addEventListener("click", () => {
    hostEl.innerHTML = "";
    if (onDismiss) onDismiss();
  });
}

function resolveWeakestSkill(subtest, report) {
  const fromServer = report?.nextPractice?.skills?.[0];
  if (fromServer && fromServer.node) {
    return { node: fromServer.node, label: fromServer.label || "Weakest Skill" };
  }
  if (subtest === "reading") {
    const partA = report?.byPart?.A;
    const partB = report?.byPart?.B;
    const partC = report?.byPart?.C;
    const accA = partA?.total ? partA.correct / partA.total : 1;
    const accBC = ((partB?.total ?? 0) + (partC?.total ?? 0))
      ? ((partB?.correct ?? 0) + (partC?.correct ?? 0)) / ((partB?.total ?? 0) + (partC?.total ?? 0))
      : 1;
    if (accA < accBC) return { node: "reading-part-a-scanning", label: "Reading Part A Scanning" };
    return { node: "reading-part-bc-inference", label: "Reading Distractor Traps" };
  }
  if (subtest === "listening") {
    const partA = report?.byPart?.A;
    const accA = partA?.total ? partA.correct / partA.total : 1;
    return accA < 0.75
      ? { node: "listening-part-a-notes", label: "Listening Part A Dictation" }
      : { node: "listening-part-bc-gist", label: "Listening Clinical Dictation" };
  }
  if (subtest === "writing") {
    if (report?.missingSafetyFacts?.length) {
      return { node: "writing-case-note-selection", label: "Case-Note Triage" };
    }
    const criteria = Array.isArray(report?.criteria) ? report.criteria : [];
    const sorted = [...criteria].sort((a, b) => (a.marks / Math.max(1, a.fullMarks)) - (b.marks / Math.max(1, b.fullMarks)));
    const low = sorted[0]?.id || sorted[0]?.label?.toLowerCase() || "";
    if (low.includes("purpose")) return { node: "writing-purpose-clarity", label: "Opening Purpose" };
    if (low.includes("content") || low.includes("concise")) return { node: "writing-case-note-selection", label: "Case-Note Triage" };
    return { node: "writing-register-grammar", label: "Register & Tone" };
  }
  const criteria = Array.isArray(report?.criteria)
    ? report.criteria
    : Array.isArray(report?.roleplayReports?.[0]?.criteria)
      ? report.roleplayReports[0].criteria
      : [];
  const sorted = [...criteria].sort((a, b) => (a.marks / Math.max(1, a.fullMarks)) - (b.marks / Math.max(1, b.fullMarks)));
  const low = `${sorted[0]?.id ?? ""} ${sorted[0]?.label ?? ""}`.toLowerCase();
  if (low.includes("intelligib") || low.includes("fluency") || low.includes("pronun")) {
    return { node: "speaking-intelligibility-stress", label: "Word Stress & Clarity" };
  }
  if (low.includes("giving") || low.includes("appropriateness") || low.includes("jargon")) {
    return { node: "speaking-jargon-translation", label: "Jargon → Layperson" };
  }
  return { node: "speaking-empathy-relationship", label: "Empathy Openers" };
}

export function createExamCenter({ api, getProfession, onDataChanged, onOpenMistakeClinic, onDrillSkill }) {
  let catalog = null;
  let selectedMode = "full"; // "full" | "quick"
  let profFilter = "nursing"; // "nursing" | "medicine" | "all"
  let userPinnedAll = false;
  let timerHandle = null;
  let autoSaveHandle = null;
  let activeSpeech = null;
  let activeAudioEl = null;
  let activeVoiceCapture = null;
  let activePauseFn = null;

  const launcher = () => document.getElementById("exam-launcher");
  const runner = () => document.getElementById("exam-runner");

  function stopActiveRecording() {
    if (activeVoiceCapture) {
      activeVoiceCapture.dispose();
      activeVoiceCapture = null;
    }
  }

  function clearActiveTimers() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
    if (autoSaveHandle) {
      clearInterval(autoSaveHandle);
      autoSaveHandle = null;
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

  function startSilentAutoSave(callback) {
    if (autoSaveHandle) clearInterval(autoSaveHandle);
    autoSaveHandle = setInterval(() => {
      Promise.resolve()
        .then(() => callback())
        .catch(() => {});
    }, 30_000);
  }

  function playPatientVoice(patientAudio, fallbackText, opts = {}) {
    const callbacks = typeof opts === "function" ? { onPlayingChange: opts } : opts;
    const { onPlayingChange, onEnded, onAutoplayBlocked } = callbacks;
    if (activeAudioEl) {
      try { activeAudioEl.pause(); } catch { /* ignore */ }
      activeAudioEl = null;
    }
    let endedFired = false;
    const fireEnded = () => {
      if (endedFired) return;
      endedFired = true;
      onPlayingChange?.(false);
      onEnded?.();
    };
    const notify = (isPlaying) => {
      onPlayingChange?.(isPlaying);
    };
    if (patientAudio && patientAudio.audioBase64) {
      try {
        const mime = patientAudio.mime || "audio/wav";
        const audio = new Audio(`data:${mime};base64,${patientAudio.audioBase64}`);
        activeAudioEl = audio;
        audio.onended = () => fireEnded();
        audio.onpause = () => notify(false);
        audio.onerror = () => {
          notify(true);
          speakText(fallbackText, 0.96, () => fireEnded());
        };
        notify(true);
        audio.play().catch((err) => {
          if (err && err.name === "NotAllowedError") {
            notify(false);
            onAutoplayBlocked?.();
            return;
          }
          notify(true);
          speakText(fallbackText, 0.96, () => fireEnded());
        });
        return;
      } catch { /* fall through to browser TTS */ }
    }
    notify(true);
    speakText(fallbackText, 0.96, () => fireEnded());
  }

  function renderRunnerError(title, message, onRetry) {
    setFocusMode(false);
    runner().innerHTML = `
      <div class="card">
        <div class="alert alert-red"><strong>${esc(title)}:</strong> ${esc(message)}</div>
        <div class="row">
          ${onRetry ? `<button type="button" class="btn btn-primary btn-sm" id="exam-err-retry">Retry</button>` : ""}
          <button type="button" class="btn btn-outline btn-sm" id="exam-err-exit">Back to Exam Center</button>
        </div>
      </div>
    `;
    document.getElementById("exam-err-retry")?.addEventListener("click", onRetry);
    document.getElementById("exam-err-exit")?.addEventListener("click", exitRunner);
  }

  function exitRunner() {
    activePauseFn = null;
    clearActiveTimers();
    setFocusMode(false);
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

  function updateProfFilterUI() {
    document.querySelectorAll("#exam-prof-filter [data-prof-filter]").forEach((btn) => {
      const active = btn.dataset.profFilter === profFilter;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
  }

  function syncProfession(prof) {
    if (userPinnedAll) return;
    if (prof === "nursing" || prof === "medicine") {
      profFilter = prof;
      updateProfFilterUI();
      if (catalog) renderLauncher();
    }
  }

  async function init() {
    const initialProf = typeof getProfession === "function" ? getProfession() : "nursing";
    if (initialProf === "nursing" || initialProf === "medicine") {
      profFilter = initialProf;
    }
    updateProfFilterUI();
    document.querySelectorAll("#exam-prof-filter [data-prof-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.profFilter;
        if (next === "nursing" || next === "medicine" || next === "all") {
          profFilter = next;
          userPinnedAll = next === "all";
          updateProfFilterUI();
          renderLauncher();
        }
      });
    });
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

    const filterByProf = (list) => {
      if (profFilter === "all") return list;
      const matched = list.filter((c) => c.profession === profFilter);
      return matched.length ? matched : list;
    };
    const writingCases = filterByProf(catalog.writingCases ?? []);
    const roleplayCards = filterByProf(catalog.roleplayCards ?? []);
    const profLabel = profFilter === "all" ? "All tracks" : capitalize(profFilter);

    grid.innerHTML = specs
      .map((sp) => {
        let pickerHtml = "";
        if (sp.subtest === "reading") {
          const packs = catalog.readingExams[selectedMode] ?? [];
          pickerHtml = `
            <div class="field" style="margin-top:10px; margin-bottom:0;">
              <label for="pick-reading-pack">Exam Pack (${packs.length} shared packs)</label>
              <select id="pick-reading-pack">
                ${packs.map((p) => `<option value="${esc(p.baseId ?? p.id)}">${esc(p.title)}</option>`).join("")}
              </select>
            </div>
          `;
        } else if (sp.subtest === "listening") {
          const packs = catalog.listeningExams[selectedMode] ?? [];
          pickerHtml = `
            <div class="field" style="margin-top:10px; margin-bottom:0;">
              <label for="pick-listening-pack">Exam Pack (${packs.length} shared packs)</label>
              <select id="pick-listening-pack">
                ${packs.map((p) => `<option value="${esc(p.baseId ?? p.id)}">${esc(p.title)}</option>`).join("")}
              </select>
            </div>
          `;
        } else if (sp.subtest === "writing") {
          pickerHtml = `
            <div class="field" style="margin-top:10px; margin-bottom:0;">
              <label for="pick-writing-case">Clinical Case Notes (${writingCases.length} · ${esc(profLabel)})</label>
              <select id="pick-writing-case">
                ${writingCases.map((c) => `<option value="${esc(c.id)}">[${c.profession.toUpperCase()}] ${esc(c.title)}</option>`).join("")}
              </select>
            </div>
          `;
        } else if (sp.subtest === "speaking") {
          pickerHtml = `
            <div class="field" style="margin-top:10px; margin-bottom:0;">
              <label for="pick-speaking-card">${selectedMode === "full" ? `Roleplay 1 (${roleplayCards.length} · ${esc(profLabel)} · RP 2 auto-paired)` : `Roleplay Scenario (${roleplayCards.length} · ${esc(profLabel)})`}</label>
              <select id="pick-speaking-card">
                ${roleplayCards.map((c) => `<option value="${esc(c.id)}">[${c.profession.toUpperCase()}] ${esc(c.title)}</option>`).join("")}
              </select>
            </div>
          `;
        }
        return `
          <div class="card" style="margin-bottom:0; display:flex; flex-direction:column; justify-content:space-between; gap:14px;">
            <div>
              <div class="row-between" style="margin-bottom:8px;">
                <span class="pill ${selectedMode === "full" ? "slate" : ""}">${esc(sp.subtest.toUpperCase())} · ${sp.totalMinutes} MIN</span>
                <span class="meta-eyebrow">${esc(sp.questionCountLabel)}</span>
              </div>
              <h3 class="section-title" style="margin-bottom:6px;">${esc(sp.label)}</h3>
              <ul style="margin:0 0 4px 18px; padding:0; font-size:13px; color:var(--muted);">
                ${sp.strictRules.map((r) => `<li style="margin-bottom:3px;">${esc(r)}</li>`).join("")}
              </ul>
              ${pickerHtml}
            </div>
            <button type="button" class="btn btn-primary" style="width:100%;" data-launch-subtest="${esc(sp.subtest)}">
              Start ${esc(capitalize(sp.subtest))}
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
    runner().innerHTML = `<div class="card"><div class="row muted"><span class="spinner"></span><span>Preparing ${esc(mode)} ${esc(subtest)} exam environment…</span></div></div>`;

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
    runner().innerHTML = `<div class="card"><div class="row muted"><span class="spinner"></span><span>Restoring your saved exam session…</span></div></div>`;
    try {
      const data = await api(`/api/v1/exams/${encodeURIComponent(examId)}`);
      openRunnerForPayload(data.session.subtest, data);
    } catch (err) {
      renderErrorCard(err.message);
    }
  }

  function openRunnerForPayload(subtest, data) {
    setFocusMode(true);
    window.scrollTo({ top: 0, behavior: "instant" });
    if (subtest === "reading") startReadingRunner(data);
    else if (subtest === "listening") startListeningRunner(data);
    else if (subtest === "writing") startWritingRunner(data);
    else if (subtest === "speaking") startSpeakingRunner(data);
  }

  function renderErrorCard(msg) {
    setFocusMode(false);
    runner().innerHTML = `
      <div class="card">
        <div class="alert alert-red">${esc(msg)}</div>
        <button type="button" class="btn btn-outline" id="exam-back-err">Back to Exam Center</button>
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

  function wireMobilePaneSwitcher(splitEl, tabA, tabB, initialPane = "a") {
    const apply = (pane) => {
      splitEl?.classList.toggle("pane-a-active", pane === "a");
      splitEl?.classList.toggle("pane-b-active", pane === "b");
      tabA?.classList.toggle("active", pane === "a");
      tabB?.classList.toggle("active", pane === "b");
      tabA?.setAttribute("aria-selected", String(pane === "a"));
      tabB?.setAttribute("aria-selected", String(pane === "b"));
    };
    tabA?.addEventListener("click", () => apply("a"));
    tabB?.addEventListener("click", () => apply("b"));
    apply(initialPane);
    return apply;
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
    let checkedBackup = false;

    const persistLocal = () => saveLocalBackup(session.id, { subtest: "reading", answers });

    const renderReadingPhase = () => {
      const phase = spec.phases[phaseIdx];
      const isPartA = phase.id === "part_a";
      const qs = isPartA
        ? exam.questions.filter((q) => q.part === "A")
        : exam.questions.filter((q) => q.part === "B" || q.part === "C");
      const phaseDuration = initialRemaining ?? phase.durationSeconds;
      initialRemaining = null;

      runner().innerHTML = `
        <div class="exam-sticky-shell">
          <div class="exam-bar">
            <div class="exam-bar-info">
              <div class="exam-bar-title">${esc(spec.label)}</div>
              <div class="exam-bar-sub">${esc(phase.label)} · Tap any sentence to highlight · Copy/paste off</div>
            </div>
            <div class="exam-bar-actions">
              <span class="exam-clock" id="rd-clock">--:--</span>
              ${
                isPartA
                  ? `<button type="button" class="btn btn-amber btn-sm" id="rd-lock-next">Lock Part A &rarr; B &amp; C</button>`
                  : `<button type="button" class="btn btn-primary btn-sm" id="rd-submit-btn">Submit Reading</button>`
              }
              <button type="button" class="btn btn-ghost btn-sm" id="rd-pause-btn">Pause</button>
            </div>
          </div>

          <div class="mobile-pane-tabs">
            <div class="segmented-control full" role="tablist" aria-label="Reading exam panes">
              <button type="button" class="seg-btn active" id="rd-tab-a" role="tab" aria-selected="true">${isPartA ? "Texts A–D" : "Passages"}</button>
              <button type="button" class="seg-btn" id="rd-tab-b" role="tab" aria-selected="false">Questions (0/${qs.length})</button>
            </div>
          </div>
        </div>

        <div class="exam-split pane-a-active" id="rd-split">
          <div class="card exam-pane-scroll exam-pane-a no-copy" id="rd-texts-pane">
            ${
              isPartA
                ? `
                  <div class="exam-pane-sticky-head">
                    <div class="segmented-control full" role="tablist" aria-label="Part A clinical texts">
                      ${exam.partATexts.map((t, i) => `<button type="button" class="seg-btn ${i === activePartATextIdx ? "active" : ""}" data-text-tab="${i}">${esc(t.label)}</button>`).join("")}
                    </div>
                  </div>
                  <div id="rd-text-body">
                    <h3 class="section-title" style="margin-bottom:10px;">${esc(exam.partATexts[activePartATextIdx].label)}: ${esc(exam.partATexts[activePartATextIdx].title)}</h3>
                    ${makeHighlightableHtml(exam.partATexts[activePartATextIdx].body)}
                  </div>
                `
                : `
                  <h3 class="section-title" style="margin-bottom:10px;">Part B — Clinical Workplace Extracts</h3>
                  ${exam.partBExtracts.map((b) => `
                    <div class="list-row-col">
                      <strong>${esc(b.title)}</strong>
                      <div class="small">${makeHighlightableHtml(b.body)}</div>
                    </div>
                  `).join("")}
                  <h3 class="section-title" style="margin:18px 0 10px;">Part C — Healthcare Articles</h3>
                  ${exam.partCArticles.map((art) => `
                    <div class="list-row-col">
                      <h4 style="margin:0; font-family:var(--font-display); font-size:15px;">${esc(art.title)}</h4>
                      <div class="muted small">${esc(art.subtitle)}</div>
                      ${art.paragraphs.map((p) => `<div class="small" style="margin-top:4px;"><strong>[${esc(p.id)}]</strong> ${makeHighlightableHtml(p.text)}</div>`).join("")}
                    </div>
                  `).join("")}
                `
            }
          </div>

          <div class="card exam-pane-scroll exam-pane-b" id="rd-qs-pane">
            <div class="exam-pane-sticky-head row-between">
              <h3 class="section-title" style="margin:0;">${isPartA ? `Part A (${qs.length} Qs)` : `Parts B &amp; C (${qs.length} Qs)`}</h3>
              <span class="pill neutral" id="rd-answered-count">0/${qs.length} answered</span>
            </div>
            <div id="rd-recovery-host"></div>
            <div>
              ${qs.map((q, idx) => {
                const isCompact4 =
                  q.inputKind === "choice" &&
                  Array.isArray(q.options) &&
                  q.options.length === 4 &&
                  q.options.every((o) => String(o.text ?? "").length <= 14);
                return `
                  <div class="q-block">
                    <div class="q-prompt"><span class="q-num-badge">Q${idx + 1} · Part ${esc(q.part)}</span>${esc(q.prompt)}</div>
                    ${
                      q.inputKind === "choice" && q.options
                        ? `<div class="choice-list ${isCompact4 ? "choice-grid-4" : ""}">
                            ${q.options.map((o) => `
                              <button type="button" class="choice-btn ${answers[q.id] === o.key ? "selected" : ""}" data-qid="${esc(q.id)}" data-val="${esc(o.key)}">
                                <strong>${esc(o.key)}</strong><span>${esc(o.text)}</span>
                              </button>
                            `).join("")}
                          </div>`
                        : `<input type="text" data-qinput="${esc(q.id)}" value="${esc(answers[q.id] ?? "")}" placeholder="Type exact word or number from the text…" autocomplete="off" spellcheck="false" />`
                    }
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        </div>
      `;

      wireMobilePaneSwitcher(
        document.getElementById("rd-split"),
        document.getElementById("rd-tab-a"),
        document.getElementById("rd-tab-b"),
        "a"
      );

      const textsPane = document.getElementById("rd-texts-pane");
      wireHighlighters(textsPane);
      blockCopyPaste(textsPane);

      const updateCount = () => {
        const done = qs.filter((q) => (answers[q.id] ?? "").trim().length > 0).length;
        const cEl = document.getElementById("rd-answered-count");
        if (cEl) {
          cEl.textContent = `${done}/${qs.length} answered`;
          cEl.className = `pill ${done === qs.length ? "green" : "neutral"}`;
        }
        const tabB = document.getElementById("rd-tab-b");
        if (tabB) tabB.textContent = `Questions (${done}/${qs.length})`;
      };
      updateCount();

      if (!checkedBackup) {
        checkedBackup = true;
        const local = readLocalBackup(session.id);
        if (local?.answers && countNonEmptyValues(local.answers) > countNonEmptyValues(answers)) {
          const extra = countNonEmptyValues(local.answers);
          renderRecoveryBanner(
            document.getElementById("rd-recovery-host"),
            `Found ${extra} saved answer(s) locally from an interrupted session.`,
            () => {
              Object.assign(answers, local.answers);
              initialRemaining = currentRemainingSec;
              renderReadingPhase();
              window.showOetToast?.("Restored offline Reading answers.");
            },
            () => clearLocalBackup(session.id)
          );
        }
      }

      runner().querySelectorAll("[data-text-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activePartATextIdx = Number(btn.dataset.textTab);
          const t = exam.partATexts[activePartATextIdx];
          runner().querySelectorAll("[data-text-tab]").forEach((b, i) => {
            b.classList.toggle("active", i === activePartATextIdx);
          });
          const bodyEl = document.getElementById("rd-text-body");
          bodyEl.innerHTML = `<h3 class="section-title" style="margin-bottom:10px;">${esc(t.label)}: ${esc(t.title)}</h3>${makeHighlightableHtml(t.body)}`;
          wireHighlighters(bodyEl);
        });
      });

      runner().querySelectorAll("[data-qid]").forEach((btn) => {
        btn.addEventListener("click", () => {
          answers[btn.dataset.qid] = btn.dataset.val;
          btn.parentElement.querySelectorAll(".choice-btn").forEach((b) => b.classList.remove("selected"));
          btn.classList.add("selected");
          updateCount();
          persistLocal();
        });
      });
      runner().querySelectorAll("[data-qinput]").forEach((inp) => {
        inp.addEventListener("input", () => {
          answers[inp.dataset.qinput] = inp.value;
          updateCount();
          persistLocal();
        });
      });

      let currentRemainingSec = phaseDuration;

      const advanceToPartBC = async () => {
        clearActiveTimers();
        persistLocal();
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
        persistLocal();
        try {
          await api(`/api/v1/exams/${session.id}/checkpoint`, {
            method: "POST",
            body: { nextPhase: phase.id, answers, remainingSeconds: currentRemainingSec }
          });
          clearLocalBackup(session.id);
        } catch { /* keep local backup if offline */ }
        exitRunner();
        window.showOetToast?.("Reading exam saved — resume anytime from Study Hub.");
        if (onDataChanged) await onDataChanged();
      };
      activePauseFn = saveAndPause;

      const submitReading = async () => {
        activePauseFn = null;
        clearActiveTimers();
        runner().innerHTML = `<div class="card"><div class="row muted"><span class="spinner"></span><span>Scoring ${exam.questions.length} Reading answers on official 0–500 scale…</span></div></div>`;
        try {
          const res = await api(`/api/v1/exams/${session.id}/submit`, {
            method: "POST",
            body: { answers }
          });
          clearLocalBackup(session.id);
          renderObjectiveReport(res, spec.label, "reading");
          if (onDataChanged) await onDataChanged();
        } catch (err) {
          renderRunnerError("Reading Submission Failed", err.message || "Please check your connection and retry.", submitReading);
        }
      };

      document.getElementById("rd-lock-next")?.addEventListener("click", async () => {
        const unanswered = qs.filter((q) => !(answers[q.id] ?? "").trim()).length;
        const ok = await window.showOetConfirm?.({
          title: "Lock Part A Permanently?",
          body: unanswered > 0
            ? `${unanswered} of ${qs.length} Part A questions are still unanswered. Like the real OET exam, you cannot return to Part A once locked.`
            : `All ${qs.length} Part A questions are answered. Lock Part A now and move on to Parts B & C?`,
          confirmText: "Lock Part A & Continue",
          cancelText: "Keep Working",
          tone: "amber"
        });
        if (ok !== false) advanceToPartBC();
      });
      document.getElementById("rd-submit-btn")?.addEventListener("click", async () => {
        const unanswered = qs.filter((q) => !(answers[q.id] ?? "").trim()).length;
        const ok = await window.showOetConfirm?.({
          title: "Submit Reading Exam?",
          body: unanswered > 0
            ? `${unanswered} of ${qs.length} Parts B & C questions are still unanswered. Submit your Reading exam for official 0–500 scoring anyway?`
            : `Submit all ${exam.questions.length} Reading answers for official 0–500 scoring?`,
          confirmText: "Submit Reading",
          cancelText: "Review Answers",
          tone: "primary"
        });
        if (ok !== false) submitReading();
      });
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

      // Silent background checkpoint every 30s (NEVER sends remainingSeconds so server phaseLockAt stays authoritative)
      startSilentAutoSave(() =>
        api(`/api/v1/exams/${session.id}/checkpoint`, {
          method: "POST",
          body: { nextPhase: phase.id, answers }
        })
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
    let checkedBackup = false;

    const persistLocal = () =>
      saveLocalBackup(session.id, { subtest: "listening", answers, playedTracks: [...playedTracks] });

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
      const headingText = /\bQs?\b|\bQuestions?\b/i.test(phase.label)
        ? phase.label
        : `${phase.label} (${questions.length} Qs)`;

      runner().innerHTML = `
        <div class="exam-sticky-shell">
          <div class="exam-bar">
            <div class="exam-bar-info">
              <div class="exam-bar-title">${esc(spec.label)}</div>
              <div class="exam-bar-sub">${esc(phase.label)} · ${session.mode === "full" ? "Single-play audio · One-way lock" : "Quick sprint · Replay allowed"}</div>
            </div>
            <div class="exam-bar-actions">
              <span class="exam-clock" id="ls-clock">--:--</span>
              ${
                isLast
                  ? `<button type="button" class="btn btn-primary btn-sm" id="ls-submit-btn">Submit Listening</button>`
                  : `<button type="button" class="btn btn-amber btn-sm" id="ls-next-phase">Lock Section &rarr; Next</button>`
              }
              <button type="button" class="btn btn-ghost btn-sm" id="ls-pause-btn">Pause</button>
            </div>
          </div>
        </div>

        <div class="exam-content-wrap">
          <div id="ls-recovery-host"></div>
          <div class="card">
            <div class="row-between" style="margin-bottom:10px;">
              <div>
                <h3 class="section-title" style="margin-bottom:2px;">Clinical Audio Tracks</h3>
                <div class="muted small">${session.mode === "full" ? "Full Mock enforces official single-play audio (no rewind). Full transcripts unlock right after submission." : "Press Play on each extract and answer below. Full transcripts unlock after submission."}</div>
              </div>
              <span class="pill ${session.mode === "full" ? "slate" : "blue"}">${session.mode === "full" ? "Single-Play Lock" : "Sprint Audio"}</span>
            </div>

            <div style="display:flex; flex-direction:column; gap:10px;">
              ${tracks.map((tr) => {
                const locked = session.mode === "full" && playedTracks.has(tr.id);
                return `
                  <div class="audio-player">
                    <button type="button" class="audio-play-orb" data-play-track="${esc(tr.id)}" aria-label="Play ${esc(tr.title)}" ${locked ? "disabled" : ""}>
                      ${SVG_ICONS.play}
                    </button>
                    <div class="audio-center">
                      <div class="audio-top-meta">
                        <span class="audio-title-line">${esc(tr.title)}</span>
                        <span class="row" style="gap:6px; flex-shrink:0;">
                          <span class="eq-bars" id="track-eq-${esc(tr.id)}"><span></span><span></span><span></span></span>
                          <span class="tabular" id="track-time-${esc(tr.id)}">00:00</span>
                        </span>
                      </div>
                      <div class="audio-track-bar readonly" id="track-bar-${esc(tr.id)}">
                        <div class="audio-track-fill" id="track-fill-${esc(tr.id)}" style="width:${locked ? 100 : 0}%;"></div>
                      </div>
                      <div class="muted small" id="track-status-${esc(tr.id)}">${locked ? "Played · Single-play locked" : "Ready to play"}</div>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>

          <div class="card">
            <div class="row-between" style="margin-bottom:6px;">
              <h3 class="section-title" style="margin:0;">${esc(headingText)}</h3>
              <span class="pill neutral" id="ls-answered-count">0/${questions.length} answered</span>
            </div>
            <div>
              ${questions.map((q, idx) => `
                <div class="q-block">
                  <div class="q-prompt"><span class="q-num-badge">Q${idx + 1}</span>${esc(q.prompt)}</div>
                  ${
                    q.inputKind === "choice" && q.options
                      ? `<div class="choice-list">
                          ${q.options.map((o) => `
                            <button type="button" class="choice-btn ${answers[q.id] === o.key ? "selected" : ""}" data-qid="${esc(q.id)}" data-val="${esc(o.key)}">
                              <strong>${esc(o.key)}</strong><span>${esc(o.text)}</span>
                            </button>
                          `).join("")}
                        </div>`
                      : `<input type="text" data-qinput="${esc(q.id)}" value="${esc(answers[q.id] ?? "")}" placeholder="Type exact word(s) or number you hear…" autocomplete="off" spellcheck="false" />`
                  }
                </div>
              `).join("")}
            </div>
          </div>
        </div>
      `;

      let currentRemainingSec = phaseDuration;

      const updateCount = () => {
        const done = questions.filter((q) => (answers[q.id] ?? "").trim().length > 0).length;
        const cEl = document.getElementById("ls-answered-count");
        if (cEl) {
          cEl.textContent = `${done}/${questions.length} answered`;
          cEl.className = `pill ${done === questions.length ? "green" : "neutral"}`;
        }
      };
      updateCount();

      if (!checkedBackup) {
        checkedBackup = true;
        const local = readLocalBackup(session.id);
        if (local?.answers && countNonEmptyValues(local.answers) > countNonEmptyValues(answers)) {
          const extra = countNonEmptyValues(local.answers);
          renderRecoveryBanner(
            document.getElementById("ls-recovery-host"),
            `Found ${extra} saved Listening answer(s) locally from an interrupted session.`,
            () => {
              Object.assign(answers, local.answers);
              initialRemaining = currentRemainingSec;
              renderListeningPhase();
              window.showOetToast?.("Restored offline Listening answers.");
            },
            () => clearLocalBackup(session.id)
          );
        }
      }

      runner().querySelectorAll("[data-play-track]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const tid = btn.dataset.playTrack;
          const tr = tracks.find((t) => t.id === tid);
          if (!tr) return;
          playedTracks.add(tid);
          persistLocal();
          if (session.mode === "full") {
            btn.disabled = true;
            api(`/api/v1/exams/${session.id}/checkpoint`, {
              method: "POST",
              body: { nextPhase: phase.id, answers, playedTracks: [...playedTracks] }
            }).catch(() => {});
          }
          const st = document.getElementById(`track-status-${tid}`);
          const eq = document.getElementById(`track-eq-${tid}`);
          const timeEl = document.getElementById(`track-time-${tid}`);
          const fillEl = document.getElementById(`track-fill-${tid}`);

          runner().querySelectorAll(".eq-bars").forEach((el) => el.classList.remove("playing"));
          if (activeSpeech) activeSpeech.stop();
          activeSpeech = playClinicalAudio({
            api,
            trackId: tr.id,
            dialogue: tr.dialogue,
            rate: 1.0,
            onStatus: (msg) => {
              if (st) st.textContent = session.mode === "full" ? `${msg} · Single-play` : msg;
            },
            onProgress: ({ state, currentTime, duration, pct }) => {
              const playing = state === "playing";
              eq?.classList.toggle("playing", playing);
              if (fillEl) fillEl.style.width = `${pct}%`;
              if (timeEl) {
                timeEl.textContent = duration > 0
                  ? `${formatAudioTime(currentTime)} / ${formatAudioTime(duration)}`
                  : formatAudioTime(currentTime);
              }
            },
            onDone: () => {
              eq?.classList.remove("playing");
              if (fillEl) fillEl.style.width = "100%";
              if (st) st.textContent = session.mode === "full" ? "Played · Single-play locked" : "Track complete";
            }
          });
        });
      });

      runner().querySelectorAll("[data-qid]").forEach((btn) => {
        btn.addEventListener("click", () => {
          answers[btn.dataset.qid] = btn.dataset.val;
          btn.parentElement.querySelectorAll(".choice-btn").forEach((b) => b.classList.remove("selected"));
          btn.classList.add("selected");
          updateCount();
          persistLocal();
        });
      });
      runner().querySelectorAll("[data-qinput]").forEach((inp) => {
        inp.addEventListener("input", () => {
          answers[inp.dataset.qinput] = inp.value;
          updateCount();
          persistLocal();
        });
      });

      const nextPhase = async () => {
        clearActiveTimers();
        persistLocal();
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
        persistLocal();
        try {
          await api(`/api/v1/exams/${session.id}/checkpoint`, {
            method: "POST",
            body: { nextPhase: phase.id, answers, playedTracks: [...playedTracks], remainingSeconds: currentRemainingSec }
          });
          clearLocalBackup(session.id);
        } catch { /* keep local backup if offline */ }
        exitRunner();
        window.showOetToast?.("Listening exam saved — resume anytime from Study Hub.");
        if (onDataChanged) await onDataChanged();
      };
      activePauseFn = saveAndPause;

      const submitListening = async () => {
        activePauseFn = null;
        clearActiveTimers();
        runner().innerHTML = `<div class="card"><div class="row muted"><span class="spinner"></span><span>Scoring ${exam.questions.length} Listening answers…</span></div></div>`;
        try {
          const res = await api(`/api/v1/exams/${session.id}/submit`, {
            method: "POST",
            body: { answers }
          });
          clearLocalBackup(session.id);
          renderObjectiveReport(res, spec.label, "listening");
          if (onDataChanged) await onDataChanged();
        } catch (err) {
          renderRunnerError("Listening Submission Failed", err.message || "Please check your connection and retry.", submitListening);
        }
      };

      document.getElementById("ls-next-phase")?.addEventListener("click", async () => {
        const unanswered = questions.filter((q) => !(answers[q.id] ?? "").trim()).length;
        const ok = await window.showOetConfirm?.({
          title: `Lock ${phase.label}?`,
          body: unanswered > 0
            ? `${unanswered} of ${questions.length} questions in this section are still unanswered. You cannot return once locked.`
            : `All ${questions.length} questions answered. Lock this section and continue to the next part?`,
          confirmText: "Lock Section & Continue",
          cancelText: "Keep Working",
          tone: "amber"
        });
        if (ok !== false) nextPhase();
      });
      document.getElementById("ls-submit-btn")?.addEventListener("click", async () => {
        const unanswered = questions.filter((q) => !(answers[q.id] ?? "").trim()).length;
        const ok = await window.showOetConfirm?.({
          title: "Submit Listening Exam?",
          body: unanswered > 0
            ? `${unanswered} of ${questions.length} questions in this section are still unanswered. Submit Listening for scoring and unlock full transcripts?`
            : `Submit all ${exam.questions.length} Listening answers and unlock full post-exam transcripts?`,
          confirmText: "Submit Listening",
          cancelText: "Review Answers",
          tone: "primary"
        });
        if (ok !== false) submitListening();
      });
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

      startSilentAutoSave(() =>
        api(`/api/v1/exams/${session.id}/checkpoint`, {
          method: "POST",
          body: { nextPhase: phase.id, answers, playedTracks: [...playedTracks] }
        })
      );
    };

    renderListeningPhase();
  }

  function renderObjectiveReport(res, label, subtest = "reading") {
    setFocusMode(false);
    const passed = res.bandMeta?.passed;
    const weakest = resolveWeakestSkill(subtest, res);
    runner().innerHTML = `
      <div class="card">
        <div class="row-between" style="margin-bottom:14px;">
          <div>
            <span class="pill ${passed ? "green" : "amber"}">${esc(label)} · Band ${esc(res.band)}</span>
            <h2 class="score-hero-num" style="margin:6px 0 2px; font-size:28px;">${res.scaledScore} / 500 <span class="muted small" style="font-weight:600;">(${res.rawCorrect}/${res.totalQuestions} · ${res.accuracyPct}%)</span></h2>
            <div class="muted">${passed ? "Grade B Ready!" : `${res.pointsToGradeB} points needed for Grade B (350). Missed items added to your Mistake Clinic.`}</div>
          </div>
          <div class="row">
            <button type="button" class="btn btn-primary btn-sm" id="obj-drill-weakest">Drill ${esc(weakest.label)} &rarr;</button>
            <button type="button" class="btn btn-outline btn-sm" id="obj-open-clinic">Mistake Clinic</button>
            <button type="button" class="btn btn-outline btn-sm" id="obj-back-btn">Exam Center</button>
          </div>
        </div>

        <div class="grid-4" style="margin-bottom:16px;">
          ${["A", "B", "C"].map((part) => `
            <div class="subtest-card">
              <div class="meta-eyebrow">Part ${part}</div>
              <div class="subtest-score">${res.byPart[part].correct}/${res.byPart[part].total}</div>
            </div>
          `).join("")}
          <div class="subtest-card">
            <div class="meta-eyebrow">OET Grade</div>
            <div class="subtest-score">${esc(res.band)}</div>
          </div>
        </div>

        ${
          res.transcripts?.length
            ? `<details style="margin-bottom:16px;">
                 <summary class="btn btn-outline btn-sm" style="display:inline-flex; cursor:pointer;">Study Post-Exam Listening Transcripts (${res.transcripts.length} extracts)</summary>
                 <div style="margin-top:10px;">
                   ${res.transcripts.map((t) => `
                     <div class="list-row-col">
                       <strong class="small">${esc(t.title)}</strong>
                       ${t.dialogue.map((l) => `<div class="small"><strong>${esc(l.speaker)}:</strong> ${esc(l.line)}</div>`).join("")}
                     </div>
                   `).join("")}
                 </div>
               </details>`
            : ""
        }

        <h3 class="section-title" style="margin-bottom:8px;">Item-by-Item Answer Key &amp; Rationales</h3>
        <div>
          ${res.items.map((it, idx) => `
            <div class="list-row-col" style="padding-left:12px; border-left:3.5px solid ${it.verdict === "correct" ? "var(--green)" : "var(--red)"};">
              <div class="row-between">
                <strong class="small">Q${idx + 1} · Part ${esc(it.part)}</strong>
                <span class="pill ${it.verdict === "correct" ? "green" : "red"}">${it.verdict === "correct" ? "1/1" : "0/1"}</span>
              </div>
              <div class="small">Your answer: <code>${esc(it.userAnswer || "(blank)")}</code> · Official key: <strong>${esc(it.correctAnswer)}</strong></div>
              <div class="muted small">${esc(it.rationale)}</div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
    document.getElementById("obj-drill-weakest")?.addEventListener("click", () => {
      exitRunner();
      onDrillSkill?.(weakest.node);
    });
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
    let checkedBackup = false;

    const persistLocal = () => {
      if (!isLockedPhase) saveLocalBackup(session.id, { subtest: "writing", draft });
    };

    const renderWriting = () => {
      const phase = isLockedPhase ? spec.phases[0] : spec.phases[1];
      const phaseDuration = initialRemaining ?? phase.durationSeconds;
      initialRemaining = null;
      const initWords = countBodyWordsClient(draft);

      runner().innerHTML = `
        <div class="exam-sticky-shell">
          <div class="exam-bar">
            <div class="exam-bar-info">
              <div class="exam-bar-title">${esc(spec.label)} — ${esc(caseNotes.title)}</div>
              <div class="exam-bar-sub">${esc(phase.label)} · Spellcheck OFF · Target 180–200 body words${data.parentAttemptId && typeof data.previousScore === "number" ? ` · Revising ${data.previousScore}/500 draft` : ""}</div>
            </div>
            <div class="exam-bar-actions">
              <span class="exam-clock" id="wr-clock">--:--</span>
              ${
                isLockedPhase
                  ? `<button type="button" class="btn btn-amber btn-sm" id="wr-unlock-now">Start Writing &rarr;</button>`
                  : `<button type="button" class="btn btn-primary btn-sm" id="wr-submit-btn">Submit Letter</button>`
              }
              <button type="button" class="btn btn-ghost btn-sm" id="wr-pause-btn">Pause</button>
            </div>
          </div>

          <div class="mobile-pane-tabs">
            <div class="segmented-control full" role="tablist" aria-label="Writing exam panes">
              <button type="button" class="seg-btn ${isLockedPhase ? "active" : ""}" id="wr-tab-a" role="tab" aria-selected="${isLockedPhase}">Case Notes</button>
              <button type="button" class="seg-btn ${!isLockedPhase ? "active" : ""}" id="wr-tab-b" role="tab" aria-selected="${!isLockedPhase}">Letter (${initWords}w)</button>
            </div>
          </div>
        </div>

        ${
          isLockedPhase
            ? `<div class="lock-banner">
                 <strong>Official OET Reading Time Active:</strong> Study the case notes and decide which facts to keep vs. cut. Your editor unlocks automatically at 00:00 (or tap <strong>Start Writing &rarr;</strong> when ready).
               </div>`
            : ""
        }

        <div class="exam-split ${isLockedPhase ? "pane-a-active" : "pane-b-active"}" id="wr-split">
          <div class="card exam-pane-scroll exam-pane-a" id="wr-notes-pane">
            <div class="exam-pane-sticky-head row-between">
              <h3 class="section-title" style="margin:0;">Clinical Case Notes</h3>
              <span class="pill ${isLockedPhase ? "amber" : "green"}">${isLockedPhase ? "Reading Only" : "Tap to highlight"}</span>
            </div>
            <div class="small" style="margin-bottom:10px;"><strong>Patient:</strong> ${esc(caseNotes.patientName)} (${esc(caseNotes.patientAgeSex)}) · <strong>To:</strong> ${esc(caseNotes.recipientRole)}</div>
            <div class="alert alert-blue small">${esc(caseNotes.taskPrompt)}</div>
            <div>
              ${caseNotes.sections.map((s) => `
                <div class="list-row-col">
                  <strong class="small">${esc(s.heading)}</strong>
                  <ul style="margin:2px 0 0 18px; padding:0; font-size:13.5px;">
                    ${s.bullets.map((b) => `<li style="margin-bottom:4px;"><span class="${isLockedPhase ? "" : "highlightable"}">${esc(b)}</span></li>`).join("")}
                  </ul>
                </div>
              `).join("")}
            </div>
          </div>

          <div class="card exam-pane-scroll exam-pane-b" style="display:flex; flex-direction:column;">
            <div class="row-between" style="margin-bottom:10px;">
              <h3 class="section-title" style="margin:0;">Your Referral Letter</h3>
              <span class="pill neutral" id="wr-word-pill">${initWords} body words · 180–200</span>
            </div>
            <div id="wr-recovery-host"></div>
            <div id="wr-inline-alert"></div>
            <textarea
              id="wr-editor"
              rows="18"
              style="flex:1 1 auto;"
              spellcheck="false"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              ${isLockedPhase ? "disabled" : ""}
              placeholder="${isLockedPhase ? "Editor locked during Reading Time…" : "Write your formal OET clinical referral letter here (spellcheck disabled like real OET on Computer)…"}"
            >${esc(draft)}</textarea>
            <div class="row-between" style="margin-top:10px;">
              <div class="muted small">Spellcheck OFF · Ctrl/Cmd+S saves draft · Auto-backed up locally &amp; every 30s.</div>
              ${
                !isLockedPhase && sampleCPlusLetter
                  ? `<button type="button" class="btn btn-outline btn-sm" id="wr-load-sample">Load Sample C+ Letter</button>`
                  : ""
              }
            </div>
          </div>
        </div>
      `;

      wireMobilePaneSwitcher(
        document.getElementById("wr-split"),
        document.getElementById("wr-tab-a"),
        document.getElementById("wr-tab-b"),
        isLockedPhase ? "a" : "b"
      );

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
          pill.textContent = `${bw} body words · 180–200`;
          pill.className = `pill ${bw >= 170 && bw <= 215 ? "green" : bw > 240 ? "red" : "neutral"}`;
        }
        const tabB = document.getElementById("wr-tab-b");
        if (tabB) tabB.textContent = `Letter (${bw}w)`;
      };
      editor?.addEventListener("input", () => {
        updateWords();
        persistLocal();
      });
      editor?.addEventListener("keydown", (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          persistLocal();
          const body = isLockedPhase
            ? { nextPhase: "reading_lock", remainingSeconds: currentRemainingSec }
            : { nextPhase: "writing_active", draft, remainingSeconds: currentRemainingSec };
          api(`/api/v1/exams/${session.id}/checkpoint`, { method: "POST", body })
            .then(() => window.showOetToast?.("Draft saved."))
            .catch(() => window.showOetToast?.("Saved locally on this device.", "info"));
        }
      });
      updateWords();

      if (!isLockedPhase && !checkedBackup) {
        checkedBackup = true;
        const local = readLocalBackup(session.id);
        const localText = String(local?.draft ?? "");
        if (localText.trim().length > 0 && localText.trim() !== draft.trim() && localText.length > draft.length) {
          const bw = countBodyWordsClient(localText);
          renderRecoveryBanner(
            document.getElementById("wr-recovery-host"),
            `Found a newer local draft (${bw} body words) saved on this device.`,
            () => {
              draft = localText;
              if (editor) editor.value = localText;
              updateWords();
              window.showOetToast?.("Restored offline Writing draft.");
            },
            () => clearLocalBackup(session.id)
          );
        }
      }

      document.getElementById("wr-load-sample")?.addEventListener("click", () => {
        editor.value = sampleCPlusLetter;
        updateWords();
        persistLocal();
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
        persistLocal();
        try {
          const body = isLockedPhase
            ? { nextPhase: "reading_lock", remainingSeconds: currentRemainingSec }
            : { nextPhase: "writing_active", draft, remainingSeconds: currentRemainingSec };
          await api(`/api/v1/exams/${session.id}/checkpoint`, { method: "POST", body });
          clearLocalBackup(session.id);
        } catch { /* keep local backup if offline */ }
        exitRunner();
        window.showOetToast?.("Writing draft saved — resume anytime from Study Hub.");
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
        runner().innerHTML = `<div class="card"><div class="row muted"><span class="spinner"></span><span>Running strict 6-criteria OET Writing rubric + safety omission &amp; copy-paste audit…</span></div></div>`;
        try {
          const res = await api(`/api/v1/exams/${session.id}/submit`, {
            method: "POST",
            body: { letter: text }
          });
          clearLocalBackup(session.id);
          renderWritingReport(res, spec.label, session.mode);
          if (onDataChanged) await onDataChanged();
        } catch (err) {
          renderRunnerError("Writing Grading Failed", err.message || "Could not grade letter right now.", () => submitWriting(false));
        }
      };

      document.getElementById("wr-unlock-now")?.addEventListener("click", unlockWriting);
      document.getElementById("wr-submit-btn")?.addEventListener("click", async () => {
        const text = (document.getElementById("wr-editor")?.value ?? draft).trim();
        if (!text) {
          const alertBox = document.getElementById("wr-inline-alert");
          if (alertBox) alertBox.innerHTML = `<div class="alert alert-amber small">Write your referral letter before submitting for strict grading.</div>`;
          return;
        }
        const bw = countBodyWordsClient(text);
        const outsideRange = bw < 150 || bw > 220;
        const ok = await window.showOetConfirm?.({
          title: outsideRange ? "Submit Letter Outside 180–200 Word Target?" : "Submit Referral Letter for Grading?",
          body: outsideRange
            ? `Your letter currently has ${bw} body words (official OET target is 180–200). Letters far under/over target risk Conciseness & Clarity deductions. Submit anyway?`
            : `Your letter has ${bw} body words. Submit now for strict 6-criteria OET Writing rubric grading?`,
          confirmText: "Submit Letter",
          cancelText: "Keep Editing",
          tone: outsideRange ? "amber" : "primary"
        });
        if (ok !== false) submitWriting(false);
      });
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

      // Silent 30s background draft backup ONLY once writing is unlocked (never during reading_lock, never sending remainingSeconds)
      if (!isLockedPhase) {
        startSilentAutoSave(() =>
          api(`/api/v1/exams/${session.id}/checkpoint`, {
            method: "POST",
            body: { nextPhase: "writing_active", draft }
          })
        );
      }
    };

    renderWriting();
  }

  function renderWritingReport(res, label, mode) {
    setFocusMode(false);
    const passed = res.bandMeta?.passed;
    const weakest = resolveWeakestSkill("writing", res);
    const deltaHtml =
      typeof res.scoreDelta === "number" && res.previousScore !== null
        ? `<div class="alert ${res.scoreDelta > 0 ? "alert-green" : "alert-amber"}">
             <strong>Revision Score Progress:</strong> ${res.previousScore}/500 &rarr; <strong>${res.scaledScore}/500</strong> (${res.scoreDelta >= 0 ? `+${res.scoreDelta}` : res.scoreDelta} pts!)
           </div>`
        : "";

    runner().innerHTML = `
      <div class="card">
        <div class="row-between" style="margin-bottom:14px;">
          <div>
            <span class="pill ${passed ? "green" : "amber"}">${esc(label)} · Band ${esc(res.band)}</span>
            <h2 class="score-hero-num" style="margin:6px 0 2px; font-size:28px;">${res.scaledScore} / 500 <span class="muted small" style="font-weight:600;">(${res.rawTotal}/${res.fullMarks} raw · ${res.bodyWordCount} body words)</span></h2>
            <div class="muted">${passed ? "Grade B Ready!" : `${res.pointsToGradeB} points needed for Grade B (350).`}</div>
          </div>
          <div class="row">
            <button type="button" class="btn btn-amber btn-sm" id="wr-revise-btn">Revise &amp; Re-Grade</button>
            <button type="button" class="btn btn-primary btn-sm" id="wr-drill-weakest">Drill ${esc(weakest.label)} &rarr;</button>
            <button type="button" class="btn btn-outline btn-sm" id="wr-open-clinic">Mistake Clinic</button>
            <button type="button" class="btn btn-outline btn-sm" id="wr-back-btn">Exam Center</button>
          </div>
        </div>

        ${deltaHtml}
        ${res.strictCapReason ? `<div class="alert alert-red"><strong>Strict OET Cap Applied:</strong> ${esc(res.strictCapReason)}</div>` : ""}
        ${res.missingSafetyFacts?.length ? `<div class="alert alert-red"><strong>Missing Critical Clinical Safety Fact(s):</strong> ${res.missingSafetyFacts.map((m) => esc(m.label)).join("; ")}</div>` : ""}

        <h3 class="section-title" style="margin-bottom:10px;">Official 6-Criteria OET Writing Breakdown (38 Marks)</h3>
        <div class="grid-2" style="margin-bottom:16px;">
          ${res.criteria.map((c) => {
            const pct = Math.min(100, Math.round((c.marks / Math.max(1, c.fullMarks)) * 100));
            return `
            <div class="card-soft">
              <div class="row-between">
                <strong>${esc(c.label)}</strong>
                <span class="pill ${c.marks / c.fullMarks >= 0.7 ? "green" : "amber"}">${c.marks}/${c.fullMarks}</span>
              </div>
              <div class="progress-track" style="height:6px; margin:8px 0;">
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

        <h3 class="section-title" style="margin-bottom:8px;">Grade C+ &rarr; Grade B Side-by-Side Rewrite Diff</h3>
        <div>
          ${res.rewriteDiff.map((d) => `
            <div class="list-row-col">
              <strong>${esc(d.section)}</strong>
              <div class="diff-grid">
                <div class="diff-before"><strong>Before:</strong><br/>${esc(d.before)}</div>
                <div class="diff-after"><strong>Grade B Upgrade:</strong><br/>${esc(d.after)}</div>
              </div>
              <div class="muted small">Why: ${esc(d.why)}</div>
            </div>
          `).join("")}
        </div>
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
    document.getElementById("wr-drill-weakest")?.addEventListener("click", () => {
      exitRunner();
      onDrillSkill?.(weakest.node);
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
  //           + Hands-Free Voice-to-Voice Mode with VAD Auto-Stop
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
    let handsFreeMode = false;
    let autoListenTimer = null;
    let checkedBackup = false;

    const persistLocal = () => saveLocalBackup(session.id, { subtest: "speaking", scratchpads });

    const clearAutoListen = () => {
      if (autoListenTimer) {
        clearTimeout(autoListenTimer);
        autoListenTimer = null;
      }
    };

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

    const setHfStatus = (text) => {
      const el = document.getElementById("sp-hf-state");
      if (el) el.textContent = text;
    };

    const playAndChainHandsFree = (patientAudio, text) => {
      clearAutoListen();
      const setPatientEq = (playing) => {
        document.getElementById("sp-patient-eq")?.classList.toggle("playing", playing);
        if (playing) setHfStatus("Patient speaking…");
      };
      playPatientVoice(patientAudio, text, {
        onPlayingChange: setPatientEq,
        onAutoplayBlocked: () => {
          setHfStatus("Tap Hear Patient");
          window.showOetToast?.("Tap 'Hear Patient' to play patient audio on this device.");
        },
        onEnded: () => {
          if (handsFreeMode && !inPrep && activeVoiceCapture && !activeVoiceCapture.isRecording()) {
            setHfStatus("Listening to you…");
            autoListenTimer = setTimeout(() => {
              if (handsFreeMode && !inPrep && activeVoiceCapture && !activeVoiceCapture.isRecording()) {
                activeVoiceCapture.start();
              }
            }, 350);
          } else {
            setHfStatus(handsFreeMode ? "Hands-Free Ready" : "Manual Turn Mode");
          }
        }
      });
    };

    const renderSpeaking = () => {
      clearAutoListen();
      const card = cards[rpIdx];
      const phase = getPhaseSpec();
      const prepPhase = spec.phases.find((p) => p.id === `rp${rpIdx + 1}_prep`);
      const prepMinutes = Math.max(1, Math.round((prepPhase?.durationSeconds ?? 180) / 60));
      if (phase.id !== activePhaseId) {
        activePhaseId = phase.id;
        phaseRemainingSec = phase.durationSeconds;
        consultTimeExpired = false;
      }
      const tasks = card.nurseTasks ?? card.candidateTasks ?? [];

      runner().innerHTML = `
        <div class="exam-sticky-shell">
          <div class="exam-bar">
            <div class="exam-bar-info">
              <div class="exam-bar-title">${esc(spec.label)} — Roleplay ${rpIdx + 1}/${cards.length}</div>
              <div class="exam-bar-sub">${esc(phase.label)} · 9-Criteria 50/50 Linguistic + Clinical</div>
            </div>
            <div class="exam-bar-actions">
              <span class="exam-clock" id="sp-clock">${formatClock(phaseRemainingSec)}</span>
              ${
                inPrep
                  ? `<button type="button" class="btn btn-amber btn-sm" id="sp-start-live">Start Consultation &rarr;</button>`
                  : `<span class="pill blue">Turn ${turns[rpIdx]}/${maxTurns}</span>`
              }
              <button type="button" class="btn btn-ghost btn-sm" id="sp-pause-btn">Pause</button>
            </div>
          </div>

          <div class="mobile-pane-tabs">
            <div class="segmented-control full" role="tablist" aria-label="Speaking exam panes">
              <button type="button" class="seg-btn ${inPrep ? "active" : ""}" id="sp-tab-a" role="tab" aria-selected="${inPrep}">Roleplay &amp; Notes</button>
              <button type="button" class="seg-btn ${!inPrep ? "active" : ""}" id="sp-tab-b" role="tab" aria-selected="${!inPrep}">Consultation</button>
            </div>
          </div>
        </div>

        <div class="exam-split ${inPrep ? "pane-a-active" : "pane-b-active"}" id="sp-split">
          <div class="card exam-pane-scroll exam-pane-a">
            <div id="sp-recovery-host"></div>
            <div class="row-between" style="margin-bottom:8px;">
              <h3 class="section-title" style="margin:0;">Candidate Roleplay Card</h3>
              <span class="pill">${esc(card.setting)}</span>
            </div>
            <div class="small" style="margin-bottom:8px;"><strong>Patient:</strong> ${esc(card.patientName)} (${esc(card.patientAgeSex)})</div>
            <p class="small" style="margin:0 0 10px; line-height:1.55;">${esc(card.background)}</p>
            <strong class="small">Your Clinical Tasks:</strong>
            <ul style="margin:5px 0 12px 18px; padding:0; font-size:13.5px;">
              ${tasks.map((t) => `<li style="margin-bottom:4px;">${esc(t)}</li>`).join("")}
            </ul>
            <div class="field" style="margin-bottom:0;">
              <label for="sp-scratchpad">${prepMinutes}-Minute Prep Scratchpad (stays visible during consultation)</label>
              <textarea id="sp-scratchpad" rows="4" placeholder="Jot empathy opener, key signposts, safety red flags…">${esc(scratchpads[rpIdx])}</textarea>
            </div>
          </div>

          <div class="card exam-pane-scroll exam-pane-b" style="display:flex; flex-direction:column;">
            ${
              inPrep
                ? `
                  <div class="alert alert-amber">
                    <strong>Prep Time Active (${prepMinutes} min):</strong> Review the candidate tasks and write your quick opening cue in the scratchpad. Tap <strong>Start Consultation &rarr;</strong> whenever you&rsquo;re ready to speak to the patient.
                  </div>
                  <div class="muted small">Accent calibration: natural South Asian &amp; Nepali English accents are fully accepted; clarity, empathy, structure, information gathering, and information giving are weighted 50/50.</div>
                `
                : `
                  <div class="row-between" style="margin-bottom:8px;">
                    <h3 class="section-title" style="margin:0;">Live Patient Consultation</h3>
                    <button type="button" class="btn btn-outline btn-sm" id="sp-replay-patient">
                      ${SVG_ICONS.volume}
                      <span>Hear Patient</span>
                      <span class="eq-bars" id="sp-patient-eq"><span></span><span></span><span></span></span>
                    </button>
                  </div>
                  <div class="handsfree-stage ${handsFreeMode ? "active" : ""}" id="sp-handsfree-stage">
                    <div class="handsfree-pill">
                      <span class="hf-dot" aria-hidden="true"></span>
                      <span id="sp-hf-state">${handsFreeMode ? "Hands-Free Ready" : "Manual Turn Mode"}</span>
                    </div>
                    <button type="button" class="btn ${handsFreeMode ? "btn-primary" : "btn-outline"} btn-sm" id="sp-handsfree-toggle" aria-pressed="${handsFreeMode}" style="min-height:32px;">
                      Hands-Free: ${handsFreeMode ? "On" : "Off"}
                    </button>
                  </div>
                  <div id="sp-timeout-banner">${consultTimeExpired ? `<div class="alert alert-amber small"><strong>Consultation Clock Reached 00:00:</strong> Wrap up with your concise closing summary and follow-up plan now.</div>` : ""}</div>
                  <div class="chat-box" id="sp-chat" style="flex:1 1 auto;">
                    ${histories[rpIdx].map((m) => `
                      <div class="msg ${m.speaker}">
                        <div class="msg-who">${m.speaker === "patient" ? esc(card.patientName) : "You"}</div>
                        <div>${esc(m.text)}</div>
                      </div>
                    `).join("")}
                  </div>
                  <div class="voice-composer">
                    <div class="voice-controls-bar" style="margin-top:0; justify-content:space-between;">
                      <div class="mic-orb-wrap">
                        <button type="button" class="mic-orb mic-orb-sm" id="sp-mic-btn" aria-label="Tap to speak to patient" aria-pressed="false">${SVG_ICONS.mic}</button>
                        <div class="mic-meta">
                          <span class="mic-label" id="sp-mic-label">Tap to Speak</span>
                          <span class="mic-sub" id="sp-mic-status">Private voice · transcribed in memory</span>
                        </div>
                      </div>
                      <div class="voice-live-strip" id="sp-live-strip">
                        ${renderVuBarsHtml()}
                        <span class="rec-timer" id="sp-rec-timer">00:00</span>
                        <button type="button" class="btn btn-outline btn-sm" id="sp-rec-cancel" style="min-height:30px;padding:0 10px;">Cancel</button>
                      </div>
                    </div>
                    <div id="sp-mic-recovery"></div>
                    <textarea id="sp-reply-input" rows="2" style="min-height:66px;" placeholder="Or type your empathetic response (Ctrl/Cmd+Enter to send)…"></textarea>
                    <div class="row-between">
                      <span class="meta-eyebrow">Turn ${turns[rpIdx] + 1} of ${maxTurns}</span>
                      <button type="button" class="btn btn-primary btn-sm" id="sp-send-btn">${SVG_ICONS.send}<span>Send Turn (${turns[rpIdx] + 1}/${maxTurns})</span></button>
                    </div>
                  </div>
                `
            }
          </div>
        </div>
      `;

      wireMobilePaneSwitcher(
        document.getElementById("sp-split"),
        document.getElementById("sp-tab-a"),
        document.getElementById("sp-tab-b"),
        inPrep ? "a" : "b"
      );

      const chatEl = document.getElementById("sp-chat");
      if (chatEl) chatEl.scrollTop = chatEl.scrollHeight;

      const setPatientEq = (playing) => {
        document.getElementById("sp-patient-eq")?.classList.toggle("playing", playing);
      };

      const scratchEl = document.getElementById("sp-scratchpad");
      scratchEl?.addEventListener("input", (e) => {
        scratchpads[rpIdx] = e.target.value;
        persistLocal();
      });

      if (!checkedBackup) {
        checkedBackup = true;
        const local = readLocalBackup(session.id);
        const localScratch = Array.isArray(local?.scratchpads) ? String(local.scratchpads[rpIdx] ?? "") : "";
        if (localScratch.trim().length > scratchpads[rpIdx].trim().length) {
          renderRecoveryBanner(
            document.getElementById("sp-recovery-host"),
            "Found unsaved prep scratchpad notes on this device.",
            () => {
              scratchpads[rpIdx] = localScratch;
              if (scratchEl) scratchEl.value = localScratch;
              window.showOetToast?.("Restored offline scratchpad notes.");
            },
            () => clearLocalBackup(session.id)
          );
        }
      }

      const saveAndPause = async () => {
        activePauseFn = null;
        clearAutoListen();
        clearActiveTimers();
        persistLocal();
        try {
          await api(`/api/v1/exams/${session.id}/checkpoint`, {
            method: "POST",
            body: { nextPhase: phase.id, scratchpad: scratchpads[rpIdx], remainingSeconds: phaseRemainingSec }
          });
          clearLocalBackup(session.id);
        } catch { /* keep local backup if offline */ }
        exitRunner();
        window.showOetToast?.("Speaking session saved — resume anytime from Study Hub.");
        if (onDataChanged) await onDataChanged();
      };
      activePauseFn = saveAndPause;
      document.getElementById("sp-pause-btn")?.addEventListener("click", saveAndPause);

      const enterLive = async () => {
        clearAutoListen();
        clearActiveTimers();
        persistLocal();
        try {
          await api(`/api/v1/exams/${session.id}/checkpoint`, {
            method: "POST",
            body: { nextPhase: `rp${rpIdx + 1}_live`, scratchpad: scratchpads[rpIdx] }
          });
          inPrep = false;
          renderSpeaking();
          playAndChainHandsFree(rpIdx === 0 ? lastPatientAudio : null, card.patientOpening);
        } catch (err) {
          renderRunnerError("Could Not Start Consultation", err.message || "Network error.", enterLive);
        }
      };

      document.getElementById("sp-start-live")?.addEventListener("click", enterLive);
      document.getElementById("sp-replay-patient")?.addEventListener("click", () => {
        const lastP = [...histories[rpIdx]].reverse().find((h) => h.speaker === "patient");
        if (lastP) playAndChainHandsFree(lastPatientAudio, lastP.text);
      });

      document.getElementById("sp-handsfree-toggle")?.addEventListener("click", () => {
        handsFreeMode = !handsFreeMode;
        const stage = document.getElementById("sp-handsfree-stage");
        const btn = document.getElementById("sp-handsfree-toggle");
        stage?.classList.toggle("active", handsFreeMode);
        if (btn) {
          btn.textContent = `Hands-Free: ${handsFreeMode ? "On" : "Off"}`;
          btn.setAttribute("aria-pressed", String(handsFreeMode));
          btn.className = `btn ${handsFreeMode ? "btn-primary" : "btn-outline"} btn-sm`;
        }
        activeVoiceCapture?.setAutoStopOnSilence(handsFreeMode);
        setHfStatus(handsFreeMode ? "Hands-Free On · Auto-listens after patient" : "Manual Turn Mode");
        if (!handsFreeMode) clearAutoListen();
        window.showOetToast?.(
          handsFreeMode
            ? "Hands-Free Voice Mode ON — mic auto-opens after patient speaks and auto-sends on pause."
            : "Hands-Free Mode OFF — tap the mic or type each turn."
        );
      });

      const sendTurn = async (extraBody, optimisticText) => {
        clearAutoListen();
        const sendBtn = document.getElementById("sp-send-btn");
        const inputEl = document.getElementById("sp-reply-input");
        const chat = document.getElementById("sp-chat");
        if (sendBtn) {
          sendBtn.disabled = true;
          sendBtn.innerHTML = `<span class="spinner"></span><span>Listening…</span>`;
        }
        if (inputEl) inputEl.disabled = true;
        setHfStatus("Patient responding…");

        // Optimistic nurse bubble + animated patient thinking dots (kills 2-6s dead freeze!)
        let optBubble = null;
        let typingBubble = null;
        if (chat) {
          optBubble = document.createElement("div");
          optBubble.className = "msg nurse";
          optBubble.innerHTML = `<div class="msg-who">You</div><div>${esc(optimisticText || "Transcribing your voice response…")}</div>`;
          chat.appendChild(optBubble);

          typingBubble = document.createElement("div");
          typingBubble.className = "msg patient is-typing";
          typingBubble.innerHTML = `<span class="typing-dots"><span></span><span></span><span></span></span><span class="small">${esc(card.patientName)} is responding…</span>`;
          chat.appendChild(typingBubble);
          chat.scrollTop = chat.scrollHeight;
        }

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
            clearAutoListen();
            clearActiveTimers();
            clearLocalBackup(session.id);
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
          playAndChainHandsFree(res.patientAudio, res.patientReply);
        } catch (err) {
          optBubble?.remove();
          typingBubble?.remove();
          if (inputEl) inputEl.disabled = false;
          if (sendBtn) {
            sendBtn.disabled = false;
            sendBtn.innerHTML = `${SVG_ICONS.send}<span>Send Turn (${turns[rpIdx] + 1}/${maxTurns})</span>`;
          }
          setHfStatus("Connection issue — retry");
          const st = document.getElementById("sp-mic-status");
          if (st) st.textContent = err.message;
          window.showOetToast?.(err.message || "Could not send turn.", "error");
        }
      };

      const sendTyped = () => {
        const inp = document.getElementById("sp-reply-input");
        const msg = inp?.value.trim();
        if (!msg) return;
        inp.value = "";
        sendTurn({ message: msg }, msg);
      };
      document.getElementById("sp-send-btn")?.addEventListener("click", sendTyped);
      document.getElementById("sp-reply-input")?.addEventListener("keydown", (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
          e.preventDefault();
          sendTyped();
        }
      });

      if (!inPrep) {
        activeVoiceCapture = createVoiceCapture({
          buttonEl: document.getElementById("sp-mic-btn"),
          labelEl: document.getElementById("sp-mic-label"),
          subEl: document.getElementById("sp-mic-status"),
          liveStripEl: document.getElementById("sp-live-strip"),
          vuBarsEl: document.querySelector("#sp-live-strip .vu-bars"),
          timerEl: document.getElementById("sp-rec-timer"),
          cancelBtnEl: document.getElementById("sp-rec-cancel"),
          recoveryHostEl: document.getElementById("sp-mic-recovery"),
          fallbackInputEl: document.getElementById("sp-reply-input"),
          autoStopOnSilence: handsFreeMode,
          idleLabel: "Tap to Speak",
          recordingLabel: "Stop & Send",
          idleSub: "Private voice · transcribed in memory",
          onStart: () => {
            clearAutoListen();
            setHfStatus("Listening to you…");
            if (activeAudioEl) {
              try { activeAudioEl.pause(); } catch { /* ignore */ }
              setPatientEq(false);
            }
          },
          onCancel: () => {
            setHfStatus(handsFreeMode ? "Hands-Free Ready" : "Manual Turn Mode");
          },
          onAudioReady: ({ audioBase64, mime }) => {
            sendTurn({ audioBase64, mime }, "Transcribing your voice response…");
          }
        });
      }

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
                tb.innerHTML = `<div class="alert alert-amber small"><strong>Consultation Clock Reached 00:00:</strong> Wrap up with your concise closing summary and follow-up plan now.</div>`;
              }
            }
          }
        );
      }

      startSilentAutoSave(() =>
        api(`/api/v1/exams/${session.id}/checkpoint`, {
          method: "POST",
          body: { nextPhase: phase.id, scratchpad: scratchpads[rpIdx] }
        })
      );
    };

    renderSpeaking();
  }

  function renderSpeakingReport(report, label) {
    setFocusMode(false);
    const passed = report.bandMeta?.passed;
    const isCombined = Array.isArray(report.roleplayReports);
    const weakest = resolveWeakestSkill("speaking", report);

    runner().innerHTML = `
      <div class="card">
        <div class="row-between" style="margin-bottom:14px;">
          <div>
            <span class="pill ${passed ? "green" : "amber"}">${esc(label)} · Band ${esc(report.band)}</span>
            <h2 class="score-hero-num" style="margin:6px 0 2px; font-size:28px;">${report.scaledScore} / 500 <span class="muted small" style="font-weight:600;">(${report.rawTotal}/${report.fullMarks} raw)</span></h2>
            <div class="muted">${passed ? "Grade B Ready!" : `${report.pointsToGradeB} points needed for Grade B (350).`}</div>
          </div>
          <div class="row">
            <button type="button" class="btn btn-primary btn-sm" id="sp-drill-weakest">Drill ${esc(weakest.label)} &rarr;</button>
            <button type="button" class="btn btn-outline btn-sm" id="sp-open-clinic">Mistake Clinic</button>
            <button type="button" class="btn btn-outline btn-sm" id="sp-back-btn">Exam Center</button>
          </div>
        </div>

        ${report.strictCapReason ? `<div class="alert alert-red"><strong>Strict Clinical Cap:</strong> ${esc(report.strictCapReason)}</div>` : ""}
        <div class="alert alert-blue small">Accent-tolerant OET Speaking (50% Linguistic / 50% Clinical Communication across all 9 official criteria).</div>

        ${
          isCombined
            ? report.roleplayReports.map((rp, i) => `
                <div class="list-row-col" style="padding:16px 0;">
                  <div class="row-between">
                    <strong style="font-family:var(--font-display); font-size:15.5px;">Roleplay ${i + 1}: ${esc(rp.cardId)}</strong>
                    <span class="pill ${rp.scaledScore >= 350 ? "green" : "amber"}">${rp.scaledScore}/500 (${rp.rawTotal}/${rp.fullMarks})</span>
                  </div>
                  ${rp.strictCapReason ? `<div class="alert alert-red small"><strong>Roleplay ${i + 1} Cap:</strong> ${esc(rp.strictCapReason)}</div>` : ""}
                  <div class="small tabular muted">Linguistic: ${rp.linguisticScore.marks}/${rp.linguisticScore.fullMarks} (${rp.linguisticScore.pct}%) · Clinical Communication: ${rp.clinicalScore.marks}/${rp.clinicalScore.fullMarks} (${rp.clinicalScore.pct}%)</div>
                  <div class="grid-2" style="margin-top:6px;">
                    ${rp.criteria.map((c) => `
                      <div class="card-soft">
                        <div class="row-between"><strong>${esc(c.label)}</strong><span class="pill ${c.marks / c.fullMarks >= 0.67 ? "green" : "amber"}">${c.marks}/${c.fullMarks}</span></div>
                        <div class="muted small" style="margin-top:4px;">${esc(c.reason)}</div>
                      </div>
                    `).join("")}
                  </div>
                  ${(rp.phrasingUpgrades ?? []).length ? `
                    <div style="margin-top:10px;">
                      <strong class="small">Roleplay ${i + 1} Clinical Phrasing Upgrades</strong>
                      ${rp.phrasingUpgrades.map((u) => `
                        <div class="list-row-col">
                          <div class="diff-grid">
                            <div class="diff-before"><strong>What you said:</strong><br/>&ldquo;${esc(u.original)}&rdquo;</div>
                            <div class="diff-after"><strong>Grade B Clinical Upgrade:</strong><br/>&ldquo;${esc(u.upgraded)}&rdquo;</div>
                          </div>
                          <div class="muted small">Why: ${esc(u.why)}</div>
                        </div>
                      `).join("")}
                    </div>
                  ` : ""}
                </div>
              `).join("")
            : `
              <div class="grid-2" style="margin-bottom:16px;">
                <div class="subtest-card">
                  <div class="meta-eyebrow">Linguistic (4 Criteria · 50%)</div>
                  <div class="subtest-score">${report.linguisticScore.marks}/${report.linguisticScore.fullMarks} <span class="muted small" style="font-weight:600;">(${report.linguisticScore.pct}%)</span></div>
                </div>
                <div class="subtest-card">
                  <div class="meta-eyebrow">Clinical Communication (5 Criteria · 50%)</div>
                  <div class="subtest-score">${report.clinicalScore.marks}/${report.clinicalScore.fullMarks} <span class="muted small" style="font-weight:600;">(${report.clinicalScore.pct}%)</span></div>
                </div>
              </div>
              <h3 class="section-title" style="margin-bottom:10px;">All 9 Official OET Speaking Criteria (39 Marks)</h3>
              <div class="grid-2" style="margin-bottom:16px;">
                ${report.criteria.map((c) => {
                  const pct = Math.min(100, Math.round((c.marks / Math.max(1, c.fullMarks)) * 100));
                  return `
                  <div class="card-soft">
                    <div class="row-between">
                      <strong>${esc(c.label)}</strong>
                      <span class="pill ${c.marks / c.fullMarks >= 0.67 ? "green" : "amber"}">${c.marks}/${c.fullMarks}</span>
                    </div>
                    <div class="progress-track" style="height:6px; margin:8px 0;">
                      <div class="progress-fill ${c.marks / c.fullMarks >= 0.67 ? "pass" : "warn"}" style="width:${pct}%"></div>
                    </div>
                    <div class="muted small">${esc(c.reason)}</div>
                  </div>
                `;
                }).join("")}
              </div>
              ${(report.phrasingUpgrades ?? []).length ? `
                <h3 class="section-title" style="margin-bottom:8px;">3 Clinical Phrasing Upgrades</h3>
                <div>
                  ${report.phrasingUpgrades.map((u) => `
                    <div class="list-row-col">
                      <div class="diff-grid">
                        <div class="diff-before"><strong>What you said:</strong><br/>&ldquo;${esc(u.original)}&rdquo;</div>
                        <div class="diff-after"><strong>Grade B Clinical Upgrade:</strong><br/>&ldquo;${esc(u.upgraded)}&rdquo;</div>
                      </div>
                      <div class="muted small">Why: ${esc(u.why)}</div>
                    </div>
                  `).join("")}
                </div>
              ` : ""}
            `
        }
      </div>
    `;
    document.getElementById("sp-drill-weakest")?.addEventListener("click", () => {
      exitRunner();
      onDrillSkill?.(weakest.node);
    });
    document.getElementById("sp-back-btn")?.addEventListener("click", exitRunner);
    document.getElementById("sp-open-clinic")?.addEventListener("click", () => {
      exitRunner();
      if (onOpenMistakeClinic) onOpenMistakeClinic();
    });
  }

  return { init, setMode, syncProfession, launchExam, resumeExam, exitRunner, pauseAndExit };
}
