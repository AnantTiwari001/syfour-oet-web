/* ============================================================================
 * Syfour Prep — OET AI: Exam Center, Strict Exam Runners & 4-Tab Progress Hub
 * Classic browser script (zero bundler) exposing `window.OetExamsProgressUI`.
 *
 * Exports:
 * - renderExamCenter(ctx)
 * - renderExamRunner(examId, ctx)
 * - renderProgress(ctx)
 * - hasUnsavedActiveExam()
 * ============================================================================ */
(function (global) {
  "use strict";

  var BACKUP_PREFIX = "syfour_oet_backup_";
  var OET_SUBTESTS = ["listening", "reading", "writing", "speaking"];
  var CERTAINTY_STEPS = [
    { value: 0.25, label: "Guessing (0.25)" },
    { value: 0.65, label: "Fairly sure (0.65)" },
    { value: 0.95, label: "Certain (0.95)" }
  ];

  var OET_NODE_META = {
    "writing-purpose": {
      subtest: "writing",
      label: "Writing: Purpose & Reader Clarity",
      studio: "writing-craft",
      focus: "purpose"
    },
    "writing-case-note-selection": {
      subtest: "writing",
      label: "Writing: Case-Note Triage & Safety",
      studio: "writing-craft",
      focus: "triage"
    },
    "writing-conciseness": {
      subtest: "writing",
      label: "Writing: Conciseness (180–200w)",
      studio: "writing-craft",
      focus: "register"
    },
    "writing-clinical-tone": {
      subtest: "writing",
      label: "Writing: Clinical Register & Tone",
      studio: "writing-craft",
      focus: "register"
    },
    "speaking-relationship-empathy": {
      subtest: "speaking",
      label: "Speaking: Empathy & Lay Translation",
      studio: "jargon",
      focus: "translation"
    },
    "speaking-information-structuring": {
      subtest: "speaking",
      label: "Speaking: Structure & Intelligibility",
      studio: "pronunciation",
      focus: "pronunciation"
    },
    "reading-part-a-scanning": {
      subtest: "reading",
      label: "Reading Part A: 15-Min Scanning",
      studio: "reading-traps",
      focus: "part_a"
    },
    "reading-part-b-workplace-gist": {
      subtest: "reading",
      label: "Reading Part B: Workplace Policy",
      studio: "reading-traps",
      focus: "part_b"
    },
    "reading-part-c-inference": {
      subtest: "reading",
      label: "Reading Part C: Attitude & Traps",
      studio: "reading-traps",
      focus: "part_c"
    },
    "listening-part-a-consultation-notes": {
      subtest: "listening",
      label: "Listening Part A: Consultation Notes",
      studio: "dictation",
      focus: "part_a"
    },
    "listening-part-b-workplace-extracts": {
      subtest: "listening",
      label: "Listening Part B: Workplace Handover",
      studio: "dictation",
      focus: "part_b"
    },
    "listening-part-c-presentations": {
      subtest: "listening",
      label: "Listening Part C: Inference & Talks",
      studio: "dictation",
      focus: "part_c"
    }
  };

  /* Runtime module state */
  var _lastCtx = null;
  var _pendingStartPayloads = Object.create(null);
  var _reportCache = Object.create(null);
  var _signedRecCache = Object.create(null);
  var _mistakesCache = null;
  var _activeExamReport = null;

  var _exam = null;
  var _examTimerHandle = null;
  var _autoSaveHandle = null;
  var _autoListenTimer = null;
  var _audioUnsub = null;
  var _hashWatcherBound = false;

  var _sprint = {
    runId: 0,
    active: false,
    celebrating: false,
    queue: [],
    index: 0,
    completedCount: 0,
    xpEarned: 0,
    certainty: 0.65,
    itemShownAt: 0,
    recording: false,
    stopping: false,
    transcribing: false,
    pendingVoiceRetry: null,
    typeFallback: false,
    spokenDraft: "",
    lastFeedback: null
  };

  function cancelSprintVoiceWork() {
    if (!(_sprint.recording || _sprint.stopping || _sprint.transcribing)) return;
    var eng = getAudioEngine();
    if (eng && eng.isRecording && eng.isRecording()) {
      try { eng.cancelRecording(); } catch (_e) {}
    }
    _sprint.recording = false;
    _sprint.stopping = false;
    _sprint.transcribing = false;
    _sprint.runId += 1;
  }

  /* ------------------------------------------------------------------------
   * Scoped Stylesheet Injection (ensures crisp 100dvh split, mobile panes,
   * animated hands-free pulse dot, certainty chips, Leitner dots, 0 overflow)
   * ------------------------------------------------------------------------ */
  function ensureModuleStyles() {
    if (typeof document === "undefined") return;
    if (document.getElementById("oet-exams-progress-css")) return;
    var css = [
      "/* OET Exam Center, Runners & Progress Hub Scoped Layout */",
      ".oet-ep-root { display: flex; flex-direction: column; gap: 18px; min-width: 0; max-width: 100%; }",
      ".oet-rec-hero { background: linear-gradient(135deg, #f0fdfa 0%, #eff6ff 55%, #ffffff 100%); border: 2px solid #99f6e4; border-left: 5px solid var(--teal, #0d736a); border-radius: 18px; padding: 18px 20px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; }",
      ".oet-subtest-card { background: var(--surface, #fff); border: 1.5px solid var(--line, #dce6f5); border-radius: 18px; padding: 18px; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; min-width: 0; box-shadow: 0 3px 0 rgba(15, 23, 42, 0.04); }",
      ".oet-pack-list { display: flex; flex-direction: column; gap: 7px; max-height: 220px; overflow-y: auto; padding-right: 2px; }",
      ".oet-pack-opt { width: 100%; text-align: left; display: flex; flex-direction: column; gap: 3px; padding: 9px 12px; border-radius: 11px; border: 1.5px solid var(--line, #dce6f5); background: var(--surface-tint, #f8fbff); color: var(--ink, #0f172a); white-space: normal; word-break: normal; overflow-wrap: anywhere; transition: border-color 140ms ease, background 140ms ease; cursor: pointer; }",
      ".oet-pack-opt:hover { border-color: #7dd3fc; background: #f0f9ff; }",
      ".oet-pack-opt.selected { border-color: var(--teal, #0d736a); background: #ecfdf5; box-shadow: 0 0 0 2px rgba(13, 115, 106, 0.14); }",
      ".oet-pack-title { font-weight: 700; font-size: 13px; line-height: 1.4; color: var(--ink, #0f172a); }",
      ".oet-pack-meta { font-size: 11.5px; color: var(--muted, #52627d); display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }",
      "",
      "/* Calm Focus Mode & #examOverlay layout */",
      "body.exam-focus-mode, body.exam-open { overflow: hidden !important; }",
      "body.exam-focus-mode .bug-fab, body.exam-focus-mode #btnOpenBugModal, body.exam-open .bug-fab, body.exam-open #btnOpenBugModal { display: none !important; }",
      "#examOverlay { position: fixed; inset: 0; z-index: 90; height: 100dvh; background: #f4f9fb; display: flex; flex-direction: column; overflow: hidden; }",
      "#examOverlay.hidden { display: none !important; }",
      "#examTopbar { flex-shrink: 0; background: #ffffff; border-bottom: 1.5px solid var(--line, #dbe5f1); padding: 10px 18px; display: flex; align-items: center; justify-content: space-between; gap: 10px; }",
      "#examTopbarContent { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }",
      "#examStage { flex: 1 1 0; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 14px 16px 22px; }",
      "#examStageInner { max-width: 1320px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; min-height: 100%; }",
      "#examFooter { flex-shrink: 0; background: #ffffff; border-top: 1.5px solid var(--line, #dbe5f1); padding: 10px 18px calc(10px + env(safe-area-inset-bottom, 0px)); display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }",
      ".exam-clock { display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 999px; background: #f1f5f9; border: 1.5px solid #cbd5e1; font-family: var(--font-mono, ui-monospace, monospace); font-weight: 700; font-size: 14px; font-variant-numeric: tabular-nums; white-space: nowrap; }",
      ".exam-clock.urgent { background: #fff1f2; border-color: #fecdd3; color: #be123c; }",
      ".exam-split { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; align-items: start; }",
      "@media (min-width: 920px) {",
      "  .exam-split { grid-template-columns: minmax(0, 1.04fr) minmax(0, 0.96fr); height: calc(100dvh - 170px); min-height: 420px; }",
      "  .exam-pane-scroll { height: 100%; overflow-y: auto; margin-bottom: 0 !important; }",
      "  .mobile-pane-tabs { display: none !important; }",
      "}",
      "@media (max-width: 919px) {",
      "  .exam-split.pane-a-active .exam-pane-b { display: none !important; }",
      "  .exam-split.pane-b-active .exam-pane-a { display: none !important; }",
      "  .mobile-pane-tabs { display: block; }",
      "}",
      ".exam-pane-sticky-head { position: sticky; top: -18px; z-index: 4; background: var(--surface, #fff); padding: 10px 0 10px; margin-top: -10px; border-bottom: 1px solid var(--line, #e2ebfa); margin-bottom: 12px; }",
      ".no-copy { user-select: none; -webkit-user-select: none; }",
      ".highlightable { cursor: pointer; padding: 1px 3px; border-radius: 4px; transition: background 120ms ease; }",
      ".highlightable:hover { background: #fef9c3; }",
      ".hl-mark { background: #fde047 !important; color: #0f172a; }",
      ".lock-banner { background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%); border: 1px solid #f59e0b; border-left: 4px solid #d97706; color: #78350f; border-radius: 12px; padding: 10px 14px; font-size: 13px; line-height: 1.48; }",
      ".recovery-banner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; border-radius: 12px; background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; font-size: 13px; margin-bottom: 10px; }",
      ".q-block { padding: 14px 0; border-bottom: 1px solid var(--line, #e2ebfa); }",
      ".q-block:last-child { border-bottom: 0; }",
      ".q-prompt { font-size: 14px; font-weight: 700; color: var(--ink, #0f172a); margin-bottom: 9px; line-height: 1.48; }",
      ".q-num-badge { display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 6px; background: #e2e8f0; color: #1e293b; font-size: 11.5px; font-weight: 800; margin-right: 7px; font-variant-numeric: tabular-nums; }",
      ".choice-list { display: flex; flex-direction: column; gap: 7px; }",
      ".choice-list.choice-grid-4 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }",
      ".choice-btn { width: 100%; display: flex; align-items: flex-start; gap: 9px; text-align: left; padding: 10px 12px; border-radius: 11px; border: 1.5px solid var(--line, #cbd8f0); background: #fff; font-size: 13.5px; line-height: 1.4; cursor: pointer; transition: border-color 120ms ease, background 120ms ease; }",
      ".choice-btn:hover { border-color: #60a5fa; background: #f8fbff; }",
      ".choice-btn.selected { border-color: var(--teal, #0d736a); background: #ecfdf5; color: #064e3b; font-weight: 600; }",
      ".choice-btn strong { display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: 6px; background: #e2e8f0; font-size: 12px; flex-shrink: 0; }",
      ".choice-btn.selected strong { background: var(--teal, #0d736a); color: #fff; }",
      "",
      "/* Clinical Audio Track & VU/Hands-Free Stage */",
      ".audio-player { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 14px; border: 1.5px solid var(--line, #dce6f5); background: #f8fbff; }",
      ".audio-play-orb { width: 42px; height: 42px; border-radius: 999px; border: 0; background: var(--teal, #0d736a); color: #fff; display: grid; place-items: center; flex-shrink: 0; cursor: pointer; }",
      ".audio-play-orb:disabled { background: #cbd5e1; color: #64748b; cursor: not-allowed; }",
      ".audio-center { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }",
      ".audio-top-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }",
      ".audio-title-line { font-weight: 700; font-size: 13.5px; color: var(--ink, #0f172a); }",
      ".audio-track-bar { height: 7px; border-radius: 999px; background: #e2e8f0; overflow: hidden; }",
      ".audio-track-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #0d736a, #0284c7); transition: width 100ms linear; }",
      ".eq-bars { display: inline-flex; align-items: flex-end; gap: 2px; height: 14px; }",
      ".eq-bars span { width: 3px; height: 4px; border-radius: 2px; background: var(--teal, #0d736a); }",
      ".eq-bars.playing span { animation: oetEqBounce 0.7s infinite ease-in-out alternate; }",
      ".eq-bars.playing span:nth-child(2) { animation-delay: 0.2s; }",
      ".eq-bars.playing span:nth-child(3) { animation-delay: 0.4s; }",
      "@keyframes oetEqBounce { from { height: 4px; } to { height: 14px; } }",
      "",
      ".chat-box { display: flex; flex-direction: column; gap: 9px; min-height: 180px; max-height: 360px; overflow-y: auto; padding: 12px; background: #f8fafc; border: 1px solid var(--line, #e2ebfa); border-radius: 13px; margin-bottom: 10px; }",
      ".msg { max-width: 88%; padding: 10px 13px; border-radius: 14px; font-size: 13.5px; line-height: 1.5; }",
      ".msg-who { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; opacity: 0.75; margin-bottom: 2px; }",
      ".msg.patient { align-self: flex-start; background: #ffffff; border: 1px solid #dbe5f1; border-bottom-left-radius: 4px; }",
      ".msg.nurse { align-self: flex-end; background: var(--teal, #0d736a); color: #ffffff; border-bottom-right-radius: 4px; }",
      ".msg.is-typing { display: inline-flex; align-items: center; gap: 8px; color: var(--muted, #52627d); }",
      ".typing-dots { display: inline-flex; gap: 4px; }",
      ".typing-dots span { width: 6px; height: 6px; border-radius: 50%; background: var(--teal, #0d736a); animation: oetDotPulse 1s infinite ease-in-out; }",
      ".typing-dots span:nth-child(2) { animation-delay: 0.16s; }",
      ".typing-dots span:nth-child(3) { animation-delay: 0.32s; }",
      "@keyframes oetDotPulse { 0%, 80%, 100% { opacity: 0.25; transform: scale(0.8); } 40% { opacity: 1; transform: scale(1.1); } }",
      "",
      ".handsfree-stage { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 13px; margin-bottom: 10px; border-radius: 12px; background: linear-gradient(135deg, #f0fdfa 0%, #eff6ff 100%); border: 1.5px solid #a6ded4; }",
      ".handsfree-pill { display: inline-flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 700; color: #095952; }",
      ".hf-dot, .handsfree-pulse-dot { width: 10px; height: 10px; border-radius: 50%; background: #0d736a; display: inline-block; flex-shrink: 0; }",
      ".handsfree-stage.active .hf-dot, .handsfree-stage.is-listening .hf-dot, .handsfree-stage.is-listening .handsfree-pulse-dot { background: #e11d48; animation: oetPulseRing 1.3s ease-out infinite; }",
      "@keyframes oetPulseRing { 0% { box-shadow: 0 0 0 0 rgba(225, 29, 72, 0.48); } 70% { box-shadow: 0 0 0 8px rgba(225, 29, 72, 0); } 100% { box-shadow: 0 0 0 0 rgba(225, 29, 72, 0); } }",
      ".voice-composer { display: flex; flex-direction: column; gap: 9px; background: #f8fafc; border: 1px solid var(--line, #e2ebfa); border-radius: 13px; padding: 11px; }",
      ".mic-orb { width: 46px; height: 46px; border-radius: 999px; border: 0; background: var(--teal, #0d736a); color: #fff; display: grid; place-items: center; cursor: pointer; flex-shrink: 0; }",
      ".mic-orb.recording { background: #e11d48; box-shadow: 0 0 0 5px rgba(225, 29, 72, 0.22); }",
      ".vu-bars { display: inline-flex; align-items: center; gap: 3px; height: 20px; }",
      ".vu-bar { width: 3.5px; height: 5px; border-radius: 2px; background: #0d736a; transition: height 80ms ease; }",
      ".safe-zone-track { position: relative; height: 10px; border-radius: 999px; background: #e2e8f0; margin: 8px 0 4px; }",
      ".safe-zone-band { position: absolute; top: 0; bottom: 0; left: 60%; width: 7%; background: #10b981; border-radius: 999px; }",
      ".safe-zone-marker { position: absolute; top: -4px; width: 4px; height: 18px; border-radius: 3px; background: #0f172a; transform: translateX(-50%); transition: left 150ms ease; }",
      "",
      "/* Progress Hub 4 Tabs, Trajectory, Standings & Mistake Clinic */",
      ".progress-tabs { display: flex; flex-wrap: wrap; gap: 7px; border-bottom: 2px solid var(--line, #e2ebfa); padding-bottom: 10px; }",
      ".progress-tab { display: inline-flex; align-items: center; gap: 7px; padding: 9px 15px; border-radius: 11px; border: 1.5px solid var(--line, #dce6f5); background: #fff; font-weight: 700; font-size: 13.5px; color: var(--muted, #52627d); cursor: pointer; }",
      ".progress-tab.active { background: #ecfdf5; border-color: var(--teal, #0d736a); color: #095952; }",
      ".progress-tab-count { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; background: #f97316; color: #fff; font-size: 11px; font-weight: 800; display: inline-grid; place-items: center; }",
      ".trajectory-svg-wrap { width: 100%; overflow: hidden; }",
      ".trajectory-svg { width: 100%; height: auto; display: block; max-height: 260px; }",
      ".diff-grid { display: grid; grid-template-columns: 1fr; gap: 10px; margin-top: 8px; }",
      "@media (min-width: 720px) { .diff-grid { grid-template-columns: 1fr 1fr; } }",
      ".diff-before { background: #fef2f2; border: 1px solid #fecaca; border-radius: 11px; padding: 10px 12px; font-size: 13px; line-height: 1.5; }",
      ".diff-after { background: #ecfdf3; border: 1px solid #86efac; border-radius: 11px; padding: 10px 12px; font-size: 13px; line-height: 1.5; }",
      ".mistake-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 0; border-bottom: 1px solid var(--line, #e2ebfa); }",
      ".mistake-row:last-child { border-bottom: 0; }",
      ".mastery-dots { display: inline-flex; align-items: center; gap: 4px; }",
      ".mastery-dot { width: 9px; height: 9px; border-radius: 50%; background: #cbd5e1; }",
      ".mastery-dot.filled { background: #10b981; }",
      ".mastery-dot.due { background: #f59e0b; }",
      ".certainty-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }",
      ".certainty-chip { padding: 5px 10px; border-radius: 999px; border: 1.5px solid var(--line, #cbd8f0); background: #fff; font-size: 12px; font-weight: 700; color: var(--ink, #0f172a); cursor: pointer; }",
      ".certainty-chip.selected { background: #eff6ff; border-color: #2563eb; color: #1d4ed8; }",
      ".drill-panel { background: linear-gradient(150deg, #ffffff 0%, #f0f9ff 100%); border: 2px solid #93c5fd; border-radius: 18px; padding: 18px; }",
      ".drill-dots { display: inline-flex; gap: 5px; }",
      ".drill-dot { width: 10px; height: 10px; border-radius: 50%; background: #cbd5e1; }",
      ".drill-dot.done { background: #10b981; }",
      ".drill-dot.current { background: #2563eb; transform: scale(1.2); }",
      ".list-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 11px 0; border-bottom: 1px solid var(--line, #e2ebfa); }",
      ".list-row:last-child { border-bottom: 0; }",
      ".list-row-col { display: flex; flex-direction: column; gap: 5px; padding: 11px 0; border-bottom: 1px solid var(--line, #e2ebfa); }",
      ".list-row-col:last-child { border-bottom: 0; }",
      ".alert { border-radius: 12px; padding: 11px 14px; font-size: 13.5px; line-height: 1.5; margin-bottom: 10px; }",
      ".alert-red { background: #fef2f2; border: 1px solid #fecaca; color: #7f1d1d; }",
      ".alert-green { background: #ecfdf3; border: 1px solid #86efac; color: #14532d; }",
      ".alert-amber { background: #fffbeb; border: 1px solid #fcd34d; color: #78350f; }",
      ".alert-blue { background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; }",
      "@media (max-width: 600px) { .choice-list.choice-grid-4 { grid-template-columns: 1fr; } #examTopbar { padding: 8px 12px; } #examStage { padding: 10px 10px 18px; } #examFooter { padding: 8px 12px calc(8px + env(safe-area-inset-bottom, 0px)); } }"
    ].join("\n");
    var el = document.createElement("style");
    el.id = "oet-exams-progress-css";
    el.textContent = css;
    document.head.appendChild(el);
  }

  /* ------------------------------------------------------------------------
   * Pure Utilities & Resilient Context Helpers
   * ------------------------------------------------------------------------ */
  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getState(ctx) {
    if (ctx && ctx.state) return ctx.state;
    if (!global.__oetFallbackState) {
      global.__oetFallbackState = {
        profession: "nursing",
        progressTab: "overview",
        progressSubtest: "listening",
        historyFilter: "all",
        mistakeSubtestFilter: "all",
        mistakeCategoryFilter: "all",
        mistakeShowMastered: false
      };
    }
    return global.__oetFallbackState;
  }

  function showToast(ctx, msg, tone) {
    if (ctx && typeof ctx.showToast === "function") {
      ctx.showToast(msg, tone);
      return;
    }
    if (typeof global.showOetToast === "function") {
      global.showOetToast(msg, tone);
    }
  }

  function showConfirm(ctx, opts) {
    if (ctx && typeof ctx.showConfirm === "function") {
      return ctx.showConfirm(opts);
    }
    if (typeof global.showOetConfirm === "function") {
      return global.showOetConfirm(opts);
    }
    return Promise.resolve(true);
  }

  function isPhase1(ctx) {
    if (ctx && typeof ctx.isPhase1Nursing === "function") return ctx.isPhase1Nursing();
    return typeof document !== "undefined" && Boolean(document.body && document.body.classList.contains("ui-phase1-nursing"));
  }

  function formatOetAtHome(reg) {
    if (global.OetHomeProfileUI && typeof global.OetHomeProfileUI.formatOetAtHomeLabel === "function") {
      return global.OetHomeProfileUI.formatOetAtHomeLabel(reg);
    }
    if (!reg || !reg.acceptsOetAtHome) return "Test Centre Only";
    if (reg.id === "uk_nmc") return "Test Centre in Nepal (OET@Home non-venue only)";
    return "OET@Home (non-venue only)";
  }

  function api(ctx, path, opts) {
    if (ctx && typeof ctx.api === "function") {
      return ctx.api(path, opts);
    }
    var st = getState(ctx);
    var learner = st.learnerId || localStorage.getItem("syfour_oet_guest_id") || "gst_local";
    var isPost = opts && opts.method && opts.method !== "GET";
    var sep = path.indexOf("?") >= 0 ? "&" : "?";
    var url = isPost ? path : path + sep + "learner=" + encodeURIComponent(learner);
    var headers = Object.assign({}, (opts && opts.headers) || {});
    var devId = (ctx && typeof ctx.getDeviceId === "function" && ctx.getDeviceId()) || (global.localStorage && global.localStorage.getItem("oet_device_id")) || "";
    if (devId && !headers["X-Oet-Device-Id"] && !/\/api\/(?:v1\/)?(?:config|health|sample-proof)\b/i.test(path)) {
      headers["X-Oet-Device-Id"] = devId;
    }
    var body = opts && opts.body;
    if (isPost && body && typeof body === "object") {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(Object.assign({ learner: learner }, body));
    }
    return fetch(url, { method: (opts && opts.method) || "GET", headers: headers, body: body })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) {
            var err = new Error(d.message || d.error || ("Request failed (" + r.status + ")"));
            err.status = r.status;
            err.code = (d && d.error) || null;
            err.data = d;
            throw err;
          }
          return d;
        });
      });
  }

  function isRetryableVoiceError(err) {
    if (!err) return true;
    if (err.handledPaywall || err.handledAuthPrompt || err.handledDeviceLimit) return false;
    var code = err.code || (err.data && err.data.error) || "";
    if (code === "guest_upload_cap_reached" || code === "guest_ip_cap_reached") return false;
    var st = Number(err.status || 0);
    if (!st) return true;
    return st === 500 || st === 502 || st === 503 || st === 504 || st === 429;
  }

  function makeEvidenceId(ctx, prefix) {
    if (ctx && typeof ctx.makeEvidenceId === "function") {
      return ctx.makeEvidenceId(prefix);
    }
    var p = prefix || "ev";
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return p + "_" + global.crypto.randomUUID();
    }
    return p + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
  }

  function telEmit(kind, payload) {
    try {
      var tel = global.__syfourOetTel;
      if (tel && typeof tel.emit === "function") {
        tel.emit(kind, payload || {});
      }
    } catch (_e) {}
  }

  function navigate(ctx, hash) {
    if (ctx && typeof ctx.navigate === "function") {
      ctx.navigate(hash);
      return;
    }
    global.location.hash = hash;
  }

  function getAudioEngine() {
    return global.OetAudioEngine || null;
  }

  function getActiveAccent(ctx) {
    if (ctx && typeof ctx.getDefaultAccent === "function") {
      return ctx.getDefaultAccent() || "en-AU";
    }
    var d = ctx && ctx.dashboard;
    return (d && d.profile && d.profile.preferredAccent) || (d && d.regulatorRule && d.regulatorRule.defaultAccent) || "en-AU";
  }

  function getActiveProfession(ctx) {
    var d = ctx && ctx.dashboard;
    var p = (d && d.profile && d.profile.profession) || (d && d.student && d.student.profession) || (ctx && ctx.state && ctx.state.profession);
    return p === "medicine" ? "medicine" : "nursing";
  }

  function capitalize(s) {
    var str = String(s || "");
    return str ? str.charAt(0).toUpperCase() + str.slice(1) : "";
  }

  function formatClock(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0));
    var m = Math.floor(s / 60);
    var rem = s % 60;
    return String(m).padStart(2, "0") + ":" + String(rem).padStart(2, "0");
  }

  function formatAudioTime(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0));
    var m = Math.floor(s / 60);
    var rem = s % 60;
    return String(m).padStart(2, "0") + ":" + String(rem).padStart(2, "0");
  }

  function fmtShortDate(iso) {
    if (!iso) return "Recent";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function humanizePhase(phase) {
    var map = {
      part_a: "Part A",
      part_bc: "Parts B & C",
      part_a1: "Part A · Extract 1",
      part_a2: "Part A · Extract 2",
      part_b: "Part B",
      part_c: "Part C",
      reading_lock: "Reading Time (Locked)",
      writing_active: "Writing Letter",
      ocr_upload: "Paper Photo Upload (10m)",
      rp1_prep: "Roleplay 1 · Prep",
      rp1_live: "Roleplay 1 · Consultation",
      rp2_prep: "Roleplay 2 · Prep",
      rp2_live: "Roleplay 2 · Consultation"
    };
    return map[phase] || String(phase || "").replace(/_/g, " ");
  }

  function cleanTitleText(raw, fallback) {
    var s = String(raw || "").trim();
    if (!s) return fallback || "Clinical Practice";
    if (/^(?:full|quick|pron|dict|triage|purp|reg|tr|trap|lesson|ex|ms|ln|attempt)[_-][a-z0-9_-]+$/i.test(s)) {
      return fallback || s.replace(/[-_]+/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    }
    return s;
  }

  function humanizePackOrAttemptTitle(itemId, subtest, catalog) {
    var id = String(itemId || "").trim();
    if (!id) return capitalize(subtest || "Exam") + " Assessment";
    var cat = catalog || (_lastCtx && _lastCtx.examCatalog) || null;
    if (cat) {
      if (subtest === "reading") {
        var rAll = (cat.readingExams && cat.readingExams.full || []).concat(cat.readingExams && cat.readingExams.quick || []);
        var rHit = rAll.find(function (x) { return x.id === id || x.baseId === id; });
        if (rHit && rHit.title) return rHit.title;
      }
      if (subtest === "listening") {
        var lAll = (cat.listeningExams && cat.listeningExams.full || []).concat(cat.listeningExams && cat.listeningExams.quick || []);
        var lHit = lAll.find(function (x) { return x.id === id || x.baseId === id; });
        if (lHit && lHit.title) return lHit.title;
      }
      if (subtest === "writing") {
        var wHit = (cat.writingCases || []).find(function (c) { return c.id === id; });
        if (wHit && wHit.title) return wHit.title;
      }
      if (subtest === "speaking") {
        var parts = id.split("+");
        var titles = parts.map(function (cid) {
          var card = (cat.roleplayCards || []).find(function (r) { return r.id === cid; });
          return card ? card.title : null;
        }).filter(Boolean);
        if (titles.length) return titles.join(" + ");
      }
    }
    return id
      .replace(/\+/g, " + ")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  function mapNodeOrCriterionToStudio(subtest, report) {
    var fromServer = report && report.nextPractice && Array.isArray(report.nextPractice.skills) ? report.nextPractice.skills[0] : null;
    var serverNode = fromServer && (fromServer.id || fromServer.node);
    if (serverNode && OET_NODE_META[serverNode]) {
      var meta = OET_NODE_META[serverNode];
      return {
        node: serverNode,
        studio: meta.studio,
        focus: meta.focus,
        label: fromServer.title || meta.label
      };
    }
    if (subtest === "reading") {
      var pA = report && report.byPart && report.byPart.A;
      var pB = report && report.byPart && report.byPart.B;
      var pC = report && report.byPart && report.byPart.C;
      var accA = pA && pA.total ? pA.correct / pA.total : 1;
      var bcTot = (pB ? pB.total : 0) + (pC ? pC.total : 0);
      var accBC = bcTot ? ((pB ? pB.correct : 0) + (pC ? pC.correct : 0)) / bcTot : 1;
      return {
        node: accA < accBC ? "reading-part-a-scanning" : "reading-part-c-inference",
        studio: "reading-traps",
        focus: accA < accBC ? "part_a" : "part_c",
        label: accA < accBC ? "Reading Part A Scanning" : "Reading Distractor Traps"
      };
    }
    if (subtest === "listening") {
      var lA = report && report.byPart && report.byPart.A;
      var accLA = lA && lA.total ? lA.correct / lA.total : 1;
      return {
        node: accLA < 0.75 ? "listening-part-a-consultation-notes" : "listening-part-c-presentations",
        studio: "dictation",
        focus: accLA < 0.75 ? "part_a" : "part_c",
        label: "Clinical Dictation"
      };
    }
    if (subtest === "writing") {
      if (report && report.missingSafetyFacts && report.missingSafetyFacts.length) {
        return { node: "writing-case-note-selection", studio: "writing-craft", focus: "triage", label: "Case-Note Triage" };
      }
      var crits = Array.isArray(report && report.criteria) ? report.criteria.slice() : [];
      crits.sort(function (a, b) { return (a.marks / Math.max(1, a.fullMarks)) - (b.marks / Math.max(1, b.fullMarks)); });
      var lowId = String((crits[0] && crits[0].id) || "").toLowerCase();
      if (lowId.indexOf("purpose") >= 0) {
        return { node: "writing-purpose", studio: "writing-craft", focus: "purpose", label: "Opening Purpose" };
      }
      if (lowId.indexOf("content") >= 0) {
        return { node: "writing-case-note-selection", studio: "writing-craft", focus: "triage", label: "Case-Note Triage" };
      }
      return { node: "writing-clinical-tone", studio: "writing-craft", focus: "register", label: "Clinical Tone & Conciseness" };
    }
    var spCrits = Array.isArray(report && report.criteria)
      ? report.criteria.slice()
      : (report && Array.isArray(report.roleplayReports) && report.roleplayReports[0] && Array.isArray(report.roleplayReports[0].criteria))
        ? report.roleplayReports[0].criteria.slice()
        : [];
    spCrits.sort(function (a, b) { return (a.marks / Math.max(1, a.fullMarks)) - (b.marks / Math.max(1, b.fullMarks)); });
    var lowSp = String((spCrits[0] && (spCrits[0].id || spCrits[0].label)) || "").toLowerCase();
    if (lowSp.indexOf("appropriateness") >= 0 || lowSp.indexOf("jargon") >= 0) {
      return { node: "speaking-relationship-empathy", studio: "jargon", focus: "translation", label: "Jargon -> Patient" };
    }
    if (lowSp.indexOf("intelligib") >= 0 || lowSp.indexOf("fluency") >= 0 || lowSp.indexOf("grammar") >= 0) {
      return { node: "speaking-information-structuring", studio: "pronunciation", focus: "pronunciation", label: "Pronunciation & Stress" };
    }
    return { node: "speaking-relationship-empathy", studio: "clinical-cycles", focus: "cycle", label: "Empathy & Clinical Cycle" };
  }

  function openStudioTarget(ctx, studioInfo) {
    var st = getState(ctx);
    if (studioInfo && studioInfo.node) st.activeCycleNode = studioInfo.node;
    if (studioInfo && studioInfo.focus) st.studioFocus = studioInfo.focus;
    var slug = (studioInfo && studioInfo.studio) || "clinical-cycles";
    navigate(ctx, "#/learn/" + encodeURIComponent(slug));
  }

  /* Server-parity OET body-only word counter (exact sync with layers/syfour-oet/index.ts & root/systems/locale/words.ts) */
  function countWordsAlpha(text) {
    var s = String(text || "");
    if (!s) return 0;
    try {
      var m = s.toLowerCase().match(/[\p{L}\p{M}]+/gu);
      return m ? m.length : 0;
    } catch (_e) {
      var fb = s.match(/[A-Za-z]+/g);
      return fb ? fb.length : 0;
    }
  }

  function countLetterBodyWordsClient(letter) {
    var trimmed = String(letter || "").trim();
    if (!trimmed) return 0;

    var isHeaderOrFooterLine = function (line) {
      var l = line.trim();
      if (!l) return true;
      if (/^\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(l)) return true;
      if (/^(dear\s+|re:\s*|subject:\s*|yours\s+(sincerely|faithfully|truly)|kind\s+regards|regards,)/i.test(l)) return true;
      if (/^(registered\s+nurse|charge\s+nurse|staff\s+nurse|community\s+nurse|general\s+practitioner|resident\s+medical\s+officer|medical\s+officer|dr\.?\s+[a-z.\s]{1,30})$/i.test(l)) {
        return true;
      }
      return false;
    };

    var hasSentencePeriod = function (text) {
      var withoutAbbr = text
        .replace(/\b(dr|mr|mrs|ms|prof|st|rd|ave|dept|hosp|no|dob|re)\./gi, "$1")
        .replace(/\b[a-z]\./gi, "");
      return withoutAbbr.indexOf(".") >= 0;
    };

    var paragraphs = trimmed.split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean);
    var bodyParas = [];
    var inSignOff = false;

    for (var i = 0; i < paragraphs.length; i += 1) {
      var p = paragraphs[i];
      var lines = p.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
      if (!lines.length) continue;
      if (/^(yours\s+(sincerely|faithfully|truly)|kind\s+regards|regards,)/i.test(lines[0])) {
        inSignOff = true;
        continue;
      }
      if (inSignOff) continue;

      if (bodyParas.length === 0 && lines.length <= 4 && !hasSentencePeriod(p) && countWordsAlpha(p) <= 18) {
        var allShort = lines.every(function (l) { return countWordsAlpha(l) <= 8; });
        if (allShort) continue;
      }

      var keptLines = lines.filter(function (l) { return !isHeaderOrFooterLine(l); });
      if (keptLines.length > 0) {
        bodyParas.push(keptLines.join("\n"));
      }
    }

    return countWordsAlpha(bodyParas.join("\n\n"));
  }

  /* Local backup resilience */
  function readLocalBackup(sessionId) {
    try {
      var raw = global.localStorage.getItem(BACKUP_PREFIX + sessionId);
      return raw ? JSON.parse(raw) : null;
    } catch (_e) {
      return null;
    }
  }

  function saveLocalBackup(sessionId, payload) {
    try {
      global.localStorage.setItem(BACKUP_PREFIX + sessionId, JSON.stringify(Object.assign({ updatedAt: Date.now() }, payload)));
    } catch (_e) {}
  }

  function clearLocalBackup(sessionId) {
    try {
      global.localStorage.removeItem(BACKUP_PREFIX + sessionId);
    } catch (_e) {}
  }

  function countNonEmpty(obj) {
    return Object.values(obj || {}).filter(function (v) { return String(v == null ? "" : v).trim().length > 0; }).length;
  }

  function renderRecoveryBanner(hostEl, detailText, onRestore, onDismiss) {
    if (!hostEl) return;
    hostEl.innerHTML =
      '<div class="recovery-banner" role="status">' +
        '<div><strong>Unsaved offline work found on this device</strong><div class="small muted">' + esc(detailText) + '</div></div>' +
        '<div class="row">' +
          '<button type="button" class="btn btn-amber btn-sm" id="oet-rec-restore">Restore Draft</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="oet-rec-dismiss">Dismiss</button>' +
        '</div>' +
      '</div>';
    var rBtn = document.getElementById("oet-rec-restore");
    var dBtn = document.getElementById("oet-rec-dismiss");
    if (rBtn) rBtn.onclick = function () { hostEl.innerHTML = ""; onRestore(); };
    if (dBtn) dBtn.onclick = function () { hostEl.innerHTML = ""; if (onDismiss) onDismiss(); };
  }

  function makeHighlightableHtml(text, hlSet, prefix) {
    return String(text || "")
      .split(/\n+/)
      .map(function (para, pi) {
        var sentences = para.split(/(?<=[.!?])\s+/);
        return '<p style="margin:0 0 9px; line-height:1.65;">' + sentences.map(function (s, si) {
          var key = (prefix || "p") + "_" + pi + "_" + si;
          var marked = hlSet && hlSet.has(key) ? " hl-mark" : "";
          return '<span class="highlightable' + marked + '" data-hl-key="' + esc(key) + '">' + esc(s) + '</span>';
        }).join(" ") + "</p>";
      })
      .join("");
  }

  function wireHighlighters(container, hlSet) {
    if (!container) return;
    container.querySelectorAll(".highlightable").forEach(function (span) {
      span.onclick = function () {
        var on = span.classList.toggle("hl-mark");
        var key = span.getAttribute("data-hl-key");
        if (hlSet && key) {
          if (on) hlSet.add(key);
          else hlSet.delete(key);
        }
      };
    });
  }

  function blockCopyPaste(container) {
    if (!container) return;
    ["copy", "cut", "paste", "contextmenu"].forEach(function (ev) {
      container.addEventListener(ev, function (e) { e.preventDefault(); });
    });
  }

  /* ------------------------------------------------------------------------
   * Exam Runtime Cleanup & Focus Overlay Control
   * ------------------------------------------------------------------------ */
  function clearExamTimers() {
    if (_examTimerHandle) {
      clearInterval(_examTimerHandle);
      _examTimerHandle = null;
    }
    if (_autoSaveHandle) {
      clearInterval(_autoSaveHandle);
      _autoSaveHandle = null;
    }
    if (_autoListenTimer) {
      clearTimeout(_autoListenTimer);
      _autoListenTimer = null;
    }
  }

  function stopExamAudioAndMic() {
    if (_audioUnsub) {
      try { _audioUnsub(); } catch (_e) {}
      _audioUnsub = null;
    }
    var eng = getAudioEngine();
    if (eng) {
      try { eng.stopAll(); } catch (_e) {}
      try { if (eng.isRecording && eng.isRecording()) eng.cancelRecording(); } catch (_e) {}
    }
  }

  function openExamOverlay() {
    if (typeof document === "undefined") return;
    document.body.classList.add("exam-focus-mode", "exam-open");
    var ov = document.getElementById("examOverlay");
    if (ov) {
      ov.classList.remove("hidden");
      ov.setAttribute("aria-hidden", "false");
    }
    if (global.OetApp && typeof global.OetApp.syncWebViewBannerOffset === "function") {
      global.OetApp.syncWebViewBannerOffset();
    }
  }

  function closeExamOverlay() {
    clearExamTimers();
    stopExamAudioAndMic();
    _exam = null;
    if (typeof document === "undefined") return;
    document.body.classList.remove("exam-focus-mode", "exam-open");
    var ov = document.getElementById("examOverlay");
    if (ov) {
      ov.classList.add("hidden");
      ov.setAttribute("aria-hidden", "true");
    }
    ["examTopbarContent", "examStageInner", "examFooter"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.innerHTML = "";
    });
    var fill = document.getElementById("examProgressFill");
    if (fill) fill.style.width = "0%";
    if (global.OetApp && typeof global.OetApp.syncWebViewBannerOffset === "function") {
      global.OetApp.syncWebViewBannerOffset();
      if (typeof global.requestAnimationFrame === "function") {
        global.requestAnimationFrame(global.OetApp.syncWebViewBannerOffset);
      }
    }
  }

  var _examMountSeq = 0;
  var _runnerLoadSeq = 0;

  function isActiveExamMount(sessionId, mountId) {
    return Boolean(
      _exam &&
        !_exam.exited &&
        _exam.sessionId === sessionId &&
        (mountId === undefined || _exam.mountId === mountId)
    );
  }

  function isActiveExam(sessionId) {
    return isActiveExamMount(sessionId);
  }

  function hasLocalAnswerChanges(localAnswers, serverAnswers) {
    if (!localAnswers || typeof localAnswers !== "object") return false;
    if (countNonEmpty(localAnswers) === 0) return false;
    var keys = Object.keys(localAnswers);
    for (var i = 0; i < keys.length; i += 1) {
      var k = keys[i];
      var lv = String(localAnswers[k] || "").trim();
      var sv = String((serverAnswers && serverAnswers[k]) || "").trim();
      if (lv !== sv) return true;
    }
    return false;
  }

  function dismissConfirmModalIfOpen() {
    if (typeof document === "undefined") return;
    var modal = document.getElementById("confirm-modal");
    if (modal && !modal.classList.contains("hidden")) {
      var cancelBtn = document.getElementById("confirm-cancel-btn") || document.getElementById("confirm-cancel");
      if (cancelBtn && typeof cancelBtn.click === "function") {
        cancelBtn.click();
      } else {
        modal.classList.add("hidden");
      }
    }
  }

  function clearActiveExamReport() {
    _activeExamReport = null;
  }

  function clearUserCaches() {
    _activeExamReport = null;
    Object.keys(_reportCache).forEach(function (k) { delete _reportCache[k]; });
    Object.keys(_signedRecCache).forEach(function (k) { delete _signedRecCache[k]; });
    Object.keys(_pendingStartPayloads).forEach(function (k) { delete _pendingStartPayloads[k]; });
    _mistakesCache = null;
    try {
      if (global.localStorage) {
        var toRemove = [];
        for (var i = 0; i < global.localStorage.length; i += 1) {
          var lk = global.localStorage.key(i);
          if (lk && lk.indexOf(BACKUP_PREFIX) === 0) toRemove.push(lk);
        }
        toRemove.forEach(function (lk) { global.localStorage.removeItem(lk); });
      }
    } catch (_e) {}
  }

  function hasUnsavedActiveExam() {
    return Boolean(_exam && !_exam.submitted && !_exam.exited);
  }

  function ensureHashWatcher() {
    if (_hashWatcherBound || typeof global.addEventListener !== "function") return;
    _hashWatcherBound = true;
    global.addEventListener("hashchange", function () {
      var h = String(global.location.hash || "");
      // Clear any displayed post-exam report on navigation away from its target hash
      if (_activeExamReport && (!_activeExamReport.targetHash || h !== _activeExamReport.targetHash)) {
        _activeExamReport = null;
      }
      // Do NOT prematurely close an unsaved active exam here: app.js confirms first and invokes closeExamOverlay()
      if (h.indexOf("#/exam/") !== 0 && _exam && (_exam.submitted || _exam.exited)) {
        closeExamOverlay();
      }
      if (h.indexOf("#/progress") !== 0) {
        cancelSprintVoiceWork();
      }
    });
  }

  function getExamOverlayEls(ctx) {
    var topbar = document.getElementById("examTopbarContent");
    var stage = document.getElementById("examStageInner");
    var footer = document.getElementById("examFooter");
    var fill = document.getElementById("examProgressFill");
    if (topbar && stage && footer) {
      return { overlay: true, topbar: topbar, stage: stage, footer: footer, fill: fill };
    }
    var fallback = (ctx && ctx.rootEl) || document.getElementById("view-exams");
    return { overlay: false, root: fallback, topbar: null, stage: fallback, footer: null, fill: null };
  }

  function wireExamBugButton(ctx, examId) {
    var btn = document.getElementById("btnExamBugReport");
    if (!btn) return;
    btn.onclick = function () {
      var prefill = {
        source: "exam_runner",
        examId: examId,
        subtest: _exam ? _exam.subtest : null,
        mode: _exam ? _exam.mode : null,
        phase: _exam ? _exam.phaseId : null
      };
      if (ctx && typeof ctx.openBugModal === "function") {
        ctx.openBugModal(prefill);
      }
    };
  }

  /* ------------------------------------------------------------------------
   * PART 1: EXAM CENTER LAUNCHER (`renderExamCenter(ctx)` -> `#view-exams`)
   * ------------------------------------------------------------------------ */
  function renderExamCenter(ctx) {
    ensureModuleStyles();
    ensureHashWatcher();
    _lastCtx = ctx || _lastCtx;
    if (_exam && (_exam.submitted || _exam.exited || String(global.location.hash || "").indexOf("#/exam/") !== 0)) {
      closeExamOverlay();
    }
    var rootEl = (ctx && ctx.rootEl) || document.getElementById("view-exams");
    if (!rootEl) return;

    var st = getState(ctx);
    var rawSubEarly = String((st.routeQuery && st.routeQuery.subtest) || "").toLowerCase();
    if (!rawSubEarly) {
      try {
        var curHEarly = String(global.location.hash || "");
        var qPosEarly = curHEarly.indexOf("?");
        if (qPosEarly >= 0) rawSubEarly = String(new URLSearchParams(curHEarly.slice(qPosEarly + 1)).get("subtest") || "").toLowerCase();
      } catch (_e) {}
    }
    var reqSubFilter =
      rawSubEarly === "writing" ? "writing"
      : rawSubEarly === "speaking" ? "speaking"
      : (rawSubEarly === "lr" || rawSubEarly === "reading" || rawSubEarly === "listening") ? "lr"
      : "";
    if (_activeExamReport && reqSubFilter) {
      var repSub = String(_activeExamReport.subtest || "").toLowerCase();
      var matchesReportSub = reqSubFilter === "lr"
        ? (repSub === "reading" || repSub === "listening")
        : (repSub === reqSubFilter);
      if (!matchesReportSub) {
        _activeExamReport = null;
      }
    }

    if (_activeExamReport) {
      renderCompletedReportView(rootEl, _activeExamReport.report, _activeExamReport.label, _activeExamReport.subtest, _activeExamReport.mode, ctx, function () {
        _activeExamReport = null;
        renderExamCenter(ctx);
      });
      return;
    }

    var cat = (ctx && ctx.examCatalog) || null;
    var dash = (ctx && ctx.dashboard) || {};

    if (!cat) {
      rootEl.innerHTML =
        '<div class="oet-ep-root">' +
          '<div class="card"><div class="row"><span class="spinner"></span><span class="muted">Loading OET Exam Center &amp; clinical cases…</span></div></div>' +
        '</div>';
      var loader = ctx && typeof ctx.ensureExamCatalog === "function"
        ? ctx.ensureExamCatalog()
        : api(ctx, "/api/v1/exams/catalog");
      Promise.resolve(loader).then(function (loadedCat) {
        if (ctx && !ctx.examCatalog && loadedCat) ctx.examCatalog = loadedCat;
        renderExamCenter(ctx);
      }).catch(function (err) {
        rootEl.innerHTML = '<div class="card"><div class="alert alert-red">Could not load Exam Center: ' + esc(err.message || "Network error") + '</div></div>';
      });
      return;
    }

    var phase1 = isPhase1(ctx);
    var rawSub = String((st.routeQuery && st.routeQuery.subtest) || "").toLowerCase();
    if (!rawSub) {
      try {
        var curH = String(global.location.hash || "");
        var qPos = curH.indexOf("?");
        if (qPos >= 0) rawSub = String(new URLSearchParams(curH.slice(qPos + 1)).get("subtest") || "").toLowerCase();
      } catch (_e) {}
    }
    var activeSubtestFilter =
      rawSub === "writing" ? "writing"
      : rawSub === "speaking" ? "speaking"
      : (rawSub === "lr" || rawSub === "reading" || rawSub === "listening") ? "lr"
      : "";

    if (phase1) {
      st.examProfFilter = "nursing";
    } else if (!st.examProfPinned) {
      st.examProfFilter = getActiveProfession(ctx);
    }
    var profFilter = phase1 ? "nursing" : (st.examProfFilter || getActiveProfession(ctx));
    if (!st.selectedPacks) st.selectedPacks = Object.create(null);
    if (!st.packFilters) st.packFilters = Object.create(null);

    var visibleSubtests =
      activeSubtestFilter === "writing" ? ["writing"]
      : activeSubtestFilter === "speaking" ? ["speaking"]
      : activeSubtestFilter === "lr" ? ["listening", "reading"]
      : OET_SUBTESTS;

    var cr = dash.continuousReadiness || {};
    var regRule = dash.regulatorRule || {};
    var weakest = cr.weakestSubtest || "reading";
    var weakInfo = cr.subtests && cr.subtests[weakest];
    var weakFloor = (weakInfo && weakInfo.floor) || (regRule.minScores && regRule.minScores[weakest]) || 350;
    var weakScore = weakInfo && typeof weakInfo.score === "number" ? weakInfo.score : null;
    var weakNote = weakScore !== null
      ? (weakScore >= weakFloor
          ? "Strong at " + weakScore + "/500 — stay test-sharp against your " + weakFloor + " regulator floor."
          : "Current readiness " + weakScore + "/500 vs " + weakFloor + " floor (" + (weakFloor - weakScore) + " pts gap).")
      : "Not benchmarked yet — start with a focused Quick Sprint or Full Mock toward your " + weakFloor + " target.";

    var allInProgress = Array.isArray(dash.inProgressExams) ? dash.inProgressExams : [];
    var inProgress = activeSubtestFilter
      ? allInProgress.filter(function (ex) { return visibleSubtests.indexOf(ex.subtest) >= 0; })
      : allInProgress;
    var resumeHtml = inProgress.length
      ? '<section class="card" style="border-left:4px solid var(--teal, #0d736a); background:linear-gradient(135deg,#f0fdfa 0%,#ffffff 75%);">' +
          '<div class="row-between" style="margin-bottom:8px;">' +
            '<div><h3 class="section-title" style="margin:0;">Resume Saved Exam</h3><div class="muted small">Pick up with your saved answers and remaining server timer.</div></div>' +
            '<span class="chip chip-blue">' + inProgress.length + ' saved</span>' +
          '</div>' +
          inProgress.slice(0, 3).map(function (ex) {
            return '<div class="list-row">' +
              '<div style="min-width:0;flex:1;">' +
                '<span class="chip ' + (ex.mode === "full" ? "chip-violet" : "chip-teal") + '">' + esc(ex.mode === "full" ? "Full Mock" : "Quick Sprint") + " · " + esc(capitalize(ex.subtest)) + '</span>' +
                '<strong class="small" style="margin-left:8px;">' + esc(humanizePackOrAttemptTitle(ex.packId, ex.subtest, cat)) + '</strong>' +
                '<span class="muted small" style="margin-left:8px;">(' + esc(humanizePhase(ex.currentPhase)) + ')</span>' +
              '</div>' +
              '<button type="button" class="btn btn-primary btn-sm" data-resume-exam="' + esc(ex.id) + '">Resume &rarr;</button>' +
            '</div>';
          }).join("") +
        '</section>'
      : "";

    var specs = Array.isArray(cat.specs) ? cat.specs : [];
    var quickSpecs = visibleSubtests.map(function (sub) { return specs.find(function (s) { return s.subtest === sub && s.mode === "quick"; }); }).filter(Boolean);
    var fullSpecs = visibleSubtests.map(function (sub) { return specs.find(function (s) { return s.subtest === sub && s.mode === "full"; }); }).filter(Boolean);

    var filterByProf = function (list) {
      if (profFilter === "all") return list;
      var hit = list.filter(function (x) { return x.profession === profFilter; });
      return hit.length ? hit : list;
    };

    function getItemsForSubtest(subtest, mode) {
      if (subtest === "reading") {
        return (cat.readingExams && cat.readingExams[mode]) || [];
      }
      if (subtest === "listening") {
        return (cat.listeningExams && cat.listeningExams[mode]) || [];
      }
      if (subtest === "writing") {
        return filterByProf(cat.writingCases || []);
      }
      return filterByProf(cat.roleplayCards || []);
    }

    function renderSpecCard(sp) {
      var mode = sp.mode;
      var items = getItemsForSubtest(sp.subtest, mode);
      var selKey = sp.subtest + ":" + mode;
      var selectedVal = st.selectedPacks[selKey];
      if (!selectedVal || !items.some(function (it) { return (it.baseId || it.id) === selectedVal || it.id === selectedVal; })) {
        selectedVal = items[0] ? (items[0].baseId || items[0].id) : "";
        st.selectedPacks[selKey] = selectedVal;
      }

      var showFilter = items.length > 10;
      var savedQuery = showFilter ? String(st.packFilters[selKey] || "") : "";

      var packListHtml = items.map(function (it) {
        var val = it.baseId || it.id;
        var isSel = val === selectedVal;
        var extraMeta = sp.subtest === "writing"
          ? "To: " + (it.recipientRole || "Clinician") + " · Patient: " + (it.patientName || "Case")
          : sp.subtest === "speaking"
            ? (it.setting || "Clinical Consultation") + (mode === "full" ? " · Auto-pairs Roleplay 2" : "")
            : (it.questionCount ? it.questionCount + " Questions" : "");
        var searchText = [it.title, extraMeta, it.patientName, it.recipientRole, it.setting, it.profession]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        var optCls = "oet-pack-opt" + (sp.subtest === "writing" ? "" : " oet-pack-item") + (isSel ? " selected" : "");
        var optSearchAttr = sp.subtest === "writing" ? "" : ' data-pack-search="' + esc(searchText) + '"';
        var optHtml = '<button type="button" class="' + optCls + '" data-pick-key="' + esc(selKey) + '" data-pick-val="' + esc(val) + '"' + optSearchAttr + '>' +
          '<span class="oet-pack-title">' +
            (it.profession ? '<span class="chip chip-neutral" style="padding:1px 6px;font-size:10.5px;margin-right:6px;">' + esc(it.profession.toUpperCase()) + '</span>' : '') +
            esc(it.title) +
          '</span>' +
          (extraMeta ? '<span class="oet-pack-meta">' + esc(extraMeta) + '</span>' : '') +
        '</button>';
        if (sp.subtest === "writing") {
          return '<div class="oet-pack-row oet-pack-item" data-pack-search="' + esc(searchText) + '">' +
            optHtml +
            '<button type="button" class="btn btn-ghost btn-sm oet-instant-case-btn" data-instant-paper-case="' + esc(val) + '" title="Upload Already-Written Paper Letter (Instant Grade)">Paper Photo &rarr;</button>' +
          '</div>';
        }
        return optHtml;
      }).join("");

      var filterBarHtml = showFilter
        ? '<div class="oet-pack-filter-bar">' +
            '<input type="search" class="oet-pack-filter-input" data-pack-filter="' + esc(selKey) + '" placeholder="Search ' + items.length + ' cases by title, patient, or setting…" aria-label="Filter ' + esc(sp.label) + ' cases" autocomplete="off" value="' + esc(savedQuery) + '" />' +
            '<div class="oet-pack-filter-count tabular hidden" data-pack-count="' + esc(selKey) + '" aria-live="polite"></div>' +
          '</div>'
        : "";

      return '<article class="oet-subtest-card">' +
        '<div>' +
          '<div class="row-between" style="margin-bottom:8px;">' +
            '<span class="chip ' + (mode === "full" ? "chip-violet" : "chip-teal") + '">' + esc(sp.subtest.toUpperCase()) + ' · ' + esc(String(sp.totalMinutes)) + ' MIN</span>' +
            '<span class="small muted tabular" style="font-weight:700;">' + esc(sp.questionCountLabel) + '</span>' +
          '</div>' +
          '<h3 style="margin:0 0 6px;font-size:16.5px;font-family:var(--font-display);">' + esc(sp.label) + '</h3>' +
          '<ul style="margin:0 0 12px 18px;padding:0;font-size:13px;color:var(--muted);">' +
            (sp.strictRules || []).map(function (r) { return '<li style="margin-bottom:3px;">' + esc(r) + '</li>'; }).join("") +
          '</ul>' +
          '<div class="field-label" style="margin-bottom:6px;">Choose Clinical Pack (' + items.length + ')</div>' +
          filterBarHtml +
          '<div class="oet-pack-list" data-pack-list="' + esc(selKey) + '" role="radiogroup" aria-label="' + esc(sp.label) + ' packs">' +
            packListHtml +
            (showFilter ? '<div class="oet-pack-empty muted small hidden" data-pack-empty="' + esc(selKey) + '">No matching cases</div>' : "") +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn ' + (mode === "full" ? "btn-primary" : "btn-emerald") + ' btn-full" data-start-exam="' + esc(sp.subtest) + '" data-start-mode="' + esc(mode) + '">' +
          'Start ' + esc(capitalize(sp.subtest)) + ' ' + (mode === "full" ? "Full Mock" : "Quick Sprint") + ' &rarr;' +
        '</button>' +
      '</article>';
    }

    var pageTitle =
      activeSubtestFilter === "writing" ? "OET Nursing Writing"
      : activeSubtestFilter === "speaking" ? "OET Nursing Speaking"
      : activeSubtestFilter === "lr" ? "OET Listening & Reading"
      : (phase1 ? "OET Nursing Exam Center" : "OET Exam Center");

    var pageSub =
      activeSubtestFilter === "writing"
        ? "Strict 6-criteria OET Nursing Writing grading, safety omission checks, and Grade C+ → Grade B rewrite diffs."
      : activeSubtestFilter === "speaking"
        ? "Accent-tolerant 9-criteria AI Patient Voice Roleplays (50% Linguistic + 50% Clinical Communication)."
      : activeSubtestFilter === "lr"
        ? "Timed OET Listening & Reading mocks with single-play clinical audio and strict Part A scanning clocks."
      : "Identical strict 0–500 OET rubrics, clinical safety caps, and real test-day clocks.";

    var showRecHero = !phase1 && !activeSubtestFilter;
    var quickSubCopy = phase1
      ? "Fast clinical mocks for busy hospital shifts — identical strict 0–500 OET scoring & detailed feedback."
      : "Fast clinical mocks for busy hospital shifts — identical strict 0–500 scoring &amp; Mistake Clinic feedback.";
    var gridCls = quickSpecs.length === 1 ? "stack-sm" : "grid-2";

    var writingInputMode = st.writingInputMode === "handwritten_ocr" ? "handwritten_ocr" : "typed";
    var writingCasesList = filterByProf(cat.writingCases || []);
    var defaultInstantCaseId = (st.selectedPacks && (st.selectedPacks["writing:full"] || st.selectedPacks["writing:quick"])) || (writingCasesList[0] ? writingCasesList[0].id : "hip-replacement-discharge");
    var writingModeBarHtml = (visibleSubtests.indexOf("writing") >= 0)
      ? '<section class="paper-mode-bar" id="writingPaperModeBar">' +
          '<div style="flex:1;min-width:220px;">' +
            '<div class="small" style="font-weight:800;">Computer OET vs. Nepal Paper OET Format</div>' +
            '<div class="small muted">Choose Timed Computer typing, Timed Paper Exam (adds 10m photo-upload window after writing), or upload an already-written paper letter immediately.</div>' +
          '</div>' +
          '<div class="row" style="flex-wrap:wrap;gap:8px;align-items:center;">' +
            '<div class="segmented" role="radiogroup" aria-label="Writing exam input format">' +
              '<button type="button" class="seg-btn' + (writingInputMode === "typed" ? " active" : "") + '" data-writing-input-mode="typed" aria-pressed="' + (writingInputMode === "typed") + '">Typed (Computer OET)</button>' +
              '<button type="button" class="seg-btn' + (writingInputMode === "handwritten_ocr" ? " active" : "") + '" data-writing-input-mode="handwritten_ocr" aria-pressed="' + (writingInputMode === "handwritten_ocr") + '">Paper OET (Timed + Photo OCR)</button>' +
            '</div>' +
            '<button type="button" class="btn btn-amber btn-sm" id="btnOpenInstantPaper">Upload Already-Written Paper Letter (Instant Grade) &rarr;</button>' +
          '</div>' +
        '</section>'
      : "";

    rootEl.innerHTML =
      '<div class="oet-ep-root">' +
        '<div class="row-between" style="flex-wrap:wrap;gap:12px;">' +
          '<div>' +
            '<h1 class="page-title" style="margin:0;">' + esc(pageTitle) + '</h1>' +
            '<p class="page-sub" style="margin:4px 0 0;">' + esc(pageSub) + '</p>' +
          '</div>' +
          (phase1
            ? '<span class="chip chip-teal">Nursing Track</span>'
            : '<div class="segmented" role="tablist" aria-label="Filter Writing & Speaking by clinical track">' +
                '<button type="button" class="seg-btn' + (profFilter === "nursing" ? " active" : "") + '" data-prof-filter="nursing">Nursing</button>' +
                '<button type="button" class="seg-btn' + (profFilter === "medicine" ? " active" : "") + '" data-prof-filter="medicine">Medicine</button>' +
                '<button type="button" class="seg-btn' + (profFilter === "all" ? " active" : "") + '" data-prof-filter="all">All Tracks</button>' +
              '</div>') +
        '</div>' +

        resumeHtml +

        writingModeBarHtml +

        (showRecHero
          ? '<section class="oet-rec-hero">' +
              '<div style="flex:1;min-width:240px;">' +
                '<span class="chip chip-teal">Recommended Next Mock · ' + esc(cr.regulatorLabel || regRule.pathwayName || "Your Regulator") + '</span>' +
                '<h2 style="margin:8px 0 4px;font-size:20px;font-family:var(--font-display);">Focus on ' + esc(capitalize(weakest)) + '</h2>' +
                '<p class="muted" style="margin:0;font-size:13.5px;">' + esc(weakNote) + '</p>' +
              '</div>' +
              '<div class="row" style="flex-wrap:wrap;gap:8px;">' +
                '<button type="button" class="btn btn-emerald" data-start-exam="' + esc(weakest) + '" data-start-mode="quick">Start ' + esc(capitalize(weakest)) + ' Quick Sprint</button>' +
                '<button type="button" class="btn btn-outline" data-start-exam="' + esc(weakest) + '" data-start-mode="full">Start Full Mock</button>' +
              '</div>' +
            '</section>'
          : '') +

        '<section class="stack-sm">' +
          '<div class="row-between" style="flex-wrap:wrap;gap:8px;">' +
            '<div><h2 class="section-title" style="margin:0;">Shift-Friendly Quick Exam Sprints (3–20 Min)</h2><div class="muted small">' + quickSubCopy + '</div></div>' +
            '<span class="chip chip-teal">Quick Sprints · ' + quickSpecs.length + ' ' + (quickSpecs.length === 1 ? "Subtest" : "Subtests") + '</span>' +
          '</div>' +
          '<div class="' + gridCls + '">' + quickSpecs.map(renderSpecCard).join("") + '</div>' +
        '</section>' +

        '<section class="stack-sm" style="margin-top:8px;">' +
          '<div class="row-between" style="flex-wrap:wrap;gap:8px;">' +
            '<div><h2 class="section-title" style="margin:0;">Full Strict OET-on-Computer Mocks</h2><div class="muted small">Official exam durations, irreversible Part A / Reading-Time locks, single-play audio, and 2-roleplay Speaking.</div></div>' +
            '<span class="chip chip-violet">Strict Test-Day · ' + fullSpecs.length + ' ' + (fullSpecs.length === 1 ? "Subtest" : "Subtests") + '</span>' +
          '</div>' +
          '<div class="' + gridCls + '">' + fullSpecs.map(renderSpecCard).join("") + '</div>' +
        '</section>' +
      '</div>';

    rootEl.querySelectorAll("[data-prof-filter]").forEach(function (btn) {
      btn.onclick = function () {
        st.examProfFilter = btn.getAttribute("data-prof-filter") || "nursing";
        st.examProfPinned = true;
        renderExamCenter(ctx);
      };
    });

    rootEl.querySelectorAll("[data-pick-key]").forEach(function (btn) {
      btn.onclick = function () {
        var key = btn.getAttribute("data-pick-key");
        var val = btn.getAttribute("data-pick-val");
        st.selectedPacks[key] = val;
        if (key && key.indexOf("writing:") === 0) {
          st.lastPickedWritingCaseId = val;
        }
        rootEl.querySelectorAll('[data-pick-key="' + key + '"]').forEach(function (other) {
          other.classList.toggle("selected", other.getAttribute("data-pick-val") === val);
        });
      };
    });

    function applyPackFilter(filterInput) {
      var key = filterInput.getAttribute("data-pack-filter");
      if (!key) return;
      var raw = String(filterInput.value || "");
      st.packFilters[key] = raw;
      var q = raw.trim().toLowerCase();
      var cardEl = filterInput.closest(".oet-subtest-card") || rootEl;
      var listEl = cardEl.querySelector('[data-pack-list="' + key + '"]');
      if (!listEl) return;
      var rows = listEl.querySelectorAll(".oet-pack-item");
      var total = rows.length;
      var visibleCount = 0;
      var selectedStillVisible = false;
      var firstVisibleOpt = null;
      rows.forEach(function (row) {
        var hay = (row.getAttribute("data-pack-search") || row.textContent || "").toLowerCase();
        var match = !q || hay.indexOf(q) >= 0;
        row.classList.toggle("hidden", !match);
        var optBtn = row.classList.contains("oet-pack-opt") ? row : row.querySelector(".oet-pack-opt");
        if (match) {
          visibleCount += 1;
          if (!firstVisibleOpt && optBtn) firstVisibleOpt = optBtn;
          if (optBtn && optBtn.classList.contains("selected")) selectedStillVisible = true;
        }
      });
      if (!selectedStillVisible && firstVisibleOpt) {
        var firstPid = firstVisibleOpt.getAttribute("data-pick-val");
        if (firstPid) {
          st.selectedPacks[key] = firstPid;
          if (key.indexOf("writing:") === 0) {
            st.lastPickedWritingCaseId = firstPid;
          }
          listEl.querySelectorAll(".oet-pack-opt").forEach(function (btn) {
            var isSel = btn === firstVisibleOpt;
            btn.classList.toggle("selected", isSel);
            btn.setAttribute("aria-checked", isSel ? "true" : "false");
          });
        }
      }
      var countEl = cardEl.querySelector('[data-pack-count="' + key + '"]');
      if (countEl) {
        if (q) {
          countEl.textContent = "Showing " + visibleCount + " of " + total;
          countEl.classList.remove("hidden");
        } else {
          countEl.textContent = "";
          countEl.classList.add("hidden");
        }
      }
      var emptyEl = listEl.querySelector('[data-pack-empty="' + key + '"]');
      if (emptyEl) {
        emptyEl.classList.toggle("hidden", !(q && visibleCount === 0));
      }
      var startBtn = cardEl.querySelector("[data-start-exam]");
      if (startBtn) {
        startBtn.disabled = Boolean(q && visibleCount === 0);
      }
    }

    rootEl.querySelectorAll("[data-pack-filter]").forEach(function (inp) {
      inp.addEventListener("input", function () {
        applyPackFilter(inp);
      });
      if (inp.value && inp.value.trim()) {
        applyPackFilter(inp);
      }
    });

    rootEl.querySelectorAll("[data-instant-paper-case]").forEach(function (btn) {
      btn.onclick = function () {
        var cid = btn.getAttribute("data-instant-paper-case");
        if (cid) {
          st.lastPickedWritingCaseId = cid;
          navigate(ctx, "#/exam/instant-paper?caseId=" + encodeURIComponent(cid));
        }
      };
    });

    rootEl.querySelectorAll("[data-resume-exam]").forEach(function (btn) {
      btn.onclick = function () {
        var eid = btn.getAttribute("data-resume-exam");
        if (eid) navigate(ctx, "#/exam/" + encodeURIComponent(eid));
      };
    });

    rootEl.querySelectorAll("[data-writing-input-mode]").forEach(function (btn) {
      btn.onclick = function () {
        st.writingInputMode = btn.getAttribute("data-writing-input-mode") === "handwritten_ocr" ? "handwritten_ocr" : "typed";
        renderExamCenter(ctx);
      };
    });

    var instantPaperBtn = document.getElementById("btnOpenInstantPaper");
    if (instantPaperBtn) {
      instantPaperBtn.onclick = function () {
        var chosenCase =
          st.lastPickedWritingCaseId ||
          (st.selectedPacks && (st.selectedPacks["writing:quick"] || st.selectedPacks["writing:full"])) ||
          defaultInstantCaseId ||
          "hip-replacement-discharge";
        navigate(ctx, "#/exam/instant-paper?caseId=" + encodeURIComponent(chosenCase));
      };
    }

    rootEl.querySelectorAll("[data-start-exam]").forEach(function (btn) {
      btn.onclick = function () {
        var subtest = btn.getAttribute("data-start-exam");
        var mode = btn.getAttribute("data-start-mode") || "quick";
        var extra = subtest === "writing" ? { inputMode: st.writingInputMode === "handwritten_ocr" ? "handwritten_ocr" : "typed" } : {};
        launchNewExam(subtest, mode, extra, ctx, btn);
      };
    });
  }

  function launchNewExam(subtest, mode, extra, ctx, triggerBtn) {
    var st = getState(ctx);
    var selKey = subtest + ":" + mode;
    var selectedPack = st.selectedPacks && st.selectedPacks[selKey];
    var body = Object.assign({ subtest: subtest, mode: mode }, extra || {});

    if (subtest === "reading" && !body.packId && selectedPack) body.packId = selectedPack;
    if (subtest === "listening" && !body.packId && selectedPack) body.packId = selectedPack;
    if (subtest === "writing" && !body.caseId && selectedPack) body.caseId = selectedPack;
    if (subtest === "speaking" && !body.cardIds && selectedPack) body.cardIds = [selectedPack];

    if (triggerBtn) triggerBtn.disabled = true;
    return api(ctx, "/api/v1/exams/start", { method: "POST", body: body })
      .then(function (data) {
        if (data && data.session && data.session.id) {
          _pendingStartPayloads[data.session.id] = data;
          _activeExamReport = null;
          navigate(ctx, "#/exam/" + encodeURIComponent(data.session.id));
        }
      })
      .catch(function (err) {
        if (triggerBtn) triggerBtn.disabled = false;
        if (err && (err.handledPaywall || err.handledAuthPrompt || err.handledDeviceLimit)) return;
        showToast(ctx, (err && err.message) || "Could not start exam.", "error");
      });
  }

  var OCR_REVIEW_BANNER_TEXT =
    "Check that we read your handwriting accurately — fix only OCR misreads (don't rewrite your English) then tap Grade Letter.";
  var _fullCatalogCache = null;

  function ensureFullWritingCatalog(ctx) {
    if (_fullCatalogCache && Array.isArray(_fullCatalogCache.writingCases)) {
      return Promise.resolve(_fullCatalogCache);
    }
    return api(ctx, "/api/v1/catalog").then(function (data) {
      if (data && Array.isArray(data.writingCases)) {
        _fullCatalogCache = data;
      }
      return data;
    });
  }

  function downscaleImageFileToJpeg(file) {
    return new Promise(function (resolve, reject) {
      if (!file) {
        reject(new Error("No photo selected."));
        return;
      }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("Could not read photo file.")); };
      reader.onload = function () {
        var dataUrl = String(reader.result || "");
        var fallbackB64 = dataUrl.indexOf(",") >= 0 ? dataUrl.slice(dataUrl.indexOf(",") + 1) : dataUrl;
        var fallbackMime = file.type && /^image\/(jpeg|jpg|png|webp)$/i.test(file.type)
          ? (file.type.toLowerCase() === "image/jpg" ? "image/jpeg" : file.type.toLowerCase())
          : "image/jpeg";
        var img = new Image();
        img.onerror = function () {
          resolve({
            name: file.name || "letter-photo.jpg",
            mimeType: fallbackMime,
            dataBase64: fallbackB64,
            dataUrl: dataUrl || ("data:" + fallbackMime + ";base64," + fallbackB64),
            approxKb: Math.max(1, Math.round((fallbackB64.length * 0.75) / 1024))
          });
        };
        img.onload = function () {
          try {
            var maxEdge = 1600;
            var w = img.naturalWidth || img.width || 1200;
            var h = img.naturalHeight || img.height || 1600;
            if (w > maxEdge || h > maxEdge) {
              var scale = maxEdge / Math.max(w, h);
              w = Math.max(1, Math.round(w * scale));
              h = Math.max(1, Math.round(h * scale));
            }
            var canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            var c2d = canvas.getContext("2d");
            if (!c2d) throw new Error("Canvas unavailable");
            c2d.fillStyle = "#ffffff";
            c2d.fillRect(0, 0, w, h);
            c2d.drawImage(img, 0, 0, w, h);
            var outUrl = canvas.toDataURL("image/jpeg", 0.82);
            var outB64 = outUrl.indexOf(",") >= 0 ? outUrl.slice(outUrl.indexOf(",") + 1) : outUrl;
            resolve({
              name: file.name || "letter-photo.jpg",
              mimeType: "image/jpeg",
              dataBase64: outB64,
              dataUrl: outUrl,
              approxKb: Math.max(1, Math.round((outB64.length * 0.75) / 1024))
            });
          } catch (_e) {
            resolve({
              name: file.name || "letter-photo.jpg",
              mimeType: fallbackMime,
              dataBase64: fallbackB64,
              dataUrl: dataUrl || ("data:" + fallbackMime + ";base64," + fallbackB64),
              approxKb: Math.max(1, Math.round((fallbackB64.length * 0.75) / 1024))
            });
          }
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function buildHighlightedIllegibleHtml(text) {
    var raw = String(text || "");
    var re = /\[illegible\]/gi;
    var matches = [];
    var m;
    while ((m = re.exec(raw)) !== null) {
      matches.push({ index: m.index, len: m[0].length });
    }
    if (!matches.length) return "";
    var snippets = matches.map(function (hit, idx) {
      var start = Math.max(0, hit.index - 28);
      var end = Math.min(raw.length, hit.index + hit.len + 28);
      var before = raw.slice(start, hit.index);
      var token = raw.slice(hit.index, hit.index + hit.len);
      var after = raw.slice(hit.index + hit.len, end);
      return '<div style="margin-top:4px;">' +
        (start > 0 ? "…" : "") +
        esc(before) +
        '<mark class="ocr-illegible" data-illegible-pos="' + hit.index + '" data-illegible-len="' + hit.len + '" title="Tap to jump to this word in the editor">' + esc(token) + "</mark>" +
        esc(after) +
        (end < raw.length ? "…" : "") +
      "</div>";
    });
    return '<div class="ocr-illegible-strip" id="ocr-illegible-strip">' +
      '<div><strong>' + matches.length + ' unclear word' + (matches.length === 1 ? "" : "s") + ' flagged:</strong> Tap any highlighted <mark class="ocr-illegible">[illegible]</mark> span below to jump straight to it in the editor.</div>' +
      snippets.join("") +
    "</div>";
  }

  function wireIllegibleJumpers(hostEl, editorEl) {
    if (!hostEl || !editorEl) return;
    hostEl.querySelectorAll("mark.ocr-illegible[data-illegible-pos]").forEach(function (mk) {
      mk.onclick = function () {
        var pos = Number(mk.getAttribute("data-illegible-pos") || 0);
        var len = Number(mk.getAttribute("data-illegible-len") || 11);
        editorEl.focus();
        try {
          editorEl.setSelectionRange(pos, pos + len);
        } catch (_e) {}
      };
    });
  }

  function renderOcrPhotoPanel(hostEl, photos, ocrState, opts) {
    if (!hostEl) return;
    var disabled = Boolean(opts && opts.disabled);
    var busy = Boolean(ocrState && ocrState.busy);
    var thumbsHtml = photos.length
      ? '<div class="ocr-thumb-grid">' +
          photos.map(function (ph, idx) {
            return '<div class="ocr-thumb-card">' +
              '<img class="ocr-thumb-img" data-clinical-draft="true" src="' + esc(ph.dataUrl) + '" alt="Handwritten OET letter page ' + (idx + 1) + '" />' +
              '<div class="row-between small muted"><span>Page ' + (idx + 1) + " (~" + esc(String(ph.approxKb)) + ' KB)</span>' +
              '<button type="button" class="btn btn-ghost btn-sm" data-ocr-remove="' + idx + '"' + (busy ? " disabled" : "") + '>Remove</button></div>' +
            "</div>";
          }).join("") +
        "</div>"
      : '<div class="small muted">Take or upload 1–2 clear photos of your handwritten OET referral letter (JPEG/PNG/WebP, auto-resized to &le;1600px for Nepal 4G; never saved to disk).</div>';

    hostEl.innerHTML =
      '<div class="ocr-panel" id="ocr-upload-panel">' +
        '<div class="row-between" style="flex-wrap:wrap;gap:8px;">' +
          '<div><strong class="small">Handwritten Paper Letter Photo OCR (1–2 Pages)</strong>' +
          '<div class="small muted">Verbatim transcription — keeps your real spelling &amp; grammar untouched for honest grading.</div></div>' +
          '<label class="btn btn-outline btn-sm" style="cursor:' + (disabled || busy ? "not-allowed" : "pointer") + ';">' +
            (photos.length >= 2 ? "Max 2 Pages Added" : "Add Photo (" + photos.length + "/2)") +
            '<input type="file" id="ocr-file-input" accept="image/*" capture="environment" multiple style="display:none;"' + (disabled || busy || photos.length >= 2 ? " disabled" : "") + ' />' +
          "</label>" +
        "</div>" +
        thumbsHtml +
        (ocrState && ocrState.error ? '<div class="alert alert-red small" style="margin:0;">' + esc(ocrState.error) + "</div>" : "") +
        (ocrState && ocrState.warning ? '<div class="alert alert-amber small" style="margin:0;">' + esc(ocrState.warning) + "</div>" : "") +
        '<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;">' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-run-ocr"' + (disabled || busy || !photos.length ? " disabled" : "") + '>' +
            (busy ? "Reading Handwriting…" : "Extract Handwriting (OCR)") +
          "</button>" +
          (ocrState && ocrState.extracted ? '<span class="chip chip-emerald">Transcribed (' + esc(String(ocrState.wordCount || 0)) + ' words · Zero disk storage)</span>' : "") +
        "</div>" +
      "</div>";

    var fileInput = hostEl.querySelector("#ocr-file-input");
    if (fileInput && opts && typeof opts.onFiles === "function") {
      fileInput.onchange = function () {
        var files = Array.prototype.slice.call(fileInput.files || []);
        fileInput.value = "";
        if (files.length) opts.onFiles(files);
      };
    }
    hostEl.querySelectorAll("[data-ocr-remove]").forEach(function (btn) {
      btn.onclick = function () {
        var idx = Number(btn.getAttribute("data-ocr-remove"));
        if (opts && typeof opts.onRemove === "function") opts.onRemove(idx);
      };
    });
    var runBtn = hostEl.querySelector("#btn-run-ocr");
    if (runBtn && opts && typeof opts.onRunOcr === "function") {
      runBtn.onclick = opts.onRunOcr;
    }
  }

  /* ---- INSTANT PAPER RUNNER (`#/exam/instant-paper?caseId=<id>`) ---- */
  function startInstantPaperRunner(ctx) {
    var st = getState(ctx);
    var requestedCaseId = String((st.routeQuery && st.routeQuery.caseId) || "").trim();
    if (!requestedCaseId) {
      try {
        var curH = String(global.location.hash || "");
        var qPos = curH.indexOf("?");
        if (qPos >= 0) requestedCaseId = String(new URLSearchParams(curH.slice(qPos + 1)).get("caseId") || "").trim();
      } catch (_e) {}
    }
    var els = getExamOverlayEls(ctx);
    var phase1 = isPhase1(ctx);
    var runSessionId = "instant-paper-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);

    _exam = {
      sessionId: runSessionId,
      subtest: "writing",
      mode: "practice",
      phaseId: "ocr_upload",
      submitted: false,
      exited: false,
      clockPaused: true
    };

    ensureFullWritingCatalog(ctx).then(function (fullCat) {
      if (!isActiveExam(runSessionId)) return;
      var allCases = Array.isArray(fullCat && fullCat.writingCases) ? fullCat.writingCases : [];
      var cases = phase1 ? allCases.filter(function (c) { return c.profession === "nursing"; }) : allCases;
      if (!cases.length) cases = allCases;
      if (!cases.length) throw new Error("No Writing cases available.");

      var selectedCase = cases.find(function (c) { return c.id === requestedCaseId; }) || cases[0];
      var photos = [];
      var draft = "";
      var ocrState = { busy: false, extracted: false, wordCount: 0, illegibleCount: 0, warning: null, error: null };

      var renderInstant = function () {
        var bw = countLetterBodyWordsClient(draft);
        var markerLeft = Math.max(0, Math.min(100, Math.round((bw / 300) * 100)));
        if (els.fill) els.fill.style.width = ocrState.extracted ? "82%" : "45%";
        if (els.topbar) {
          els.topbar.innerHTML =
            '<div style="min-width:0;">' +
              '<div style="font-weight:800;font-size:14.5px;font-family:var(--font-display);">Instant Grade Paper Letter — ' + esc(selectedCase.title) + '</div>' +
              '<div class="small muted">No Timer Lock · Nepal Paper OET Photo OCR · Spellcheck OFF · Target 180–200 body words</div>' +
            '</div>' +
            '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
              '<span class="chip chip-amber">Instant Paper Mode</span>' +
              '<span class="chip chip-neutral" id="wr-word-pill">' + bw + ' body words</span>' +
            '</div>';
        }
        if (els.footer) {
          els.footer.innerHTML =
            '<div class="row"><button type="button" class="btn btn-ghost btn-sm" id="ip-exit-btn">&larr; Back to Writing</button></div>' +
            '<div class="row"><button type="button" class="btn btn-primary" id="ip-grade-btn">Grade Letter</button></div>';
        }

        els.stage.innerHTML =
          '<div class="mobile-pane-tabs">' +
            '<div class="segmented" role="tablist" aria-label="Instant Paper panes">' +
              '<button type="button" class="seg-btn" id="wr-tab-a" role="tab" aria-selected="false">Case Notes</button>' +
              '<button type="button" class="seg-btn active" id="wr-tab-b" role="tab" aria-selected="true">Photo &amp; Letter (' + bw + 'w)</button>' +
            '</div>' +
          '</div>' +
          '<div class="exam-split pane-b-active" id="wr-split">' +
            '<div class="card exam-pane-scroll exam-pane-a no-copy" id="wr-notes-pane">' +
              '<div class="exam-pane-sticky-head row-between" style="flex-wrap:wrap;gap:8px;">' +
                '<h3 class="section-title" style="margin:0;">Clinical Case Notes</h3>' +
                '<select id="ip-case-select" class="input-select" style="max-width:240px;font-size:12.5px;" aria-label="Select OET Nursing Writing case">' +
                  cases.map(function (c) {
                    return '<option value="' + esc(c.id) + '"' + (c.id === selectedCase.id ? " selected" : "") + '>' + esc(c.title) + "</option>";
                  }).join("") +
                "</select>" +
              "</div>" +
              '<div class="small" style="margin-bottom:10px;"><strong>Patient:</strong> ' + esc(selectedCase.patientName) + ' (' + esc(selectedCase.patientAgeSex || "") + ') · <strong>To:</strong> ' + esc(selectedCase.recipientRole) + '</div>' +
              '<div class="alert alert-blue small">' + esc(selectedCase.taskPrompt) + '</div>' +
              '<div>' +
                (selectedCase.sections || []).map(function (s) {
                  return '<div class="list-row-col"><strong class="small">' + esc(s.heading) + '</strong>' +
                    '<ul style="margin:2px 0 0 18px;padding:0;font-size:13.5px;">' +
                      (s.bullets || []).map(function (b) { return '<li style="margin-bottom:4px;">' + esc(b) + "</li>"; }).join("") +
                    "</ul></div>";
                }).join("") +
              '</div>' +
            '</div>' +
            '<div class="card exam-pane-scroll exam-pane-b" style="display:flex;flex-direction:column;">' +
              '<div class="row-between" style="margin-bottom:8px;">' +
                '<h3 class="section-title" style="margin:0;">Upload Paper Photo &amp; Review Text</h3>' +
                '<span class="small muted tabular">Body target: 180–200w</span>' +
              '</div>' +
              '<div id="ip-ocr-host"></div>' +
              (ocrState.extracted ? '<div class="ocr-review-banner" id="ocr-review-banner"><strong>OCR Review:</strong> ' + esc(OCR_REVIEW_BANNER_TEXT) + "</div>" : "") +
              '<div id="ocr-illegible-host">' + buildHighlightedIllegibleHtml(draft) + '</div>' +
              '<div class="safe-zone-track" title="180–200 body word OET safe zone"><div class="safe-zone-band"></div><div class="safe-zone-marker" id="wr-word-marker" style="left:' + markerLeft + '%;"></div></div>' +
              '<div class="row-between small muted" style="margin-bottom:8px;font-size:11.5px;"><span>0w</span><span>180–200w Safe Zone</span><span>300w+</span></div>' +
              '<div id="wr-inline-alert"></div>' +
              '<textarea id="wr-editor" class="input-area" rows="14" style="flex:1 1 auto;min-height:240px;font-family:var(--font-sans);line-height:1.6;" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="Upload 1–2 photos of your handwritten paper letter above and tap Extract Handwriting (OCR), or review your transcribed text here…">' + esc(draft) + '</textarea>' +
              '<div class="muted small" style="margin-top:8px;">Spellcheck OFF · Photos are processed in memory only and never saved to disk.</div>' +
            '</div>' +
          '</div>';

        wireMobilePaneSwitcher(
          document.getElementById("wr-split"),
          document.getElementById("wr-tab-a"),
          document.getElementById("wr-tab-b"),
          "b"
        );
        blockCopyPaste(document.getElementById("wr-notes-pane"));

        var caseSel = document.getElementById("ip-case-select");
        if (caseSel) {
          caseSel.onchange = function () {
            var next = cases.find(function (c) { return c.id === caseSel.value; });
            if (next) {
              selectedCase = next;
              try {
                if (global.history && global.history.replaceState) {
                  global.history.replaceState(null, "", "#/exam/instant-paper?caseId=" + encodeURIComponent(next.id));
                }
              } catch (_e) {}
              renderInstant();
            }
          };
        }

        var editor = document.getElementById("wr-editor");
        var illHost = document.getElementById("ocr-illegible-host");
        var updateWords = function () {
          draft = editor ? editor.value : draft;
          var curBw = countLetterBodyWordsClient(draft);
          var pill = document.getElementById("wr-word-pill");
          if (pill) {
            pill.textContent = curBw + " body words";
            pill.className = "chip " + (curBw >= 175 && curBw <= 215 ? "chip-emerald" : curBw > 235 ? "chip-rose" : "chip-neutral");
          }
          var marker = document.getElementById("wr-word-marker");
          if (marker) marker.style.left = Math.max(0, Math.min(100, Math.round((curBw / 300) * 100))) + "%";
          var tabB = document.getElementById("wr-tab-b");
          if (tabB) tabB.textContent = "Photo & Letter (" + curBw + "w)";
          if (illHost) {
            illHost.innerHTML = buildHighlightedIllegibleHtml(draft);
            wireIllegibleJumpers(illHost, editor);
          }
        };
        if (editor) {
          editor.oninput = updateWords;
          wireIllegibleJumpers(illHost, editor);
        }

        renderOcrPhotoPanel(document.getElementById("ip-ocr-host"), photos, ocrState, {
          disabled: false,
          onFiles: function (files) {
            var slots = Math.max(0, 2 - photos.length);
            var batch = files.slice(0, slots);
            Promise.all(batch.map(downscaleImageFileToJpeg))
              .then(function (encoded) {
                if (!isActiveExam(runSessionId)) return;
                photos = photos.concat(encoded).slice(0, 2);
                ocrState.error = null;
                renderInstant();
              })
              .catch(function (err) {
                if (!isActiveExam(runSessionId)) return;
                ocrState.error = (err && err.message) || "Could not process photo.";
                renderInstant();
              });
          },
          onRemove: function (idx) {
            photos.splice(idx, 1);
            renderInstant();
          },
          onRunOcr: function () {
            if (!photos.length || ocrState.busy) return;
            ocrState.busy = true;
            ocrState.error = null;
            renderInstant();
            api(ctx, "/api/v1/writing/ocr", {
              method: "POST",
              body: {
                caseId: selectedCase.id,
                images: photos.map(function (p) { return { mimeType: p.mimeType, dataBase64: p.dataBase64 }; })
              }
            }).then(function (res) {
              if (!isActiveExam(runSessionId)) return;
              ocrState.busy = false;
              ocrState.extracted = true;
              ocrState.wordCount = Number(res.wordCount || 0);
              ocrState.illegibleCount = Number(res.illegibleCount || 0);
              ocrState.warning = res.warning || null;
              draft = String(res.transcript || "");
              renderInstant();
            }).catch(function (err) {
              if (!isActiveExam(runSessionId)) return;
              ocrState.busy = false;
              if (err && (err.handledPaywall || err.handledAuthPrompt || err.handledDeviceLimit)) {
                renderInstant();
                return;
              }
              ocrState.error = (err && err.message) || "Could not read handwriting. Please retry in bright lighting.";
              renderInstant();
            });
          }
        });

        var exitBtn = document.getElementById("ip-exit-btn");
        if (exitBtn) {
          exitBtn.onclick = function () {
            if (_exam) _exam.exited = true;
            closeExamOverlay();
            navigate(ctx, phase1 ? "#/exams?subtest=writing" : "#/exams");
          };
        }

        var gradeBtn = document.getElementById("ip-grade-btn");
        if (gradeBtn) {
          gradeBtn.onclick = function () {
            var text = String((editor && editor.value) || draft || "").trim();
            if (!text) {
              var ab = document.getElementById("wr-inline-alert");
              if (ab) ab.innerHTML = '<div class="alert alert-amber small">Upload your paper photo and run OCR (or paste your transcribed letter) before grading.</div>';
              return;
            }
            if (els.stage) els.stage.innerHTML = '<div class="card"><div class="row"><span class="spinner"></span><span class="muted">Running strict 6-criteria OET Writing rubric + safety omission &amp; copy-paste audit…</span></div></div>';
            if (els.footer) els.footer.innerHTML = "";
            api(ctx, "/api/v1/writing/grade", {
              method: "POST",
              body: {
                caseId: selectedCase.id,
                letter: text,
                inputMode: "handwritten_ocr"
              }
            }).then(function (res) {
              if (!isActiveExam(runSessionId)) return;
              var merged = Object.assign({}, res, {
                subtest: "writing",
                mode: "practice",
                inputMode: res.inputMode || "handwritten_ocr"
              });
              completeExamSubmission(merged, "Instant Paper Letter — " + selectedCase.title, "writing", "practice", ctx);
            }).catch(function (err) {
              if (!isActiveExam(runSessionId)) return;
              if (err && (err.handledPaywall || err.handledAuthPrompt || err.handledDeviceLimit)) {
                draft = text;
                renderInstant();
                return;
              }
              renderRunnerError("Writing Grading Failed", (err && err.message) || "Please retry.", ctx, renderInstant);
            });
          };
        }
      };

      renderInstant();
    }).catch(function (err) {
      if (!isActiveExam(runSessionId)) return;
      renderRunnerError("Could Not Open Instant Paper Mode", (err && err.message) || "Network error.", ctx);
    });
  }

  /* ------------------------------------------------------------------------
   * PART 2: STRICT CLINICAL EXAM RUNNERS (`renderExamRunner(examId, ctx)`)
   * ------------------------------------------------------------------------ */
  function renderExamRunner(examId, ctx) {
    ensureModuleStyles();
    ensureHashWatcher();
    _lastCtx = ctx || _lastCtx;
    clearExamTimers();
    stopExamAudioAndMic();

    openExamOverlay();
    wireExamBugButton(ctx, examId);
    if (examId === "instant-paper") {
      startInstantPaperRunner(ctx);
      return;
    }
    var els = getExamOverlayEls(ctx);
    if (els.stage) {
      els.stage.innerHTML = '<div class="card"><div class="row"><span class="spinner"></span><span class="muted">Preparing strict OET exam environment…</span></div></div>';
    }
    if (els.topbar) els.topbar.innerHTML = '<div class="small muted">Loading session…</div>';
    if (els.footer) els.footer.innerHTML = "";

    var catPromise = ctx && !ctx.examCatalog && typeof ctx.ensureExamCatalog === "function"
      ? ctx.ensureExamCatalog().catch(function () { return null; })
      : Promise.resolve(null);

    var preloaded = _pendingStartPayloads[examId] || null;
    if (preloaded) delete _pendingStartPayloads[examId];

    var sessionPromise = preloaded
      ? Promise.resolve(preloaded)
      : api(ctx, "/api/v1/exams/" + encodeURIComponent(examId));

    var loadHash = String(global.location.hash || "");
    var myLoadSeq = ++_runnerLoadSeq;
    Promise.all([sessionPromise, catPromise]).then(function (results) {
      if (myLoadSeq !== _runnerLoadSeq || String(global.location.hash || "") !== loadHash) return;
      var data = results[0];
      if (results[1] && ctx && !ctx.examCatalog) ctx.examCatalog = results[1];
      if (!data || !data.session) {
        throw new Error("Invalid exam session response.");
      }
      var subtest = data.session.subtest;
      telEmit("exam_step", { examId: examId, subtest: subtest, mode: data.session.mode, phase: data.session.currentPhase });
      if (subtest === "reading") startReadingRunner(data, ctx);
      else if (subtest === "listening") startListeningRunner(data, ctx);
      else if (subtest === "writing") startWritingRunner(data, ctx);
      else if (subtest === "speaking") startSpeakingRunner(data, ctx);
      else throw new Error("Unsupported subtest: " + subtest);
    }).catch(function (err) {
      if (myLoadSeq !== _runnerLoadSeq || String(global.location.hash || "") !== loadHash) return;
      if (err && (err.status === 409 || String(err.message || "").toLowerCase().indexOf("submitted") >= 0)) {
        closeExamOverlay();
        api(ctx, "/api/v1/exams/" + encodeURIComponent(examId) + "/report").then(function (rep) {
          if (myLoadSeq !== _runnerLoadSeq || String(global.location.hash || "") !== loadHash) return;
          var repHash = isPhase1(ctx)
            ? "#/exams?subtest=" + (rep.subtest === "writing" ? "writing" : rep.subtest === "speaking" ? "speaking" : "lr")
            : "#/exams";
          _reportCache[examId] = rep;
          _activeExamReport = {
            report: rep,
            label: humanizePackOrAttemptTitle(rep.packId || rep.caseId, rep.subtest, ctx && ctx.examCatalog),
            subtest: rep.subtest,
            mode: rep.mode || "quick",
            caseId: rep.caseId,
            targetHash: repHash
          };
          navigate(ctx, repHash);
        }).catch(function () {
          if (myLoadSeq !== _runnerLoadSeq || String(global.location.hash || "") !== loadHash) return;
          navigate(ctx, isPhase1(ctx) ? "#/home" : "#/exams");
        });
        return;
      }
      renderRunnerError("Could Not Open Exam", (err && err.message) || "Please return to Exam Center.", ctx);
    });
  }

  function renderRunnerError(title, message, ctx, retryFn, secondaryLabel, secondaryFn) {
    var els = getExamOverlayEls(ctx);
    var target = els.stage || ((ctx && ctx.rootEl) || document.getElementById("view-exams"));
    if (!target) return;
    target.innerHTML =
      '<div class="card">' +
        '<div class="alert alert-red"><strong>' + esc(title) + ':</strong> ' + esc(message) + '</div>' +
        '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
          (retryFn ? '<button type="button" class="btn btn-primary btn-sm" id="oet-err-retry">Retry</button>' : '') +
          (secondaryFn && secondaryLabel ? '<button type="button" class="btn btn-outline btn-sm" id="oet-err-secondary">' + esc(secondaryLabel) + '</button>' : '') +
          '<button type="button" class="btn btn-outline btn-sm" id="oet-err-exit">Back to Exam Center</button>' +
        '</div>' +
      '</div>';
    var rBtn = document.getElementById("oet-err-retry");
    if (rBtn && retryFn) rBtn.onclick = retryFn;
    var sBtn = document.getElementById("oet-err-secondary");
    if (sBtn && secondaryFn) sBtn.onclick = secondaryFn;
    var eBtn = document.getElementById("oet-err-exit");
    if (eBtn) eBtn.onclick = function () {
      var errSub = _exam ? _exam.subtest : "";
      if (_exam) _exam.exited = true;
      closeExamOverlay();
      var backHash = isPhase1(ctx)
        ? (errSub ? "#/exams?subtest=" + (errSub === "writing" ? "writing" : errSub === "speaking" ? "speaking" : "lr") : "#/home")
        : "#/exams";
      navigate(ctx, backHash);
    };
  }

  function startPhaseCountdown(initialSec, onTick, onExpire) {
    if (_examTimerHandle) {
      clearInterval(_examTimerHandle);
      _examTimerHandle = null;
    }
    var rem = Math.max(0, Math.floor(Number(initialSec) || 0));
    onTick(rem);
    if (rem <= 0) {
      onExpire();
      return;
    }
    _examTimerHandle = setInterval(function () {
      if (_exam && _exam.clockPaused) return;
      rem -= 1;
      onTick(rem);
      if (rem <= 0) {
        clearInterval(_examTimerHandle);
        _examTimerHandle = null;
        onExpire();
      }
    }, 1000);
  }

  function startSilentAutoSave(fn) {
    if (_autoSaveHandle) clearInterval(_autoSaveHandle);
    _autoSaveHandle = setInterval(function () {
      Promise.resolve().then(fn).catch(function () {});
    }, 30000);
  }

  function wireMobilePaneSwitcher(splitEl, tabA, tabB, initialPane) {
    var apply = function (pane) {
      if (splitEl) {
        splitEl.classList.toggle("pane-a-active", pane === "a");
        splitEl.classList.toggle("pane-b-active", pane === "b");
      }
      if (tabA) {
        tabA.classList.toggle("active", pane === "a");
        tabA.setAttribute("aria-selected", String(pane === "a"));
      }
      if (tabB) {
        tabB.classList.toggle("active", pane === "b");
        tabB.setAttribute("aria-selected", String(pane === "b"));
      }
    };
    if (tabA) tabA.onclick = function () { apply("a"); };
    if (tabB) tabB.onclick = function () { apply("b"); };
    apply(initialPane || "a");
    return apply;
  }

  function completeExamSubmission(report, label, subtest, mode, ctx) {
    if (_exam) _exam.submitted = true;
    _reportCache[report.examId || report.attemptId] = report;
    var targetHash = isPhase1(ctx)
      ? "#/exams?subtest=" + (subtest === "writing" ? "writing" : subtest === "speaking" ? "speaking" : "lr")
      : "#/exams";
    _activeExamReport = {
      report: report,
      label: label,
      subtest: subtest,
      mode: mode,
      caseId: report.caseId,
      targetHash: targetHash
    };
    closeExamOverlay();
    if (ctx && typeof ctx.refreshDashboard === "function") {
      Promise.resolve(ctx.refreshDashboard()).catch(function () {});
    }
    if (String(global.location.hash || "") === targetHash) {
      renderExamCenter(ctx);
    } else {
      navigate(ctx, targetHash);
    }
  }

  /* ---- RUNNER 1: READING ---- */
  function startReadingRunner(data, ctx) {
    var session = data.session;
    var spec = data.spec;
    var exam = data.exam;
    var answers = Object.assign({}, data.savedAnswers || {});
    var phaseIdx = Math.max(0, spec.phases.findIndex(function (p) { return p.id === session.currentPhase; }));
    var initialRemaining = typeof data.remainingPhaseSeconds === "number" ? data.remainingPhaseSeconds : null;
    var activePartATextIdx = 0;
    var checkedBackup = false;
    var hlSet = new Set();
    var qOpenedAt = Object.create(null);
    var itemLatencies = Object.create(null);
    var phaseStartPerf = performance.now();

    var myMountId = ++_examMountSeq;
    var isActiveExam = function (sid) { return isActiveExamMount(sid, myMountId); };
    _exam = {
      sessionId: session.id,
      mountId: myMountId,
      subtest: "reading",
      mode: session.mode,
      phaseId: spec.phases[phaseIdx].id,
      submitted: false,
      exited: false,
      clockPaused: false
    };

    var persistLocal = function () {
      saveLocalBackup(session.id, { subtest: "reading", answers: answers });
    };

    var renderPhase = function () {
      var phase = spec.phases[phaseIdx];
      _exam.phaseId = phase.id;
      phaseStartPerf = performance.now();
      var isPartA = phase.id === "part_a";
      var qs = (exam.questions || []).filter(function (q) { return isPartA ? q.part === "A" : (q.part === "B" || q.part === "C"); });
      qs.forEach(function (q) { if (!qOpenedAt[q.id]) qOpenedAt[q.id] = performance.now(); });
      var phaseDuration = initialRemaining !== null ? initialRemaining : phase.durationSeconds;
      initialRemaining = null;
      var currentRemainingSec = phaseDuration;
      var els = getExamOverlayEls(ctx);

      var doneInit = qs.filter(function (q) { return String(answers[q.id] || "").trim().length > 0; }).length;
      if (els.fill) {
        var totalQs = (exam.questions || []).length || 1;
        var allDone = (exam.questions || []).filter(function (q) { return String(answers[q.id] || "").trim().length > 0; }).length;
        els.fill.style.width = Math.round((allDone / totalQs) * 100) + "%";
      }

      if (els.topbar) {
        els.topbar.innerHTML =
          '<div style="min-width:0;">' +
            '<div style="font-weight:800;font-size:14.5px;font-family:var(--font-display);">' + esc(spec.label) + '</div>' +
            '<div class="small muted">' + esc(phase.label) + ' · Tap sentence to highlight · Copy/paste off</div>' +
          '</div>' +
          '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
            '<span class="exam-clock" id="rd-clock">' + formatClock(phaseDuration) + '</span>' +
            '<span class="chip chip-neutral" id="rd-answered-count">' + doneInit + "/" + qs.length + " answered</span>" +
          '</div>';
      }

      if (els.footer) {
        els.footer.innerHTML =
          '<div class="row"><button type="button" class="btn btn-ghost btn-sm" id="rd-pause-btn">Save &amp; Pause</button></div>' +
          '<div class="row">' +
            (isPartA
              ? '<button type="button" class="btn btn-amber" id="rd-lock-next">Lock Part A &rarr; Parts B &amp; C</button>'
              : '<button type="button" class="btn btn-primary" id="rd-submit-btn">Submit Reading Exam</button>') +
          '</div>';
      }

      var partATabs = isPartA && Array.isArray(exam.partATexts)
        ? '<div class="exam-pane-sticky-head"><div class="segmented" role="tablist" aria-label="Part A clinical texts">' +
            exam.partATexts.map(function (t, i) {
              return '<button type="button" class="seg-btn' + (i === activePartATextIdx ? " active" : "") + '" data-text-tab="' + i + '">' + esc(t.label) + "</button>";
            }).join("") +
          '</div></div>' +
          '<div id="rd-text-body">' +
            '<h3 class="section-title" style="margin-bottom:10px;">' + esc(exam.partATexts[activePartATextIdx].label + ": " + exam.partATexts[activePartATextIdx].title) + '</h3>' +
            makeHighlightableHtml(exam.partATexts[activePartATextIdx].body, hlSet, "pa_" + activePartATextIdx) +
          '</div>'
        : '<h3 class="section-title" style="margin-bottom:10px;">Part B — Clinical Workplace Extracts</h3>' +
          (exam.partBExtracts || []).map(function (b, bi) {
            return '<div class="list-row-col"><strong>' + esc(b.title) + '</strong><div class="small">' + makeHighlightableHtml(b.body, hlSet, "pb_" + bi) + '</div></div>';
          }).join("") +
          '<h3 class="section-title" style="margin:18px 0 10px;">Part C — Healthcare Articles</h3>' +
          (exam.partCArticles || []).map(function (art, ai) {
            return '<div class="list-row-col">' +
              '<h4 style="margin:0;font-family:var(--font-display);font-size:15px;">' + esc(art.title) + '</h4>' +
              '<div class="muted small">' + esc(art.subtitle || "") + '</div>' +
              (art.paragraphs || []).map(function (p, pi) {
                return '<div class="small" style="margin-top:4px;"><strong>[' + esc(p.id) + ']</strong> ' + makeHighlightableHtml(p.text, hlSet, "pc_" + ai + "_" + pi) + '</div>';
              }).join("") +
            '</div>';
          }).join("");

      var qsHtml = qs.map(function (q, idx) {
        var isCompact4 = q.inputKind === "choice" && Array.isArray(q.options) && q.options.length === 4 && q.options.every(function (o) { return String(o.text || "").length <= 14; });
        return '<div class="q-block">' +
          '<div class="q-prompt"><span class="q-num-badge">Q' + (idx + 1) + " · Part " + esc(q.part) + "</span>" + esc(q.prompt) + '</div>' +
          (q.inputKind === "choice" && q.options
            ? '<div class="choice-list' + (isCompact4 ? " choice-grid-4" : "") + '">' +
                q.options.map(function (o) {
                  return '<button type="button" class="choice-btn' + (answers[q.id] === o.key ? " selected" : "") + '" data-qid="' + esc(q.id) + '" data-val="' + esc(o.key) + '">' +
                    "<strong>" + esc(o.key) + "</strong><span>" + esc(o.text) + "</span>" +
                  "</button>";
                }).join("") +
              "</div>"
            : '<input type="text" class="input-area" data-qinput="' + esc(q.id) + '" value="' + esc(answers[q.id] || "") + '" placeholder="Type exact word or number from the text…" autocomplete="off" spellcheck="false" />') +
        "</div>";
      }).join("");

      els.stage.innerHTML =
        '<div class="mobile-pane-tabs">' +
          '<div class="segmented" role="tablist" aria-label="Reading panes">' +
            '<button type="button" class="seg-btn active" id="rd-tab-a" role="tab" aria-selected="true">' + (isPartA ? "Texts A–D" : "Passages") + '</button>' +
            '<button type="button" class="seg-btn" id="rd-tab-b" role="tab" aria-selected="false">Questions (' + doneInit + "/" + qs.length + ")</button>" +
          '</div>' +
        '</div>' +
        '<div class="exam-split pane-a-active" id="rd-split">' +
          '<div class="card exam-pane-scroll exam-pane-a no-copy" id="rd-texts-pane">' + partATabs + '</div>' +
          '<div class="card exam-pane-scroll exam-pane-b" id="rd-qs-pane">' +
            '<div id="rd-recovery-host"></div>' +
            '<div>' + qsHtml + '</div>' +
          '</div>' +
        '</div>';

      wireMobilePaneSwitcher(
        document.getElementById("rd-split"),
        document.getElementById("rd-tab-a"),
        document.getElementById("rd-tab-b"),
        "a"
      );

      var textsPane = document.getElementById("rd-texts-pane");
      wireHighlighters(textsPane, hlSet);
      blockCopyPaste(textsPane);

      var updateCount = function () {
        var done = qs.filter(function (q) { return String(answers[q.id] || "").trim().length > 0; }).length;
        var cEl = document.getElementById("rd-answered-count");
        if (cEl) {
          cEl.textContent = done + "/" + qs.length + " answered";
          cEl.className = "chip " + (done === qs.length ? "chip-emerald" : "chip-neutral");
        }
        var tabB = document.getElementById("rd-tab-b");
        if (tabB) tabB.textContent = "Questions (" + done + "/" + qs.length + ")";
        if (els.fill) {
          var totalAll = (exam.questions || []).length || 1;
          var allAns = (exam.questions || []).filter(function (q) { return String(answers[q.id] || "").trim().length > 0; }).length;
          els.fill.style.width = Math.round((allAns / totalAll) * 100) + "%";
        }
      };
      updateCount();

      if (!checkedBackup) {
        checkedBackup = true;
        var local = readLocalBackup(session.id);
        if (local && hasLocalAnswerChanges(local.answers, answers)) {
          if (phaseDuration <= 0) {
            Object.assign(answers, local.answers);
            updateCount();
            showToast(ctx, "Recovered offline Reading answers before submission.", "info");
          } else {
            renderRecoveryBanner(
              document.getElementById("rd-recovery-host"),
              "Found " + countNonEmpty(local.answers) + " saved Reading answers locally.",
              function () {
                Object.assign(answers, local.answers);
                initialRemaining = currentRemainingSec;
                renderPhase();
                showToast(ctx, "Restored offline Reading answers.", "info");
              },
              function () { clearLocalBackup(session.id); }
            );
          }
        }
      }

      els.stage.querySelectorAll("[data-text-tab]").forEach(function (btn) {
        btn.onclick = function () {
          activePartATextIdx = Number(btn.getAttribute("data-text-tab"));
          var t = exam.partATexts[activePartATextIdx];
          els.stage.querySelectorAll("[data-text-tab]").forEach(function (b, i) {
            b.classList.toggle("active", i === activePartATextIdx);
          });
          var bodyEl = document.getElementById("rd-text-body");
          if (bodyEl && t) {
            bodyEl.innerHTML = '<h3 class="section-title" style="margin-bottom:10px;">' + esc(t.label + ": " + t.title) + "</h3>" + makeHighlightableHtml(t.body, hlSet, "pa_" + activePartATextIdx);
            wireHighlighters(bodyEl, hlSet);
          }
        };
      });

      els.stage.querySelectorAll("[data-qid]").forEach(function (btn) {
        btn.onclick = function () {
          var qid = btn.getAttribute("data-qid");
          answers[qid] = btn.getAttribute("data-val");
          itemLatencies[qid] = Math.round(performance.now() - (qOpenedAt[qid] || phaseStartPerf));
          btn.parentElement.querySelectorAll(".choice-btn").forEach(function (b) { b.classList.remove("selected"); });
          btn.classList.add("selected");
          updateCount();
          persistLocal();
        };
      });

      els.stage.querySelectorAll("[data-qinput]").forEach(function (inp) {
        inp.onfocus = function () {
          var qid = inp.getAttribute("data-qinput");
          if (!qOpenedAt[qid]) qOpenedAt[qid] = performance.now();
        };
        inp.oninput = function () {
          var qid = inp.getAttribute("data-qinput");
          answers[qid] = inp.value;
          itemLatencies[qid] = Math.round(performance.now() - (qOpenedAt[qid] || phaseStartPerf));
          updateCount();
          persistLocal();
        };
      });

      var advanceToPartBC = function () {
        dismissConfirmModalIfOpen();
        clearExamTimers();
        persistLocal();
        api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", {
          method: "POST",
          body: { nextPhase: "part_bc", answers: answers, itemLatencies: itemLatencies, evidenceId: makeEvidenceId(ctx, "rd_cp") }
        }).then(function () {
          if (!isActiveExam(session.id)) return;
          phaseIdx = 1;
          renderPhase();
        }).catch(function (err) {
          if (!isActiveExam(session.id)) return;
          if (err && (err.status === 409)) {
            phaseIdx = 1;
            renderPhase();
            return;
          }
          renderRunnerError("Could Not Advance Phase", (err && err.message) || "Network error.", ctx, advanceToPartBC);
        });
      };

      var saveAndPause = function () {
        var btn = document.getElementById("rd-pause-btn");
        if (btn) {
          if (btn.disabled) return;
          btn.disabled = true;
          btn.textContent = "Saving…";
        }
        clearExamTimers();
        persistLocal();
        api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", {
          method: "POST",
          body: { nextPhase: phase.id, answers: answers, remainingSeconds: currentRemainingSec }
        }).then(function () {
          clearLocalBackup(session.id);
        }).catch(function () {}).then(function () {
          if (ctx && typeof ctx.refreshDashboard === "function") {
            return Promise.resolve(ctx.refreshDashboard()).catch(function () {});
          }
          return null;
        }).finally(function () {
          if (!isActiveExam(session.id)) return;
          if (_exam) _exam.exited = true;
          closeExamOverlay();
          showToast(ctx, "Reading exam saved — resume anytime from Exam Center or Study Hub.");
          navigate(ctx, isPhase1(ctx) ? "#/exams?subtest=lr" : "#/exams");
        });
      };

      var submitReading = function () {
        dismissConfirmModalIfOpen();
        clearExamTimers();
        if (els.stage) els.stage.innerHTML = '<div class="card"><div class="row"><span class="spinner"></span><span class="muted">Scoring ' + exam.questions.length + ' Reading answers on official 0–500 scale…</span></div></div>';
        if (els.footer) els.footer.innerHTML = "";
        api(ctx, "/api/v1/exams/" + session.id + "/submit", {
          method: "POST",
          body: { answers: answers, itemLatencies: itemLatencies, evidenceId: makeEvidenceId(ctx, "rd_sub") }
        }).then(function (res) {
          clearLocalBackup(session.id);
          return api(ctx, "/api/v1/exams/" + session.id + "/report").catch(function () { return res; });
        }).then(function (fullRep) {
          if (!isActiveExam(session.id)) return;
          completeExamSubmission(fullRep, spec.label, "reading", session.mode, ctx);
        }).catch(function (err) {
          if (!isActiveExam(session.id)) return;
          renderRunnerError("Reading Submission Failed", (err && err.message) || "Please retry.", ctx, submitReading);
        });
      };

      var lockBtn = document.getElementById("rd-lock-next");
      if (lockBtn) {
        lockBtn.onclick = function () {
          var unanswered = qs.filter(function (q) { return !String(answers[q.id] || "").trim(); }).length;
          showConfirm(ctx, {
            title: "Lock Part A Permanently?",
            body: unanswered > 0
              ? unanswered + " of " + qs.length + " Part A questions are unanswered. Like the real OET exam, Part A locks permanently once you advance."
              : "All " + qs.length + " Part A questions are answered. Lock Part A now and move on to Parts B & C?",
            confirmText: "Lock Part A & Continue",
            cancelText: "Keep Working",
            tone: "amber"
          }).then(function (ok) { if (ok !== false) advanceToPartBC(); });
        };
      }

      var subBtn = document.getElementById("rd-submit-btn");
      if (subBtn) {
        subBtn.onclick = function () {
          var unanswered = qs.filter(function (q) { return !String(answers[q.id] || "").trim(); }).length;
          showConfirm(ctx, {
            title: "Submit Reading Exam?",
            body: unanswered > 0
              ? unanswered + " of " + qs.length + " Parts B & C questions are still unanswered. Submit now for official 0–500 scoring?"
              : "Submit all " + exam.questions.length + " Reading answers for official 0–500 scoring?",
            confirmText: "Submit Reading",
            cancelText: "Review Answers",
            tone: "primary"
          }).then(function (ok) { if (ok !== false) submitReading(); });
        };
      }

      var pauseBtn = document.getElementById("rd-pause-btn");
      if (pauseBtn) pauseBtn.onclick = saveAndPause;

      startPhaseCountdown(
        phaseDuration,
        function (sec) {
          currentRemainingSec = sec;
          var ck = document.getElementById("rd-clock");
          if (ck) {
            ck.textContent = formatClock(sec);
            ck.classList.toggle("urgent", sec <= 60);
          }
        },
        function () {
          if (isPartA) advanceToPartBC();
          else submitReading();
        }
      );

      startSilentAutoSave(function () {
        return api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", {
          method: "POST",
          body: { nextPhase: phase.id, answers: answers }
        });
      });
    };

    renderPhase();
  }

  /* ---- RUNNER 2: LISTENING (Preloaded MP3s, Zero Pre-Submit Transcripts, Single-Play Lock) ---- */
  function startListeningRunner(data, ctx) {
    var session = data.session;
    var spec = data.spec;
    var exam = data.exam;
    var answers = Object.assign({}, data.savedAnswers || {});
    var playedTracks = new Set(data.playedTracks || []);
    var phaseIdx = Math.max(0, spec.phases.findIndex(function (p) { return p.id === session.currentPhase; }));
    var initialRemaining = typeof data.remainingPhaseSeconds === "number" ? data.remainingPhaseSeconds : null;
    var checkedBackup = false;
    var qOpenedAt = Object.create(null);
    var itemLatencies = Object.create(null);
    var phaseStartPerf = performance.now();
    var playingTrackId = null;

    var myMountId = ++_examMountSeq;
    var isActiveExam = function (sid) { return isActiveExamMount(sid, myMountId); };
    _exam = {
      sessionId: session.id,
      mountId: myMountId,
      subtest: "listening",
      mode: session.mode,
      phaseId: spec.phases[phaseIdx].id,
      submitted: false,
      exited: false,
      clockPaused: false
    };

    var persistLocal = function () {
      saveLocalBackup(session.id, { subtest: "listening", answers: answers, playedTracks: Array.from(playedTracks) });
    };

    var getPhaseQuestionsAndTracks = function (phaseId) {
      var aExts = exam.partAExtracts || [];
      var bExts = exam.partBExtracts || [];
      var cExts = exam.partCExtracts || [];
      if (phaseId === "part_a1") {
        var ext1 = aExts[0] || { id: "l-a-ext1", title: "Part A Consultation 1" };
        return {
          questions: (exam.questions || []).filter(function (q) { return q.part === "A" && (!q.sourceRef || q.sourceRef === ext1.id); }),
          tracks: [{ id: ext1.trackId || ext1.id, title: ext1.title, context: ext1.context || "", url: ext1.audioUrl || null }]
        };
      }
      if (phaseId === "part_a2") {
        var ext2 = aExts[1] || aExts[0] || { id: "l-a-ext2", title: "Part A Consultation 2" };
        return {
          questions: (exam.questions || []).filter(function (q) { return q.part === "A" && q.sourceRef === ext2.id; }),
          tracks: [{ id: ext2.trackId || ext2.id, title: ext2.title, context: ext2.context || "", url: ext2.audioUrl || null }]
        };
      }
      if (phaseId === "part_b") {
        return {
          questions: (exam.questions || []).filter(function (q) { return q.part === "B"; }),
          tracks: bExts.map(function (b) { return { id: b.trackId || b.id, title: b.title, context: b.context || "", url: b.audioUrl || null }; })
        };
      }
      if (phaseId === "part_c") {
        return {
          questions: (exam.questions || []).filter(function (q) { return q.part === "C"; }),
          tracks: cExts.map(function (c) { return { id: c.trackId || c.id, title: c.title, context: c.context || "", url: c.audioUrl || null }; })
        };
      }
      return {
        questions: (exam.questions || []).filter(function (q) { return q.part === "B" || q.part === "C"; }),
        tracks: bExts.concat(cExts).map(function (x) { return { id: x.trackId || x.id, title: x.title, context: x.context || "", url: x.audioUrl || null }; })
      };
    };

    var renderPhase = function () {
      var phase = spec.phases[phaseIdx];
      _exam.phaseId = phase.id;
      _exam.clockPaused = false;
      playingTrackId = null;
      phaseStartPerf = performance.now();
      var isLast = phaseIdx === spec.phases.length - 1;
      var info = getPhaseQuestionsAndTracks(phase.id);
      var questions = info.questions;
      var tracks = info.tracks;
      questions.forEach(function (q) { if (!qOpenedAt[q.id]) qOpenedAt[q.id] = performance.now(); });
      var phaseDuration = initialRemaining !== null ? initialRemaining : phase.durationSeconds;
      initialRemaining = null;
      var currentRemainingSec = phaseDuration;
      var accent = getActiveAccent(ctx);

      /* Preload current & next tracks via OetAudioEngine (zero HEAD probes!) */
      var eng = getAudioEngine();
      if (eng) {
        try {
          eng.configure({ learnerId: (getState(ctx).learnerId || undefined) });
          if (session.mode === "full" && typeof eng.lockTrack === "function") {
            tracks.forEach(function (tr) {
              if (playedTracks.has(tr.id)) eng.lockTrack(session.id + ":" + tr.id, "resumed");
            });
          }
          eng.loadManifest().then(function () {
            tracks.forEach(function (tr, i) {
              if (i === 0) eng.preload({ clipId: tr.id, url: tr.url || undefined, accent: accent }).catch(function () {});
              else eng.prefetchNext(tr.id, { accent: accent });
            });
          }).catch(function () {});
        } catch (_e) {}
      }

      var els = getExamOverlayEls(ctx);
      var doneInit = questions.filter(function (q) { return String(answers[q.id] || "").trim().length > 0; }).length;
      if (els.fill) {
        var totalQs = (exam.questions || []).length || 1;
        var allDone = (exam.questions || []).filter(function (q) { return String(answers[q.id] || "").trim().length > 0; }).length;
        els.fill.style.width = Math.round((allDone / totalQs) * 100) + "%";
      }

      if (els.topbar) {
        els.topbar.innerHTML =
          '<div style="min-width:0;">' +
            '<div style="font-weight:800;font-size:14.5px;font-family:var(--font-display);">' + esc(spec.label) + '</div>' +
            '<div class="small muted">' + esc(phase.label) + " · " + (session.mode === "full" ? "Single-play audio · One-way lock" : "Quick sprint · Replay & speed allowed") + '</div>' +
          '</div>' +
          '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
            '<span class="exam-clock" id="ls-clock">' + formatClock(phaseDuration) + '</span>' +
            '<span class="chip chip-neutral" id="ls-answered-count">' + doneInit + "/" + questions.length + ' answered</span>' +
          '</div>';
      }

      if (els.footer) {
        els.footer.innerHTML =
          '<div class="row"><button type="button" class="btn btn-ghost btn-sm" id="ls-pause-btn">Save &amp; Pause</button></div>' +
          '<div class="row">' +
            (isLast
              ? '<button type="button" class="btn btn-primary" id="ls-submit-btn">Submit Listening Exam</button>'
              : '<button type="button" class="btn btn-amber" id="ls-next-phase">Lock Section &rarr; Next</button>') +
          '</div>';
      }

      var tracksHtml = tracks.map(function (tr) {
        var locked = session.mode === "full" && (playedTracks.has(tr.id) || (eng && eng.isLocked(session.id + ":" + tr.id)));
        return '<div class="audio-player" data-track-card="' + esc(tr.id) + '">' +
          '<button type="button" class="audio-play-orb" data-play-track="' + esc(tr.id) + '" aria-label="Play ' + esc(tr.title) + '"' + (locked ? " disabled" : "") + '>' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>' +
          '</button>' +
          '<div class="audio-center">' +
            '<div class="audio-top-meta">' +
              '<span class="audio-title-line">' + esc(tr.title) + '</span>' +
              '<span class="row" style="gap:6px;flex-shrink:0;">' +
                '<span class="eq-bars" id="track-eq-' + esc(tr.id) + '"><span></span><span></span><span></span></span>' +
                '<span class="tabular small" id="track-time-' + esc(tr.id) + '">00:00</span>' +
              '</span>' +
            '</div>' +
            (tr.context ? '<div class="muted small">' + esc(tr.context) + '</div>' : '') +
            '<div class="audio-track-bar"><div class="audio-track-fill" id="track-fill-' + esc(tr.id) + '" style="width:' + (locked ? 100 : 0) + '%;"></div></div>' +
            '<div class="row-between">' +
              '<span class="muted small" id="track-status-' + esc(tr.id) + '">' + (locked ? "Played · Single-play locked" : "Ready to play") + '</span>' +
              (session.mode !== "full"
                ? '<div class="row" style="gap:4px;">' +
                    '<button type="button" class="btn btn-ghost btn-sm" style="min-height:26px;padding:0 7px;font-size:11.5px;" data-track-rate="0.85" data-rate-for="' + esc(tr.id) + '">0.85x</button>' +
                    '<button type="button" class="btn btn-ghost btn-sm" style="min-height:26px;padding:0 7px;font-size:11.5px;" data-track-rate="1" data-rate-for="' + esc(tr.id) + '">1x</button>' +
                    '<button type="button" class="btn btn-ghost btn-sm" style="min-height:26px;padding:0 7px;font-size:11.5px;" data-track-rate="1.15" data-rate-for="' + esc(tr.id) + '">1.15x</button>' +
                  '</div>'
                : '') +
            '</div>' +
          '</div>' +
        '</div>';
      }).join("");

      var qsHtml = questions.map(function (q, idx) {
        return '<div class="q-block">' +
          '<div class="q-prompt"><span class="q-num-badge">Q' + (idx + 1) + "</span>" + esc(q.prompt) + '</div>' +
          (q.inputKind === "choice" && q.options
            ? '<div class="choice-list">' +
                q.options.map(function (o) {
                  return '<button type="button" class="choice-btn' + (answers[q.id] === o.key ? " selected" : "") + '" data-qid="' + esc(q.id) + '" data-val="' + esc(o.key) + '">' +
                    "<strong>" + esc(o.key) + "</strong><span>" + esc(o.text) + "</span>" +
                  "</button>";
                }).join("") +
              '</div>'
            : '<input type="text" class="input-area" data-qinput="' + esc(q.id) + '" value="' + esc(answers[q.id] || "") + '" placeholder="Type exact word(s) or number you hear…" autocomplete="off" spellcheck="false" />') +
        '</div>';
      }).join("");

      els.stage.innerHTML =
        '<div class="stack-sm" style="max-width:920px;margin:0 auto;">' +
          '<div id="ls-recovery-host"></div>' +
          '<div id="ls-autoplay-host"></div>' +
          '<div class="card">' +
            '<div class="row-between" style="margin-bottom:10px;">' +
              '<div><h3 class="section-title" style="margin:0;">Clinical Audio Tracks</h3><div class="muted small">' + (session.mode === "full" ? "Full Mock enforces official single-play audio (no pause or rewind). Transcripts unlock only after submission." : "Press Play on each extract and answer below. Transcripts unlock after submission.") + '</div></div>' +
              '<span class="chip ' + (session.mode === "full" ? "chip-violet" : "chip-teal") + '">' + (session.mode === "full" ? "Single-Play Lock" : "Sprint Audio") + '</span>' +
            '</div>' +
            '<div class="stack-xs">' + tracksHtml + '</div>' +
          '</div>' +
          '<div class="card">' +
            '<h3 class="section-title" style="margin:0 0 8px;">' + esc(phase.label) + '</h3>' +
            '<div>' + qsHtml + '</div>' +
          '</div>' +
        '</div>';

      var updateCount = function () {
        var done = questions.filter(function (q) { return String(answers[q.id] || "").trim().length > 0; }).length;
        var cEl = document.getElementById("ls-answered-count");
        if (cEl) {
          cEl.textContent = done + "/" + questions.length + " answered";
          cEl.className = "chip " + (done === questions.length ? "chip-emerald" : "chip-neutral");
        }
        if (els.fill) {
          var totalAll = (exam.questions || []).length || 1;
          var allAns = (exam.questions || []).filter(function (q) { return String(answers[q.id] || "").trim().length > 0; }).length;
          els.fill.style.width = Math.round((allAns / totalAll) * 100) + "%";
        }
      };
      updateCount();

      if (!checkedBackup) {
        checkedBackup = true;
        var local = readLocalBackup(session.id);
        if (local && hasLocalAnswerChanges(local.answers, answers)) {
          if (phaseDuration <= 0) {
            Object.assign(answers, local.answers);
            updateCount();
            showToast(ctx, "Recovered offline Listening answers before submission.", "info");
          } else {
            renderRecoveryBanner(
              document.getElementById("ls-recovery-host"),
              "Found " + countNonEmpty(local.answers) + " saved Listening answers locally.",
              function () {
                Object.assign(answers, local.answers);
                initialRemaining = currentRemainingSec;
                renderPhase();
                showToast(ctx, "Restored offline Listening answers.", "info");
              },
              function () { clearLocalBackup(session.id); }
            );
          }
        }
      }

      var playTrack = function (tid, btn) {
        var tr = tracks.find(function (t) { return t.id === tid; });
        if (!tr || !eng) return;
        if (session.mode === "full" && playingTrackId && playingTrackId !== tid) {
          showToast(ctx, "Wait for the current single-play track to finish before starting the next extract.", "error");
          return;
        }

        var stEl = document.getElementById("track-status-" + tid);
        var eqEl = document.getElementById("track-eq-" + tid);
        var timeEl = document.getElementById("track-time-" + tid);
        var fillEl = document.getElementById("track-fill-" + tid);
        var autoHost = document.getElementById("ls-autoplay-host");

        if (session.mode !== "full" && playingTrackId === tid) {
          var stNow = eng.getState();
          if (stNow.status === "playing") {
            eng.pause();
            if (stEl) stEl.textContent = "Paused";
            if (eqEl) eqEl.classList.remove("playing");
            return;
          }
          if (stNow.status === "paused") {
            eng.resume();
            if (stEl) stEl.textContent = "Playing";
            if (eqEl) eqEl.classList.add("playing");
            return;
          }
        }

        _exam.clockPaused = true;
        if (stEl) stEl.textContent = "Loading audio…";

        eng.playPassage({
          clipId: tr.id,
          url: tr.url || undefined,
          accent: accent,
          singlePlay: session.mode === "full",
          lockKey: session.id + ":" + tr.id,
          lockOnStart: session.mode === "full",
          ttsEnabled: true,
          allowBrowserTtsFallback: false,
          onLoading: function () {
            if (stEl) stEl.textContent = "Loading clinical audio…";
          },
          onStart: function () {
            _exam.clockPaused = false;
            playingTrackId = tid;
            if (autoHost) autoHost.innerHTML = "";
            playedTracks.add(tid);
            persistLocal();
            if (session.mode === "full") {
              if (btn) btn.disabled = true;
              api(ctx, "/api/v1/exams/" + session.id + "/audio-played", {
                method: "POST",
                body: { trackId: tid }
              }).catch(function (err) {
                if (err && err.status === 409) {
                  eng.stop();
                  if (stEl) stEl.textContent = "Played · Single-play locked";
                }
              });
            }
            if (eqEl) eqEl.classList.add("playing");
            if (stEl) stEl.textContent = session.mode === "full" ? "Playing · Single-play active" : "Playing (tap to pause)";
          },
          onProgress: function (frac, cur, dur) {
            if (fillEl) fillEl.style.width = Math.round((frac || 0) * 100) + "%";
            if (timeEl) {
              timeEl.textContent = dur > 0 ? (formatAudioTime(cur) + " / " + formatAudioTime(dur)) : formatAudioTime(cur);
            }
          },
          onEnd: function () {
            _exam.clockPaused = false;
            playingTrackId = null;
            if (eqEl) eqEl.classList.remove("playing");
            if (fillEl) fillEl.style.width = "100%";
            if (stEl) stEl.textContent = session.mode === "full" ? "Played · Single-play locked" : "Track complete (tap to replay)";
          },
          onBlocked: function () {
            _exam.clockPaused = true;
            if (eqEl) eqEl.classList.remove("playing");
            if (stEl) stEl.textContent = "Tap button to unlock audio";
            if (autoHost) {
              autoHost.innerHTML =
                '<div class="alert alert-amber row-between">' +
                  '<span>Browser paused audio autoplay. Timer is paused safely.</span>' +
                  '<button type="button" class="btn btn-amber btn-sm" id="ls-unlock-play">Tap to Play Extract</button>' +
                '</div>';
              var uBtn = document.getElementById("ls-unlock-play");
              if (uBtn) uBtn.onclick = function () { playTrack(tid, btn); };
            }
          },
          onLocked: function () {
            _exam.clockPaused = false;
            if (btn) btn.disabled = true;
            if (stEl) stEl.textContent = "Played · Single-play locked";
          },
          onError: function () {
            _exam.clockPaused = false;
            playingTrackId = null;
            if (eqEl) eqEl.classList.remove("playing");
            if (stEl) stEl.textContent = "Audio unavailable — retry";
            showToast(ctx, "Could not load track audio right now.", "error");
          }
        });
      };

      els.stage.querySelectorAll("[data-play-track]").forEach(function (btn) {
        btn.onclick = function () {
          playTrack(btn.getAttribute("data-play-track"), btn);
        };
      });

      els.stage.querySelectorAll("[data-track-rate]").forEach(function (btn) {
        btn.onclick = function () {
          var rate = Number(btn.getAttribute("data-track-rate")) || 1;
          if (eng) eng.setRate(rate);
          showToast(ctx, "Playback speed: " + rate + "x");
        };
      });

      els.stage.querySelectorAll("[data-qid]").forEach(function (btn) {
        btn.onclick = function () {
          var qid = btn.getAttribute("data-qid");
          answers[qid] = btn.getAttribute("data-val");
          itemLatencies[qid] = Math.round(performance.now() - (qOpenedAt[qid] || phaseStartPerf));
          btn.parentElement.querySelectorAll(".choice-btn").forEach(function (b) { b.classList.remove("selected"); });
          btn.classList.add("selected");
          updateCount();
          persistLocal();
        };
      });

      els.stage.querySelectorAll("[data-qinput]").forEach(function (inp) {
        inp.onfocus = function () {
          var qid = inp.getAttribute("data-qinput");
          if (!qOpenedAt[qid]) qOpenedAt[qid] = performance.now();
        };
        inp.oninput = function () {
          var qid = inp.getAttribute("data-qinput");
          answers[qid] = inp.value;
          itemLatencies[qid] = Math.round(performance.now() - (qOpenedAt[qid] || phaseStartPerf));
          updateCount();
          persistLocal();
        };
      });

      var nextPhase = function () {
        dismissConfirmModalIfOpen();
        clearExamTimers();
        stopExamAudioAndMic();
        persistLocal();
        var nextP = spec.phases[phaseIdx + 1];
        api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", {
          method: "POST",
          body: { nextPhase: nextP.id, answers: answers, playedTracks: Array.from(playedTracks), itemLatencies: itemLatencies }
        }).then(function () {
          if (!isActiveExam(session.id)) return;
          phaseIdx += 1;
          renderPhase();
        }).catch(function (err) {
          if (!isActiveExam(session.id)) return;
          if (err && err.status === 409) {
            phaseIdx += 1;
            renderPhase();
            return;
          }
          renderRunnerError("Could Not Advance Listening", (err && err.message) || "Network error.", ctx, nextPhase);
        });
      };

      var saveAndPause = function () {
        var btn = document.getElementById("ls-pause-btn");
        if (btn) {
          if (btn.disabled) return;
          btn.disabled = true;
          btn.textContent = "Saving…";
        }
        clearExamTimers();
        stopExamAudioAndMic();
        persistLocal();
        api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", {
          method: "POST",
          body: { nextPhase: phase.id, answers: answers, playedTracks: Array.from(playedTracks), remainingSeconds: currentRemainingSec }
        }).then(function () {
          clearLocalBackup(session.id);
        }).catch(function () {}).then(function () {
          if (ctx && typeof ctx.refreshDashboard === "function") {
            return Promise.resolve(ctx.refreshDashboard()).catch(function () {});
          }
          return null;
        }).finally(function () {
          if (!isActiveExam(session.id)) return;
          if (_exam) _exam.exited = true;
          closeExamOverlay();
          showToast(ctx, "Listening exam saved — resume anytime.");
          navigate(ctx, isPhase1(ctx) ? "#/exams?subtest=lr" : "#/exams");
        });
      };

      var submitListening = function () {
        dismissConfirmModalIfOpen();
        clearExamTimers();
        stopExamAudioAndMic();
        if (els.stage) els.stage.innerHTML = '<div class="card"><div class="row"><span class="spinner"></span><span class="muted">Scoring ' + exam.questions.length + ' Listening answers &amp; unlocking transcripts…</span></div></div>';
        if (els.footer) els.footer.innerHTML = "";
        api(ctx, "/api/v1/exams/" + session.id + "/submit", {
          method: "POST",
          body: { answers: answers, itemLatencies: itemLatencies, evidenceId: makeEvidenceId(ctx, "ls_sub") }
        }).then(function (res) {
          clearLocalBackup(session.id);
          return api(ctx, "/api/v1/exams/" + session.id + "/report").catch(function () { return res; });
        }).then(function (fullRep) {
          if (!isActiveExam(session.id)) return;
          completeExamSubmission(fullRep, spec.label, "listening", session.mode, ctx);
        }).catch(function (err) {
          if (!isActiveExam(session.id)) return;
          renderRunnerError("Listening Submission Failed", (err && err.message) || "Please retry.", ctx, submitListening);
        });
      };

      var nextBtn = document.getElementById("ls-next-phase");
      if (nextBtn) {
        nextBtn.onclick = function () {
          var unanswered = questions.filter(function (q) { return !String(answers[q.id] || "").trim(); }).length;
          showConfirm(ctx, {
            title: "Lock " + phase.label + "?",
            body: unanswered > 0
              ? unanswered + " of " + questions.length + " questions are still unanswered. You cannot return once locked."
              : "All " + questions.length + " questions answered. Lock this section and continue?",
            confirmText: "Lock Section & Continue",
            cancelText: "Keep Working",
            tone: "amber"
          }).then(function (ok) { if (ok !== false) nextPhase(); });
        };
      }

      var subBtn = document.getElementById("ls-submit-btn");
      if (subBtn) {
        subBtn.onclick = function () {
          var unanswered = questions.filter(function (q) { return !String(answers[q.id] || "").trim(); }).length;
          showConfirm(ctx, {
            title: "Submit Listening Exam?",
            body: unanswered > 0
              ? unanswered + " of " + questions.length + " questions are unanswered. Submit for 0–500 scoring and unlock full transcripts?"
              : "Submit all " + exam.questions.length + " Listening answers and unlock full post-exam transcripts?",
            confirmText: "Submit Listening",
            cancelText: "Review Answers",
            tone: "primary"
          }).then(function (ok) { if (ok !== false) submitListening(); });
        };
      }

      var pauseBtn = document.getElementById("ls-pause-btn");
      if (pauseBtn) pauseBtn.onclick = saveAndPause;

      startPhaseCountdown(
        phaseDuration,
        function (sec) {
          currentRemainingSec = sec;
          var ck = document.getElementById("ls-clock");
          if (ck) {
            ck.textContent = formatClock(sec);
            ck.classList.toggle("urgent", sec <= 60);
          }
        },
        function () {
          if (isLast) submitListening();
          else nextPhase();
        }
      );

      startSilentAutoSave(function () {
        return api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", {
          method: "POST",
          body: { nextPhase: phase.id, answers: answers, playedTracks: Array.from(playedTracks) }
        });
      });
    };

    renderPhase();
  }

  /* ---- RUNNER 3: WRITING (3-State: reading_lock -> writing_active -> optional ocr_upload) ---- */
  function startWritingRunner(data, ctx) {
    var session = data.session;
    var spec = data.spec;
    var caseNotes = data.caseNotes;
    var inputMode = (data.inputMode || (session.state && session.state.inputMode) || "typed") === "handwritten_ocr"
      ? "handwritten_ocr"
      : "typed";
    var currentPhase = session.currentPhase === "ocr_upload"
      ? "ocr_upload"
      : session.currentPhase === "writing_active"
        ? "writing_active"
        : "reading_lock";
    var draft = data.savedDraft || "";
    var initialRemaining = typeof data.remainingPhaseSeconds === "number" ? data.remainingPhaseSeconds : null;
    var suppressZeroAutoSubmit = false;
    var checkedBackup = false;
    var hlSet = new Set();
    var writingStartPerf = performance.now();
    var ocrPhotos = [];
    var ocrState = { busy: false, extracted: false, wordCount: 0, illegibleCount: 0, warning: null, error: null };

    var myMountId = ++_examMountSeq;
    var isActiveExam = function (sid) { return isActiveExamMount(sid, myMountId); };
    _exam = {
      sessionId: session.id,
      mountId: myMountId,
      subtest: "writing",
      mode: session.mode,
      phaseId: currentPhase,
      submitted: false,
      exited: false,
      clockPaused: false
    };

    var persistLocal = function () {
      if (currentPhase !== "reading_lock") saveLocalBackup(session.id, { subtest: "writing", draft: draft });
    };

    var renderWriting = function () {
      var isLockedPhase = currentPhase === "reading_lock";
      var isOcrUpload = currentPhase === "ocr_upload";
      var isPaperMode = inputMode === "handwritten_ocr";
      var phase = (spec.phases || []).find(function (p) { return p.id === currentPhase; }) || (isLockedPhase ? spec.phases[0] : spec.phases[1]);
      _exam.phaseId = phase.id;
      if (!isLockedPhase) writingStartPerf = performance.now();
      var phaseDuration = initialRemaining !== null ? initialRemaining : phase.durationSeconds;
      initialRemaining = null;
      var currentRemainingSec = phaseDuration;
      var initWords = countLetterBodyWordsClient(draft);
      var els = getExamOverlayEls(ctx);

      if (els.fill) els.fill.style.width = isLockedPhase ? "18%" : isOcrUpload ? "88%" : "68%";

      if (els.topbar) {
        els.topbar.innerHTML =
          '<div style="min-width:0;">' +
            '<div style="font-weight:800;font-size:14.5px;font-family:var(--font-display);">' + esc(spec.label + (isPaperMode ? " (Paper OCR)" : "") + " — " + caseNotes.title) + '</div>' +
            '<div class="small muted">' + esc(phase.label) + " · Spellcheck OFF · Target 180–200 body words" + (data.parentAttemptId && typeof data.previousScore === "number" ? " · Revising " + data.previousScore + "/500 draft" : "") + '</div>' +
          '</div>' +
          '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
            (isPaperMode ? '<span class="chip chip-amber">Paper OET</span>' : '') +
            '<span class="exam-clock" id="wr-clock">' + formatClock(phaseDuration) + '</span>' +
            '<span class="chip chip-neutral" id="wr-word-pill">' + initWords + ' body words</span>' +
          '</div>';
      }

      if (els.footer) {
        els.footer.innerHTML =
          '<div class="row"><button type="button" class="btn btn-ghost btn-sm" id="wr-pause-btn">Save &amp; Pause</button></div>' +
          '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
            (isLockedPhase
              ? '<button type="button" class="btn btn-amber" id="wr-unlock-now">Start Writing &rarr;</button>'
              : (isPaperMode && !isOcrUpload
                  ? '<button type="button" class="btn btn-amber" id="wr-enter-ocr-btn">Finished Paper Letter &rarr; Upload Photo</button>'
                  : '') +
                '<button type="button" class="btn btn-primary" id="wr-submit-btn">Submit Referral Letter</button>') +
          '</div>';
      }

      var markerLeft = Math.max(0, Math.min(100, Math.round((initWords / 300) * 100)));

      els.stage.innerHTML =
        '<div class="mobile-pane-tabs">' +
          '<div class="segmented" role="tablist" aria-label="Writing panes">' +
            '<button type="button" class="seg-btn' + (isLockedPhase ? " active" : "") + '" id="wr-tab-a" role="tab" aria-selected="' + isLockedPhase + '">Case Notes</button>' +
            '<button type="button" class="seg-btn' + (!isLockedPhase ? " active" : "") + '" id="wr-tab-b" role="tab" aria-selected="' + (!isLockedPhase) + '">Letter (' + initWords + 'w)</button>' +
          '</div>' +
        '</div>' +
        (isLockedPhase
          ? '<div class="lock-banner"><strong>Official OET Reading Time Active:</strong> Study the case notes and decide which clinical facts to prioritize vs. cut. Your ' + (isPaperMode ? "paper writing timer" : "editor") + ' unlocks automatically at 00:00 (or tap <strong>Start Writing &rarr;</strong> when ready).</div>'
          : isOcrUpload
            ? '<div class="lock-banner" style="border-color:#0284c7;background:#f0f9ff;color:#0c4a6e;"><strong>10-Minute Paper Photo Upload Window:</strong> Photograph your handwritten letter below (1–2 pages), run verbatim OCR, fix only OCR misreads, and tap <strong>Submit Referral Letter</strong>.</div>'
            : isPaperMode
              ? '<div class="alert alert-blue small" style="margin-bottom:10px;"><strong>Timed Paper OET Mode:</strong> Write on real lined paper while the clock runs. When you finish (or at 00:00), a 10-minute Photo Upload &amp; OCR review window opens automatically.</div>'
              : '') +
        '<div class="exam-split ' + (isLockedPhase ? "pane-a-active" : "pane-b-active") + '" id="wr-split">' +
          '<div class="card exam-pane-scroll exam-pane-a no-copy" id="wr-notes-pane">' +
            '<div class="exam-pane-sticky-head row-between">' +
              '<h3 class="section-title" style="margin:0;">Clinical Case Notes</h3>' +
              '<span class="chip ' + (isLockedPhase ? "chip-amber" : "chip-emerald") + '">' + (isLockedPhase ? "Reading Only" : "Tap bullet to highlight") + '</span>' +
            '</div>' +
            '<div class="small" style="margin-bottom:10px;"><strong>Patient:</strong> ' + esc(caseNotes.patientName) + ' (' + esc(caseNotes.patientAgeSex) + ') · <strong>To:</strong> ' + esc(caseNotes.recipientRole) + '</div>' +
            '<div class="alert alert-blue small">' + esc(caseNotes.taskPrompt) + '</div>' +
            '<div>' +
              (caseNotes.sections || []).map(function (s, si) {
                return '<div class="list-row-col"><strong class="small">' + esc(s.heading) + '</strong>' +
                  '<ul style="margin:2px 0 0 18px;padding:0;font-size:13.5px;">' +
                    (s.bullets || []).map(function (b, bi) {
                      var key = "cn_" + si + "_" + bi;
                      var cls = isLockedPhase ? "" : ("highlightable" + (hlSet.has(key) ? " hl-mark" : ""));
                      return '<li style="margin-bottom:4px;"><span class="' + cls + '" data-hl-key="' + esc(key) + '">' + esc(b) + "</span></li>";
                    }).join("") +
                  "</ul></div>";
              }).join("") +
            '</div>' +
          '</div>' +
          '<div class="card exam-pane-scroll exam-pane-b" style="display:flex;flex-direction:column;">' +
            '<div class="row-between" style="margin-bottom:8px;">' +
              '<h3 class="section-title" style="margin:0;">' + (isPaperMode ? "Your Paper Letter &amp; OCR Review" : "Your Referral Letter") + '</h3>' +
              '<span class="small muted tabular">Body target: 180–200w</span>' +
            '</div>' +
            (isPaperMode && !isLockedPhase ? '<div id="wr-ocr-host"></div>' : '') +
            (isPaperMode && ocrState.extracted ? '<div class="ocr-review-banner" id="ocr-review-banner"><strong>OCR Review:</strong> ' + esc(OCR_REVIEW_BANNER_TEXT) + '</div>' : '') +
            (isPaperMode ? '<div id="ocr-illegible-host">' + buildHighlightedIllegibleHtml(draft) + '</div>' : '') +
            '<div class="safe-zone-track" title="180–200 body word OET safe zone"><div class="safe-zone-band"></div><div class="safe-zone-marker" id="wr-word-marker" style="left:' + markerLeft + '%;"></div></div>' +
            '<div class="row-between small muted" style="margin-bottom:8px;font-size:11.5px;"><span>0w</span><span>180–200w Safe Zone</span><span>300w+</span></div>' +
            '<div id="wr-recovery-host"></div>' +
            '<div id="wr-inline-alert"></div>' +
            '<textarea id="wr-editor" class="input-area" rows="16" style="flex:1 1 auto;min-height:260px;font-family:var(--font-sans);line-height:1.6;" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off"' + (isLockedPhase ? " disabled" : "") + ' placeholder="' + (isLockedPhase ? "Editor locked during OET Reading Time…" : isPaperMode ? "Upload your handwritten letter photo above (during Writing or 10m Upload Window) to transcribe verbatim here…" : "Write your formal clinical referral letter here (spellcheck disabled like real OET on Computer)…") + '">' + esc(draft) + '</textarea>' +
            '<div class="muted small" style="margin-top:8px;">Spellcheck OFF · Ctrl/Cmd+S saves draft · Auto-backed up every 30s.</div>' +
          '</div>' +
        '</div>';

      wireMobilePaneSwitcher(
        document.getElementById("wr-split"),
        document.getElementById("wr-tab-a"),
        document.getElementById("wr-tab-b"),
        isLockedPhase ? "a" : "b"
      );

      var notesPane = document.getElementById("wr-notes-pane");
      blockCopyPaste(notesPane);
      if (!isLockedPhase) wireHighlighters(notesPane, hlSet);

      var editor = document.getElementById("wr-editor");
      var illHost = document.getElementById("ocr-illegible-host");
      var updateWords = function () {
        draft = editor ? editor.value : draft;
        var bw = countLetterBodyWordsClient(draft);
        var pill = document.getElementById("wr-word-pill");
        if (pill) {
          pill.textContent = bw + " body words";
          pill.className = "chip " + (bw >= 175 && bw <= 215 ? "chip-emerald" : bw > 235 ? "chip-rose" : "chip-neutral");
        }
        var marker = document.getElementById("wr-word-marker");
        if (marker) {
          marker.style.left = Math.max(0, Math.min(100, Math.round((bw / 300) * 100))) + "%";
        }
        var tabB = document.getElementById("wr-tab-b");
        if (tabB) tabB.textContent = "Letter (" + bw + "w)";
        if (isPaperMode && illHost) {
          illHost.innerHTML = buildHighlightedIllegibleHtml(draft);
          wireIllegibleJumpers(illHost, editor);
        }
      };

      if (editor) {
        editor.oninput = function () {
          updateWords();
          persistLocal();
        };
        editor.onkeydown = function (e) {
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            persistLocal();
            var cpBody = isLockedPhase
              ? { nextPhase: currentPhase, remainingSeconds: currentRemainingSec }
              : { nextPhase: currentPhase, draft: draft, remainingSeconds: currentRemainingSec };
            api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", { method: "POST", body: cpBody })
              .then(function () { showToast(ctx, "Draft saved."); })
              .catch(function () { showToast(ctx, "Saved locally on this device.", "info"); });
          }
        };
        if (isPaperMode && illHost) wireIllegibleJumpers(illHost, editor);
      }
      updateWords();

      if (isPaperMode && !isLockedPhase) {
        renderOcrPhotoPanel(document.getElementById("wr-ocr-host"), ocrPhotos, ocrState, {
          disabled: false,
          onFiles: function (files) {
            var slots = Math.max(0, 2 - ocrPhotos.length);
            var batch = files.slice(0, slots);
            Promise.all(batch.map(downscaleImageFileToJpeg))
              .then(function (encoded) {
                if (!isActiveExam(session.id)) return;
                ocrPhotos = ocrPhotos.concat(encoded).slice(0, 2);
                ocrState.error = null;
                initialRemaining = currentRemainingSec;
                renderWriting();
              })
              .catch(function (err) {
                if (!isActiveExam(session.id)) return;
                ocrState.error = (err && err.message) || "Could not process photo.";
                initialRemaining = currentRemainingSec;
                renderWriting();
              });
          },
          onRemove: function (idx) {
            ocrPhotos.splice(idx, 1);
            initialRemaining = currentRemainingSec;
            renderWriting();
          },
          onRunOcr: function () {
            if (!ocrPhotos.length || ocrState.busy) return;
            ocrState.busy = true;
            ocrState.error = null;
            initialRemaining = currentRemainingSec;
            renderWriting();
            api(ctx, "/api/v1/writing/ocr", {
              method: "POST",
              body: {
                caseId: caseNotes.id,
                examSessionId: session.id,
                images: ocrPhotos.map(function (p) { return { mimeType: p.mimeType, dataBase64: p.dataBase64 }; })
              }
            }).then(function (res) {
              if (!isActiveExam(session.id)) return;
              ocrState.busy = false;
              ocrState.extracted = true;
              ocrState.wordCount = Number(res.wordCount || 0);
              ocrState.illegibleCount = Number(res.illegibleCount || 0);
              ocrState.warning = res.warning || null;
              draft = String(res.transcript || "");
              persistLocal();
              // Immediately sync OCR transcript to server session draft (non-blocking) so cold reload never loses it
              api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", {
                method: "POST",
                body: { nextPhase: currentPhase, draft: draft }
              }).catch(function () {});
              initialRemaining = currentRemainingSec;
              renderWriting();
            }).catch(function (err) {
              if (!isActiveExam(session.id)) return;
              ocrState.busy = false;
              initialRemaining = currentRemainingSec;
              if (err && (err.handledPaywall || err.handledAuthPrompt || err.handledDeviceLimit)) {
                renderWriting();
                return;
              }
              ocrState.error = (err && err.message) || "Could not read handwriting. Please retry.";
              renderWriting();
            });
          }
        });
      }

      if (!isLockedPhase && !checkedBackup) {
        checkedBackup = true;
        var local = readLocalBackup(session.id);
        var localText = String((local && local.draft) || "");
        if (localText.trim().length > 0 && localText.trim() !== draft.trim()) {
          if (phaseDuration <= 0) {
            // Auto-hydrate newer offline draft BEFORE expired-timer auto-submit fires
            draft = localText;
            if (editor) editor.value = localText;
            updateWords();
            showToast(ctx, "Recovered offline Writing draft before submission.");
          } else {
            renderRecoveryBanner(
              document.getElementById("wr-recovery-host"),
              "Found a newer local draft (" + countLetterBodyWordsClient(localText) + " body words) on this device.",
              function () {
                draft = localText;
                if (editor) editor.value = localText;
                updateWords();
                showToast(ctx, "Restored offline Writing draft.");
              },
              function () { clearLocalBackup(session.id); }
            );
          }
        }
      }

      var unlockWriting = function () {
        dismissConfirmModalIfOpen();
        clearExamTimers();
        api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", {
          method: "POST",
          body: { nextPhase: "writing_active" }
        }).then(function () {
          if (!isActiveExam(session.id)) return;
          suppressZeroAutoSubmit = false;
          currentPhase = "writing_active";
          renderWriting();
        }).catch(function (err) {
          if (!isActiveExam(session.id)) return;
          if (err && err.status === 409) {
            suppressZeroAutoSubmit = false;
            currentPhase = "writing_active";
            renderWriting();
            return;
          }
          renderRunnerError("Could Not Unlock Writing", (err && err.message) || "Network error.", ctx, unlockWriting);
        });
      };

      var enterOcrUploadPhase = function () {
        dismissConfirmModalIfOpen();
        clearExamTimers();
        api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", {
          method: "POST",
          body: { nextPhase: "ocr_upload", draft: draft }
        }).then(function () {
          if (!isActiveExam(session.id)) return;
          suppressZeroAutoSubmit = false;
          currentPhase = "ocr_upload";
          renderWriting();
        }).catch(function (err) {
          if (!isActiveExam(session.id)) return;
          if (err && err.status === 409) {
            suppressZeroAutoSubmit = false;
            currentPhase = "ocr_upload";
            renderWriting();
            return;
          }
          renderRunnerError("Could Not Open Paper Photo Upload Window", (err && err.message) || "Network error.", ctx, enterOcrUploadPhase);
        });
      };

      var saveAndPause = function () {
        var btn = document.getElementById("wr-pause-btn");
        if (btn) {
          if (btn.disabled) return;
          btn.disabled = true;
          btn.textContent = "Saving…";
        }
        clearExamTimers();
        persistLocal();
        var cpBody = isLockedPhase
          ? { nextPhase: currentPhase, remainingSeconds: currentRemainingSec }
          : { nextPhase: currentPhase, draft: draft, remainingSeconds: currentRemainingSec };
        api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", { method: "POST", body: cpBody })
          .then(function () { clearLocalBackup(session.id); })
          .catch(function () {})
          .then(function () {
            if (ctx && typeof ctx.refreshDashboard === "function") {
              return Promise.resolve(ctx.refreshDashboard()).catch(function () {});
            }
            return null;
          })
          .finally(function () {
            if (!isActiveExam(session.id)) return;
            if (_exam) _exam.exited = true;
            closeExamOverlay();
            showToast(ctx, "Writing draft saved — resume anytime.");
            navigate(ctx, isPhase1(ctx) ? "#/exams?subtest=writing" : "#/exams");
          });
      };

      var submitWriting = function (fromTimer) {
        dismissConfirmModalIfOpen();
        var text = String((editor && editor.value) || draft || "").trim();
        if (!text) {
          if (fromTimer && isPaperMode && isOcrUpload) {
            clearExamTimers();
            if (els.stage) {
              els.stage.innerHTML =
                '<div class="card stack-sm">' +
                  '<div class="alert alert-amber"><strong>Upload Window Ended — Switch to Instant Paper Grade:</strong> Your 10-minute photo upload window ended before OCR text was extracted. Nothing was lost and no 0-mark attempt was submitted.</div>' +
                  '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
                    '<button type="button" class="btn btn-primary" id="wr-switch-instant-paper">Switch to Instant Paper Grade &rarr;</button>' +
                    '<button type="button" class="btn btn-outline" id="wr-back-to-exams">Back to Writing</button>' +
                  '</div>' +
                '</div>';
            }
            if (els.footer) els.footer.innerHTML = "";
            var swBtn = document.getElementById("wr-switch-instant-paper");
            if (swBtn) swBtn.onclick = function () {
              if (_exam) _exam.exited = true;
              navigate(ctx, "#/exam/instant-paper?caseId=" + encodeURIComponent(caseNotes.id));
            };
            var bkBtn = document.getElementById("wr-back-to-exams");
            if (bkBtn) bkBtn.onclick = function () {
              if (_exam) _exam.exited = true;
              closeExamOverlay();
              navigate(ctx, isPhase1(ctx) ? "#/exams?subtest=writing" : "#/exams");
            };
            return;
          }
          if (fromTimer) {
            renderRunnerError("Time Expired — Empty Draft", "The writing timer reached 00:00 with no letter written. Return to Exam Center to start fresh.", ctx);
          } else {
            var ab = document.getElementById("wr-inline-alert");
            if (ab) ab.innerHTML = '<div class="alert alert-amber small">Write your referral letter (or upload your handwritten photo &amp; run OCR) before submitting for strict grading.</div>';
          }
          return;
        }
        clearExamTimers();
        if (els.stage) els.stage.innerHTML = '<div class="card"><div class="row"><span class="spinner"></span><span class="muted">Running strict 6-criteria OET Writing rubric + safety omission &amp; copy-paste audit…</span></div></div>';
        if (els.footer) els.footer.innerHTML = "";

        var latencyMs = Math.round(performance.now() - writingStartPerf);
        api(ctx, "/api/v1/exams/" + session.id + "/submit", {
          method: "POST",
          body: { letter: text, latencyMs: latencyMs, evidenceId: makeEvidenceId(ctx, "wr_sub") }
        }).then(function (res) {
          clearLocalBackup(session.id);
          return api(ctx, "/api/v1/exams/" + session.id + "/report").then(function (full) {
            return Object.assign({}, full, res);
          }).catch(function () { return res; });
        }).then(function (merged) {
          if (!isActiveExam(session.id)) return;
          completeExamSubmission(merged, spec.label, "writing", session.mode, ctx);
        }).catch(function (err) {
          if (!isActiveExam(session.id)) return;
          if (err && (err.handledPaywall || err.handledAuthPrompt || err.handledDeviceLimit)) {
            if (currentRemainingSec <= 0) suppressZeroAutoSubmit = true;
            draft = text;
            initialRemaining = currentRemainingSec;
            renderWriting();
            return;
          }
          draft = text;
          renderRunnerError(
            "Writing Grading Failed",
            (err && err.message) || "Please retry.",
            ctx,
            function () { submitWriting(false); },
            "Return to Editor",
            function () {
              if (currentRemainingSec <= 0) suppressZeroAutoSubmit = true;
              draft = text;
              initialRemaining = currentRemainingSec;
              renderWriting();
            }
          );
        });
      };

      var uBtn = document.getElementById("wr-unlock-now");
      if (uBtn) uBtn.onclick = unlockWriting;

      var enterOcrBtn = document.getElementById("wr-enter-ocr-btn");
      if (enterOcrBtn) enterOcrBtn.onclick = enterOcrUploadPhase;

      var sBtn = document.getElementById("wr-submit-btn");
      if (sBtn) {
        sBtn.onclick = function () {
          var text = String((editor && editor.value) || draft || "").trim();
          if (!text) {
            var ab = document.getElementById("wr-inline-alert");
            if (ab) ab.innerHTML = '<div class="alert alert-amber small">Write your referral letter before submitting.</div>';
            return;
          }
          var bw = countLetterBodyWordsClient(text);
          var outside = bw < 150 || bw > 220;
          showConfirm(ctx, {
            title: outside ? "Submit Letter Outside 180–200 Word Target?" : "Submit Referral Letter for Grading?",
            body: outside
              ? "Your letter currently has " + bw + " body words (official OET target is 180–200). Submit anyway?"
              : "Your letter has " + bw + " body words. Submit now for strict 6-criteria OET Writing grading?",
            confirmText: "Submit Letter",
            cancelText: "Keep Editing",
            tone: outside ? "amber" : "primary"
          }).then(function (ok) { if (ok !== false) submitWriting(false); });
        };
      }

      var pBtn = document.getElementById("wr-pause-btn");
      if (pBtn) pBtn.onclick = saveAndPause;

      if (phaseDuration <= 0 && suppressZeroAutoSubmit) {
        currentRemainingSec = 0;
        var expiredCk = document.getElementById("wr-clock");
        if (expiredCk) {
          expiredCk.textContent = "00:00";
          expiredCk.classList.add("urgent");
        }
        var expiredAlert = document.getElementById("wr-inline-alert");
        if (expiredAlert) {
          expiredAlert.innerHTML = '<div class="alert alert-amber small"><strong>Timer reached 00:00:</strong> Your letter is preserved below. Review or copy your draft, unlock access if prompted, or click <strong>Submit Letter</strong> when ready.</div>';
        }
      } else {
        startPhaseCountdown(
          phaseDuration,
          function (sec) {
            currentRemainingSec = sec;
            var ck = document.getElementById("wr-clock");
            if (ck) {
              ck.textContent = formatClock(sec);
              ck.classList.toggle("urgent", sec <= 60);
            }
          },
          function () {
            if (isLockedPhase) unlockWriting();
            else if (isPaperMode && !isOcrUpload) enterOcrUploadPhase();
            else submitWriting(true);
          }
        );
      }

      if (!isLockedPhase) {
        startSilentAutoSave(function () {
          return api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", {
            method: "POST",
            body: { nextPhase: currentPhase, draft: draft }
          });
        });
      }
    };

    renderWriting();
  }

  /* ---- RUNNER 4: SPEAKING (Full 2 Roleplays / Quick 1 Roleplay + OetAudioEngine VAD & Hands-Free) ---- */
  function startSpeakingRunner(data, ctx) {
    var session = data.session;
    var spec = data.spec;
    var cards = data.cards || [];
    var maxTurns = Number(data.maxTurns || (session.mode === "full" ? 6 : 3));
    var savedRps = Array.isArray(data.roleplays) ? data.roleplays : [];
    var rpIdx = Number(data.activeIndex || 0);
    var inPrep = String(session.currentPhase || "").endsWith("_prep");
    var scratchpads = cards.map(function (_, i) { return (savedRps[i] && savedRps[i].scratchpad) || ""; });
    var histories = cards.map(function (c, i) { return (savedRps[i] && savedRps[i].history) || [{ speaker: "patient", text: c.patientOpening }]; });
    var turns = cards.map(function (_, i) { return (savedRps[i] && savedRps[i].turn) || 0; });
    var lastPatientAudio = data.patientAudio || null;
    var handsFreeMode = false;
    var checkedBackup = false;
    var consultTimeExpired = false;
    var turnPromptedAt = performance.now();
    var pendingRpTransition = null;
    var pendingTurnRetry = null;
    var turnInFlight = false;
    var stoppingRec = false;
    var activeSendTurn = null;
    var recEpoch = 0;

    var getPhaseSpec = function () {
      var pid = inPrep ? ("rp" + (rpIdx + 1) + "_prep") : ("rp" + (rpIdx + 1) + "_live");
      return spec.phases.find(function (p) { return p.id === pid; }) || spec.phases[0];
    };
    var activePhaseId = getPhaseSpec().id;
    var phaseRemainingSec = typeof data.remainingPhaseSeconds === "number" ? data.remainingPhaseSeconds : getPhaseSpec().durationSeconds;

    var myMountId = ++_examMountSeq;
    var isActiveExam = function (sid) { return isActiveExamMount(sid, myMountId); };
    _exam = {
      sessionId: session.id,
      mountId: myMountId,
      subtest: "speaking",
      mode: session.mode,
      phaseId: activePhaseId,
      submitted: false,
      exited: false,
      clockPaused: false
    };

    var persistLocal = function () {
      saveLocalBackup(session.id, { subtest: "speaking", scratchpads: scratchpads });
    };

    var setHfState = function (text, isListening) {
      var stEl = document.getElementById("sp-hf-state");
      if (stEl) stEl.textContent = text;
      var stageEl = document.getElementById("sp-handsfree-stage");
      if (stageEl) {
        stageEl.classList.toggle("active", handsFreeMode);
        stageEl.classList.toggle("is-listening", Boolean(isListening));
      }
    };

    var eng = getAudioEngine();
    if (eng) {
      try {
        eng.configure({ learnerId: (getState(ctx).learnerId || undefined) });
        eng.loadManifest().then(function () {
          cards.forEach(function (c) {
            eng.prefetchNext("rp-open-" + c.id);
          });
        }).catch(function () {});
      } catch (_e) {}
    }

    var getIdleHfLabel = function () {
      if (pendingTurnRetry) return "Turn saved — tap Retry";
      return handsFreeMode ? "Hands-Free Ready" : "Manual Turn Mode";
    };

    var resetSpeakingMicUi = function () {
      var micBtnEl = document.getElementById("sp-mic-btn");
      var micLblEl = document.getElementById("sp-mic-label");
      var liveStripEl = document.getElementById("sp-live-strip");
      var silenceBarEl = document.getElementById("sp-silence-bar");
      if (micBtnEl) {
        micBtnEl.classList.remove("recording");
        micBtnEl.setAttribute("aria-pressed", "false");
      }
      if (micLblEl) micLblEl.textContent = "Tap to Speak";
      if (liveStripEl) liveStripEl.classList.add("hidden");
      if (silenceBarEl) silenceBarEl.classList.add("hidden");
    };

    var isAudioEngineStopping = function () {
      if (!eng || typeof eng.getRecordingState !== "function") return false;
      try {
        var rs = eng.getRecordingState();
        return Boolean(rs && rs.status === "stopping");
      } catch (_e) {
        return false;
      }
    };

    var cancelActiveSpeakingRecording = function () {
      recEpoch += 1;
      stoppingRec = false;
      if (eng && eng.isRecording && eng.isRecording()) {
        try { eng.cancelRecording(); } catch (_e) {}
      }
      resetSpeakingMicUi();
      syncTurnControlsDisabled();
    };

    var syncTurnControlsDisabled = function () {
      var micBtnEl = document.getElementById("sp-mic-btn");
      var sendBtnEl = document.getElementById("sp-send-btn");
      var inputEl = document.getElementById("sp-reply-input");
      var retryBtnEl = document.getElementById("sp-retry-turn-btn");
      var discardBtnEl = document.getElementById("sp-discard-retry-btn");
      if (micBtnEl) micBtnEl.disabled = Boolean(turnInFlight || stoppingRec);
      if (sendBtnEl) sendBtnEl.disabled = Boolean(turnInFlight);
      if (inputEl) inputEl.disabled = Boolean(turnInFlight);
      if (retryBtnEl) retryBtnEl.disabled = Boolean(turnInFlight);
      if (discardBtnEl) discardBtnEl.disabled = Boolean(turnInFlight);
    };

    var renderSpeakingRetryBanner = function () {
      var host = document.getElementById("sp-retry-host");
      if (!host) return;
      if (!pendingTurnRetry) {
        host.innerHTML = "";
        return;
      }
      var isAudio = Boolean(pendingTurnRetry.isAudio);
      var msgText = isAudio
        ? "Connection issue — your recorded voice turn is saved and was NOT counted. Tap Retry to send without re-recording."
        : "Connection issue — your response is saved and was NOT counted. Tap Retry to send again.";
      var discardLabel = isAudio ? "Discard & Re-Record" : "Dismiss";
      host.innerHTML =
        '<div id="sp-turn-retry-banner" class="sp-turn-retry-banner" role="alert">' +
          '<div class="sp-turn-retry-copy"><strong>Turn not sent yet:</strong> ' + esc(msgText) + '</div>' +
          '<div class="sp-turn-retry-actions">' +
            '<button type="button" class="btn btn-amber btn-sm" id="sp-retry-turn-btn"' + (turnInFlight ? " disabled" : "") + '>Retry This Turn</button>' +
            '<button type="button" class="btn btn-outline btn-sm" id="sp-discard-retry-btn"' + (turnInFlight ? " disabled" : "") + '>' + esc(discardLabel) + '</button>' +
          '</div>' +
        '</div>';

      var retryBtn = document.getElementById("sp-retry-turn-btn");
      if (retryBtn) {
        retryBtn.onclick = function () {
          if (turnInFlight || !pendingTurnRetry || !activeSendTurn) return;
          cancelActiveSpeakingRecording();
          var saved = pendingTurnRetry;
          var nextExtra = Object.assign({}, saved.extraBody || {});
          var nextOptimistic = saved.optimisticText || "";
          if (!saved.isAudio) {
            var inp = document.getElementById("sp-reply-input");
            if (inp) {
              var edited = inp.value.trim();
              if (edited) {
                nextExtra.message = edited;
                nextOptimistic = edited;
              }
              inp.value = "";
            }
          }
          activeSendTurn(nextExtra, nextOptimistic);
        };
      }

      var discardBtn = document.getElementById("sp-discard-retry-btn");
      if (discardBtn) {
        discardBtn.onclick = function () {
          if (turnInFlight) return;
          pendingTurnRetry = null;
          renderSpeakingRetryBanner();
          if (!(eng && eng.isRecording && eng.isRecording())) {
            setHfState(getIdleHfLabel(), false);
          }
        };
      }
    };

    var beginRecordingTurn = function (sendFn) {
      if (turnInFlight || stoppingRec || isAudioEngineStopping() || inPrep || pendingRpTransition || !eng || !_exam || _exam.exited || _exam.submitted) return;
      var micBtn = document.getElementById("sp-mic-btn");
      var micLbl = document.getElementById("sp-mic-label");
      var micSub = document.getElementById("sp-mic-status");
      var liveStrip = document.getElementById("sp-live-strip");
      var timerEl = document.getElementById("sp-rec-timer");
      var silenceBar = document.getElementById("sp-silence-bar");
      var silenceFill = document.getElementById("sp-silence-fill");
      var vuBars = liveStrip ? liveStrip.querySelectorAll(".vu-bar") : [];

      if (eng.isRecording && eng.isRecording()) {
        var stopEpoch = recEpoch;
        stoppingRec = true;
        if (micBtn) micBtn.disabled = true;
        if (micLbl) micLbl.textContent = "Processing…";
        eng.stopRecording("manual").then(function (rec) {
          if (stopEpoch !== recEpoch) return;
          stoppingRec = false;
          resetSpeakingMicUi();
          syncTurnControlsDisabled();
          setHfState(getIdleHfLabel(), false);
          if (rec && rec.base64 && !rec.tooShort) {
            if (turnInFlight || inPrep || pendingRpTransition || !_exam || _exam.exited || _exam.submitted) return;
            pendingTurnRetry = null;
            renderSpeakingRetryBanner();
            sendFn({
              audioBase64: rec.base64,
              mime: rec.mimeType,
              mimeType: rec.mimeType,
              durationMs: Math.round((rec.durationSec || 1) * 1000)
            }, "Transcribing your clinical response…");
          } else if (rec && rec.tooShort) {
            showToast(ctx, "Recording was too short — tap mic and speak your full clinical turn.", "info");
          }
        }).catch(function () {
          if (stopEpoch !== recEpoch) return;
          stoppingRec = false;
          resetSpeakingMicUi();
          syncTurnControlsDisabled();
        });
        return;
      }

      var myEpoch = ++recEpoch;
      if (micLbl) micLbl.textContent = "Preparing mic…";
      eng.prepareForMicrophone().then(function () {
        if (myEpoch !== recEpoch) return;
        if (turnInFlight || stoppingRec || isAudioEngineStopping() || inPrep || pendingRpTransition || !_exam || _exam.exited || _exam.submitted) {
          resetSpeakingMicUi();
          return;
        }
        return eng.startRecording({
          playBeepFirst: false,
          maxDurationSec: 90,
          silenceAutoStopMs: handsFreeMode ? 3200 : 0,
          initialSilenceAutoStopMs: handsFreeMode ? 6500 : 0,
          autoStopInitialSilence: handsFreeMode,
          silenceWarningMs: 1600,
          onStart: function () {
            if (myEpoch !== recEpoch) return;
            if (turnInFlight || stoppingRec || inPrep || pendingRpTransition || !_exam || _exam.exited || _exam.submitted) {
              if (eng && eng.isRecording && eng.isRecording()) {
                try { eng.cancelRecording(); } catch (_e) {}
              }
              resetSpeakingMicUi();
              return;
            }
            if (micBtn) {
              micBtn.classList.add("recording");
              micBtn.setAttribute("aria-pressed", "true");
            }
            if (micLbl) micLbl.textContent = "Stop & Send";
            if (micSub) micSub.textContent = handsFreeMode ? "Listening… pauses auto-send" : "Recording — tap again to send";
            if (liveStrip) liveStrip.classList.remove("hidden");
            setHfState("Listening to you…", true);
          },
          onLevel: function (lvl) {
            if (myEpoch !== recEpoch) return;
            var pxBase = 5 + Math.round((lvl || 0) * 16);
            vuBars.forEach(function (bar, i) {
              var mod = ((i % 3) - 1) * 2;
              bar.style.height = Math.max(4, Math.min(22, pxBase + mod)) + "px";
            });
          },
          onTick: function (elapsedSec) {
            if (myEpoch !== recEpoch) return;
            if (timerEl) timerEl.textContent = formatAudioTime(elapsedSec);
          },
          onSilenceWarning: function (silMs, remMs) {
            if (myEpoch !== recEpoch || !handsFreeMode || !silenceBar) return;
            silenceBar.classList.remove("hidden");
            if (silenceFill) {
              var pct = Math.max(5, Math.min(100, Math.round((silMs / Math.max(1, silMs + remMs)) * 100)));
              silenceFill.style.width = pct + "%";
            }
          },
          onSilenceCleared: function () {
            if (myEpoch !== recEpoch) return;
            if (silenceBar) silenceBar.classList.add("hidden");
          },
          onAutoStop: function (rec) {
            if (myEpoch !== recEpoch) return;
            resetSpeakingMicUi();
            setHfState(getIdleHfLabel(), false);
            if (rec && rec.base64 && !rec.tooShort) {
              if (turnInFlight || inPrep || pendingRpTransition || !_exam || _exam.exited || _exam.submitted) return;
              pendingTurnRetry = null;
              renderSpeakingRetryBanner();
              sendFn({
                audioBase64: rec.base64,
                mime: rec.mimeType,
                mimeType: rec.mimeType,
                durationMs: Math.round((rec.durationSec || 1) * 1000)
              }, "Transcribing your clinical response…");
            } else if (rec && rec.tooShort) {
              showToast(ctx, "No voice captured — hold slightly longer or type below.", "info");
            }
          }
        });
      }).catch(function (err) {
        if (myEpoch !== recEpoch) return;
        resetSpeakingMicUi();
        if (micSub) micSub.textContent = (err && err.message) || "Mic unavailable — type response below";
        setHfState(pendingTurnRetry ? "Turn saved — tap Retry" : "Mic unavailable — type below", false);
        var recHost = document.getElementById("sp-mic-recovery");
        if (recHost) {
          recHost.innerHTML = '<div class="alert alert-amber small">Microphone access blocked or unavailable. Allow mic permission in browser settings or type your clinical response below.</div>';
        }
      });
    };

    var playPatientAudioClip = function (clipIdOrNull, patientAudioObj, text, onStartedOrEnded) {
      if (_autoListenTimer) { clearTimeout(_autoListenTimer); _autoListenTimer = null; }
      var eqEl = document.getElementById("sp-patient-eq");
      if (!eng) {
        turnPromptedAt = performance.now();
        if (onStartedOrEnded) onStartedOrEnded();
        return;
      }
      var accent = getActiveAccent(ctx);
      var playOpts = {
        clipId: clipIdOrNull || undefined,
        url: (patientAudioObj && (patientAudioObj.audioUrl || patientAudioObj.url)) || undefined,
        audioBase64: (patientAudioObj && patientAudioObj.audioBase64) || undefined,
        text: text,
        accent: accent,
        ttsEnabled: false,
        allowBrowserTtsFallback: true,
        onStart: function () {
          if (eqEl) eqEl.classList.add("playing");
          setHfState("Patient speaking…", false);
        },
        onEnd: function () {
          if (eqEl) eqEl.classList.remove("playing");
          turnPromptedAt = performance.now();
          if (handsFreeMode && !inPrep && !pendingRpTransition && !pendingTurnRetry && !turnInFlight) {
            setHfState("Hands-Free: Opening mic…", true);
            _autoListenTimer = setTimeout(function () {
              if (handsFreeMode && !inPrep && !pendingRpTransition && !pendingTurnRetry && !turnInFlight && _exam && !_exam.exited && !_exam.submitted && eng && !(eng.isRecording && eng.isRecording())) {
                if (onStartedOrEnded) onStartedOrEnded(true);
              }
            }, 350);
          } else {
            setHfState(pendingTurnRetry ? "Turn saved — tap Retry" : (handsFreeMode ? "Hands-Free Ready" : "Manual Turn Mode"), false);
          }
        },
        onBlocked: function () {
          if (eqEl) eqEl.classList.remove("playing");
          setHfState("Tap 'Hear Patient' to play voice", false);
          showToast(ctx, "Tap 'Hear Patient' to play patient audio on this device.", "info");
        },
        onError: function () {
          if (eqEl) eqEl.classList.remove("playing");
          turnPromptedAt = performance.now();
          setHfState(getIdleHfLabel(), false);
        }
      };
      eng.playPassage(playOpts);
    };

    var renderSpeaking = function () {
      if (_autoListenTimer) { clearTimeout(_autoListenTimer); _autoListenTimer = null; }
      var els = getExamOverlayEls(ctx);
      var card = cards[rpIdx];
      var phase = getPhaseSpec();
      _exam.phaseId = phase.id;
      var prepPhase = spec.phases.find(function (p) { return p.id === ("rp" + (rpIdx + 1) + "_prep"); });
      var prepMinutes = Math.max(1, Math.round(((prepPhase && prepPhase.durationSeconds) || 180) / 60));
      if (phase.id !== activePhaseId) {
        activePhaseId = phase.id;
        phaseRemainingSec = phase.durationSeconds;
        consultTimeExpired = false;
      }
      var tasks = (card && (card.nurseTasks || card.candidateTasks)) || [];

      if (els.fill) {
        var totalStep = cards.length * maxTurns;
        var doneStep = rpIdx * maxTurns + turns[rpIdx];
        els.fill.style.width = Math.max(8, Math.round((doneStep / Math.max(1, totalStep)) * 100)) + "%";
      }

      if (els.topbar) {
        els.topbar.innerHTML =
          '<div style="min-width:0;">' +
            '<div style="font-weight:800;font-size:14.5px;font-family:var(--font-display);">' + esc(spec.label + " — Roleplay " + (rpIdx + 1) + "/" + cards.length) + '</div>' +
            '<div class="small muted">' + esc(phase.label) + ' · 9-Criteria 50/50 Linguistic + Clinical</div>' +
          '</div>' +
          '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
            '<span class="exam-clock" id="sp-clock">' + formatClock(phaseRemainingSec) + '</span>' +
            (inPrep
              ? '<span class="chip chip-amber">Prep Active</span>'
              : '<span class="chip chip-blue">Turn ' + turns[rpIdx] + "/" + maxTurns + '</span>') +
          '</div>';
      }

      if (els.footer) {
        els.footer.innerHTML =
          '<div class="row"><button type="button" class="btn btn-ghost btn-sm" id="sp-pause-btn">Save &amp; Pause</button></div>' +
          '<div class="row">' +
            (inPrep
              ? '<button type="button" class="btn btn-amber" id="sp-start-live">Start Consultation &rarr;</button>'
              : '<span class="small muted">Turns auto-score after Turn ' + maxTurns + '</span>') +
          '</div>';
      }

      var rightPaneHtml = "";
      if (pendingRpTransition) {
        var pr = pendingRpTransition;
        rightPaneHtml =
          '<div class="stack-sm">' +
            '<div class="alert alert-green"><strong>Roleplay ' + (pr.roleplayIndex + 1) + ' Complete!</strong> Score: <strong>' + pr.scaledScore + '/500 (Band ' + esc(pr.band) + ')</strong></div>' +
            '<div class="small muted">Linguistic: ' + pr.linguisticScore.marks + '/' + pr.linguisticScore.fullMarks + ' · Clinical: ' + pr.clinicalScore.marks + '/' + pr.clinicalScore.fullMarks + '</div>' +
            '<button type="button" class="btn btn-primary btn-full" id="sp-begin-rp2">Continue to Roleplay 2 Prep &rarr;</button>' +
          '</div>';
      } else if (inPrep) {
        rightPaneHtml =
          '<div class="alert alert-amber"><strong>Prep Time Active (' + prepMinutes + ' min):</strong> Review your candidate tasks and jot key signposts or safety cues in the scratchpad. Tap <strong>Start Consultation &rarr;</strong> whenever ready.</div>' +
          '<div class="muted small">Accent note: natural South Asian &amp; Nepali English accents are fully accepted; empathy, structure, information gathering, and plain explanation carry 50% of total marks.</div>';
      } else {
        var vuBarsHtml = '<div class="vu-bars" aria-hidden="true">' + Array.from({ length: 7 }, function () { return '<span class="vu-bar"></span>'; }).join("") + '</div>';
        rightPaneHtml =
          '<div class="row-between" style="margin-bottom:8px;">' +
            '<h3 class="section-title" style="margin:0;">Live Patient Consultation</h3>' +
            '<button type="button" class="btn btn-outline btn-sm" id="sp-replay-patient">' +
              '<span>Hear Patient</span>' +
              '<span class="eq-bars" id="sp-patient-eq" style="margin-left:4px;"><span></span><span></span><span></span></span>' +
            '</button>' +
          '</div>' +
          '<div class="handsfree-stage' + (handsFreeMode ? " active" : "") + '" id="sp-handsfree-stage">' +
            '<div class="handsfree-pill"><span class="hf-dot handsfree-pulse-dot" aria-hidden="true"></span><span id="sp-hf-state">' + esc(getIdleHfLabel()) + '</span></div>' +
            '<button type="button" class="btn ' + (handsFreeMode ? "btn-primary" : "btn-outline") + ' btn-sm" id="sp-handsfree-toggle" aria-pressed="' + handsFreeMode + '">Hands-Free: ' + (handsFreeMode ? "On" : "Off") + '</button>' +
          '</div>' +
          '<div id="sp-timeout-banner">' + (consultTimeExpired ? '<div class="alert alert-amber small"><strong>Consultation Clock Reached 00:00:</strong> Wrap up with your concise closing summary now.</div>' : "") + '</div>' +
          '<div class="chat-box" id="sp-chat">' +
            histories[rpIdx].map(function (m) {
              return '<div class="msg ' + esc(m.speaker) + '"><div class="msg-who">' + (m.speaker === "patient" ? esc(card.patientName) : "You") + "</div><div>" + esc(m.text) + "</div></div>";
            }).join("") +
          '</div>' +
          '<div class="voice-composer">' +
            '<div class="row-between" style="gap:10px;flex-wrap:wrap;">' +
              '<div class="row" style="gap:10px;">' +
                '<button type="button" class="mic-orb" id="sp-mic-btn" aria-label="Tap to speak to patient" aria-pressed="false">' +
                  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>' +
                '</button>' +
                '<div>' +
                  '<div style="font-weight:700;font-size:13.5px;" id="sp-mic-label">Tap to Speak</div>' +
                  '<div class="muted small" id="sp-mic-status">Private voice · saved in your session</div>' +
                '</div>' +
              '</div>' +
              '<div class="row hidden" id="sp-live-strip" style="gap:8px;">' +
                vuBarsHtml +
                '<span class="tabular small" style="font-weight:700;" id="sp-rec-timer">00:00</span>' +
                '<button type="button" class="btn btn-outline btn-sm" id="sp-rec-cancel">Cancel</button>' +
              '</div>' +
            '</div>' +
            '<div class="hidden" id="sp-silence-bar" style="padding:6px 10px;border-radius:10px;background:#fffbeb;border:1px solid #fde68a;">' +
              '<div class="small" style="font-weight:700;color:#b45309;">Auto-sending on silence…</div>' +
              '<div style="height:5px;background:#fde68a;border-radius:999px;overflow:hidden;margin-top:4px;"><div id="sp-silence-fill" style="height:100%;width:10%;background:#ea580c;"></div></div>' +
            '</div>' +
            '<div id="sp-retry-host"></div>' +
            '<div id="sp-mic-recovery"></div>' +
            '<textarea id="sp-reply-input" class="input-area" rows="2" style="min-height:64px;" placeholder="Or type your empathetic response (Ctrl/Cmd+Enter to send)…"></textarea>' +
            '<div class="row-between">' +
              '<span class="small muted">Turn ' + (turns[rpIdx] + 1) + " of " + maxTurns + '</span>' +
              '<button type="button" class="btn btn-primary btn-sm" id="sp-send-btn">Send Turn (' + (turns[rpIdx] + 1) + "/" + maxTurns + ")</button>" +
            '</div>' +
          '</div>';
      }

      els.stage.innerHTML =
        '<div class="mobile-pane-tabs">' +
          '<div class="segmented" role="tablist" aria-label="Speaking panes">' +
            '<button type="button" class="seg-btn' + (inPrep ? " active" : "") + '" id="sp-tab-a" role="tab" aria-selected="' + inPrep + '">Roleplay &amp; Notes</button>' +
            '<button type="button" class="seg-btn' + (!inPrep ? " active" : "") + '" id="sp-tab-b" role="tab" aria-selected="' + (!inPrep) + '">Consultation</button>' +
          '</div>' +
        '</div>' +
        '<div class="exam-split ' + (inPrep ? "pane-a-active" : "pane-b-active") + '" id="sp-split">' +
          '<div class="card exam-pane-scroll exam-pane-a">' +
            '<div id="sp-recovery-host"></div>' +
            '<div class="row-between" style="margin-bottom:8px;">' +
              '<h3 class="section-title" style="margin:0;">Candidate Roleplay Card</h3>' +
              '<span class="chip chip-teal">' + esc(card.setting) + '</span>' +
            '</div>' +
            '<div class="small" style="margin-bottom:8px;"><strong>Patient:</strong> ' + esc(card.patientName) + ' (' + esc(card.patientAgeSex) + ')</div>' +
            '<p class="small" style="margin:0 0 10px;line-height:1.55;">' + esc(card.background) + '</p>' +
            '<strong class="small">Your Clinical Tasks:</strong>' +
            '<ul style="margin:5px 0 12px 18px;padding:0;font-size:13.5px;">' +
              tasks.map(function (t) { return '<li style="margin-bottom:4px;">' + esc(t) + "</li>"; }).join("") +
            '</ul>' +
            '<div class="field-label" style="margin-bottom:5px;">' + prepMinutes + '-Minute Prep Scratchpad (stays visible)</div>' +
            '<textarea id="sp-scratchpad" class="input-area" rows="4" placeholder="Jot empathy opener, key signposts, safety red flags…">' + esc(scratchpads[rpIdx]) + '</textarea>' +
          '</div>' +
          '<div class="card exam-pane-scroll exam-pane-b" style="display:flex;flex-direction:column;">' + rightPaneHtml + '</div>' +
        '</div>';

      wireMobilePaneSwitcher(
        document.getElementById("sp-split"),
        document.getElementById("sp-tab-a"),
        document.getElementById("sp-tab-b"),
        inPrep ? "a" : "b"
      );

      var chatEl = document.getElementById("sp-chat");
      if (chatEl) chatEl.scrollTop = chatEl.scrollHeight;

      var scratchEl = document.getElementById("sp-scratchpad");
      if (scratchEl) {
        scratchEl.oninput = function () {
          scratchpads[rpIdx] = scratchEl.value;
          persistLocal();
        };
      }

      if (!checkedBackup) {
        checkedBackup = true;
        var local = readLocalBackup(session.id);
        var localScratch = local && Array.isArray(local.scratchpads) ? String(local.scratchpads[rpIdx] || "") : "";
        if (localScratch.trim().length > scratchpads[rpIdx].trim().length) {
          renderRecoveryBanner(
            document.getElementById("sp-recovery-host"),
            "Found unsaved prep scratchpad notes on this device.",
            function () {
              scratchpads[rpIdx] = localScratch;
              if (scratchEl) scratchEl.value = localScratch;
              showToast(ctx, "Restored offline scratchpad notes.");
            },
            function () { clearLocalBackup(session.id); }
          );
        }
      }

      var saveAndPause = function () {
        var btn = document.getElementById("sp-pause-btn");
        if (btn) {
          if (btn.disabled) return;
          btn.disabled = true;
          btn.textContent = "Saving…";
        }
        clearExamTimers();
        cancelActiveSpeakingRecording();
        stopExamAudioAndMic();
        pendingTurnRetry = null;
        renderSpeakingRetryBanner();
        persistLocal();
        api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", {
          method: "POST",
          body: { nextPhase: phase.id, scratchpad: scratchpads[rpIdx], remainingSeconds: phaseRemainingSec }
        }).then(function () { clearLocalBackup(session.id); })
          .catch(function () {})
          .then(function () {
            if (ctx && typeof ctx.refreshDashboard === "function") {
              return Promise.resolve(ctx.refreshDashboard()).catch(function () {});
            }
            return null;
          })
          .finally(function () {
            if (!isActiveExam(session.id)) return;
            if (_exam) _exam.exited = true;
            closeExamOverlay();
            showToast(ctx, "Speaking session saved — resume anytime.");
            navigate(ctx, isPhase1(ctx) ? "#/exams?subtest=speaking" : "#/exams");
          });
      };
      var pBtn = document.getElementById("sp-pause-btn");
      if (pBtn) pBtn.onclick = saveAndPause;

      var sendTurn = function (extraBody, optimisticText) {
        if (turnInFlight || inPrep || pendingRpTransition || !_exam || _exam.exited || _exam.submitted) return;
        if (_autoListenTimer) { clearTimeout(_autoListenTimer); _autoListenTimer = null; }
        cancelActiveSpeakingRecording();
        turnInFlight = true;
        var sendBtn = document.getElementById("sp-send-btn");
        var inputEl = document.getElementById("sp-reply-input");
        var chat = document.getElementById("sp-chat");
        syncTurnControlsDisabled();
        if (sendBtn) {
          sendBtn.innerHTML = '<span class="spinner"></span><span>Listening…</span>';
        }
        setHfState("Patient responding…", false);

        var optBubble = null;
        var typingBubble = null;
        if (chat) {
          optBubble = document.createElement("div");
          optBubble.className = "msg nurse";
          optBubble.innerHTML = '<div class="msg-who">You</div><div>' + esc(optimisticText || "Transcribing your voice response…") + "</div>";
          chat.appendChild(optBubble);

          typingBubble = document.createElement("div");
          typingBubble.className = "msg patient is-typing";
          typingBubble.innerHTML = '<span class="typing-dots"><span></span><span></span><span></span></span><span class="small">' + esc(card.patientName) + ' is responding…</span>';
          chat.appendChild(typingBubble);
          chat.scrollTop = chat.scrollHeight;
        }

        var payloadBody = Object.assign({
          latencyMs: Math.round(performance.now() - turnPromptedAt),
          evidenceId: (extraBody && extraBody.evidenceId) || makeEvidenceId(ctx, "sp_turn")
        }, extraBody || {});

        api(ctx, "/api/v1/exams/" + session.id + "/speaking-turn", { method: "POST", body: payloadBody })
          .then(function (res) {
            if (!isActiveExam(session.id)) {
              turnInFlight = false;
              return;
            }
            pendingTurnRetry = null;
            renderSpeakingRetryBanner();
            turns[rpIdx] = res.turn;
            histories[rpIdx].push({ speaker: "nurse", text: res.nurseTranscript, recordingId: res.recordingId || undefined });
            histories[rpIdx].push({ speaker: "patient", text: res.patientReply });
            lastPatientAudio = res.patientAudio || null;

            if (res.examDone && res.examReport) {
              clearLocalBackup(session.id);
              return api(ctx, "/api/v1/exams/" + session.id + "/report").then(function (full) {
                return Object.assign({}, res.examReport, full);
              }).catch(function () { return res.examReport; }).then(function (finalReport) {
                turnInFlight = false;
                if (!isActiveExam(session.id)) return;
                completeExamSubmission(finalReport, spec.label, "speaking", session.mode, ctx);
              });
            }

            turnInFlight = false;
            if (res.roleplayDone && res.nextCard) {
              pendingRpTransition = res.roleplayReport || {
                roleplayIndex: rpIdx,
                scaledScore: 350,
                band: "B",
                linguisticScore: { marks: 18, fullMarks: 24 },
                clinicalScore: { marks: 11, fullMarks: 15 }
              };
              rpIdx += 1;
              inPrep = true;
              lastPatientAudio = res.nextCardAudio || null;
              if (eng) eng.prefetchNext("rp-open-" + res.nextCard.id);
              renderSpeaking();
              return;
            }

            renderSpeaking();
            playPatientAudioClip(null, res.patientAudio, res.patientReply, function (autoOpen) {
              if (autoOpen && isActiveExam(session.id)) beginRecordingTurn(sendTurn);
            });
          })
          .catch(function (err) {
            turnInFlight = false;
            if (optBubble) optBubble.remove();
            if (typingBubble) typingBubble.remove();
            if (!isActiveExam(session.id)) return;
            syncTurnControlsDisabled();
            if (sendBtn) {
              sendBtn.textContent = "Send Turn (" + (turns[rpIdx] + 1) + "/" + maxTurns + ")";
            }
            if (isRetryableVoiceError(err)) {
              var retryPayload = Object.assign({}, payloadBody);
              var errPayload = err && (err.data || err.body);
              var recoveredText = errPayload && typeof errPayload.recoveredTranscript === "string" ? errPayload.recoveredTranscript.trim() : "";
              if (recoveredText && !retryPayload.message) {
                retryPayload.message = recoveredText;
                delete retryPayload.audioBase64;
              }
              pendingTurnRetry = {
                extraBody: retryPayload,
                optimisticText: recoveredText || optimisticText || "",
                isAudio: Boolean(retryPayload.audioBase64),
                errorMessage: (err && err.message) || "Connection issue — turn not counted."
              };
              if (!pendingTurnRetry.isAudio && retryPayload.message && inputEl && !inputEl.value.trim()) {
                inputEl.value = retryPayload.message;
              }
              renderSpeakingRetryBanner();
              setHfState("Turn saved — tap Retry", false);
            } else {
              pendingTurnRetry = null;
              renderSpeakingRetryBanner();
              setHfState(err && (err.handledPaywall || err.handledAuthPrompt) ? "Paused" : "Turn could not be sent", false);
            }
            if (!(err && (err.handledPaywall || err.handledAuthPrompt || err.handledDeviceLimit))) {
              showToast(ctx, (err && err.message) || "Could not send turn.", "error");
            }
          });
      };
      activeSendTurn = sendTurn;
      renderSpeakingRetryBanner();
      syncTurnControlsDisabled();

      var enterLive = function () {
        dismissConfirmModalIfOpen();
        clearExamTimers();
        persistLocal();
        api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", {
          method: "POST",
          body: { nextPhase: "rp" + (rpIdx + 1) + "_live", scratchpad: scratchpads[rpIdx] }
        }).then(function () {
          if (!isActiveExam(session.id)) return;
          inPrep = false;
          renderSpeaking();
          playPatientAudioClip("rp-open-" + card.id, lastPatientAudio, card.patientOpening, function (autoOpen) {
            if (autoOpen && isActiveExam(session.id)) beginRecordingTurn(sendTurn);
          });
        }).catch(function (err) {
          if (!isActiveExam(session.id)) return;
          if (err && err.status === 409) {
            inPrep = false;
            renderSpeaking();
            return;
          }
          renderRunnerError("Could Not Start Consultation", (err && err.message) || "Network error.", ctx, enterLive);
        });
      };

      var startLiveBtn = document.getElementById("sp-start-live");
      if (startLiveBtn) startLiveBtn.onclick = enterLive;

      var rp2Btn = document.getElementById("sp-begin-rp2");
      if (rp2Btn) {
        rp2Btn.onclick = function () {
          pendingRpTransition = null;
          pendingTurnRetry = null;
          renderSpeaking();
        };
      }

      var replayBtn = document.getElementById("sp-replay-patient");
      if (replayBtn) {
        replayBtn.onclick = function () {
          var hist = histories[rpIdx];
          var lastP = null;
          for (var i = hist.length - 1; i >= 0; i -= 1) {
            if (hist[i].speaker === "patient") { lastP = hist[i]; break; }
          }
          if (lastP) {
            var clipId = turns[rpIdx] === 0 ? ("rp-open-" + card.id) : null;
            playPatientAudioClip(clipId, lastPatientAudio, lastP.text, function (autoOpen) {
              if (autoOpen) beginRecordingTurn(sendTurn);
            });
          }
        };
      }

      var hfBtn = document.getElementById("sp-handsfree-toggle");
      if (hfBtn) {
        hfBtn.onclick = function () {
          handsFreeMode = !handsFreeMode;
          hfBtn.textContent = "Hands-Free: " + (handsFreeMode ? "On" : "Off");
          hfBtn.setAttribute("aria-pressed", String(handsFreeMode));
          hfBtn.className = "btn " + (handsFreeMode ? "btn-primary" : "btn-outline") + " btn-sm";
          setHfState(pendingTurnRetry ? "Turn saved — tap Retry" : (handsFreeMode ? "Hands-Free On · Auto-listens after patient" : "Manual Turn Mode"), false);
          if (!handsFreeMode && _autoListenTimer) {
            clearTimeout(_autoListenTimer);
            _autoListenTimer = null;
          }
        };
      }

      var sendTyped = function () {
        if (turnInFlight) return;
        var inp = document.getElementById("sp-reply-input");
        var msg = inp ? inp.value.trim() : "";
        if (!msg) return;
        cancelActiveSpeakingRecording();
        pendingTurnRetry = null;
        renderSpeakingRetryBanner();
        inp.value = "";
        sendTurn({ message: msg }, msg);
      };
      var sendBtn = document.getElementById("sp-send-btn");
      if (sendBtn) sendBtn.onclick = sendTyped;
      var replyInp = document.getElementById("sp-reply-input");
      if (replyInp) {
        replyInp.onkeydown = function (e) {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            sendTyped();
          }
        };
      }

      var micBtn = document.getElementById("sp-mic-btn");
      if (micBtn) micBtn.onclick = function () { beginRecordingTurn(sendTurn); };

      var cancelRecBtn = document.getElementById("sp-rec-cancel");
      if (cancelRecBtn) {
        cancelRecBtn.onclick = function () {
          cancelActiveSpeakingRecording();
          setHfState(getIdleHfLabel(), false);
        };
      }

      if (!pendingRpTransition) {
        if (phaseRemainingSec > 0) {
          startPhaseCountdown(
            phaseRemainingSec,
            function (sec) {
              phaseRemainingSec = sec;
              var ck = document.getElementById("sp-clock");
              if (ck) {
                ck.textContent = formatClock(sec);
                ck.classList.toggle("urgent", sec <= 30);
              }
            },
            function () {
              if (inPrep) enterLive();
              else {
                consultTimeExpired = true;
                var tb = document.getElementById("sp-timeout-banner");
                if (tb) tb.innerHTML = '<div class="alert alert-amber small"><strong>Consultation Clock Reached 00:00:</strong> Wrap up with your concise closing summary now.</div>';
              }
            }
          );
        } else if (inPrep) {
          enterLive();
        } else {
          consultTimeExpired = true;
          var spCk = document.getElementById("sp-clock");
          if (spCk) {
            spCk.textContent = "00:00";
            spCk.classList.add("urgent");
          }
          var spTb = document.getElementById("sp-timeout-banner");
          if (spTb) spTb.innerHTML = '<div class="alert alert-amber small"><strong>Consultation Clock Reached 00:00:</strong> Wrap up with your concise closing summary now.</div>';
        }
      }

      startSilentAutoSave(function () {
        return api(ctx, "/api/v1/exams/" + session.id + "/checkpoint", {
          method: "POST",
          body: { nextPhase: phase.id, scratchpad: scratchpads[rpIdx] }
        });
      });
    };

    renderSpeaking();
  }

  /* ------------------------------------------------------------------------
   * POST-EXAM REPORT VIEWER (Objective, Writing & Speaking + Recordings)
   * ------------------------------------------------------------------------ */
  function renderCompletedReportView(container, report, label, subtest, mode, ctx, onBack) {
    if (!container || !report) return;
    var st = subtest || report.subtest || "reading";
    var phase1 = isPhase1(ctx);
    var passed = Boolean((report.bandMeta && report.bandMeta.passed) || (Number(report.scaledScore || 0) >= 350));
    var weakest = mapNodeOrCriterionToStudio(st, report);
    var cat = ctx && ctx.examCatalog;
    var examId = report.examId || report.attemptId;
    var ptsNeeded = report.pointsToGradeB || Math.max(0, 350 - Number(report.scaledScore || 0));
    var scoreSubline = passed
      ? "Grade B Ready!"
      : phase1
        ? ptsNeeded + " points needed for Grade B (350)."
        : ptsNeeded + " points needed for Grade B (350). Missed items queued in Mistake Clinic.";
    var aiBandNote = (phase1 && (st === "writing" || st === "speaking"))
      ? '<div class="small muted" style="margin-top:4px;">AI estimate range: <strong>' + Math.max(0, Number(report.scaledScore || 0) - 20) + "–" + Math.min(500, Number(report.scaledScore || 0) + 20) + '</strong> (±15–20 pts around official OET grading)</div>'
      : "";

    var actionsHtml = phase1
      ? (st === "writing"
          ? '<button type="button" class="btn btn-amber btn-sm" id="oet-rpt-revise">Revise &amp; Re-Grade</button>' +
            '<button type="button" class="btn btn-primary btn-sm" id="oet-rpt-tutor-audit">Request Human Tutor Audit</button>'
          : '') +
        '<button type="button" class="btn btn-emerald btn-sm" id="oet-rpt-next-case">Try Next Case &rarr;</button>' +
        '<button type="button" class="btn btn-outline btn-sm" id="oet-rpt-share">Share PNG</button>' +
        (onBack ? '<button type="button" class="btn btn-ghost btn-sm" id="oet-rpt-back">&larr; Back</button>' : '')
      : (st === "writing" ? '<button type="button" class="btn btn-amber btn-sm" id="oet-rpt-revise">Revise &amp; Re-Grade</button>' : '') +
        '<button type="button" class="btn btn-primary btn-sm" id="oet-rpt-drill">Drill ' + esc(weakest.label) + ' &rarr;</button>' +
        '<button type="button" class="btn btn-outline btn-sm" id="oet-rpt-clinic">Mistake Clinic</button>' +
        '<button type="button" class="btn btn-outline btn-sm" id="oet-rpt-share">Share PNG</button>' +
        (onBack ? '<button type="button" class="btn btn-ghost btn-sm" id="oet-rpt-back">&larr; Back</button>' : '');

    var headerHtml =
      '<div class="card">' +
        '<div class="row-between" style="flex-wrap:wrap;gap:12px;margin-bottom:6px;">' +
          '<div>' +
            '<span class="chip ' + (passed ? "chip-emerald" : "chip-amber") + '">' + esc(label || capitalize(st)) + " · Band " + esc(report.band || "C+") + '</span>' +
            '<h2 style="margin:8px 0 4px;font-size:30px;font-family:var(--font-display);font-variant-numeric:tabular-nums;">' + esc(String(report.scaledScore || 0)) + ' / 500</h2>' +
            '<div class="muted small">' + esc(scoreSubline) + '</div>' +
            aiBandNote +
          '</div>' +
          '<div class="row" style="flex-wrap:wrap;gap:8px;">' +
            actionsHtml +
          '</div>' +
        '</div>' +
        '<div id="oet-rpt-tutor-audit-status"></div>' +
      '</div>';

    var detailHtml = "";
    if (st === "reading" || st === "listening") {
      var byPart = report.byPart || { A: { correct: 0, total: 0 }, B: { correct: 0, total: 0 }, C: { correct: 0, total: 0 } };
      var items = Array.isArray(report.items) ? report.items : [];
      var transcripts = Array.isArray(report.transcripts) ? report.transcripts : [];
      detailHtml =
        '<div class="grid-4" style="margin-bottom:14px;">' +
          ["A", "B", "C"].map(function (p) {
            var info = byPart[p] || { correct: 0, total: 0 };
            return '<div class="card"><div class="small muted">Part ' + p + '</div><div style="font-size:22px;font-weight:800;font-family:var(--font-display);">' + info.correct + "/" + info.total + '</div></div>';
          }).join("") +
          '<div class="card"><div class="small muted">Accuracy</div><div style="font-size:22px;font-weight:800;font-family:var(--font-display);">' + esc(String(report.accuracyPct || 0)) + '%</div></div>' +
        '</div>' +
        (transcripts.length
          ? '<div class="card" style="margin-bottom:14px;"><details open><summary style="cursor:pointer;font-weight:800;font-family:var(--font-display);">Unlocked Listening Transcripts (' + transcripts.length + ' extracts)</summary>' +
              '<div class="stack-sm" style="margin-top:10px;">' +
                transcripts.map(function (t) {
                  return '<div class="list-row-col"><strong>' + esc(t.title) + '</strong>' +
                    (t.dialogue || []).map(function (l) { return '<div class="small"><strong>' + esc(l.speaker) + ':</strong> ' + esc(l.line) + '</div>'; }).join("") +
                  '</div>';
                }).join("") +
              '</div></details></div>'
          : '') +
        '<div class="card"><h3 class="section-title" style="margin:0 0 10px;">Item-by-Item Answer Key &amp; Rationales</h3>' +
          items.map(function (it, idx) {
            var ok = it.verdict === "correct";
            return '<div class="list-row-col" style="padding-left:12px;border-left:3.5px solid ' + (ok ? "#10b981" : "#e11d48") + ';">' +
              '<div class="row-between"><strong class="small">Q' + (idx + 1) + " · Part " + esc(it.part) + '</strong><span class="chip ' + (ok ? "chip-emerald" : "chip-rose") + '">' + (ok ? "1/1" : "0/1") + '</span></div>' +
              '<div class="small">Your answer: <code>' + esc(it.userAnswer || "(blank)") + '</code> · Key: <strong>' + esc(it.correctAnswer) + '</strong></div>' +
              '<div class="muted small">' + esc(it.rationale) + '</div>' +
            '</div>';
          }).join("") +
        '</div>';
    } else if (st === "writing") {
      var criteria = Array.isArray(report.criteria) ? report.criteria : [];
      var diff = Array.isArray(report.rewriteDiff) ? report.rewriteDiff : [];
      detailHtml =
        (typeof report.scoreDelta === "number" && report.previousScore !== null
          ? '<div class="alert ' + (report.scoreDelta > 0 ? "alert-green" : "alert-amber") + '"><strong>Revision Score Progress:</strong> ' + report.previousScore + "/500 &rarr; <strong>" + report.scaledScore + "/500</strong> (" + (report.scoreDelta >= 0 ? "+" + report.scoreDelta : report.scoreDelta) + " pts)</div>"
          : '') +
        (report.strictCapReason ? '<div class="alert alert-red"><strong>Strict OET Cap Applied:</strong> ' + esc(report.strictCapReason) + '</div>' : '') +
        (report.missingSafetyFacts && report.missingSafetyFacts.length
          ? '<div class="alert alert-red"><strong>Missing Critical Safety Fact(s):</strong> ' + report.missingSafetyFacts.map(function (m) { return esc(m.label); }).join("; ") + '</div>'
          : '') +
        (report.irrelevantNoise && report.irrelevantNoise.length
          ? '<div class="alert alert-amber"><strong>Irrelevant Clutter Flagged (' + report.irrelevantNoise.length + '):</strong> ' + report.irrelevantNoise.map(function (n) { return esc(n.label); }).join("; ") + '</div>'
          : '') +
        '<div class="card" style="margin-bottom:14px;"><h3 class="section-title" style="margin:0 0 10px;">Official 6-Criteria Writing Breakdown (38 Marks)</h3>' +
          '<div class="grid-2">' +
            criteria.map(function (c) {
              var pct = Math.min(100, Math.round((c.marks / Math.max(1, c.fullMarks)) * 100));
              return '<div style="padding:12px;border-radius:12px;background:#f8fafc;border:1px solid var(--line,#e2ebfa);">' +
                '<div class="row-between"><strong>' + esc(c.label) + '</strong><span class="chip ' + (c.marks / c.fullMarks >= 0.7 ? "chip-emerald" : "chip-amber") + '">' + c.marks + "/" + c.fullMarks + '</span></div>' +
                '<div class="progress-bar" style="height:6px;margin:7px 0;"><div style="height:100%;width:' + pct + '%;background:' + (c.marks / c.fullMarks >= 0.7 ? "#10b981" : "#f59e0b") + ';"></div></div>' +
                '<div class="muted small">' + esc(c.reason) + '</div>' +
              '</div>';
            }).join("") +
          '</div>' +
        '</div>' +
        (diff.length
          ? '<div class="card" style="margin-bottom:14px;"><h3 class="section-title" style="margin:0 0 10px;">Grade C+ &rarr; Grade B Rewrite Diff</h3>' +
              diff.map(function (d) {
                return '<div class="list-row-col"><strong>' + esc(d.section) + '</strong><div class="diff-grid"><div class="diff-before"><strong>Before:</strong><br/>' + esc(d.before) + '</div><div class="diff-after"><strong>Grade B Upgrade:</strong><br/>' + esc(d.after) + '</div></div><div class="muted small">Why: ' + esc(d.why) + '</div></div>';
              }).join("") +
            '</div>'
          : '') +
        (report.caseNotes && report.caseNotes.modelGradeBLetter
          ? '<div class="card" style="margin-bottom:14px;" id="oet-rpt-model-letter-card"><details><summary style="cursor:pointer;font-weight:800;font-family:var(--font-display);color:var(--teal,#0d736a);">Complete Grade B Model Letter (180–200 Body Words)</summary>' +
              '<div class="small muted" style="margin-top:6px;">Unlocked after submission — study how every critical safety fact is prioritized cleanly with zero case-note distractors.</div>' +
              '<div class="model-letter-box">' + esc(report.caseNotes.modelGradeBLetter) + '</div>' +
            '</details></div>'
          : '') +
        ((report.submittedLetter || report.sampleCPlusLetter)
          ? '<div class="card"><details><summary style="cursor:pointer;font-weight:800;font-family:var(--font-display);">View Submitted Letter' + (report.sampleCPlusLetter ? " vs. C+ Benchmark" : "") + '</summary>' +
              '<div class="diff-grid" style="margin-top:10px;">' +
                (report.submittedLetter ? '<div class="card-soft" style="white-space:pre-wrap;font-size:13px;line-height:1.55;"><strong>Your Submitted Letter (' + esc(String(report.bodyWordCount || "")) + ' body words)</strong>\n\n' + esc(report.submittedLetter) + '</div>' : '') +
                (report.sampleCPlusLetter ? '<div class="card-soft" style="white-space:pre-wrap;font-size:13px;line-height:1.55;"><strong>Sample C+ Benchmark</strong>\n\n' + esc(report.sampleCPlusLetter) + '</div>' : '') +
              '</div></details></div>'
          : '');
    } else {
      var rps = Array.isArray(report.roleplayReports) ? report.roleplayReports : [];
      var cardsMeta = Array.isArray(report.cards) ? report.cards : [];
      var storedRps = Array.isArray(report.roleplays) ? report.roleplays : [];
      var recIds = Array.isArray(report.recordingIds) ? report.recordingIds : [];
      var renderRoleplaySection = function (rp, i) {
        var cardObj = cardsMeta.find(function (c) { return c.id === rp.cardId; });
        var title = (cardObj && cardObj.title) || humanizePackOrAttemptTitle(rp.cardId, "speaking", cat);
        var hist = (storedRps[i] && storedRps[i].history) || [];
        return '<div class="card" style="margin-bottom:14px;">' +
          '<div class="row-between" style="margin-bottom:8px;">' +
            '<h3 class="section-title" style="margin:0;">Roleplay ' + (i + 1) + ": " + esc(title) + '</h3>' +
            '<span class="chip ' + (rp.scaledScore >= 350 ? "chip-emerald" : "chip-amber") + '">' + rp.scaledScore + "/500 (" + rp.rawTotal + "/" + rp.fullMarks + ")</span>" +
          '</div>' +
          (rp.strictCapReason ? '<div class="alert alert-red small"><strong>Cap:</strong> ' + esc(rp.strictCapReason) + '</div>' : '') +
          '<div class="small muted tabular" style="margin-bottom:10px;">Linguistic: ' + rp.linguisticScore.marks + "/" + rp.linguisticScore.fullMarks + " (" + rp.linguisticScore.pct + "%) · Clinical: " + rp.clinicalScore.marks + "/" + rp.clinicalScore.fullMarks + " (" + rp.clinicalScore.pct + "%)</div>" +
          '<div class="grid-2">' +
            (rp.criteria || []).map(function (c) {
              return '<div style="padding:10px;border-radius:11px;background:#f8fafc;border:1px solid var(--line,#e2ebfa);">' +
                '<div class="row-between"><strong>' + esc(c.label) + '</strong><span class="chip ' + (c.marks / c.fullMarks >= 0.67 ? "chip-emerald" : "chip-amber") + '">' + c.marks + "/" + c.fullMarks + '</span></div>' +
                '<div class="muted small" style="margin-top:4px;">' + esc(c.reason) + '</div>' +
              '</div>';
            }).join("") +
          '</div>' +
          ((rp.phrasingUpgrades || []).length
            ? '<div style="margin-top:12px;"><strong class="small">Clinical Phrasing Upgrades</strong>' +
                rp.phrasingUpgrades.map(function (u) {
                  return '<div class="list-row-col"><div class="diff-grid"><div class="diff-before"><strong>What you said:</strong><br/>&ldquo;' + esc(u.original) + '&rdquo;</div><div class="diff-after"><strong>Grade B Upgrade:</strong><br/>&ldquo;' + esc(u.upgraded) + '&rdquo;</div></div><div class="muted small">Why: ' + esc(u.why) + '</div></div>';
                }).join("") +
              '</div>'
            : '') +
          (hist.length
            ? '<details style="margin-top:10px;"><summary class="small" style="cursor:pointer;font-weight:700;">Consultation Transcript &amp; Your Turn Audio (' + hist.length + ' turns)</summary>' +
                '<div class="stack-xs" style="margin-top:8px;">' +
                  hist.map(function (h) {
                    return '<div class="list-row-col"><div class="small"><strong>' + (h.speaker === "patient" ? "Patient" : "You") + ':</strong> ' + esc(h.text) + '</div>' +
                      (h.recordingId ? '<div data-rec-slot="' + esc(h.recordingId) + '"><button type="button" class="btn btn-outline btn-sm" data-play-rec="' + esc(h.recordingId) + '">Load &amp; Play Your Voice</button></div>' : '') +
                    '</div>';
                  }).join("") +
                '</div></details>'
            : '') +
        '</div>';
      };

      detailHtml =
        (report.strictCapReason ? '<div class="alert alert-red"><strong>Strict Clinical Cap:</strong> ' + esc(report.strictCapReason) + '</div>' : '') +
        '<div class="alert alert-blue small">Accent-tolerant OET Speaking (50% Linguistic / 50% Clinical Communication across all 9 official criteria).</div>' +
        (rps.length ? rps.map(renderRoleplaySection).join("") : renderRoleplaySection(report, 0)) +
        (recIds.length && !storedRps.length
          ? '<div class="card"><h3 class="section-title" style="margin:0 0 8px;">Saved Voice Recordings (' + recIds.length + ')</h3>' +
              recIds.map(function (rid, idx) {
                return '<div class="list-row" data-rec-slot="' + esc(rid) + '"><span class="small">Speaking Turn ' + (idx + 1) + '</span><button type="button" class="btn btn-outline btn-sm" data-play-rec="' + esc(rid) + '">Load &amp; Play</button></div>';
              }).join("") +
            '</div>'
          : '');
    }

    container.innerHTML = '<div class="oet-ep-root">' + headerHtml + detailHtml + '</div>';

    var revBtn = container.querySelector("#oet-rpt-revise");
    if (revBtn) {
      revBtn.onclick = function () {
        _activeExamReport = null;
        var reviseMode = (mode === "full" || report.mode === "full") ? "full" : "quick";
        launchNewExam("writing", reviseMode, {
          caseId: report.caseId,
          inputMode: report.inputMode || "typed",
          parentAttemptId: report.attemptId || report.examId,
          previousScore: report.scaledScore,
          initialDraft: report.submittedLetter || ""
        }, ctx, revBtn);
      };
    }

    var tutorBtn = container.querySelector("#oet-rpt-tutor-audit");
    if (tutorBtn) {
      tutorBtn.onclick = function () {
        if (ctx && ctx.isGuest) {
          if (typeof ctx.openAuthModal === "function") {
            ctx.openAuthModal({ tab: "signup", reason: "tutor_audit" });
          } else {
            navigate(ctx, "#/profile");
          }
          return;
        }
        var targetAttemptId = report.attemptId || report.examId;
        if (!targetAttemptId) {
          showToast(ctx, "Could not locate attempt ID for this letter.", "error");
          return;
        }
        tutorBtn.disabled = true;
        tutorBtn.textContent = "Requesting…";
        api(ctx, "/api/v1/tutor-audits/request", {
          method: "POST",
          body: { attemptId: targetAttemptId }
        }).then(function (res) {
          tutorBtn.textContent = "Audit Requested ✓";
          var statusHost = container.querySelector("#oet-rpt-tutor-audit-status");
          if (statusHost) {
            statusHost.innerHTML =
              '<div class="alert alert-green" style="margin-top:10px;margin-bottom:0;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">' +
                '<div class="small"><strong>Human Tutor Letter Audit Requested!</strong> An OET Nursing examiner will review this exact letter within 24–48 hours (' + esc(String(res.humanAuditsRemaining)) + ' audit credit' + (res.humanAuditsRemaining === 1 ? "" : "s") + ' left).</div>' +
                (res.whatsappPrefillUrl ? '<a class="btn btn-whatsapp btn-sm" href="' + esc(res.whatsappPrefillUrl) + '" target="_blank" rel="noopener noreferrer">Confirm on WhatsApp</a>' : '') +
              '</div>';
          }
          if (ctx && typeof ctx.refreshDashboard === "function") {
            Promise.resolve(ctx.refreshDashboard()).catch(function () {});
          }
        }).catch(function (err) {
          tutorBtn.disabled = false;
          tutorBtn.textContent = "Request Human Tutor Audit";
          if (err && (err.handledPaywall || err.handledAuthPrompt || err.handledDeviceLimit)) return;
          var statusHost = container.querySelector("#oet-rpt-tutor-audit-status");
          if (statusHost && err && err.status === 409) {
            statusHost.innerHTML = '<div class="alert alert-amber small" style="margin-top:10px;margin-bottom:0;">' + esc(err.message || "Audit already requested or no credits remaining.") + '</div>';
          } else {
            showToast(ctx, (err && err.message) || "Could not request tutor audit.", "error");
          }
        });
      };
    }

    var nextCaseBtn = container.querySelector("#oet-rpt-next-case");
    if (nextCaseBtn) {
      nextCaseBtn.onclick = function () {
        _activeExamReport = null;
        var nextHash = st === "writing" ? "#/exams?subtest=writing" : st === "speaking" ? "#/exams?subtest=speaking" : "#/exams?subtest=lr";
        if (String(global.location.hash || "") === nextHash) renderExamCenter(ctx);
        else navigate(ctx, nextHash);
      };
    }

    var drillBtn = container.querySelector("#oet-rpt-drill");
    if (drillBtn) {
      drillBtn.onclick = function () {
        _activeExamReport = null;
        openStudioTarget(ctx, weakest);
      };
    }

    var clinicBtn = container.querySelector("#oet-rpt-clinic");
    if (clinicBtn) {
      clinicBtn.onclick = function () {
        _activeExamReport = null;
        getState(ctx).progressTab = "mistakes";
        navigate(ctx, "#/progress?tab=mistakes");
      };
    }

    var shareBtn = container.querySelector("#oet-rpt-share");
    if (shareBtn) {
      shareBtn.onclick = function () {
        generateAndShareOetCardPng(ctx, report);
      };
    }

    var backBtn = container.querySelector("#oet-rpt-back");
    if (backBtn && onBack) backBtn.onclick = onBack;

    container.querySelectorAll("[data-play-rec]").forEach(function (btn) {
      btn.onclick = function () {
        var rid = btn.getAttribute("data-play-rec");
        var slot = btn.closest("[data-rec-slot]") || btn.parentElement;
        loadAndEmbedRecording(ctx, rid, slot);
      };
    });
  }

  function loadAndEmbedRecording(ctx, recId, slotEl) {
    if (!recId || !slotEl) return;
    if (_signedRecCache[recId]) {
      slotEl.innerHTML = '<audio controls src="' + esc(_signedRecCache[recId]) + '" style="width:100%;max-width:340px;height:36px;"></audio>';
      return;
    }
    slotEl.innerHTML = '<span class="small muted">Loading private audio…</span>';
    api(ctx, "/api/v1/recordings/" + encodeURIComponent(recId) + "/url")
      .then(function (res) {
        var url = res && res.url;
        if (!url) throw new Error("Audio unavailable");
        _signedRecCache[recId] = url;
        slotEl.innerHTML = '<audio controls src="' + esc(url) + '" style="width:100%;max-width:340px;height:36px;"></audio>';
      })
      .catch(function () {
        slotEl.innerHTML = '<span class="small muted">Saved voice clip unavailable.</span>';
      });
  }

  /* ------------------------------------------------------------------------
   * PART 3: 4-TAB PROGRESS & MASTERY HUB (`renderProgress(ctx)` -> `#view-progress`)
   * ------------------------------------------------------------------------ */
  function readProgressTabFromHash() {
    var h = String(global.location.hash || "");
    var qIdx = h.indexOf("?");
    if (qIdx < 0) return null;
    try {
      var sp = new URLSearchParams(h.slice(qIdx + 1));
      var t = sp.get("tab");
      if (t === "overview" || t === "retention" || t === "history" || t === "mistakes") return t;
    } catch (_e) {}
    return null;
  }

  function syncMistakeBadges(count) {
    ["sidebarMistakeCount", "mobileMistakeCount"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.textContent = count > 0 ? String(count) : "";
      el.classList.toggle("hidden", count <= 0);
    });
  }

  function renderProgress(ctx) {
    ensureModuleStyles();
    ensureHashWatcher();
    _lastCtx = ctx || _lastCtx;
    if (_exam && (_exam.submitted || _exam.exited || String(global.location.hash || "").indexOf("#/exam/") !== 0)) {
      closeExamOverlay();
    }
    var rootEl = (ctx && ctx.rootEl) || document.getElementById("view-progress");
    if (!rootEl) return;

    var st = getState(ctx);
    var phase1 = isPhase1(ctx);
    var hashTab = (st.routeQuery && st.routeQuery.tab) || readProgressTabFromHash();
    if (hashTab && ["overview", "retention", "history", "mistakes"].indexOf(hashTab) >= 0) {
      st.progressTab = hashTab;
    }
    var tab = phase1 ? "history" : (st.progressTab || "overview");

    if (phase1) {
      rootEl.innerHTML =
        '<div class="oet-ep-root">' +
          '<div class="row-between" style="flex-wrap:wrap;gap:12px;">' +
            '<div>' +
              '<h1 class="page-title" style="margin:0;">Past Graded Letters &amp; Voice Recordings</h1>' +
              '<p class="page-sub" style="margin:4px 0 0;">Review your 0–500 Nursing Writing reports, Grade B rewrite diffs, voice roleplay playback &amp; human tutor audits.</p>' +
            '</div>' +
            '<button type="button" class="btn btn-primary btn-sm" id="oet-prog-share-png">Share Readiness Card (PNG)</button>' +
          '</div>' +
          '<div id="oet-phase1-audits-slot"></div>' +
          '<div id="oet-progress-tab-body"></div>' +
        '</div>';

      var p1Share = document.getElementById("oet-prog-share-png");
      if (p1Share) p1Share.onclick = function () { generateAndShareOetCardPng(ctx, null); };

      api(ctx, "/api/v1/tutor-audits", { skipPaywallModal: true })
        .then(function (auData) {
          var slot = document.getElementById("oet-phase1-audits-slot");
          if (!slot) return;
          var list = Array.isArray(auData && auData.audits) ? auData.audits : [];
          if (!list.length) return;
          slot.innerHTML =
            '<div class="card">' +
              '<div class="row-between" style="flex-wrap:wrap;gap:8px;margin-bottom:8px;">' +
                '<h2 class="section-title" style="margin:0;">Human OET Tutor Letter Audits (' + list.length + ')</h2>' +
                '<span class="chip chip-teal tabular">' + esc(String(auData.humanAuditsRemaining != null ? auData.humanAuditsRemaining : 0)) + ' credits left</span>' +
              '</div>' +
              '<div class="stack-xs">' +
                list.map(function (au) {
                  var done = au.status === "delivered";
                  return '<div class="audit-card">' +
                    '<div class="row-between" style="flex-wrap:wrap;gap:6px;">' +
                      '<strong class="small">' + esc(humanizePackOrAttemptTitle(au.caseId, "writing", ctx && ctx.examCatalog)) + '</strong>' +
                      '<span class="chip ' + (done ? "chip-emerald" : "chip-amber") + '">' + (done ? "Delivered · " + esc(au.tutorScoreBand || "Reviewed") : "In Review (24–48h)") + '</span>' +
                    '</div>' +
                    (done && au.tutorNotes ? '<div class="small" style="white-space:pre-wrap;">' + esc(au.tutorNotes) + '</div>' : '<div class="muted small">Requested ' + esc(fmtShortDate(au.requestedAt)) + '</div>') +
                  '</div>';
                }).join("") +
              '</div>' +
            '</div>';
        })
        .catch(function () {});

      renderHistoryTab(document.getElementById("oet-progress-tab-body"), ctx);
      return;
    }

    var dash = (ctx && ctx.dashboard) || {};
    var dueOpenCount = Number(dash.openMistakesCount != null ? dash.openMistakesCount : (Array.isArray(dash.mistakeQueue) ? dash.mistakeQueue.length : 0));
    var dueCheckCount = Array.isArray(dash.dueChecks) ? dash.dueChecks.length : 0;

    rootEl.innerHTML =
      '<div class="oet-ep-root">' +
        '<div class="row-between" style="flex-wrap:wrap;gap:12px;">' +
          '<div>' +
            '<h1 class="page-title" style="margin:0;">Progress &amp; Mastery</h1>' +
            '<p class="page-sub" style="margin:4px 0 0;">Independent 0–500 regulator readiness, 7-day held-out retention, mock history &amp; Leitner Mistake Clinic.</p>' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-sm" id="oet-prog-share-png">Share Readiness Card (PNG)</button>' +
        '</div>' +
        '<div class="progress-tabs" role="tablist" aria-label="Progress sections">' +
          '<button type="button" role="tab" class="progress-tab' + (tab === "overview" ? " active" : "") + '" data-prog-tab="overview" aria-selected="' + (tab === "overview") + '">Overview</button>' +
          '<button type="button" role="tab" class="progress-tab' + (tab === "retention" ? " active" : "") + '" data-prog-tab="retention" aria-selected="' + (tab === "retention") + '">Retention &amp; Checks' + (dueCheckCount > 0 ? '<span class="progress-tab-count" style="background:#0d736a;">' + dueCheckCount + '</span>' : '') + '</button>' +
          '<button type="button" role="tab" class="progress-tab' + (tab === "history" ? " active" : "") + '" data-prog-tab="history" aria-selected="' + (tab === "history") + '">History</button>' +
          '<button type="button" role="tab" class="progress-tab' + (tab === "mistakes" ? " active" : "") + '" data-prog-tab="mistakes" aria-selected="' + (tab === "mistakes") + '">Mistake Clinic' + (dueOpenCount > 0 ? '<span class="progress-tab-count">' + dueOpenCount + '</span>' : '') + '</button>' +
        '</div>' +
        '<div id="oet-progress-tab-body"></div>' +
      '</div>';

    var shareBtn = document.getElementById("oet-prog-share-png");
    if (shareBtn) {
      shareBtn.onclick = function () { generateAndShareOetCardPng(ctx, null); };
    }

    rootEl.querySelectorAll("[data-prog-tab]").forEach(function (btn) {
      btn.onclick = function () {
        var nextTab = btn.getAttribute("data-prog-tab") || "overview";
        if (nextTab !== "mistakes") {
          cancelSprintVoiceWork();
        }
        st.progressTab = nextTab;
        navigate(ctx, "#/progress?tab=" + encodeURIComponent(nextTab));
      };
    });

    if (tab !== "mistakes") {
      cancelSprintVoiceWork();
    }

    var body = document.getElementById("oet-progress-tab-body");
    if (tab === "retention") renderRetentionTab(body, ctx);
    else if (tab === "history") renderHistoryTab(body, ctx);
    else if (tab === "mistakes") renderMistakeClinicTab(body, ctx);
    else renderProgressOverviewTab(body, ctx);
  }

  /* ---- TAB 1: OVERVIEW (Independent Subtest 0–500 Trajectory, Regulator Readiness & 12-Node Matrix) ---- */
  function buildOetTrajectorySvg(points, floorScore, subtestName) {
    var w = 640, h = 220, padL = 46, padR = 26, padT = 20, padB = 34;
    var plotW = w - padL - padR;
    var plotH = h - padT - padB;
    var yMin = 0, yMax = 500;
    var yFor = function (sc) {
      var clamped = Math.max(yMin, Math.min(yMax, Number(sc) || 0));
      return padT + plotH - ((clamped - yMin) / (yMax - yMin)) * plotH;
    };

    var ticks = [100, 200, 300, 350, 450, 500].map(function (t) {
      var y = yFor(t).toFixed(1);
      return '<line x1="' + padL + '" y1="' + y + '" x2="' + (w - padR) + '" y2="' + y + '" stroke="#e2e8f0" stroke-width="1"/>' +
        '<text x="' + (padL - 8) + '" y="' + (Number(y) + 4) + '" text-anchor="end" font-size="10.5" font-weight="700" fill="#64748b">' + t + '</text>';
    }).join("");

    var tY = yFor(floorScore).toFixed(1);
    var targetLine =
      '<line x1="' + padL + '" y1="' + tY + '" x2="' + (w - padR) + '" y2="' + tY + '" stroke="#0d736a" stroke-width="2" stroke-dasharray="6 4"/>' +
      '<rect x="' + (w - padR - 104) + '" y="' + (Number(tY) - 18) + '" width="104" height="17" rx="6" fill="#ecfdf5" stroke="#86efac"/>' +
      '<text x="' + (w - padR - 52) + '" y="' + (Number(tY) - 6) + '" text-anchor="middle" font-size="10.5" font-weight="800" fill="#065f46">Floor: ' + floorScore + "</text>";

    if (!points.length) {
      return '<svg class="trajectory-svg" viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="' + esc(subtestName) + ' score trajectory">' +
        ticks + targetLine +
        '<text x="' + (w / 2) + '" y="' + (h / 2 + 8) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#64748b">Complete a ' + esc(subtestName) + ' drill or mock to plot your 0–500 climb</text>' +
      "</svg>";
    }

    var coords = points.map(function (pt, idx) {
      var x = points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;
      return { x: x, y: yFor(pt.score), pt: pt };
    });

    var polyHtml = coords.length > 1
      ? '<polyline fill="none" stroke="#0284c7" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="' + coords.map(function (c) { return c.x.toFixed(1) + "," + c.y.toFixed(1); }).join(" ") + '"/>'
      : "";

    var dotsHtml = coords.map(function (c) {
      var isMock = c.pt.kind === "mock";
      return "<g>" +
        '<circle cx="' + c.x.toFixed(1) + '" cy="' + c.y.toFixed(1) + '" r="6" fill="' + (isMock ? "#0284c7" : "#ffffff") + '" stroke="' + (isMock ? "#ffffff" : "#7c3aed") + '" stroke-width="2.5"><title>' + esc(c.pt.label + ": " + c.pt.score + "/500") + "</title></circle>" +
        '<text x="' + c.x.toFixed(1) + '" y="' + Math.max(14, c.y - 11).toFixed(1) + '" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">' + c.pt.score + "</text>" +
        '<text x="' + c.x.toFixed(1) + '" y="' + (h - 10) + '" text-anchor="middle" font-size="10.5" fill="#64748b">' + esc(c.pt.label.slice(0, 12)) + "</text>" +
      "</g>";
    }).join("");

    return '<svg class="trajectory-svg" viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="' + esc(subtestName) + ' score trajectory">' +
      ticks + targetLine + polyHtml + dotsHtml +
    "</svg>";
  }

  function renderProgressOverviewTab(container, ctx) {
    if (!container) return;
    var st = getState(ctx);
    var d = (ctx && ctx.dashboard) || {};
    var cr = d.continuousReadiness || {};
    var subtests = cr.subtests || {};
    var regRule = d.regulatorRule || {};
    var activeSub = OET_SUBTESTS.indexOf(st.progressSubtest) >= 0 ? st.progressSubtest : (cr.weakestSubtest || "listening");
    var subInfo = subtests[activeSub] || {};
    var floor = subInfo.floor || (regRule.minScores && regRule.minScores[activeSub]) || 350;

    var snaps = Array.isArray(d.readinessSnapshots) ? d.readinessSnapshots : [];
    var scoreHistory = Array.isArray(d.scoreHistory) ? d.scoreHistory : [];
    var points = [];

    snaps.forEach(function (s) {
      var val = s.subtestScores && s.subtestScores[activeSub];
      if (typeof val === "number" && val > 0) {
        points.push({ kind: "snapshot", label: fmtShortDate(s.snapshotDate), score: val });
      }
    });
    scoreHistory.forEach(function (h, idx) {
      if (h.subtest === activeSub && typeof h.scaledScore === "number") {
        points.push({ kind: "mock", label: (h.mode === "full" ? "Full" : "Sprint") + " #" + (idx + 1), score: h.scaledScore });
      }
    });
    if (!points.length && typeof subInfo.score === "number") {
      points.push({ kind: "snapshot", label: "Current", score: subInfo.score });
    }

    var subPillsHtml = OET_SUBTESTS.map(function (s) {
      var inf = subtests[s] || {};
      var lbl = capitalize(s) + (typeof inf.score === "number" ? " (" + inf.score + ")" : "");
      return '<button type="button" class="seg-btn' + (activeSub === s ? " active" : "") + '" data-prog-sub="' + s + '">' + esc(lbl) + "</button>";
    }).join("");

    var readinessCardsHtml = OET_SUBTESTS.map(function (s) {
      var inf = subtests[s] || {};
      var fl = inf.floor || (regRule.minScores && regRule.minScores[s]) || 350;
      var sc = typeof inf.score === "number" ? inf.score : null;
      var met = Boolean(inf.floorMet);
      var pct = sc !== null ? Math.min(100, Math.round((sc / 500) * 100)) : 0;
      var confTxt = inf.confidence === "high" ? "High confidence" : inf.confidence === "moderate" ? "Moderate" : inf.confidence === "provisional" ? "Provisional (drills)" : "Untested";
      return '<article class="card" style="margin:0;">' +
        '<div class="row-between" style="margin-bottom:6px;"><strong style="font-family:var(--font-display);">' + esc(capitalize(s)) + '</strong>' +
          '<span class="chip ' + (sc === null ? "chip-neutral" : met ? "chip-emerald" : "chip-amber") + '">' + (sc === null ? "Untested" : met ? "Floor Met" : "-" + (fl - sc) + " pts") + '</span></div>' +
        '<div style="font-size:26px;font-weight:800;font-family:var(--font-display);font-variant-numeric:tabular-nums;">' + (sc !== null ? sc : "—") + ' <span class="small muted">/ 500 · Floor ' + fl + '</span></div>' +
        '<div class="progress-bar" style="height:7px;margin:8px 0;"><div style="height:100%;width:' + pct + '%;background:' + (met ? "#10b981" : "#0284c7") + ';"></div></div>' +
        '<div class="small muted">' + esc(confTxt) + (inf.ciLow != null && inf.ciHigh != null ? " · Range " + inf.ciLow + "–" + inf.ciHigh : "") + '</div>' +
      '</article>';
    }).join("");

    var skillNodes = Array.isArray(d.skillNodes) ? d.skillNodes : [];
    var nodesHtml = skillNodes.map(function (n) {
      var meta = OET_NODE_META[n.id] || {};
      var studioSlug = meta.studio || n.recommendedStudio || "clinical-cycles";
      var chipCls = n.status === "ready" ? "chip-emerald" : n.status === "needs_focus" ? "chip-rose" : n.status === "developing" ? "chip-amber" : "chip-neutral";
      var statusLbl = n.status === "ready" ? "Ready" : n.status === "needs_focus" ? "Needs Focus" : n.status === "developing" ? "Developing" : "Untested";
      return '<div class="list-row">' +
        '<div style="min-width:200px;flex:1;">' +
          '<div class="row" style="gap:7px;flex-wrap:wrap;">' +
            '<strong class="small">' + esc(n.label || (meta.label || n.id)) + '</strong>' +
            '<span class="chip ' + chipCls + '">' + esc(statusLbl) + '</span>' +
            (n.openMistakes > 0 ? '<span class="chip chip-amber">' + n.openMistakes + ' open mistake' + (n.openMistakes === 1 ? "" : "s") + '</span>' : '') +
          '</div>' +
          '<div class="muted small">' + (n.score !== null ? "Current estimate: " + n.score + "/500" : "No signals yet") + '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-outline btn-sm" data-node-studio="' + esc(studioSlug) + '" data-node-focus="' + esc(n.recommendedStudio || "") + '">Practice &rarr;</button>' +
      '</div>';
    }).join("");

    container.innerHTML =
      '<div class="stack-md">' +
        '<section class="card">' +
          '<div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:10px;">' +
            '<div>' +
              '<div class="small muted" style="font-weight:700;text-transform:uppercase;">Independent Subtest Trajectory (Zero Cross-Skill Blend)</div>' +
              '<h2 class="section-title" style="margin:2px 0 0;">' + esc(capitalize(activeSub)) + " Climb Toward Floor " + floor + '</h2>' +
            '</div>' +
            '<div class="segmented" role="group" aria-label="Select subtest trajectory">' + subPillsHtml + '</div>' +
          '</div>' +
          '<div class="trajectory-svg-wrap">' + buildOetTrajectorySvg(points, floor, capitalize(activeSub)) + '</div>' +
          '<div class="row" style="flex-wrap:wrap;gap:8px;margin-top:8px;">' +
            '<span class="chip chip-blue">Solid dots: Exam Mocks / Sprints</span>' +
            '<span class="chip chip-violet">Ringed dots: Daily Readiness Snapshots</span>' +
            '<span class="chip chip-emerald">Dashed line: ' + esc(cr.regulatorLabel || "Regulator") + ' Floor (' + floor + ')</span>' +
          '</div>' +
        '</section>' +

        '<section class="card">' +
          '<div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:12px;">' +
            '<div>' +
              '<h2 class="section-title" style="margin:0;">4-Subtest Regulator Readiness (' + esc(String(cr.subtestsReadyCount || 0)) + '/4 Met)</h2>' +
              '<div class="small muted">' + esc(cr.verdict || "Complete drills or sprints to project your readiness date.") + '</div>' +
            '</div>' +
            '<span class="chip chip-teal">' + esc(cr.sittingRule === "single_sitting" ? "Single Sitting Required" : "2-Sitting Clubbing (12m)") + " · " + esc(formatOetAtHome({ id: regRule.id || cr.regulatorId, acceptsOetAtHome: cr.acceptsOetAtHome })) + '</span>' +
          '</div>' +
          '<div class="grid-4" style="margin-bottom:12px;">' + readinessCardsHtml + '</div>' +
          '<div class="alert alert-blue small" style="margin-bottom:0;"><strong>Regulator Guidance:</strong> ' + esc(cr.clubbingAdvice || regRule.clubbingNote || "") + '</div>' +
        '</section>' +

        '<section class="card">' +
          '<div class="row-between" style="margin-bottom:8px;">' +
            '<div><h2 class="section-title" style="margin:0;">12-Node Clinical Skill Matrix</h2><div class="muted small">Direct jump links into targeted Learn Studios.</div></div>' +
          '</div>' +
          '<div>' + (nodesHtml || '<div class="muted small">Skill nodes appear once dashboard signals load.</div>') + '</div>' +
        '</section>' +
      '</div>';

    container.querySelectorAll("[data-prog-sub]").forEach(function (b) {
      b.onclick = function () {
        st.progressSubtest = b.getAttribute("data-prog-sub") || "listening";
        renderProgressOverviewTab(container, ctx);
      };
    });

    container.querySelectorAll("[data-node-studio]").forEach(function (b) {
      b.onclick = function () {
        openStudioTarget(ctx, {
          studio: b.getAttribute("data-node-studio"),
          focus: b.getAttribute("data-node-focus")
        });
      };
    });
  }

  /* ---- TAB 2: RETENTION & CHECKS (topicStandings + dueChecks + confidentErrors) ---- */
  function renderRetentionTab(container, ctx) {
    if (!container) return;
    var d = (ctx && ctx.dashboard) || {};
    var summary = d.topicStandingsSummary || {};
    var topics = Array.isArray(d.topicStandingsList) ? d.topicStandingsList : [];
    var dueChecks = Array.isArray(d.dueChecks) ? d.dueChecks : [];
    var confidentErrors = Array.isArray(d.confidentErrors) ? d.confidentErrors : [];

    var standingBadge = function (t) {
      if (t.isHeld || t.learnedStanding === "held") return { cls: "chip-emerald", txt: "Held (7d+)" };
      if (t.learnedStanding === "on_track") return { cls: "chip-teal", txt: "On Track" };
      if (t.learnedStanding === "to_check") return { cls: "chip-amber", txt: "Due 24h+ Check" };
      if (t.learnedStanding === "unsteady") return { cls: "chip-rose", txt: "Unsteady" };
      if (t.status === "learned" || t.attempts > 0) return { cls: "chip-blue", txt: "Learning" };
      return { cls: "chip-neutral", txt: "Not started" };
    };

    var dueHtml = dueChecks.length
      ? dueChecks.map(function (chk, idx) {
          var meta = OET_NODE_META[chk.node] || {};
          return '<div class="list-row">' +
            '<div style="min-width:220px;flex:1;">' +
              '<div class="row" style="gap:7px;flex-wrap:wrap;">' +
                '<strong class="small">' + esc(chk.title || (meta.label || "Clinical Understanding Check")) + '</strong>' +
                '<span class="chip chip-amber">' + esc(chk.proof === "resist" ? "Resist Myth" : "Apply Rule") + '</span>' +
                (chk.dueReason ? '<span class="chip chip-neutral">' + esc(chk.dueReason) + '</span>' : '') +
              '</div>' +
              '<div class="muted small">' + esc(meta.label || capitalize(chk.subtest || "Clinical")) + ' · Isolated delayed verification</div>' +
            '</div>' +
            '<button type="button" class="btn btn-primary btn-sm" data-run-held-check="' + idx + '">Start Check &rarr;</button>' +
          '</div>';
        }).join("")
      : '<div class="small muted">No 24h+ or 7-day held-out checks are overdue right now. Complete a Clinical Cycle in Learn Studio and return 24 hours later to verify durable retention.</div>';

    var confErrHtml = confidentErrors.length
      ? confidentErrors.map(function (err) {
          var meta = OET_NODE_META[err.node] || {};
          return '<div class="list-row">' +
            '<div style="min-width:220px;flex:1;">' +
              '<div class="row" style="gap:7px;flex-wrap:wrap;">' +
                '<strong class="small">' + esc(meta.label || capitalize(err.node || "Clinical Topic")) + '</strong>' +
                '<span class="chip chip-rose">' + Math.round(Number(err.confidence || 0.9) * 100) + '% confident error</span>' +
              '</div>' +
              '<div class="muted small">' + esc(err.misconception || err.prompt || "High-certainty misconception queued for cycle re-teaching") + '</div>' +
            '</div>' +
            '<button type="button" class="btn btn-amber btn-sm" data-relearn-node="' + esc(err.node) + '">Re-learn Cycle &rarr;</button>' +
          '</div>';
        }).join("")
      : '<div class="small muted">Zero high-confidence misconceptions open!</div>';

    var topicsHtml = topics.map(function (t) {
      var meta = OET_NODE_META[t.node] || {};
      var badge = standingBadge(t);
      var hm = t.howMuch || {};
      var heldTxt = t.heldProgress ? (t.heldProgress.have + "/" + t.heldProgress.need + " held confirmations") : "";
      var proofTxt = (t.metProofs && t.metProofs.length ? "Met: " + t.metProofs.join(", ") : "") +
        (t.missingProofs && t.missingProofs.length ? (t.metProofs && t.metProofs.length ? " · " : "") + "Needs: " + t.missingProofs.join(", ") : "");
      var gainTxt = hm.beforeRate != null && hm.afterRate != null
        ? "Gain: " + Math.round(hm.beforeRate * 100) + "% -> " + Math.round(hm.afterRate * 100) + "%" + (hm.retention7d != null ? " · 7d: " + Math.round(hm.retention7d * 100) + "%" : "")
        : "";
      return '<div class="list-row">' +
        '<div style="min-width:220px;flex:1;">' +
          '<div class="row" style="gap:7px;flex-wrap:wrap;">' +
            '<strong class="small">' + esc(meta.label || t.node) + '</strong>' +
            '<span class="chip ' + badge.cls + '">' + esc(badge.txt) + '</span>' +
            (t.masteryPct !== null ? '<span class="chip chip-neutral">' + t.masteryPct + '% mastery</span>' : '') +
          '</div>' +
          '<div class="muted small">' + esc([heldTxt, proofTxt, gainTxt].filter(Boolean).join(" · ") || "Not started yet — complete the 6-stage Clinical Cycle.") + '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-outline btn-sm" data-open-cycle="' + esc(t.node) + '">Open Cycle &rarr;</button>' +
      '</div>';
    }).join("");

    container.innerHTML =
      '<div class="stack-md">' +
        '<div class="grid-4">' +
          '<div class="card" style="margin:0;"><div class="small muted">Topics Held (7d+)</div><div style="font-size:24px;font-weight:800;font-family:var(--font-display);color:#047857;">' + esc(String(summary.heldCount || 0)) + ' / ' + esc(String(summary.totalNodes || 12)) + '</div></div>' +
          '<div class="card" style="margin:0;"><div class="small muted">On Track</div><div style="font-size:24px;font-weight:800;font-family:var(--font-display);color:#0284c7;">' + esc(String(summary.onTrackCount || 0)) + '</div></div>' +
          '<div class="card" style="margin:0;"><div class="small muted">Understanding Verified</div><div style="font-size:24px;font-weight:800;font-family:var(--font-display);">' + esc(String(summary.understandingLearntCount || 0)) + '</div></div>' +
          '<div class="card" style="margin:0;"><div class="small muted">Due Checks Now</div><div style="font-size:24px;font-weight:800;font-family:var(--font-display);color:#b45309;">' + dueChecks.length + '</div></div>' +
        '</div>' +
        '<section class="card"><h3 class="section-title" style="margin:0 0 8px;">Due 24h+ &amp; 7-Day Held-Out Checks</h3>' + dueHtml + '</section>' +
        '<section class="card"><h3 class="section-title" style="margin:0 0 8px;">High-Confidence Misconception Queue</h3>' + confErrHtml + '</section>' +
        '<section class="card"><h3 class="section-title" style="margin:0 0 8px;">All 12 Clinical Topics (Not Started &rarr; Held)</h3>' + topicsHtml + '</section>' +
      '</div>';

    container.querySelectorAll("[data-run-held-check]").forEach(function (btn) {
      btn.onclick = function () {
        var idx = Number(btn.getAttribute("data-run-held-check"));
        var chk = dueChecks[idx];
        if (!chk) return;
        if (ctx && typeof ctx.openHeldOutCheckModal === "function") {
          ctx.openHeldOutCheckModal(chk);
        } else {
          showToast(ctx, "Held-out check: " + (chk.title || chk.id), "info");
        }
      };
    });

    container.querySelectorAll("[data-relearn-node], [data-open-cycle]").forEach(function (btn) {
      btn.onclick = function () {
        var node = btn.getAttribute("data-relearn-node") || btn.getAttribute("data-open-cycle");
        openStudioTarget(ctx, { node: node, studio: "clinical-cycles", focus: "cycle" });
      };
    });
  }

  /* ---- TAB 3: HISTORY (Past Exam Reports + Unlocked Transcripts & Turn Audio) ---- */
  function renderHistoryTab(container, ctx) {
    if (!container) return;
    var st = getState(ctx);
    var d = (ctx && ctx.dashboard) || {};
    var attempts = Array.isArray(d.recentAttempts) ? d.recentAttempts : [];
    var filter = st.historyFilter || "all";

    if (st.selectedHistoryReport) {
      var sel = st.selectedHistoryReport;
      renderCompletedReportView(container, sel.report, sel.label, sel.subtest, sel.mode, ctx, function () {
        st.selectedHistoryReport = null;
        renderHistoryTab(container, ctx);
      });
      return;
    }

    var filtered = attempts.filter(function (a) {
      return filter === "all" || a.subtest === filter;
    });

    var filterBar =
      '<div class="segmented" role="tablist" aria-label="Filter attempt history">' +
        ["all", "reading", "listening", "writing", "speaking"].map(function (f) {
          return '<button type="button" class="seg-btn' + (filter === f ? " active" : "") + '" data-hist-filter="' + f + '">' + (f === "all" ? "All" : capitalize(f)) + "</button>";
        }).join("") +
      '</div>';

    var rowsHtml = filtered.length
      ? filtered.map(function (a) {
          var title = humanizePackOrAttemptTitle(a.itemId, a.subtest, ctx && ctx.examCatalog);
          var passed = Boolean(a.passed || Number(a.scaledScore || 0) >= 350);
          var recs = Array.isArray(a.recordingIds) ? a.recordingIds : [];
          var isPaperOcr = a.subtest === "writing" && a.inputMode === "handwritten_ocr";
          var modeLabel = isPaperOcr
            ? (a.mode === "practice" ? "Instant Paper" : "Paper OCR")
            : (a.mode === "full" ? "Full Mock" : a.mode === "practice" ? "Practice" : "Quick Sprint");
          var chipCls = isPaperOcr ? "chip-amber" : (a.mode === "full" ? "chip-violet" : "chip-teal");
          return '<div class="list-row">' +
            '<div style="min-width:220px;flex:1;">' +
              '<div class="row" style="gap:7px;flex-wrap:wrap;">' +
                '<span class="chip ' + chipCls + '">' + esc(capitalize(a.subtest) + " · " + modeLabel) + '</span>' +
                '<strong class="small">' + esc(title) + '</strong>' +
              '</div>' +
              '<div class="muted small">' + esc(fmtShortDate(a.createdAt)) + " · " + esc(String(a.rawTotal)) + "/" + esc(String(a.fullMarks)) + " raw" + (recs.length ? " · " + recs.length + " saved voice clip(s)" : "") + '</div>' +
            '</div>' +
            '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
              '<span class="chip ' + (passed ? "chip-emerald" : "chip-amber") + '" style="font-weight:800;">' + esc(String(a.scaledScore)) + "/500 (" + esc(a.band) + ")</span>" +
              '<button type="button" class="btn btn-outline btn-sm" data-open-report="' + esc(a.id) + '" data-open-sub="' + esc(a.subtest) + '" data-open-mode="' + esc(a.mode || "quick") + '" data-open-title="' + esc(title) + '">View Report</button>' +
            '</div>' +
          '</div>';
        }).join("")
      : '<div class="card" style="text-align:center;padding:28px 18px;"><h3 style="margin:0 0 6px;">No completed exam reports yet</h3><p class="muted small" style="margin:0 0 14px;">Complete a Quick Sprint or Full Mock to unlock full transcripts, rationales, and Writing rewrite diffs.</p><button type="button" class="btn btn-primary btn-sm" id="oet-hist-go-exams">Go to Exam Center &rarr;</button></div>';

    container.innerHTML =
      '<div class="stack-sm">' +
        '<div class="card"><div class="row-between" style="flex-wrap:wrap;gap:10px;"><div><h2 class="section-title" style="margin:0;">Exam &amp; Sprint History</h2><div class="muted small">Inspect past reports, unlocked transcripts, and recorded speaking turns.</div></div>' + filterBar + '</div></div>' +
        (filtered.length ? '<div class="card">' + rowsHtml + '</div>' : rowsHtml) +
      '</div>';

    var goEx = document.getElementById("oet-hist-go-exams");
    if (goEx) goEx.onclick = function () { navigate(ctx, "#/exams"); };

    container.querySelectorAll("[data-hist-filter]").forEach(function (btn) {
      btn.onclick = function () {
        st.historyFilter = btn.getAttribute("data-hist-filter") || "all";
        renderHistoryTab(container, ctx);
      };
    });

    container.querySelectorAll("[data-open-report]").forEach(function (btn) {
      btn.onclick = function () {
        var eid = btn.getAttribute("data-open-report");
        var sub = btn.getAttribute("data-open-sub");
        var mode = btn.getAttribute("data-open-mode");
        var title = btn.getAttribute("data-open-title");
        btn.disabled = true;
        var cached = _reportCache[eid];
        var req = cached ? Promise.resolve(cached) : api(ctx, "/api/v1/exams/" + encodeURIComponent(eid) + "/report");
        req.then(function (rep) {
          _reportCache[eid] = rep;
          st.selectedHistoryReport = { report: rep, label: title, subtest: sub, mode: mode };
          renderHistoryTab(container, ctx);
        }).catch(function () {
          btn.disabled = false;
          var fallbackAttempt = attempts.find(function (x) { return x.id === eid; });
          if (fallbackAttempt) {
            st.selectedHistoryReport = {
              report: Object.assign({ examId: eid, attemptId: eid, items: [], criteria: [], roleplayReports: [] }, fallbackAttempt),
              label: title,
              subtest: sub,
              mode: mode
            };
            renderHistoryTab(container, ctx);
          } else {
            showToast(ctx, "Report not available for this legacy drill.", "error");
          }
        });
      };
    });
  }

  /* ---- TAB 4: MISTAKE CLINIC (Leitner Box 1-4 + Fix 5 Now Sprint + Studio Jump) ---- */
  function evaluateClientRepair(mistake, responseText, pickedKey) {
    var rp = mistake.repairPayload || {};
    var mode = rp.mode || "typed";
    var expected = String(rp.expected || mistake.correction || "").trim();
    if (mode === "choice") {
      var passedChoice = String(pickedKey || "").trim().toUpperCase() === expected.toUpperCase();
      return {
        passed: passedChoice,
        message: passedChoice
          ? "Exact right clinical call! " + (rp.explanation || mistake.explanation || "")
          : "Expected '" + expected + "'. " + (rp.explanation || mistake.explanation || "")
      };
    }
    var given = String(responseText || "").trim();
    if (!given) return { passed: false, message: "Enter or speak your clinical correction first." };
    var norm = function (s) { return s.toLowerCase().replace(/[^a-z0-9\s%/.]/g, " ").replace(/\s+/g, " ").trim(); };
    var gNorm = norm(given);
    var eNorm = norm(expected);
    if (gNorm === eNorm || (eNorm.length >= 4 && gNorm.indexOf(eNorm) >= 0)) {
      return { passed: true, message: "Spot on! " + (rp.explanation || mistake.explanation || "") };
    }
    var stop = { the: 1, a: 1, an: 1, to: 1, of: 1, in: 1, for: 1, and: 1, or: 1, is: 1, it: 1, you: 1, your: 1, that: 1 };
    var tokens = eNorm.split(" ").filter(function (w) { return w.length >= 3 && !stop[w]; });
    var hits = tokens.filter(function (t) { return gNorm.indexOf(t) >= 0; }).length;
    var ratio = tokens.length ? hits / tokens.length : (gNorm.length >= 4 ? 1 : 0);
    var passed = mode === "spoken" ? ratio >= 0.45 : ratio >= 0.72;
    return {
      passed: passed,
      message: passed
        ? "Good clinical phrasing! Reference: \"" + expected + "\""
        : "Compare with reference: \"" + expected + "\" — " + (rp.explanation || mistake.explanation || "")
    };
  }

  function renderMistakeClinicTab(container, ctx) {
    var st = getState(ctx);
    if (isPhase1(ctx) || st.progressTab !== "mistakes" || (st.view && st.view !== "progress")) return;
    if (!container || !container.isConnected) {
      container = document.getElementById("oet-progress-tab-body");
    }
    if (!container || !container.isConnected) return;
    var d = (ctx && ctx.dashboard) || {};

    if (!_mistakesCache && !st._loadingMistakes) {
      st._loadingMistakes = true;
      api(ctx, "/api/v1/learn/mistakes")
        .then(function (res) {
          _mistakesCache = res;
          st._loadingMistakes = false;
          if (!isPhase1(ctx) && st.progressTab === "mistakes" && (!st.view || st.view === "progress")) {
            var liveBody = document.getElementById("oet-progress-tab-body");
            if (liveBody && liveBody.isConnected) renderMistakeClinicTab(liveBody, ctx);
          }
        })
        .catch(function () {
          st._loadingMistakes = false;
        });
    }

    var openList = (_mistakesCache && _mistakesCache.open) || (Array.isArray(d.mistakeQueue) ? d.mistakeQueue : []);
    var masteredList = (_mistakesCache && _mistakesCache.repaired) || [];
    var showMastered = Boolean(st.mistakeShowMastered);
    var subFilter = st.mistakeSubtestFilter || "all";
    var catFilter = st.mistakeCategoryFilter || "all";

    var pool = showMastered ? openList.concat(masteredList) : openList;
    var categories = [];
    pool.forEach(function (m) {
      var lbl = m.categoryLabel || "Clinical Focus";
      if (categories.indexOf(lbl) < 0) categories.push(lbl);
    });

    var filtered = pool.filter(function (m) {
      if (subFilter !== "all" && m.subtest !== subFilter) return false;
      if (catFilter !== "all" && (m.categoryLabel || "Clinical Focus") !== catFilter) return false;
      return true;
    });

    var sprintPool = openList.slice().sort(function (a, b) {
      if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
      return Number(a.box || 1) - Number(b.box || 1);
    });

    var sprintHtml = "";
    if (_sprint.celebrating) {
      sprintHtml =
        '<div class="alert alert-green row-between" style="flex-wrap:wrap;gap:10px;">' +
          '<div><strong>Fix-5 Leitner Sprint Cleared! +' + (_sprint.xpEarned || 10) + ' XP</strong><div class="small">Reviewed ' + _sprint.completedCount + ' item(s) — spaced intervals updated.</div></div>' +
          '<button type="button" class="btn btn-primary btn-sm" id="oet-sprint-done">Done</button>' +
        '</div>';
    } else if (_sprint.active && _sprint.queue.length > 0) {
      var cur = _sprint.queue[_sprint.index];
      var rp = cur.repairPayload || {};
      var mode = rp.mode || "typed";
      var dots = _sprint.queue.map(function (_, qi) {
        return '<span class="drill-dot ' + (qi < _sprint.index ? "done" : qi === _sprint.index ? "current" : "") + '"></span>';
      }).join("");

      var inputHtml = "";
      if (mode === "choice" && Array.isArray(rp.options)) {
        inputHtml = '<div class="choice-list">' + rp.options.map(function (o) {
          return '<button type="button" class="choice-btn" data-sprint-choice="' + esc(o.key) + '"><strong>' + esc(o.key) + "</strong><span>" + esc(o.text) + "</span></button>";
        }).join("") + "</div>";
      } else if (mode === "spoken" && !_sprint.typeFallback) {
        var hasVoiceRetry = Boolean(_sprint.pendingVoiceRetry && cur && _sprint.pendingVoiceRetry.mistakeId === cur.id && !_sprint.lastFeedback);
        var voiceRetryDisabled = _sprint.transcribing || _sprint.recording || _sprint.stopping;
        var voiceRetryHtml = hasVoiceRetry
          ? '<div class="sp-turn-retry-banner" id="oet-sprint-voice-retry-banner" role="alert">' +
              '<div class="sp-turn-retry-copy"><strong>Voice recording saved:</strong> ' + esc(_sprint.pendingVoiceRetry.errorMessage || "Connection issue — tap Retry to transcribe without re-recording.") + '</div>' +
              '<div class="sp-turn-retry-actions">' +
                '<button type="button" class="btn btn-amber btn-sm" id="oet-sprint-retry-voice"' + (voiceRetryDisabled ? " disabled" : "") + '>Retry Voice Transcription</button>' +
                '<button type="button" class="btn btn-outline btn-sm" id="oet-sprint-discard-voice"' + (voiceRetryDisabled ? " disabled" : "") + '>Discard</button>' +
              '</div>' +
            '</div>'
          : "";
        var sprintMicStatus = _sprint.transcribing
          ? "Transcribing your voice…"
          : _sprint.stopping
            ? "Finishing recording…"
            : _sprint.recording
              ? "Listening — tap mic to finish"
              : "Tap mic &amp; speak the clinical phrasing clearly";
        inputHtml =
          '<div class="stack-xs">' +
            '<div class="row" style="gap:10px;">' +
              '<button type="button" class="mic-orb' + (_sprint.recording ? " recording" : "") + '" id="oet-sprint-mic" aria-label="Speak repair answer"' + ((_sprint.transcribing || _sprint.stopping) ? " disabled" : "") + '>' +
                '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>' +
              '</button>' +
              '<div><div class="small" style="font-weight:700;">' + sprintMicStatus + '</div><div class="muted small">' + esc(rp.hint || "") + '</div></div>' +
            '</div>' +
            voiceRetryHtml +
            '<button type="button" class="btn btn-ghost btn-sm" id="oet-sprint-type-toggle" style="align-self:flex-start;">Type instead</button>' +
          '</div>';
      } else {
        inputHtml =
          '<form id="oet-sprint-form" class="row" style="gap:8px;flex-wrap:wrap;">' +
            '<input type="text" class="input-area" id="oet-sprint-input" style="flex:1;min-width:220px;" placeholder="Type exact clinical fix…" value="' + esc(_sprint.spokenDraft || "") + '" autocomplete="off" />' +
            '<button type="submit" class="btn btn-primary btn-sm">Check &amp; Advance</button>' +
            (mode === "spoken" ? '<button type="button" class="btn btn-ghost btn-sm" id="oet-sprint-mic-toggle">Use mic</button>' : '') +
          '</form>';
      }

      sprintHtml =
        '<section class="drill-panel">' +
          '<div class="row-between" style="margin-bottom:10px;flex-wrap:wrap;gap:8px;">' +
            '<div class="row" style="gap:8px;"><span class="chip chip-blue">Fix-5 Leitner Sprint</span><strong class="small">Item ' + (_sprint.index + 1) + " of " + _sprint.queue.length + '</strong><span class="chip chip-neutral">Box ' + (cur.box || 1) + '</span></div>' +
            '<div class="row" style="gap:8px;"><div class="drill-dots">' + dots + '</div><button type="button" class="btn btn-outline btn-sm" data-hear-phrase="' + esc(cur.correction || rp.expected || "") + '">Hear Target</button><button type="button" class="btn btn-ghost btn-sm" id="oet-sprint-exit">Exit</button></div>' +
          '</div>' +
          '<p style="font-weight:700;font-size:15px;margin:0 0 6px;white-space:pre-line;">' + esc(rp.prompt || cur.title) + '</p>' +
          '<div class="muted small" style="margin-bottom:10px;">' + esc(rp.hint || cur.explanation || "") + '</div>' +
          '<div class="certainty-bar" style="margin-bottom:10px;">' +
            '<span class="small muted" style="font-weight:700;">Confidence:</span>' +
            CERTAINTY_STEPS.map(function (c) {
              return '<button type="button" class="certainty-chip' + (_sprint.certainty === c.value ? " selected" : "") + '" data-sprint-cert="' + c.value + '">' + esc(c.label) + "</button>";
            }).join("") +
          '</div>' +
          inputHtml +
          (_sprint.lastFeedback
            ? '<div class="alert ' + (_sprint.lastFeedback.passed ? "alert-green" : "alert-amber") + '" style="margin-top:12px;">' +
                '<div class="row-between" style="gap:10px;flex-wrap:wrap;"><span>' + esc(_sprint.lastFeedback.text) + '</span>' +
                '<button type="button" class="btn btn-primary btn-sm" id="oet-sprint-next">' + (_sprint.index + 1 < _sprint.queue.length ? "Next Item &rarr;" : "Finish Sprint") + "</button></div>" +
              '</div>'
            : '') +
        '</section>';
    }

    var rowsHtml = filtered.length
      ? filtered.map(function (m) {
          var box = Math.max(1, Math.min(4, Number(m.box || 1)));
          var isMastered = m.status === "mastered" || m.status === "repaired";
          var dots = [1, 2, 3, 4].map(function (n) {
            return '<span class="mastery-dot ' + (n <= box ? (isMastered ? "filled" : (m.isDue ? "due" : "filled")) : "") + '"></span>';
          }).join("");
          var studioInfo = OET_NODE_META[m.node] || { studio: m.studioSlug || "clinical-cycles" };
          return '<article class="mistake-row">' +
            '<div style="flex:1;min-width:230px;">' +
              '<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:4px;">' +
                '<strong class="small">' + esc(cleanTitleText(m.title, m.categoryLabel)) + '</strong>' +
                '<span class="chip chip-neutral">' + esc(capitalize(m.subtest)) + '</span>' +
                '<span class="chip chip-blue">' + esc(m.categoryLabel || "Clinical Focus") + '</span>' +
              '</div>' +
              '<div class="small muted">Your answer: <code>' + esc(m.userResponse || "(blank)") + '</code> &rarr; Target: <strong>' + esc(m.correction) + '</strong></div>' +
              '<div class="small muted" style="margin-top:2px;">' + esc(m.explanation) + '</div>' +
            '</div>' +
            '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
              '<div style="text-align:right;">' +
                '<div class="mastery-dots" title="Leitner Box 1–4">' + dots + '</div>' +
                '<div class="small muted" style="font-size:11.5px;">' + esc(isMastered ? "Mastered" : ("Box " + box + " · " + (m.dueLabel || "Due now"))) + '</div>' +
              '</div>' +
              (m.correction ? '<button type="button" class="btn btn-ghost btn-sm" data-hear-phrase="' + esc(m.correction) + '">Hear</button>' : '') +
              (!isMastered ? '<button type="button" class="btn btn-primary btn-sm" data-practice-mistake="' + esc(m.id) + '">Practice</button>' : '') +
              '<button type="button" class="btn btn-outline btn-sm" data-studio-mistake="' + esc(studioInfo.studio) + '" data-node-mistake="' + esc(m.node) + '">Studio &rarr;</button>' +
              (!isMastered ? '<button type="button" class="btn btn-ghost btn-sm" data-master-mistake="' + esc(m.id) + '">Mark Mastered</button>' : '') +
            '</div>' +
          '</article>';
        }).join("")
      : '<div class="small muted" style="padding:18px 0;">Your Mistake Clinic queue for this filter is clear!</div>';

    container.innerHTML =
      '<div class="stack-md">' +
        '<section class="card">' +
          '<div class="row-between" style="flex-wrap:wrap;gap:12px;">' +
            '<div><h2 class="section-title" style="margin:0;">Smart Review Mistake Clinic (Leitner Box 1–4)</h2><div class="muted small">Box 1 (+1d) &rarr; Box 2 (+3d) &rarr; Box 3 (+7d) &rarr; Box 4 (+21d) &rarr; Mastered. Zero busywork.</div></div>' +
            (sprintPool.length && !_sprint.active
              ? '<button type="button" class="btn btn-amber" id="oet-start-fix5">Fix ' + Math.min(5, sprintPool.length) + ' Now &rarr;</button>'
              : '') +
          '</div>' +
        '</section>' +
        sprintHtml +
        '<section class="card">' +
          '<div class="row-between" style="flex-wrap:wrap;gap:10px;margin-bottom:12px;">' +
            '<div class="row" style="flex-wrap:wrap;gap:8px;">' +
              '<select id="oet-ms-sub-sel" class="input-area" style="width:auto;min-width:140px;" aria-label="Filter mistakes by subtest">' +
                '<option value="all"' + (subFilter === "all" ? " selected" : "") + '>All Subtests</option>' +
                OET_SUBTESTS.map(function (s) { return '<option value="' + s + '"' + (subFilter === s ? " selected" : "") + '>' + capitalize(s) + "</option>"; }).join("") +
              '</select>' +
              '<select id="oet-ms-cat-sel" class="input-area" style="width:auto;min-width:170px;" aria-label="Filter mistakes by failure mode">' +
                '<option value="all"' + (catFilter === "all" ? " selected" : "") + '>All Failure Modes</option>' +
                categories.map(function (c) { return '<option value="' + esc(c) + '"' + (catFilter === c ? " selected" : "") + '>' + esc(c) + "</option>"; }).join("") +
              '</select>' +
            '</div>' +
            '<label class="row small" style="gap:7px;cursor:pointer;font-weight:700;"><input type="checkbox" id="oet-ms-show-mastered"' + (showMastered ? " checked" : "") + '/> Show mastered items</label>' +
          '</div>' +
          rowsHtml +
        '</section>' +
      '</div>';

    wireMistakeClinicEvents(container, ctx, sprintPool, openList);
  }

  function wireMistakeClinicEvents(container, ctx, sprintPool, openList) {
    var st = getState(ctx);
    var eng = getAudioEngine();

    container.querySelectorAll("[data-hear-phrase]").forEach(function (btn) {
      btn.onclick = function () {
        var phrase = btn.getAttribute("data-hear-phrase");
        if (!phrase || !eng) return;
        eng.playPassage({ text: phrase, accent: getActiveAccent(ctx), allowBrowserTtsFallback: true });
      };
    });

    var cancelSprintRecording = function () {
      if (eng && eng.isRecording && eng.isRecording()) {
        try { eng.cancelRecording(); } catch (_e) {}
      }
      _sprint.recording = false;
      _sprint.stopping = false;
    };

    var startSprint = function (items) {
      cancelSprintRecording();
      _sprint.runId += 1;
      _sprint.active = true;
      _sprint.celebrating = false;
      _sprint.queue = items.slice(0, 5);
      _sprint.index = 0;
      _sprint.completedCount = 0;
      _sprint.xpEarned = 0;
      _sprint.certainty = 0.65;
      _sprint.itemShownAt = performance.now();
      _sprint.recording = false;
      _sprint.transcribing = false;
      _sprint.pendingVoiceRetry = null;
      _sprint.typeFallback = false;
      _sprint.spokenDraft = "";
      _sprint.lastFeedback = null;
      renderMistakeClinicTab(container, ctx);
    };

    var submitSprintReview = function (mistake, passed, message) {
      var latencyMs = Math.max(100, Math.round(performance.now() - (_sprint.itemShownAt || performance.now())));
      _sprint.lastFeedback = { passed: passed, text: message };
      _sprint.completedCount += 1;
      _sprint.xpEarned += passed ? 10 : 5;
      api(ctx, "/api/v1/learn/mistakes/" + encodeURIComponent(mistake.id) + "/review", {
        method: "POST",
        body: {
          passed: passed,
          confidence: _sprint.certainty,
          latencyMs: latencyMs,
          evidenceId: makeEvidenceId(ctx, "ms_rev")
        }
      }).then(function (res) {
        if (res && typeof res.nextBox === "number") {
          _sprint.lastFeedback.text = (res.mastered
            ? "Mastered! "
            : "Box " + res.previousBox + " -> Box " + res.nextBox + " (+" + res.intervalDays + "d). ") + message;
        }
        _mistakesCache = null;
        if (res && typeof res.totalOpen === "number") syncMistakeBadges(res.totalOpen);
        if (ctx && typeof ctx.refreshDashboard === "function") ctx.refreshDashboard().catch(function () {});
        renderMistakeClinicTab(container, ctx);
      }).catch(function (err) {
        _sprint.lastFeedback = null;
        showToast(ctx, (err && err.message) || "Could not save review — please retry.", "error");
        renderMistakeClinicTab(container, ctx);
      });
    };

    var f5 = container.querySelector("#oet-start-fix5");
    if (f5) f5.onclick = function () { startSprint(sprintPool); };

    var doneBtn = document.getElementById("oet-sprint-done");
    if (doneBtn) doneBtn.onclick = function () { _sprint.celebrating = false; renderMistakeClinicTab(container, ctx); };

    var exitBtn = document.getElementById("oet-sprint-exit");
    if (exitBtn) {
      exitBtn.onclick = function () {
        cancelSprintRecording();
        _sprint.runId += 1;
        _sprint.active = false;
        _sprint.transcribing = false;
        _sprint.pendingVoiceRetry = null;
        _sprint.lastFeedback = null;
        renderMistakeClinicTab(container, ctx);
      };
    }

    var nextBtn = document.getElementById("oet-sprint-next");
    if (nextBtn) {
      nextBtn.onclick = function () {
        cancelSprintRecording();
        _sprint.runId += 1;
        _sprint.transcribing = false;
        _sprint.pendingVoiceRetry = null;
        if (_sprint.index + 1 < _sprint.queue.length) {
          _sprint.index += 1;
          _sprint.itemShownAt = performance.now();
          _sprint.typeFallback = false;
          _sprint.spokenDraft = "";
          _sprint.lastFeedback = null;
        } else {
          _sprint.active = false;
          _sprint.celebrating = true;
          _sprint.lastFeedback = null;
        }
        renderMistakeClinicTab(container, ctx);
      };
    }

    container.querySelectorAll("[data-sprint-cert]").forEach(function (btn) {
      btn.onclick = function () {
        _sprint.certainty = Number(btn.getAttribute("data-sprint-cert")) || 0.65;
        container.querySelectorAll("[data-sprint-cert]").forEach(function (b) {
          b.classList.toggle("selected", Number(b.getAttribute("data-sprint-cert")) === _sprint.certainty);
        });
      };
    });

    container.querySelectorAll("[data-sprint-choice]").forEach(function (btn) {
      btn.onclick = function () {
        var cur = _sprint.queue[_sprint.index];
        if (!cur || _sprint.lastFeedback) return;
        var res = evaluateClientRepair(cur, "", btn.getAttribute("data-sprint-choice"));
        submitSprintReview(cur, res.passed, res.message);
      };
    });

    var form = document.getElementById("oet-sprint-form");
    if (form) {
      form.onsubmit = function (e) {
        e.preventDefault();
        var cur = _sprint.queue[_sprint.index];
        if (!cur || _sprint.lastFeedback) return;
        var inp = document.getElementById("oet-sprint-input");
        var val = inp ? inp.value : "";
        var res = evaluateClientRepair(cur, val, null);
        submitSprintReview(cur, res.passed, res.message);
      };
    }

    var typeToggle = document.getElementById("oet-sprint-type-toggle");
    if (typeToggle) {
      typeToggle.onclick = function () {
        cancelSprintRecording();
        _sprint.runId += 1;
        _sprint.transcribing = false;
        _sprint.pendingVoiceRetry = null;
        _sprint.typeFallback = true;
        renderMistakeClinicTab(container, ctx);
      };
    }
    var micToggle = document.getElementById("oet-sprint-mic-toggle");
    if (micToggle) {
      micToggle.onclick = function () {
        _sprint.runId += 1;
        _sprint.transcribing = false;
        _sprint.pendingVoiceRetry = null;
        _sprint.typeFallback = false;
        renderMistakeClinicTab(container, ctx);
      };
    }

    var transcribeSprintVoice = function (cur, audioBase64, mime) {
      if (!cur || !audioBase64 || _sprint.transcribing) return;
      var runId = _sprint.runId;
      var mistakeId = cur.id;
      var safeMime = mime || "audio/webm";
      _sprint.transcribing = true;
      renderMistakeClinicTab(container, ctx);

      api(ctx, "/api/v1/speaking/transcribe", {
        method: "POST",
        body: { audioBase64: audioBase64, mime: safeMime }
      }).then(function (tr) {
        if (!_sprint.active || _sprint.runId !== runId || !(_sprint.queue[_sprint.index] && _sprint.queue[_sprint.index].id === mistakeId)) {
          return;
        }
        _sprint.pendingVoiceRetry = null;
        _sprint.transcribing = false;
        var evalRes = evaluateClientRepair(cur, (tr && tr.transcript) || "", null);
        submitSprintReview(cur, evalRes.passed, evalRes.message);
      }).catch(function (err) {
        if (!_sprint.active || _sprint.runId !== runId || !(_sprint.queue[_sprint.index] && _sprint.queue[_sprint.index].id === mistakeId)) {
          return;
        }
        _sprint.transcribing = false;
        if (isRetryableVoiceError(err)) {
          _sprint.pendingVoiceRetry = {
            mistakeId: mistakeId,
            audioBase64: audioBase64,
            mime: safeMime,
            errorMessage: (err && err.message) || "Connection issue — tap Retry."
          };
          showToast(ctx, (err && err.message) || "Connection issue — tap Retry Voice Transcription.", "error");
        } else {
          _sprint.pendingVoiceRetry = null;
          if (!(err && (err.handledPaywall || err.handledAuthPrompt || err.handledDeviceLimit))) {
            showToast(ctx, (err && err.message) || "Voice transcription unavailable — please type or retry.", "error");
          }
        }
      }).finally(function () {
        if (_sprint.runId === runId) {
          _sprint.transcribing = false;
          if (_sprint.active && !_sprint.lastFeedback) {
            renderMistakeClinicTab(container, ctx);
          }
        }
      });
    };

    var finishSprintVoice = function (cur, rec, recRunId) {
      if (_sprint.transcribing || (typeof recRunId === "number" && _sprint.runId !== recRunId)) return;
      _sprint.recording = false;
      _sprint.stopping = false;
      if (rec && rec.base64 && !rec.tooShort) {
        _sprint.pendingVoiceRetry = null;
        transcribeSprintVoice(cur, rec.base64, rec.mimeType || "audio/webm");
      } else {
        if (rec && rec.tooShort) showToast(ctx, "Hold slightly longer or use Type instead.", "info");
        renderMistakeClinicTab(container, ctx);
      }
    };

    var retryVoiceBtn = document.getElementById("oet-sprint-retry-voice");
    if (retryVoiceBtn) {
      retryVoiceBtn.onclick = function () {
        if (_sprint.transcribing || _sprint.stopping) return;
        cancelSprintRecording();
        _sprint.runId += 1;
        var cur = _sprint.queue[_sprint.index];
        var saved = _sprint.pendingVoiceRetry;
        if (!cur || !saved || saved.mistakeId !== cur.id) return;
        transcribeSprintVoice(cur, saved.audioBase64, saved.mime);
      };
    }

    var discardVoiceBtn = document.getElementById("oet-sprint-discard-voice");
    if (discardVoiceBtn) {
      discardVoiceBtn.onclick = function () {
        if (_sprint.transcribing || _sprint.stopping) return;
        cancelSprintRecording();
        _sprint.runId += 1;
        _sprint.pendingVoiceRetry = null;
        renderMistakeClinicTab(container, ctx);
      };
    }

    var micBtn = document.getElementById("oet-sprint-mic");
    if (micBtn) {
      micBtn.onclick = function () {
        var engStopping = Boolean(eng && typeof eng.getRecordingState === "function" && (function () {
          try { var rs = eng.getRecordingState(); return rs && rs.status === "stopping"; } catch (_e) { return false; }
        })());
        if (_sprint.transcribing || _sprint.stopping || engStopping) return;
        var cur = _sprint.queue[_sprint.index];
        if (!cur || !eng) {
          _sprint.runId += 1;
          _sprint.pendingVoiceRetry = null;
          _sprint.typeFallback = true;
          renderMistakeClinicTab(container, ctx);
          return;
        }
        if (_sprint.recording || (eng.isRecording && eng.isRecording())) {
          var stopRunId = _sprint.runId;
          _sprint.stopping = true;
          _sprint.recording = false;
          renderMistakeClinicTab(container, ctx);
          eng.stopRecording("manual").then(function (rec) {
            if (_sprint.runId === stopRunId) _sprint.stopping = false;
            finishSprintVoice(cur, rec, stopRunId);
          }).catch(function () {
            if (_sprint.runId === stopRunId) {
              _sprint.stopping = false;
              renderMistakeClinicTab(container, ctx);
            }
          });
          return;
        }
        var recRunId = ++_sprint.runId;
        _sprint.recording = true;
        renderMistakeClinicTab(container, ctx);
        eng.prepareForMicrophone().then(function () {
          if (_sprint.runId !== recRunId || !_sprint.active || _sprint.transcribing || _sprint.stopping) {
            if (_sprint.runId === recRunId) {
              _sprint.recording = false;
              renderMistakeClinicTab(container, ctx);
            }
            return;
          }
          return eng.startRecording({
            playBeepFirst: false,
            maxDurationSec: 20,
            silenceAutoStopMs: 2800,
            onAutoStop: function (rec) { finishSprintVoice(cur, rec, recRunId); }
          });
        }).catch(function () {
          if (_sprint.runId !== recRunId) return;
          _sprint.recording = false;
          _sprint.stopping = false;
          if (!(_sprint.pendingVoiceRetry && cur && _sprint.pendingVoiceRetry.mistakeId === cur.id)) {
            _sprint.typeFallback = true;
          } else {
            showToast(ctx, "Microphone unavailable — tap Retry Voice Transcription or Type instead.", "info");
          }
          renderMistakeClinicTab(container, ctx);
        });
      };
    }

    var subSel = document.getElementById("oet-ms-sub-sel");
    if (subSel) subSel.onchange = function () { st.mistakeSubtestFilter = subSel.value; renderMistakeClinicTab(container, ctx); };
    var catSel = document.getElementById("oet-ms-cat-sel");
    if (catSel) catSel.onchange = function () { st.mistakeCategoryFilter = catSel.value; renderMistakeClinicTab(container, ctx); };
    var chkMast = document.getElementById("oet-ms-show-mastered");
    if (chkMast) chkMast.onchange = function () { st.mistakeShowMastered = chkMast.checked; renderMistakeClinicTab(container, ctx); };

    container.querySelectorAll("[data-practice-mistake]").forEach(function (btn) {
      btn.onclick = function () {
        var mid = btn.getAttribute("data-practice-mistake");
        var hit = openList.find(function (m) { return m.id === mid; });
        if (hit) startSprint([hit]);
      };
    });

    container.querySelectorAll("[data-studio-mistake]").forEach(function (btn) {
      btn.onclick = function () {
        openStudioTarget(ctx, {
          studio: btn.getAttribute("data-studio-mistake"),
          node: btn.getAttribute("data-node-mistake")
        });
      };
    });

    container.querySelectorAll("[data-master-mistake]").forEach(function (btn) {
      btn.onclick = function () {
        var mid = btn.getAttribute("data-master-mistake");
        btn.disabled = true;
        api(ctx, "/api/v1/learn/mistakes/" + encodeURIComponent(mid) + "/repair", { method: "POST", body: {} })
          .then(function () {
            _mistakesCache = null;
            showToast(ctx, "Marked mastered in Mistake Clinic!");
            if (ctx && typeof ctx.refreshDashboard === "function") return ctx.refreshDashboard();
          })
          .finally(function () { renderMistakeClinicTab(container, ctx); });
      };
    });
  }

  /* ------------------------------------------------------------------------
   * SAFARI-SAFE 1200x675 SHAREABLE CLINICAL READINESS PNG (ZERO DISCLAIMER!)
   * ------------------------------------------------------------------------ */
  function roundRectPath(c, x, y, w, h, r) {
    if (typeof c.roundRect === "function") {
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      return;
    }
    var rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad);
    c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad);
    c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }

  function generateAndShareOetCardPng(ctx, singleReport) {
    var d = (ctx && ctx.dashboard) || {};
    var cr = d.continuousReadiness || {};
    var regRule = d.regulatorRule || {};
    var subtests = cr.subtests || {};
    var profile = d.profile || d.student || {};
    var name = profile.name || "OET Clinician";
    var regName = cr.regulatorLabel || regRule.pathwayName || "AHPRA / NMC Pathway";

    var canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 675;
    var c = canvas.getContext("2d");

    var bg = c.createLinearGradient(0, 0, 1200, 675);
    bg.addColorStop(0, "#ecfdf5");
    bg.addColorStop(0.5, "#f4f9fb");
    bg.addColorStop(1, "#eff6ff");
    c.fillStyle = bg;
    c.fillRect(0, 0, 1200, 675);

    c.fillStyle = "rgba(13, 115, 106, 0.08)";
    c.beginPath(); c.arc(1080, 100, 160, 0, Math.PI * 2); c.fill();
    c.fillStyle = "rgba(2, 132, 199, 0.08)";
    c.beginPath(); c.arc(130, 590, 140, 0, Math.PI * 2); c.fill();

    roundRectPath(c, 42, 42, 1116, 591, 28);
    c.fillStyle = "#ffffff";
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = "#cbd8f0";
    c.stroke();

    c.fillStyle = "#0d736a";
    c.font = "800 21px system-ui, -apple-system, sans-serif";
    c.fillText("SYFOUR PREP · OET AI", 90, 104);

    c.fillStyle = "#0f172a";
    c.font = "800 38px system-ui, -apple-system, sans-serif";
    c.fillText(String(name).slice(0, 32), 90, 154);

    c.fillStyle = "#52627d";
    c.font = "600 21px system-ui, -apple-system, sans-serif";
    c.fillText(String(regName).slice(0, 56), 90, 190);

    var readyCount = Number(cr.subtestsReadyCount || 0);
    var statusLabel = singleReport
      ? (capitalize(singleReport.subtest) + ": " + singleReport.scaledScore + "/500 (" + singleReport.band + ")")
      : (readyCount === 4 ? "All 4 Floors Met" : readyCount + "/4 Regulator Floors Met");
    roundRectPath(c, 770, 78, 342, 50, 25);
    c.fillStyle = (readyCount === 4 || (singleReport && Number(singleReport.scaledScore) >= 350)) ? "#d1fae5" : "#e0f2fe";
    c.fill();
    c.fillStyle = (readyCount === 4 || (singleReport && Number(singleReport.scaledScore) >= 350)) ? "#065f46" : "#0369a1";
    c.font = "800 19px system-ui, -apple-system, sans-serif";
    c.textAlign = "center";
    c.fillText(statusLabel, 941, 110);
    c.textAlign = "left";

    var tiles = [
      { k: "listening", label: "Listening", bg: "#eff6ff", border: "#93c5fd", ink: "#1d4ed8" },
      { k: "reading", label: "Reading", bg: "#ecfdf5", border: "#6ee7b7", ink: "#047857" },
      { k: "writing", label: "Writing", bg: "#fffbeb", border: "#fde68a", ink: "#b45309" },
      { k: "speaking", label: "Speaking", bg: "#f5f3ff", border: "#c4b5fd", ink: "#6d28d9" }
    ];

    tiles.forEach(function (t, i) {
      var col = i % 2;
      var row = Math.floor(i / 2);
      var tx = 90 + col * 525;
      var ty = 235 + row * 165;
      var inf = subtests[t.k] || {};
      var sc = (singleReport && singleReport.subtest === t.k && singleReport.scaledScore != null)
        ? singleReport.scaledScore
        : (typeof inf.score === "number" ? inf.score : null);
      var fl = inf.floor || (regRule.minScores && regRule.minScores[t.k]) || 350;
      var met = sc !== null && sc >= fl;

      roundRectPath(c, tx, ty, 495, 142, 22);
      c.fillStyle = t.bg;
      c.fill();
      c.lineWidth = 2.5;
      c.strokeStyle = t.border;
      c.stroke();

      c.fillStyle = t.ink;
      c.font = "800 22px system-ui, -apple-system, sans-serif";
      c.fillText(t.label, tx + 26, ty + 42);

      c.fillStyle = "#0f172a";
      c.font = "800 50px system-ui, -apple-system, sans-serif";
      c.fillText(sc !== null ? String(sc) : "—", tx + 26, ty + 105);

      c.fillStyle = "#52627d";
      c.font = "700 20px system-ui, -apple-system, sans-serif";
      c.fillText("/ 500  (Floor " + fl + ")", tx + 135, ty + 104);

      c.fillStyle = sc === null ? "#64748b" : (met ? "#047857" : "#b45309");
      c.font = "800 18px system-ui, -apple-system, sans-serif";
      c.textAlign = "right";
      c.fillText(sc === null ? "Untested" : (met ? "Floor Met" : "-" + (fl - sc) + " pts"), tx + 468, ty + 42);
      c.textAlign = "left";
    });

    c.fillStyle = "#52627d";
    c.font = "600 18px system-ui, -apple-system, sans-serif";
    c.fillText("Independent 0–500 Clinical Communication Readiness · Syfour Prep OET", 90, 594);

    return new Promise(function (resolve) {
      canvas.toBlob(function (blob) {
        if (!blob) {
          showToast(ctx, "Could not render readiness PNG.", "error");
          resolve();
          return;
        }
        var fileName = "syfour-oet-readiness.png";
        var canShare = typeof File === "function" && navigator.share && navigator.canShare;
        if (canShare) {
          try {
            var file = new File([blob], fileName, { type: "image/png" });
            if (navigator.canShare({ files: [file] })) {
              navigator.share({ title: "My OET Clinical Readiness", files: [file] })
                .then(resolve)
                .catch(function () { fallbackDownloadPng(blob, fileName, ctx); resolve(); });
              return;
            }
          } catch (_e) {}
        }
        fallbackDownloadPng(blob, fileName, ctx);
        resolve();
      }, "image/png");
    });
  }

  function fallbackDownloadPng(blob, fileName, ctx) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast(ctx, "OET Readiness Card PNG saved!");
    setTimeout(function () { URL.revokeObjectURL(url); }, 6000);
  }

  global.OetExamsProgressUI = {
    renderExamCenter: renderExamCenter,
    renderExamRunner: renderExamRunner,
    renderProgress: renderProgress,
    hasUnsavedActiveExam: hasUnsavedActiveExam,
    cancelSprintVoiceWork: cancelSprintVoiceWork,
    closeExamOverlay: closeExamOverlay,
    clearActiveExamReport: clearActiveExamReport,
    clearUserCaches: clearUserCaches
  };
})(typeof window !== "undefined" ? window : globalThis);
