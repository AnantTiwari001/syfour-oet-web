/* ============================================================================
 * Syfour Prep — OET AI · Learn Hub & 6 Focused Clinical Skill Studios (v2)
 * Exposes `window.OetLearnUI = { renderLearnHub(ctx), renderStudio(studioSlug, ctx) }`
 * Zero-bundler classic browser script · Root 14.25.0 Clinical Pedagogy Parity
 * ============================================================================ */
(function (global) {
  "use strict";

  var WALKTHROUGH_PREFIX = "syfour_oet_studio_guide_v2_";
  var SEEN_STORAGE_KEY = "syfour_oet_learn_seen_v2";
  var PREF_ACCENT_KEY = "syfour_oet_preferred_accent";
  var RECORDING_MAP_KEY = "syfour_oet_learn_recordings_v2";
  var FLOW_SESSION_KEY = "syfour_oet_entry_flow";

  var VALID_ACCENTS = ["en-AU", "en-GB", "en-US"];
  var ACCENT_META = {
    "en-AU": { code: "AU", label: "Australian (en-AU)" },
    "en-GB": { code: "UK", label: "British (en-GB)" },
    "en-US": { code: "US", label: "North American (en-US)" }
  };

  var CONFIDENCE_STEPS = [
    { value: 0.25, label: "Guessing", hint: "25%" },
    { value: 0.65, label: "Fairly sure", hint: "65%" },
    { value: 0.95, label: "Certain", hint: "95%" }
  ];

  var STUDIO_ALIASES = {
    pronunciation: { studio: "pronunciation" },
    pron: { studio: "pronunciation" },
    empathy: { studio: "pronunciation" },
    "speaking-stress": { studio: "pronunciation" },
    speaking: { studio: "pronunciation" },
    "speaking-roleplay": { studio: "pronunciation" },
    dictation: { studio: "dictation" },
    dict: { studio: "dictation" },
    listening: { studio: "dictation" },
    "listening-part-a": { studio: "dictation" },
    "listening-dictation": { studio: "dictation" },
    "writing-craft": { studio: "writing-craft" },
    "writing-letter": { studio: "writing-craft" },
    "writing-triage": { studio: "writing-craft", submode: "triage" },
    triage: { studio: "writing-craft", submode: "triage" },
    purpose: { studio: "writing-craft", submode: "purpose" },
    register: { studio: "writing-craft", submode: "register" },
    jargon: { studio: "jargon" },
    translation: { studio: "jargon" },
    "lay-language": { studio: "jargon" },
    "reading-traps": { studio: "reading-traps" },
    "reading-trap": { studio: "reading-traps" },
    traps: { studio: "reading-traps" },
    reading: { studio: "reading-traps" },
    "clinical-cycles": { studio: "clinical-cycles" },
    cycles: { studio: "clinical-cycles" },
    cycle: { studio: "clinical-cycles" },
    playbooks: { studio: "clinical-cycles" },
    lessons: { studio: "clinical-cycles" },
    rules: { studio: "clinical-cycles" }
  };

  var STUDIO_ORDER = [
    "pronunciation",
    "dictation",
    "writing-craft",
    "jargon",
    "reading-traps",
    "clinical-cycles"
  ];

  var STUDIOS = {
    pronunciation: {
      slug: "pronunciation",
      title: "Medical Pronunciation & 10s Empathy Studio",
      shortTitle: "Pronunciation & Empathy",
      bannerTitle: "Pronunciation Studio",
      subtitle: "Master multi-syllable drug stress and warm 10-second patient empathy openings across AU, UK & US prompts.",
      coverage: "Nursing & Medicine",
      subtestLabel: "Speaking",
      duration: "5–8 min",
      xp: 25,
      accentTone: "teal",
      nodes: ["speaking-information-structuring", "speaking-relationship-empathy"],
      walkthroughSteps: [
        {
          title: "1. Hear the Clinical Accent (AU / UK / US)",
          body: "OET accepts natural Nepali & South Asian accents. Use the accent toggle to sharpen your ear and clinical stress clarity."
        },
        {
          title: "2. Tap Any Word Chip to Compare",
          body: "Click any word chip to open the dark floating comparison card: hear Ideal 1x, Ideal 0.75x, or compare with your own recorded voice."
        },
        {
          title: "3. Speak or Type for Permanent Replay",
          body: "Record directly (or type in silent study) for word-by-word clarity coaching and permanent saved voice playback."
        }
      ]
    },
    dictation: {
      slug: "dictation",
      title: "Clinical Consultation Dictation",
      shortTitle: "Consultation Dictation",
      bannerTitle: "Clinical Dictation Studio",
      subtitle: "Catch exact drug doses, mg/mcg units, durations, and clinical timings in multi-speaker Listening Part A handovers.",
      coverage: "Nursing & Medicine",
      subtestLabel: "Listening Part A",
      duration: "6–9 min",
      xp: 25,
      accentTone: "blue",
      nodes: ["listening-part-a-consultation-notes"],
      walkthroughSteps: [
        {
          title: "1. Scan the Clinical Blanks First",
          body: "Check whether each blank asks for a drug dose, required unit (mg, mcg, kg), lab reading, or time window before pressing Play."
        },
        {
          title: "2. Follow Live Speaker Turns",
          body: "Watch who is speaking in real time, scrub the timeline, or adjust speed (0.85x / 1x / 1.15x) while filling notes."
        },
        {
          title: "3. Unlock Transcript Only After Checking",
          body: "Transcripts stay hidden until you submit — mirroring exam conditions before reviewing exact spellings and units."
        }
      ]
    },
    "writing-craft": {
      slug: "writing-craft",
      title: "Referral & Discharge Writing Craft",
      shortTitle: "Writing Craft Lab",
      bannerTitle: "Writing Craft Studio",
      subtitle: "Train the 3 exact skills that lift letters from Grade C+ to Grade B: Case-Note Triage, Opening Purpose, and 180–200 Word Tone.",
      coverage: "Nursing & Medicine",
      subtestLabel: "Writing",
      duration: "6–10 min",
      xp: 25,
      accentTone: "amber",
      nodes: ["writing-case-note-selection", "writing-purpose", "writing-clinical-tone", "writing-conciseness"],
      walkthroughSteps: [
        {
          title: "1. Triage: Safety vs Relevant vs Cut",
          body: "Separate safety-critical facts (allergies, doses, deadlines) from resolved ward trivia so you never drop crucial info or exceed 200 words."
        },
        {
          title: "2. Opening Purpose: Action in Sentence 1",
          body: "Lead immediately with patient identity, primary condition, and exact requested clinical action — never bury the request in paragraph 3."
        },
        {
          title: "3. Conciseness & Clinical Tone",
          body: "Eliminate archaic idioms ('kindly inform your good self') and tighten wordy clauses while tagging your certainty before reveal."
        }
      ]
    },
    jargon: {
      slug: "jargon",
      title: "Lay-Language Patient Translator",
      shortTitle: "Jargon Translator",
      bannerTitle: "Lay-Language Translator Studio",
      subtitle: "Convert dense chart terminology into calm, empathetic everyday English that patients understand without alarm.",
      coverage: "Nursing & Medicine",
      subtestLabel: "Speaking",
      duration: "5–7 min",
      xp: 20,
      accentTone: "emerald",
      nodes: ["speaking-relationship-empathy", "speaking-information-structuring"],
      walkthroughSteps: [
        {
          title: "1. Read the Patient's Question & Chart Term",
          body: "Spot the technical words in the chart prompt that would confuse or frighten an anxious patient or family member."
        },
        {
          title: "2. Speak or Draft in Everyday Language",
          body: "Use your microphone (or type) to explain what the condition or medicine does, why it protects them, and what to watch for."
        },
        {
          title: "3. Review Flagged Jargon & Replay",
          body: "See any leftover jargon flagged instantly, compare with the Grade B model explanation, and replay your saved voice recording."
        }
      ]
    },
    "reading-traps": {
      slug: "reading-traps",
      title: "Reading Part A/B/C Trap Spotter",
      shortTitle: "Reading Trap Spotter",
      bannerTitle: "Reading Trap Studio",
      subtitle: "Beat timed Part A rapid-scan traps and Part B/C workplace/attitude distractors with 1-tap certainty calibration.",
      coverage: "Nursing & Medicine",
      subtestLabel: "Reading Parts A–C",
      duration: "5–8 min",
      xp: 25,
      accentTone: "violet",
      nodes: ["reading-part-a-scanning", "reading-part-b-workplace-gist", "reading-part-c-inference"],
      walkthroughSteps: [
        {
          title: "1. Scan Under Clinical Clock Pressure",
          body: "Track your live scan timer (Part A target <=45s; Part B/C <=75s) while locating the exact rule, exception, or author stance."
        },
        {
          title: "2. Calibrate Your Certainty Before Reveal",
          body: "Pick your answer and tap Guessing (25%), Fairly sure (65%), or Certain (95%) — Root hypercorrection catches confident trap misses."
        },
        {
          title: "3. Inspect Highlighted Proof & Trap Mechanics",
          body: "See the exact evidence line highlighted in the passage plus why each wrong option failed (extreme qualifier, quoted critic, policy exception)."
        }
      ]
    },
    "clinical-cycles": {
      slug: "clinical-cycles",
      title: "Clinical Mastery Cycles (Root 14.25.0)",
      shortTitle: "Clinical Mastery Cycles",
      bannerTitle: "Clinical Mastery Cycles",
      subtitle: "Interactive 6-stage clinical cycles across all 12 OET skills: Probe -> Visual Meaning -> Rule -> Hinge Check -> Worked-Faded-Own -> Teach-Back.",
      coverage: "Nursing & Medicine",
      subtestLabel: "All 4 Subtests · 12 Cycles",
      duration: "6–10 min",
      xp: 35,
      accentTone: "teal",
      nodes: [
        "writing-purpose",
        "writing-case-note-selection",
        "writing-conciseness",
        "writing-clinical-tone",
        "speaking-relationship-empathy",
        "speaking-information-structuring",
        "reading-part-a-scanning",
        "reading-part-b-workplace-gist",
        "reading-part-c-inference",
        "listening-part-a-consultation-notes",
        "listening-part-b-workplace-extracts",
        "listening-part-c-presentations"
      ],
      walkthroughSteps: [
        {
          title: "1. Diagnose First, Then See Visual Contrast",
          body: "Start with a quick misconception probe, then compare C+ habits vs Grade B standards visually before technical rubric labels appear."
        },
        {
          title: "2. Pass the Hinge Check (With Visual Reteach)",
          body: "Verify the old myth is cleared. If missed, an alternate prioritization figure unpacks the distinction before moving into practice."
        },
        {
          title: "3. Worked -> Faded -> Own + Teach-Back Pause",
          body: "Build mastery across 3 fading clinical steps, then summarize the rule in your own words to schedule your 24h+ retention check."
        }
      ]
    }
  };

  var NODE_META = {
    "writing-purpose": {
      title: "Opening Referral Purpose",
      studio: "writing-craft",
      submode: "purpose",
      subtest: "Writing",
      confusedWith: "writing-case-note-selection"
    },
    "writing-case-note-selection": {
      title: "Case-Note Safety Selection",
      studio: "writing-craft",
      submode: "triage",
      subtest: "Writing",
      confusedWith: "writing-conciseness"
    },
    "writing-conciseness": {
      title: "180–200 Word Conciseness",
      studio: "writing-craft",
      submode: "register",
      subtest: "Writing",
      confusedWith: "writing-case-note-selection"
    },
    "writing-clinical-tone": {
      title: "Clinical Register & Tone",
      studio: "writing-craft",
      submode: "register",
      subtest: "Writing",
      confusedWith: "writing-conciseness"
    },
    "speaking-relationship-empathy": {
      title: "10s Patient Empathy & Rapport",
      studio: "pronunciation",
      subtest: "Speaking",
      confusedWith: "speaking-information-structuring"
    },
    "speaking-information-structuring": {
      title: "Pronunciation & Plain Structuring",
      studio: "jargon",
      subtest: "Speaking",
      confusedWith: "speaking-relationship-empathy"
    },
    "reading-part-a-scanning": {
      title: "Reading Part A Rapid Scan",
      studio: "reading-traps",
      partFilter: "A",
      subtest: "Reading",
      confusedWith: "reading-part-b-workplace-gist"
    },
    "reading-part-b-workplace-gist": {
      title: "Reading Part B Policy Gist",
      studio: "reading-traps",
      partFilter: "B",
      subtest: "Reading",
      confusedWith: "reading-part-c-inference"
    },
    "reading-part-c-inference": {
      title: "Reading Part C Attitude & Traps",
      studio: "reading-traps",
      partFilter: "C",
      subtest: "Reading",
      confusedWith: "listening-part-c-presentations"
    },
    "listening-part-a-consultation-notes": {
      title: "Listening Part A Consultation Dictation",
      studio: "dictation",
      subtest: "Listening",
      confusedWith: "listening-part-b-workplace-extracts"
    },
    "listening-part-b-workplace-extracts": {
      title: "Listening Part B Clinical Extracts",
      studio: "clinical-cycles",
      subtest: "Listening",
      confusedWith: "listening-part-c-presentations"
    },
    "listening-part-c-presentations": {
      title: "Listening Part C Presentations",
      studio: "clinical-cycles",
      subtest: "Listening",
      confusedWith: "reading-part-c-inference"
    }
  };

  var _cleanupFns = [];
  var _renderSeq = 0;
  var _activeAudioTag = null;
  var _manifestLoaded = false;
  var _hashListenerBound = false;

  /* --------------------------------------------------------------------------
   * Core Utilities & Lifecycle Cleanup
   * -------------------------------------------------------------------------- */
  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function clamp(num, min, max) {
    if (!Number.isFinite(num)) return min;
    return Math.min(max, Math.max(min, num));
  }

  function fmtClock(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r;
  }

  function fmtMsShort(ms) {
    var s = Math.max(0, Number(ms) || 0) / 1000;
    return s < 10 ? s.toFixed(1) + "s" : Math.round(s) + "s";
  }

  function getAudioEngine() {
    return global.OetAudioEngine || null;
  }

  function getTelemetry() {
    return global.__syfourOetTel || null;
  }

  function emitTel(kind, payload) {
    try {
      var tel = getTelemetry();
      if (tel && typeof tel.emit === "function") {
        tel.emit(kind, payload || {});
      }
    } catch (_) {}
  }

  function registerCleanup(fn) {
    if (typeof fn === "function") _cleanupFns.push(fn);
  }

  function stopUserPlayback() {
    if (_activeAudioTag) {
      try {
        _activeAudioTag.pause();
        _activeAudioTag.currentTime = 0;
      } catch (_) {}
      _activeAudioTag = null;
    }
  }

  function stopActiveMedia() {
    while (_cleanupFns.length) {
      var fn = _cleanupFns.pop();
      try { fn(); } catch (_) {}
    }
    stopUserPlayback();
    var eng = getAudioEngine();
    if (eng) {
      try { if (typeof eng.stopAll === "function") eng.stopAll(); else if (typeof eng.stop === "function") eng.stop(); } catch (_) {}
      try { if (typeof eng.stopWordSlice === "function") eng.stopWordSlice(); } catch (_) {}
      try { if (typeof eng.isRecording === "function" && eng.isRecording() && typeof eng.cancelRecording === "function") eng.cancelRecording(); } catch (_) {}
    }
    closeWalkthroughPortal();
  }

  function bindGlobalHashCleanup() {
    if (_hashListenerBound || !global.addEventListener) return;
    _hashListenerBound = true;
    global.addEventListener("hashchange", function () {
      var h = String((global.location && global.location.hash) || "");
      if (h && h.indexOf("#/learn") !== 0) {
        stopActiveMedia();
      }
    });
  }

  function ensureManifestLoaded() {
    if (_manifestLoaded) return;
    _manifestLoaded = true;
    var eng = getAudioEngine();
    if (eng && typeof eng.loadManifest === "function") {
      try { eng.loadManifest().catch(function () { return null; }); } catch (_) {}
    }
  }

  function svgIcon(name) {
    var map = {
      arrowLeft: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>',
      arrowRight: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
      prev: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
      next: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
      play: '<svg class="oet-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.5 5.25a1 1 0 0 1 1.52-.85l10.2 6.75a1 1 0 0 1 0 1.7l-10.2 6.75a1 1 0 0 1-1.52-.85V5.25Z"/></svg>',
      pause: '<svg class="oet-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4.5" height="15" rx="1.4"/><rect x="13.5" y="4.5" width="4.5" height="15" rx="1.4"/></svg>',
      stop: '<svg class="oet-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.4"/></svg>',
      mic: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5 10.5a7 7 0 0 0 14 0"/><path d="M12 17.5v4"/><path d="M8.5 21.5h7"/></svg>',
      volume: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9.5 9.5 0 0 1 0 14"/></svg>',
      loop: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
      spark: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.2L19 10l-5.1 1.8L12 17l-1.9-5.2L5 10l5.1-1.8L12 3z"/></svg>',
      help: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
      check: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg>',
      headphones: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/></svg>',
      pen: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
      chat: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
      search: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
      cycle: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>',
      book: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
      clock: '<svg class="oet-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
    };
    return map[name] || "";
  }

  function studioIconSvg(slug) {
    if (slug === "pronunciation") return svgIcon("mic");
    if (slug === "dictation") return svgIcon("headphones");
    if (slug === "writing-craft") return svgIcon("pen");
    if (slug === "jargon") return svgIcon("chat");
    if (slug === "reading-traps") return svgIcon("search");
    return svgIcon("cycle");
  }

  /* --------------------------------------------------------------------------
   * Scoped Fallback Styles (0-specificity `:where()` + `.oet-*` studio rules)
   * -------------------------------------------------------------------------- */
  function ensureLearnStyles() {
    if (typeof document === "undefined" || document.getElementById("syfour-oet-learn-styles")) return;
    var style = document.createElement("style");
    style.id = "syfour-oet-learn-styles";
    style.textContent = [
      ".oet-ico{width:17px;height:17px;flex-shrink:0;display:inline-block;vertical-align:middle;}",
      ".oet-learn-hub{display:flex;flex-direction:column;gap:22px;}",
      ".oet-hub-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:12px;}",
      ".oet-hub-title{margin:0;font-family:var(--font-display,'Plus Jakarta Sans',sans-serif);font-size:26px;font-weight:800;letter-spacing:-0.025em;color:var(--ink,#0f172a);}",
      ".oet-hub-sub{margin:4px 0 0;font-size:14px;color:var(--muted,#526275);max-width:68ch;}",
      ".oet-sec-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:10px;margin-bottom:12px;}",
      ".oet-sec-title{margin:0;font-family:var(--font-display,'Plus Jakarta Sans',sans-serif);font-size:18px;font-weight:800;color:var(--ink,#0f172a);letter-spacing:-0.015em;}",
      ".oet-sec-sub{margin:2px 0 0;font-size:13px;color:var(--muted,#526275);}",
      ".oet-planner-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(265px,1fr));gap:14px;}",
      ".oet-planner-card{background:var(--surface,#ffffff);border:1.5px solid var(--line,#e2e8f0);border-radius:18px;padding:16px 18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;box-shadow:0 2px 10px rgba(15,23,42,0.04);transition:transform .14s ease,border-color .14s ease,box-shadow .14s ease;}",
      ".oet-planner-card:hover{transform:translateY(-2px);border-color:var(--teal-border,#99f6e4);box-shadow:0 8px 22px rgba(13,115,106,0.09);}",
      ".oet-studio-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:16px;}",
      ":where(.studio-card){background:var(--surface,#ffffff);border:1.5px solid var(--line,#e2e8f0);border-radius:18px;padding:18px 20px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;box-shadow:0 2px 12px rgba(15,23,42,0.04);transition:transform .14s ease,border-color .14s ease,box-shadow .14s ease;}",
      ":where(.studio-card):hover{transform:translateY(-2px);border-color:var(--teal,#0d736a);box-shadow:0 10px 24px rgba(13,115,106,0.1);}",
      ".oet-studio-icon{width:42px;height:42px;border-radius:13px;display:grid;place-items:center;flex-shrink:0;}",
      ".oet-studio-icon.tone-teal{background:#e6f5f2;color:#0d736a;border:1px solid #99f6e4;}",
      ".oet-studio-icon.tone-blue{background:#eff6ff;color:#0284c7;border:1px solid #bae6fd;}",
      ".oet-studio-icon.tone-amber{background:#fffbeb;color:#b45309;border:1px solid #fde68a;}",
      ".oet-studio-icon.tone-emerald{background:#ecfdf5;color:#059669;border:1px solid #a7f3d0;}",
      ".oet-studio-icon.tone-violet{background:#f5f3ff;color:#6d28d9;border:1px solid #ddd6fe;}",
      ".oet-due-banner{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;border-radius:15px;background:linear-gradient(120deg,#ecfdf5 0%,#eff6ff 100%);border:1.5px solid #99f6e4;margin-bottom:14px;}",
      ".oet-flow-banner{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:11px 16px;border-radius:14px;background:linear-gradient(120deg,#e6f5f2 0%,#eff6ff 100%);border:1.5px solid #99f6e4;color:var(--ink,#0f172a);font-size:13.5px;}",
      ".oet-studio-shell{display:flex;flex-direction:column;gap:16px;}",
      ".oet-studio-topbar{background:var(--surface,#ffffff);border:1.5px solid var(--line,#e2e8f0);border-radius:18px;padding:14px 16px;display:flex;flex-direction:column;gap:12px;box-shadow:0 2px 10px rgba(15,23,42,0.035);}",
      ".oet-topbar-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;}",
      ".oet-topbar-controls{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding-top:10px;border-top:1px solid var(--line,#e2e8f0);}",
      ".oet-item-switcher{display:flex;align-items:center;gap:6px;flex:1 1 260px;min-width:0;max-width:520px;}",
      ".oet-item-select{flex:1 1 auto;min-width:0;max-width:100%;height:38px;border:1.5px solid var(--line-strong,#cbd5e1);border-radius:11px;padding:0 10px;background:var(--surface,#ffffff);font-size:13px;font-weight:600;color:var(--ink,#0f172a);overflow:hidden;text-overflow:ellipsis;}",
      ".oet-icon-btn{width:38px;min-width:38px;height:38px;border-radius:11px;border:1.5px solid var(--line-strong,#cbd5e1);background:var(--surface,#ffffff);color:var(--ink,#0f172a);display:inline-grid;place-items:center;cursor:pointer;}",
      ".oet-icon-btn:hover{border-color:var(--teal,#0d736a);color:var(--teal,#0d736a);background:var(--teal-soft,#e6f5f2);}",
      ".oet-seg-group{display:inline-flex;align-items:center;gap:3px;padding:3px;border-radius:11px;background:var(--surface-subtle,#f1f5f9);border:1px solid var(--line,#e2e8f0);max-width:100%;overflow-x:auto;}",
      ".oet-seg-pill{border:0;background:transparent;color:var(--muted,#526275);min-height:32px;padding:4px 11px;border-radius:8px;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap;}",
      ".oet-seg-pill.active{background:var(--surface,#ffffff);color:var(--teal-dark,#095952);box-shadow:0 1px 4px rgba(15,23,42,0.12);}",
      ".oet-pron-audio-bar{display:flex;align-items:center;gap:8px;flex-wrap:nowrap;overflow-x:auto;padding:10px 12px;border-radius:14px;background:var(--surface-soft,#f8fafc);border:1.5px solid var(--line,#e2e8f0);}",
      ".oet-pron-btn{display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:0 13px;border-radius:10px;border:1.5px solid var(--line-strong,#cbd5e1);background:var(--surface,#ffffff);color:var(--ink,#0f172a);font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0;}",
      ".oet-pron-btn.primary{background:var(--teal,#0d736a);border-color:var(--teal,#0d736a);color:#ffffff;}",
      ".oet-pron-btn.active{background:var(--teal-soft,#e6f5f2);border-color:var(--teal,#0d736a);color:var(--teal-dark,#095952);}",
      ".oet-word-chips-wrap{display:flex;flex-wrap:wrap;gap:7px;align-items:center;padding:14px;border-radius:14px;background:var(--surface-soft,#f8fafc);border:1.5px solid var(--line,#e2e8f0);}",
      ":where(.word-chip){display:inline-flex;align-items:center;gap:4px;min-height:36px;padding:5px 11px;border-radius:10px;border:1.5px solid var(--line-strong,#cbd5e1);background:var(--surface,#ffffff);color:var(--ink,#0f172a);font-size:14.5px;font-weight:600;cursor:pointer;transition:all .12s ease;}",
      ":where(.word-chip):hover,.word-chip.is-active{border-color:var(--teal,#0d736a);background:#0f172a;color:#ffffff;}",
      ".word-chip.is-speaking{border-color:#0284c7;background:#dbeafe;color:#1e3a8a;}",
      ".word-chip.score-ok{border-color:#86efac;background:#ecfdf3;color:#15803d;}",
      ".word-chip.score-miss{border-color:#fca5a5;background:#fef2f2;color:#b91c1c;}",
      ".oet-stress-guide-box{padding:11px 14px;border-radius:12px;background:#fffbeb;border:1.5px solid #fde68a;color:#78350f;font-size:13.5px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;}",
      ".oet-syl-chip{padding:3px 9px;border-radius:8px;background:#ffffff;border:1px solid #fcd34d;font-family:var(--font-mono,monospace);font-size:12.5px;}",
      ".oet-syl-chip.stressed{background:#0d736a;color:#ffffff;border-color:#0d736a;font-weight:800;}",
      ".word-popover-dark{position:relative;margin-top:12px;background:#142038;color:#f8faff;border:2px solid #334a75;border-radius:16px;padding:15px 17px;box-shadow:0 16px 36px rgba(15,23,42,0.3);z-index:10;}",
      ".oet-wp-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:8px;}",
      ".oet-wp-word{font-family:var(--font-display,'Plus Jakarta Sans',sans-serif);font-size:20px;font-weight:800;color:#ffffff;}",
      ".oet-wp-actions{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0;}",
      ".oet-wp-btn{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:6px 12px;border-radius:10px;border:1.5px solid rgba(255,255,255,0.24);background:rgba(255,255,255,0.12);color:#ffffff;font-size:12.5px;font-weight:700;cursor:pointer;}",
      ".oet-wp-btn.ideal{background:#0d736a;border-color:#5eead4;}",
      ".oet-wp-btn.yours{background:#ea580c;border-color:#fdba74;}",
      ".oet-wp-btn:hover{filter:brightness(1.1);}",
      ".oet-wp-close{width:30px;height:30px;border-radius:9px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);color:#e2e8f0;font-size:18px;line-height:1;cursor:pointer;display:grid;place-items:center;}",
      ".oet-mic-panel{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:14px;border-radius:14px;background:var(--surface-soft,#f8fafc);border:1.5px solid var(--line,#e2e8f0);}",
      ".oet-mic-orb{width:48px;height:48px;border-radius:999px;border:0;background:linear-gradient(145deg,#0f857b,#095952);color:#ffffff;display:inline-grid;place-items:center;cursor:pointer;box-shadow:0 4px 14px rgba(13,115,106,0.26);flex-shrink:0;}",
      ".oet-mic-orb.is-recording{background:linear-gradient(145deg,#ef4444,#b91c1c);box-shadow:0 0 0 5px rgba(239,68,68,0.22);}",
      ".oet-vu-bars{display:inline-flex;align-items:center;gap:3px;height:22px;}",
      ".oet-vu-bar{width:4px;height:5px;border-radius:999px;background:#0d736a;transition:height .08s ease;}",
      ".oet-certainty-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px 13px;border-radius:12px;background:#f8fafc;border:1.5px solid var(--line,#e2e8f0);margin:10px 0;}",
      ".oet-certainty-bar.needs-pick{border-color:#d97706;background:#fffbeb;box-shadow:0 0 0 3px rgba(245,158,11,0.14);}",
      ".oet-cert-pills{display:flex;flex-wrap:wrap;gap:6px;}",
      ".oet-cert-btn{min-height:34px;padding:4px 12px;border-radius:999px;border:1.5px solid var(--line-strong,#cbd5e1);background:#ffffff;color:var(--ink,#0f172a);font-size:12.5px;font-weight:700;cursor:pointer;}",
      ".oet-cert-btn.active{background:#0f172a;border-color:#0f172a;color:#ffffff;}",
      ".oet-choice-list{display:flex;flex-direction:column;gap:8px;}",
      ".oet-choice-btn{display:flex;align-items:flex-start;gap:10px;text-align:left;width:100%;min-height:46px;padding:11px 14px;border-radius:12px;border:1.5px solid var(--line-strong,#cbd5e1);background:var(--surface,#ffffff);color:var(--ink,#0f172a);font-size:14px;line-height:1.45;cursor:pointer;transition:border-color .12s ease,background .12s ease;}",
      ".oet-choice-btn:hover:not(:disabled){border-color:var(--teal,#0d736a);background:#f0fdfa;}",
      ".oet-choice-btn.selected{border-color:#0284c7;background:#eff6ff;box-shadow:0 0 0 2px rgba(2,132,199,0.2);}",
      ".oet-choice-btn.correct{border-color:#16a34a;background:#ecfdf3;color:#14532d;}",
      ".oet-choice-btn.wrong{border-color:#dc2626;background:#fef2f2;color:#7f1d1d;}",
      ".oet-triage-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:12px;border:1.5px solid var(--line,#e2e8f0);background:var(--surface,#ffffff);margin-bottom:8px;}",
      ".oet-triage-row.state-safety_critical{border-color:#fbbf24;background:#fffbeb;}",
      ".oet-triage-row.state-relevant{border-color:#86efac;background:#ecfdf3;}",
      ".oet-triage-row.state-cut_irrelevant{border-color:#cbd5e1;background:#f8fafc;}",
      ".oet-tag-btn{min-height:34px;padding:4px 10px;border-radius:9px;border:1.5px solid var(--line-strong,#cbd5e1);background:#ffffff;font-size:12px;font-weight:700;cursor:pointer;}",
      ".oet-tag-btn.active-safety{background:#b45309;border-color:#b45309;color:#ffffff;}",
      ".oet-tag-btn.active-relevant{background:#15803d;border-color:#15803d;color:#ffffff;}",
      ".oet-tag-btn.active-cut{background:#475569;border-color:#475569;color:#ffffff;}",
      ".oet-cycle-stepper{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;margin-bottom:14px;}",
      ".oet-step-pill{padding:7px 8px;border-radius:10px;border:1.5px solid var(--line,#e2e8f0);background:var(--surface-soft,#f8fafc);font-size:11.5px;font-weight:700;text-align:center;color:var(--muted,#526275);}",
      ".oet-step-pill.active{border-color:#0d736a;background:#e6f5f2;color:#095952;}",
      ".oet-step-pill.done{border-color:#86efac;background:#ecfdf3;color:#15803d;}",
      ".oet-figure-grid{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:center;padding:14px;border-radius:14px;background:linear-gradient(135deg,#f8fafc 0%,#f0fdfa 100%);border:1.5px solid #99f6e4;margin:12px 0;}",
      ".oet-figure-box{background:#ffffff;border:1.5px solid var(--line,#e2e8f0);border-radius:12px;padding:12px 14px;font-size:13.5px;}",
      ".oet-figure-box.after{border-color:#16a34a;background:#ecfdf3;}",
      ".oet-figure-box.before{border-color:#fca5a5;background:#fef2f2;}",
      ".oet-dict-player{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:14px;background:var(--surface-soft,#f8fafc);border:1.5px solid var(--line,#e2e8f0);margin-bottom:14px;}",
      ".oet-track-bar{height:8px;border-radius:999px;background:#cbd5e1;overflow:hidden;cursor:pointer;width:100%;}",
      ".oet-track-fill{height:100%;width:0%;background:linear-gradient(90deg,#0d736a,#0284c7);transition:width .1s linear;}",
      ".oet-speakers-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}",
      ".oet-speaker-chip{padding:4px 10px;border-radius:999px;border:1px solid var(--line-strong,#cbd5e1);background:#ffffff;font-size:12px;font-weight:700;color:var(--muted,#526275);}",
      ".oet-speaker-chip.speaking{border-color:#0284c7;background:#eff6ff;color:#0369a1;box-shadow:0 0 0 2px rgba(2,132,199,0.18);}",
      ".oet-alert{padding:12px 14px;border-radius:12px;font-size:13.5px;border:1.5px solid transparent;}",
      ".oet-alert-green{background:#ecfdf3;border-color:#86efac;color:#14532d;}",
      ".oet-alert-amber{background:#fffbeb;border-color:#fcd34d;color:#78350f;}",
      ".oet-alert-red{background:#fef2f2;border-color:#fecaca;color:#7f1d1d;}",
      ".oet-alert-blue{background:#eff6ff;border-color:#bfdbfe;color:#1e3a8a;}",
      ".oet-evidence-hl{background:#fef08a;color:#0f172a;padding:1px 4px;border-radius:4px;font-weight:600;}",
      ".oet-modal-backdrop{position:fixed;inset:0;z-index:120;background:rgba(15,23,42,0.52);display:flex;align-items:center;justify-content:center;padding:16px;}",
      ".oet-modal-card{background:#ffffff;border-radius:20px;max-width:560px;width:100%;max-height:88dvh;overflow-y:auto;padding:20px 22px;box-shadow:0 24px 54px rgba(15,23,42,0.28);border:1.5px solid var(--line,#e2e8f0);}",
      "@media (max-width:680px){.oet-cycle-stepper{grid-template-columns:repeat(3,minmax(0,1fr));}.oet-figure-grid{grid-template-columns:1fr;text-align:center;}.oet-studio-grid,.oet-planner-grid{grid-template-columns:1fr;}}"
    ].join("\n");
    document.head.appendChild(style);
  }

  /* --------------------------------------------------------------------------
   * LocalStorage Persistence & Studio State
   * -------------------------------------------------------------------------- */
  function getSeenMap() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(SEEN_STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function isItemSeen(studioSlug, itemId) {
    if (!itemId) return false;
    var map = getSeenMap();
    var arr = Array.isArray(map[studioSlug]) ? map[studioSlug] : [];
    return arr.indexOf(itemId) !== -1;
  }

  function markItemSeen(studioSlug, itemId) {
    if (!studioSlug || !itemId) return;
    try {
      var map = getSeenMap();
      var arr = Array.isArray(map[studioSlug]) ? map[studioSlug].filter(function (x) { return x !== itemId; }) : [];
      arr.push(itemId);
      if (arr.length > 80) arr = arr.slice(-80);
      map[studioSlug] = arr;
      global.localStorage && global.localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(map));
    } catch (_) {}
  }

  function hasSeenWalkthrough(studioSlug) {
    try {
      return Boolean(global.localStorage && global.localStorage.getItem(WALKTHROUGH_PREFIX + studioSlug));
    } catch (_) {
      return false;
    }
  }

  function markWalkthroughSeen(studioSlug) {
    try {
      global.localStorage && global.localStorage.setItem(WALKTHROUGH_PREFIX + studioSlug, "1");
    } catch (_) {}
  }

  function getSavedRecordingMap() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(RECORDING_MAP_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveRecordingId(drillKey, recordingId) {
    if (!drillKey || !recordingId) return;
    try {
      var map = getSavedRecordingMap();
      map[drillKey] = recordingId;
      global.localStorage && global.localStorage.setItem(RECORDING_MAP_KEY, JSON.stringify(map));
    } catch (_) {}
  }

  function getDefaultAccent(ctx) {
    try {
      var saved = global.localStorage && global.localStorage.getItem(PREF_ACCENT_KEY);
      if (VALID_ACCENTS.indexOf(saved) !== -1) return saved;
    } catch (_) {}
    if (ctx && typeof ctx.getDefaultAccent === "function") {
      var fromCtx = ctx.getDefaultAccent();
      if (VALID_ACCENTS.indexOf(fromCtx) !== -1) return fromCtx;
    }
    var prof = (ctx && ctx.dashboard && ctx.dashboard.profile) || {};
    if (VALID_ACCENTS.indexOf(prof.preferredAccent) !== -1) return prof.preferredAccent;
    return "en-AU";
  }

  function getUiState(ctx) {
    var state = (ctx && ctx.state) || (ctx.state = {});
    if (!state.oetLearnUi) {
      state.oetLearnUi = {
        professionFilter: "all", // all | nursing | medicine
        accent: getDefaultAccent(ctx),
        pronRate: 1.0,
        pronLoop: false,
        pronShowStress: false,
        pronDrillId: null,
        pronResultById: {},
        pronRecById: {},
        pronSelectedWordIdx: null,
        dictRate: 1.0,
        dictDrillId: null,
        dictAnswersById: {},
        dictResultById: {},
        dictShowTranscriptById: {},
        wcSubmode: "triage", // triage | purpose | register
        triageDrillId: null,
        triagePicksById: {},
        triageResultById: {},
        purposeDrillId: null,
        purposeTextById: {},
        purposeResultById: {},
        registerDrillId: null,
        registerResultById: {},
        jargonDrillId: null,
        jargonTextById: {},
        jargonResultById: {},
        jargonRecById: {},
        trapPartFilter: "all", // all | A | B | C
        trapDrillId: null,
        trapResultById: {},
        cycleNodeId: null,
        cycleSessionByNode: {},
        walkthroughDismissedAuto: {},
        explicitFlow: null,
        flowBannerDismissed: false
      };
    }
    return state.oetLearnUi;
  }

  function makeEvidenceId(ctx, prefix) {
    if (ctx && typeof ctx.makeEvidenceId === "function") {
      return ctx.makeEvidenceId(prefix || "ln");
    }
    var rand = (global.crypto && typeof global.crypto.randomUUID === "function")
      ? global.crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
    return (prefix || "ln") + "_" + rand;
  }

  function callToast(ctx, msg, tone) {
    if (ctx && typeof ctx.showToast === "function") {
      ctx.showToast(msg, tone || "info");
    } else if (typeof global.showOetToast === "function") {
      global.showOetToast(msg, tone || "info");
    }
  }

  async function apiCall(ctx, path, opts) {
    if (ctx && typeof ctx.api === "function") {
      return await ctx.api(path, opts || {});
    }
    var method = (opts && opts.method) || "GET";
    var fetchOpts = { method: method, headers: {} };
    var devId = (ctx && typeof ctx.getDeviceId === "function" && ctx.getDeviceId()) || (global.localStorage && global.localStorage.getItem("oet_device_id")) || "";
    if (devId && !/\/api\/(?:v1\/)?(?:config|health|sample-proof)\b/i.test(path)) {
      fetchOpts.headers["X-Oet-Device-Id"] = devId;
    }
    if (method !== "GET" && opts && opts.body !== undefined) {
      fetchOpts.headers["Content-Type"] = "application/json";
      fetchOpts.body = JSON.stringify(opts.body);
    }
    var res = await fetch(path, fetchOpts);
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(data.message || data.error || ("HTTP " + res.status));
    return data;
  }

  function resolveApiUrl(ctx, relOrAbs) {
    if (!relOrAbs) return "";
    if (/^https?:\/\//i.test(relOrAbs)) return relOrAbs;
    var base = (ctx && ctx.config && ctx.config.apiBase) || (global.SYFOUR_OET_CONFIG && global.SYFOUR_OET_CONFIG.apiBase) || "";
    base = String(base).replace(/\/+$/, "");
    return base ? (base + (relOrAbs.charAt(0) === "/" ? relOrAbs : "/" + relOrAbs)) : relOrAbs;
  }

  async function ensureCatalogAndDashboard(ctx) {
    var cat = (ctx && ctx.learnCatalog) || (ctx && ctx.state && ctx.state.learnCatalog);
    if (!cat && ctx && typeof ctx.ensureLearnCatalog === "function") {
      cat = await ctx.ensureLearnCatalog();
    }
    if (!cat) {
      cat = await apiCall(ctx, "/api/v1/learn/catalog");
      if (ctx && ctx.state) ctx.state.learnCatalog = cat;
    }
    if (ctx && !ctx.dashboard && typeof ctx.refreshDashboard === "function") {
      try { await ctx.refreshDashboard(); } catch (_) {}
    }
    return cat;
  }

  /* --------------------------------------------------------------------------
   * Query & Flow Detection + Topic Standing + FirstMove Helpers
   * -------------------------------------------------------------------------- */
  function parseStudioSlugAndParams(rawSlug) {
    var raw = String(rawSlug || "pronunciation").trim();
    var qIdx = raw.indexOf("?");
    var baseSlug = (qIdx >= 0 ? raw.slice(0, qIdx) : raw).toLowerCase().replace(/^\/+|\/+$/g, "");
    var params = {};
    var queryStrings = [];
    var hashSegAlias = null;
    if (qIdx >= 0) queryStrings.push(raw.slice(qIdx + 1));
    try {
      var hash = String((global.location && global.location.hash) || "");
      var hq = hash.indexOf("?");
      var hashPath = (hq >= 0 ? hash.slice(0, hq) : hash).replace(/^#\/?/, "");
      var hParts = hashPath.split("/").filter(Boolean);
      if (hParts[0] === "learn" && hParts[1]) {
        hashSegAlias = STUDIO_ALIASES[hParts[1].toLowerCase()] || null;
      }
      if (hq >= 0) queryStrings.push(hash.slice(hq + 1));
      var sq = String((global.location && global.location.search) || "");
      if (sq.length > 1) queryStrings.push(sq.slice(1));
    } catch (_) {}
    queryStrings.forEach(function (qs) {
      try {
        var sp = new URLSearchParams(qs);
        sp.forEach(function (val, key) { params[key] = val; });
      } catch (_) {}
    });

    var alias = STUDIO_ALIASES[baseSlug] || hashSegAlias || { studio: "pronunciation" };
    return {
      studio: alias.studio,
      submode: params.submode || params.mode || alias.submode || (hashSegAlias && hashSegAlias.submode) || null,
      node: params.node || null,
      part: params.part || null,
      flow: params.flow || null
    };
  }

  function detectEntryFlow(explicitFlow) {
    var flow = explicitFlow || null;
    if (!flow) {
      try {
        if (global.location && global.location.search) {
          flow = new URLSearchParams(global.location.search).get("flow");
        }
        if (!flow && global.location && global.location.hash && global.location.hash.indexOf("?") !== -1) {
          flow = new URLSearchParams(global.location.hash.split("?")[1]).get("flow");
        }
        if (!flow && global.sessionStorage) {
          flow = global.sessionStorage.getItem(FLOW_SESSION_KEY);
        }
      } catch (_) {}
    }
    if (!flow) return null;
    var clean = String(flow).trim().toLowerCase();
    var nonFeature = ["bundle", "ahpra-nurse", "uk-nmc", "doctors-gmc", "nz-nurse", "direct"];
    if (!clean || nonFeature.indexOf(clean) !== -1) return null;
    return clean;
  }

  function buildStandingsMap(dashboard) {
    var map = {};
    if (dashboard && dashboard.topicStandings && typeof dashboard.topicStandings === "object") {
      Object.keys(dashboard.topicStandings).forEach(function (k) {
        map[k] = dashboard.topicStandings[k];
      });
    }
    if (dashboard && Array.isArray(dashboard.topicStandingsList)) {
      dashboard.topicStandingsList.forEach(function (item) {
        if (item && item.node) map[item.node] = item;
      });
    }
    return map;
  }

  function computeNodeFirstMove(nodeId, standingsMap) {
    var st = standingsMap && nodeId ? standingsMap[nodeId] : null;
    if (!st || !st.attempts || st.status === "not_started") {
      return "instruction_first";
    }
    if (typeof st.masteryPct === "number" && st.masteryPct >= 80) {
      return "practice_first";
    }
    return "instruction_first";
  }

  function standingBadgeInfo(st) {
    if (!st || (!st.attempts && st.status === "not_started")) {
      return { label: "Not started", cls: "chip-neutral" };
    }
    if (st.isHeld || st.learnedStanding === "held") {
      return { label: "Held", cls: "chip-emerald" };
    }
    if (st.learnedStanding === "on_track" || st.status === "learned") {
      return { label: "On track", cls: "chip-teal" };
    }
    if (st.learnedStanding === "unsteady") {
      return { label: "Unsteady", cls: "chip-amber" };
    }
    if (st.learnedStanding === "to_check") {
      return { label: "To check", cls: "chip-amber" };
    }
    return { label: "Learning", cls: "chip-blue" };
  }

  function summarizeStudioStanding(nodes, standingsMap) {
    var total = nodes.length;
    var started = 0;
    var held = 0;
    var onTrack = 0;
    var unsteady = 0;
    nodes.forEach(function (n) {
      var st = standingsMap[n];
      if (!st || (!st.attempts && st.status === "not_started")) return;
      started += 1;
      if (st.isHeld || st.learnedStanding === "held") held += 1;
      else if (st.learnedStanding === "on_track" || st.status === "learned") onTrack += 1;
      else if (st.learnedStanding === "unsteady" || st.learnedStanding === "to_check") unsteady += 1;
    });
    if (started === 0) return { label: "Not started", cls: "chip-neutral" };
    if (held === total) return { label: "Held", cls: "chip-emerald" };
    if (unsteady > 0 && onTrack === 0 && held === 0) return { label: "Learning", cls: "chip-amber" };
    if (onTrack + held >= Math.ceil(total / 2)) return { label: "On track", cls: "chip-teal" };
    return { label: "Learning", cls: "chip-blue" };
  }

  /* --------------------------------------------------------------------------
   * Walkthrough Modal (`? How this studio works` + automatic first-time display)
   * -------------------------------------------------------------------------- */
  function getWalkthroughPortal() {
    if (typeof document === "undefined") return null;
    var el = document.getElementById("oetLearnWalkthroughPortal");
    if (!el) {
      el = document.createElement("div");
      el.id = "oetLearnWalkthroughPortal";
      document.body.appendChild(el);
    }
    return el;
  }

  function closeWalkthroughPortal() {
    var portal = typeof document !== "undefined" ? document.getElementById("oetLearnWalkthroughPortal") : null;
    if (portal) portal.innerHTML = "";
  }

  function openStudioWalkthrough(studioSlug, ctx, currentNode) {
    var meta = STUDIOS[studioSlug] || STUDIOS.pronunciation;
    var portal = getWalkthroughPortal();
    if (!portal) return;

    portal.innerHTML =
      '<div class="oet-modal-backdrop" id="oetStudioGuideBackdrop" role="dialog" aria-modal="true" aria-labelledby="oetStudioGuideTitle">' +
        '<div class="oet-modal-card">' +
          '<div class="row-between" style="margin-bottom:10px;">' +
            '<div>' +
              '<span class="chip chip-teal">How This Studio Works</span>' +
              '<h3 id="oetStudioGuideTitle" style="margin:6px 0 0;font-size:19px;">' + esc(meta.title) + '</h3>' +
            '</div>' +
            '<button type="button" class="oet-icon-btn js-guide-dismiss" aria-label="Close guide">&times;</button>' +
          '</div>' +
          '<p class="muted small" style="margin:0 0 14px;">' + esc(meta.subtitle) + '</p>' +
          '<div class="stack-sm">' +
            meta.walkthroughSteps.map(function (st) {
              return (
                '<div class="card-soft" style="padding:12px 14px;border-radius:12px;border:1px solid var(--line,#e2e8f0);background:#f8fafc;">' +
                  '<div style="font-weight:700;font-size:13.5px;margin-bottom:3px;color:var(--ink,#0f172a);">' + esc(st.title) + '</div>' +
                  '<div class="muted small" style="line-height:1.45;">' + esc(st.body) + '</div>' +
                '</div>'
              );
            }).join("") +
          '</div>' +
          '<div class="row-between" style="margin-top:16px;gap:8px;flex-wrap:wrap;">' +
            (currentNode && ctx && typeof ctx.openKnowledgeDrawer === "function"
              ? '<button type="button" class="btn btn-outline btn-sm js-guide-ref">' + svgIcon("book") + '<span>Open Rubric Guide</span></button>'
              : '<span></span>') +
            '<button type="button" class="btn btn-primary js-guide-dismiss">Start Practicing ' + svgIcon("arrowRight") + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    function dismiss() {
      markWalkthroughSeen(studioSlug);
      closeWalkthroughPortal();
    }

    Array.prototype.forEach.call(portal.querySelectorAll(".js-guide-dismiss"), function (btn) {
      btn.addEventListener("click", dismiss);
    });
    var bd = portal.querySelector("#oetStudioGuideBackdrop");
    if (bd) {
      bd.addEventListener("click", function (ev) {
        if (ev.target === bd) dismiss();
      });
    }
    var refBtn = portal.querySelector(".js-guide-ref");
    if (refBtn) {
      refBtn.addEventListener("click", function () {
        dismiss();
        ctx.openKnowledgeDrawer(currentNode);
      });
    }
  }

  /* --------------------------------------------------------------------------
   * SECTION 1: Mobbin-Inspired 2-Section Learn Hub (`renderLearnHub(ctx)`)
   * -------------------------------------------------------------------------- */
  async function renderLearnHub(ctx) {
    bindGlobalHashCleanup();
    ensureLearnStyles();
    ensureManifestLoaded();
    stopActiveMedia();

    var seq = ++_renderSeq;
    var root = (ctx && ctx.rootEl) || (typeof document !== "undefined" ? document.getElementById("view-learn") : null);
    if (!root) return;

    root.innerHTML =
      '<div class="oet-learn-hub">' +
        '<div class="card"><div class="skeleton" style="height:26px;width:44%;margin-bottom:10px;"></div><div class="skeleton" style="height:90px;width:100%;"></div></div>' +
        '<div class="oet-studio-grid">' +
          '<div class="studio-card"><div class="skeleton" style="height:120px;"></div></div>' +
          '<div class="studio-card"><div class="skeleton" style="height:120px;"></div></div>' +
          '<div class="studio-card"><div class="skeleton" style="height:120px;"></div></div>' +
        '</div>' +
      '</div>';

    var catalog;
    try {
      catalog = await ensureCatalogAndDashboard(ctx);
    } catch (err) {
      if (seq !== _renderSeq) return;
      root.innerHTML = '<div class="oet-alert oet-alert-red">Could not load Learn Studio catalog: ' + esc(err.message || "network error") + '</div>';
      return;
    }
    if (seq !== _renderSeq) return;

    var dashboard = (ctx && ctx.dashboard) || {};
    var standingsMap = buildStandingsMap(dashboard);
    var summary = dashboard.topicStandingsSummary || { heldCount: 0, totalNodes: 12, learnedCount: 0 };
    var dueChecks = Array.isArray(dashboard.dueChecks) ? dashboard.dueChecks : [];
    var confidentErrors = Array.isArray(dashboard.confidentErrors) ? dashboard.confidentErrors : [];
    var nextSkills = (dashboard.studyPlan && dashboard.studyPlan.nextPractice && Array.isArray(dashboard.studyPlan.nextPractice.skills))
      ? dashboard.studyPlan.nextPractice.skills
      : [];

    // Build Planner Cards (Section 1) driven by studyPlan.nextPractice, topicStandingsList & firstMove
    var plannerItems = [];
    var seenNodes = {};

    // Prioritize confident-error nodes first if present
    confidentErrors.forEach(function (ce) {
      if (!ce || !ce.node || seenNodes[ce.node] || plannerItems.length >= 3) return;
      seenNodes[ce.node] = true;
      var meta = NODE_META[ce.node] || { title: ce.node, studio: "clinical-cycles", subtest: "Clinical" };
      plannerItems.push({
        nodeId: ce.node,
        title: meta.title,
        subtest: meta.subtest,
        firstMoveLabel: "Practice & Repair",
        firstMoveTone: "chip-amber",
        reason: "High-confidence misconception queued for hypercorrection repair.",
        targetHash: "#/learn/" + meta.studio + (meta.submode ? "?submode=" + encodeURIComponent(meta.submode) : ""),
        ctaLabel: "Practice & Repair",
        standing: standingsMap[ce.node] || null
      });
    });

    nextSkills.forEach(function (sk) {
      if (!sk || !sk.id || seenNodes[sk.id] || plannerItems.length >= 4) return;
      seenNodes[sk.id] = true;
      var st = standingsMap[sk.id] || null;
      var meta = NODE_META[sk.id] || { title: sk.title || sk.id, studio: "clinical-cycles", subtest: "OET" };
      var firstMove = computeNodeFirstMove(sk.id, standingsMap);
      var confusedNode = meta.confusedWith;
      var hasConfusableProgress = st && st.attempts > 0 && st.masteryPct !== null && st.masteryPct >= 30 && st.masteryPct < 80 && confusedNode;

      var moveLabel = firstMove === "instruction_first"
        ? "Learn Cycle First"
        : hasConfusableProgress
          ? "Mix Confusable Skills"
          : "Practice & Repair";
      var moveTone = firstMove === "instruction_first"
        ? "chip-teal"
        : hasConfusableProgress
          ? "chip-violet"
          : "chip-blue";
      var targetHash = firstMove === "instruction_first"
        ? "#/learn/clinical-cycles?node=" + encodeURIComponent(sk.id)
        : "#/learn/" + meta.studio + (meta.submode ? "?submode=" + encodeURIComponent(meta.submode) : meta.partFilter ? "?part=" + meta.partFilter : "");
      var reason = firstMove === "instruction_first"
        ? "New or foundational skill — run the 6-stage clinical cycle before timed drilling."
        : hasConfusableProgress
          ? "Contrast this alongside " + ((NODE_META[confusedNode] && NODE_META[confusedNode].title) || "its confusable neighbor") + "."
          : "Sharpen speed and accuracy to reach Held (7d+) retention.";

      plannerItems.push({
        nodeId: sk.id,
        title: sk.title || meta.title,
        subtest: meta.subtest,
        firstMoveLabel: moveLabel,
        firstMoveTone: moveTone,
        reason: reason,
        targetHash: targetHash,
        ctaLabel: firstMove === "instruction_first" ? "Learn Cycle First" : "Open Studio",
        standing: st
      });
    });

    if (!plannerItems.length) {
      ["writing-purpose", "speaking-relationship-empathy", "reading-part-a-scanning", "listening-part-a-consultation-notes"].forEach(function (nid) {
        var meta = NODE_META[nid];
        var st = standingsMap[nid] || null;
        var fm = computeNodeFirstMove(nid, standingsMap);
        plannerItems.push({
          nodeId: nid,
          title: meta.title,
          subtest: meta.subtest,
          firstMoveLabel: fm === "instruction_first" ? "Learn Cycle First" : "Practice & Repair",
          firstMoveTone: fm === "instruction_first" ? "chip-teal" : "chip-blue",
          reason: fm === "instruction_first"
            ? "Start with visual contrast & clinical rule before timed practice."
            : "Targeted shift-friendly practice for your regulator score.",
          targetHash: fm === "instruction_first" ? "#/learn/clinical-cycles?node=" + encodeURIComponent(nid) : "#/learn/" + meta.studio,
          ctaLabel: fm === "instruction_first" ? "Learn Cycle First" : "Practice Studio",
          standing: st
        });
      });
    }

    var dueCheckBannerHtml = dueChecks.length > 0
      ? '<div class="oet-due-banner">' +
          '<div>' +
            '<span class="chip chip-emerald" style="margin-bottom:4px;">24h+ Retention Check Ready</span>' +
            '<div style="font-weight:700;font-size:14px;color:var(--ink,#0f172a);">' + esc(dueChecks[0].title) + '</div>' +
            '<div class="muted small">Prove lasting clinical mastery (' + dueChecks.length + ' due now)</div>' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-sm js-hub-due-check">Verify Retention ' + svgIcon("arrowRight") + '</button>' +
        '</div>'
      : "";

    var plannerHtml = plannerItems.slice(0, 4).map(function (item) {
      var stBadge = standingBadgeInfo(item.standing);
      return (
        '<article class="oet-planner-card">' +
          '<div>' +
            '<div class="row-between" style="gap:6px;margin-bottom:8px;">' +
              '<span class="chip ' + item.firstMoveTone + '">' + esc(item.firstMoveLabel) + '</span>' +
              '<span class="chip ' + stBadge.cls + '">' + esc(stBadge.label) + '</span>' +
            '</div>' +
            '<div class="muted small" style="font-weight:700;margin-bottom:2px;">' + esc(item.subtest) + '</div>' +
            '<h3 style="margin:0 0 6px;font-size:15.5px;line-height:1.3;">' + esc(item.title) + '</h3>' +
            '<p class="muted small" style="margin:0;line-height:1.45;">' + esc(item.reason) + '</p>' +
          '</div>' +
          '<div class="row-between" style="padding-top:10px;border-top:1px solid var(--line,#e2e8f0);">' +
            '<button type="button" class="btn btn-primary btn-sm js-hub-launch" data-hash="' + esc(item.targetHash) + '">' + esc(item.ctaLabel) + ' ' + svgIcon("arrowRight") + '</button>' +
            '<button type="button" class="btn btn-ghost btn-sm js-hub-launch" data-hash="#/learn/clinical-cycles?node=' + encodeURIComponent(item.nodeId) + '">Rule Cycle</button>' +
          '</div>' +
        '</article>'
      );
    }).join("");

    var itemCounts = {
      pronunciation: ((catalog.pronunciationDrills || []).length) + " voice drills",
      dictation: ((catalog.dictationDrills || []).length) + " dialogues",
      "writing-craft": ((catalog.triageDrills || []).length + (catalog.purposeDrills || []).length + (catalog.registerDrills || []).length) + " writing drills",
      jargon: ((catalog.translationDrills || []).length) + " clinical terms",
      "reading-traps": ((catalog.readingTrapDrills || []).length) + " passages",
      "clinical-cycles": ((catalog.clinicalCycles || []).length || 12) + " cycles"
    };

    var studioCardsHtml = STUDIO_ORDER.map(function (slug) {
      var stMeta = STUDIOS[slug];
      var standing = summarizeStudioStanding(stMeta.nodes, standingsMap);
      return (
        '<article class="studio-card" data-studio-card="' + esc(slug) + '">' +
          '<div>' +
            '<div class="row-between" style="align-items:flex-start;margin-bottom:10px;">' +
              '<div class="oet-studio-icon tone-' + esc(stMeta.accentTone) + '">' + studioIconSvg(slug) + '</div>' +
              '<div class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end;">' +
                '<span class="chip ' + standing.cls + '">' + esc(standing.label) + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="row" style="gap:6px;margin-bottom:6px;flex-wrap:wrap;">' +
              '<span class="chip chip-blue">' + esc(stMeta.coverage) + '</span>' +
              '<span class="chip chip-neutral">' + svgIcon("clock") + ' ' + esc(stMeta.duration) + '</span>' +
            '</div>' +
            '<h3 style="margin:0 0 6px;font-size:17px;line-height:1.25;">' + esc(stMeta.title) + '</h3>' +
            '<p class="muted small" style="margin:0;line-height:1.5;">' + esc(stMeta.subtitle) + '</p>' +
          '</div>' +
          '<div class="row-between" style="padding-top:12px;border-top:1px solid var(--line,#e2e8f0);">' +
            '<span class="muted small tabular">' + esc(itemCounts[slug]) + ' · +' + stMeta.xp + ' XP</span>' +
            '<button type="button" class="btn btn-primary btn-sm js-hub-launch" data-hash="#/learn/' + esc(slug) + '">Enter Studio &rarr;</button>' +
          '</div>' +
        '</article>'
      );
    }).join("");

    root.innerHTML =
      '<div class="oet-learn-hub">' +
        '<div class="oet-hub-head">' +
          '<div>' +
            '<h1 class="oet-hub-title">Learn Studio</h1>' +
            '<p class="oet-hub-sub">Untimed clinical communication training tailored for Nursing &amp; Medicine — choose your planner focus or enter any of the 6 studios.</p>' +
          '</div>' +
          '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
            '<span class="chip chip-teal tabular">' + (summary.heldCount || 0) + ' / ' + (summary.totalNodes || 12) + ' Held (7d+)</span>' +
            '<button type="button" class="btn btn-outline btn-sm js-hub-mistakes">Mistake Clinic (' + (dashboard.openMistakesCount || catalog.openMistakesCount || 0) + ')</button>' +
          '</div>' +
        '</div>' +

        '<section aria-label="Recommended Next by Your Clinical Planner">' +
          '<div class="oet-sec-head">' +
            '<div>' +
              '<h2 class="oet-sec-title">Recommended Next by Your Clinical Planner</h2>' +
              '<p class="oet-sec-sub">Live Root 14.25.0 recommendations balancing Cycle Instruction, Practice &amp; Repair, and Confusable Skills.</p>' +
            '</div>' +
          '</div>' +
          dueCheckBannerHtml +
          '<div class="oet-planner-grid">' + plannerHtml + '</div>' +
        '</section>' +

        '<section aria-label="All 6 Clinical Skill Studios">' +
          '<div class="oet-sec-head">' +
            '<div>' +
              '<h2 class="oet-sec-title">All 6 Clinical Skill Studios</h2>' +
              '<p class="oet-sec-sub">Spacious single-skill studios with preloaded audio, certainty calibration, and zero time-pressure distraction.</p>' +
            '</div>' +
          '</div>' +
          '<div class="oet-studio-grid">' + studioCardsHtml + '</div>' +
        '</section>' +
      '</div>';

    Array.prototype.forEach.call(root.querySelectorAll(".js-hub-launch"), function (btn) {
      btn.addEventListener("click", function () {
        var h = btn.getAttribute("data-hash") || "#/learn/pronunciation";
        if (ctx && typeof ctx.navigate === "function") ctx.navigate(h);
        else global.location.hash = h;
      });
    });

    var mistakesBtn = root.querySelector(".js-hub-mistakes");
    if (mistakesBtn) {
      mistakesBtn.addEventListener("click", function () {
        if (ctx && typeof ctx.navigate === "function") ctx.navigate("#/progress?tab=mistakes");
        else global.location.hash = "#/progress";
      });
    }

    var dueBtn = root.querySelector(".js-hub-due-check");
    if (dueBtn && dueChecks[0]) {
      dueBtn.addEventListener("click", function () {
        if (ctx && typeof ctx.openHeldOutCheckModal === "function") {
          ctx.openHeldOutCheckModal(dueChecks[0]);
        } else if (ctx && typeof ctx.navigate === "function") {
          ctx.navigate("#/progress");
        }
      });
    }
  }

  /* --------------------------------------------------------------------------
   * Shared Studio Helpers (Filter, Unseen Ordering, Topbar, Certainty, Replay)
   * -------------------------------------------------------------------------- */
  function filterAndOrderItems(items, profFilter, studioSlug, idGetter) {
    var list = Array.isArray(items) ? items.slice() : [];
    if (profFilter === "nursing" || profFilter === "medicine") {
      var filtered = list.filter(function (it) {
        var p = it.profession || "both";
        return p === "both" || p === profFilter;
      });
      if (filtered.length) list = filtered;
    }
    var getId = idGetter || function (x) { return x.id; };
    list.sort(function (a, b) {
      var aSeen = isItemSeen(studioSlug, getId(a)) ? 1 : 0;
      var bSeen = isItemSeen(studioSlug, getId(b)) ? 1 : 0;
      return aSeen - bSeen;
    });
    return list;
  }

  function pickActiveItem(list, selectedId, idGetter) {
    var getId = idGetter || function (x) { return x.id; };
    if (!list.length) return { item: null, index: 0 };
    if (selectedId) {
      for (var i = 0; i < list.length; i++) {
        if (getId(list[i]) === selectedId) return { item: list[i], index: i };
      }
    }
    return { item: list[0], index: 0 };
  }

  function renderStudioTopbarHtml(opts) {
    var meta = STUDIOS[opts.studioSlug] || STUDIOS.pronunciation;
    var ui = opts.ui;
    var items = opts.items || [];
    var idx = opts.index || 0;
    var getId = opts.getId || function (x) { return x.id; };
    var getLabel = opts.getLabel || function (x) { return x.title || x.id; };
    var activeItem = items[idx];
    var isUnseen = activeItem ? !isItemSeen(opts.studioSlug, getId(activeItem)) : false;
    var showLearnRuleBtn = opts.showRuleJump && opts.firstMove === "instruction_first" && opts.currentNode;
    var flow = detectEntryFlow(opts.explicitFlow || ui.explicitFlow);

    var flowBannerHtml = (!ui.flowBannerDismissed && flow)
      ? '<div class="oet-flow-banner">' +
          '<div><strong>Exploring ' + esc(meta.bannerTitle || meta.shortTitle) + '</strong> &middot; <button type="button" class="btn btn-ghost btn-sm js-back-hub" style="padding:2px 6px;min-height:auto;color:var(--teal-dark,#095952);text-decoration:underline;">View all 6 clinical studios</button></div>' +
          '<button type="button" class="oet-icon-btn js-dismiss-flow" style="width:28px;min-width:28px;height:28px;" aria-label="Dismiss banner">&times;</button>' +
        '</div>'
      : "";

    var selectorHtml = items.length
      ? '<div class="oet-item-switcher">' +
          '<button type="button" class="oet-icon-btn js-item-prev" aria-label="Previous item" title="Previous">' + svgIcon("prev") + '</button>' +
          '<select class="oet-item-select js-item-select" aria-label="Select item">' +
            items.map(function (it, i) {
              var seenTag = isItemSeen(opts.studioSlug, getId(it)) ? "Done" : "Unseen";
              return '<option value="' + esc(getId(it)) + '"' + (i === idx ? " selected" : "") + '>' + (i + 1) + '. [' + seenTag + '] ' + esc(getLabel(it, i)) + '</option>';
            }).join("") +
          '</select>' +
          '<button type="button" class="oet-icon-btn js-item-next" aria-label="Next item" title="Next">' + svgIcon("next") + '</button>' +
        '</div>'
      : "";

    return (
      flowBannerHtml +
      '<div class="oet-studio-topbar">' +
        '<div class="oet-topbar-row">' +
          '<div class="row" style="gap:10px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-outline btn-sm js-back-hub">' + svgIcon("arrowLeft") + '<span>Back to Learn Hub</span></button>' +
            '<div>' +
              '<div class="row" style="gap:6px;flex-wrap:wrap;">' +
                '<strong style="font-size:16px;font-family:var(--font-display,\'Plus Jakarta Sans\',sans-serif);">' + esc(meta.title) + '</strong>' +
                '<span class="chip chip-teal">' + esc(meta.subtestLabel) + '</span>' +
                (items.length ? '<span class="chip ' + (isUnseen ? "chip-blue" : "chip-neutral") + ' tabular">' + (idx + 1) + ' / ' + items.length + (isUnseen ? " · Unseen" : " · Reviewed") + '</span>' : '') +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
            (showLearnRuleBtn
              ? '<button type="button" class="btn btn-secondary btn-sm js-jump-rule" data-node="' + esc(opts.currentNode) + '">' + svgIcon("book") + '<span>Learn the Clinical Rule First</span></button>'
              : '') +
            '<button type="button" class="btn btn-ghost btn-sm js-how-works">' + svgIcon("help") + '<span>How this studio works</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="oet-topbar-controls">' +
          '<div class="oet-seg-group" role="tablist" aria-label="Filter by profession">' +
            ["all", "nursing", "medicine"].map(function (pf) {
              var lbl = pf === "all" ? "All" : pf === "nursing" ? "Nursing" : "Medicine";
              var active = ui.professionFilter === pf;
              return '<button type="button" class="oet-seg-pill js-prof-filter' + (active ? " active" : "") + '" data-prof="' + pf + '" role="tab" aria-selected="' + active + '">' + lbl + '</button>';
            }).join("") +
          '</div>' +
          selectorHtml +
        '</div>' +
      '</div>'
    );
  }

  function wireStudioTopbar(root, ctx, opts) {
    var ui = opts.ui;
    Array.prototype.forEach.call(root.querySelectorAll(".js-back-hub"), function (b) {
      b.addEventListener("click", function () {
        stopActiveMedia();
        if (ctx && typeof ctx.navigate === "function") ctx.navigate("#/learn");
        else renderLearnHub(ctx);
      });
    });

    var dismissFlow = root.querySelector(".js-dismiss-flow");
    if (dismissFlow) {
      dismissFlow.addEventListener("click", function () {
        ui.flowBannerDismissed = true;
        var banner = root.querySelector(".oet-flow-banner");
        if (banner) banner.remove();
      });
    }

    var jumpRule = root.querySelector(".js-jump-rule");
    if (jumpRule) {
      jumpRule.addEventListener("click", function () {
        var node = jumpRule.getAttribute("data-node");
        stopActiveMedia();
        var hash = "#/learn/clinical-cycles" + (node ? "?node=" + encodeURIComponent(node) : "");
        if (ctx && typeof ctx.navigate === "function") ctx.navigate(hash);
        else renderStudio("clinical-cycles?node=" + encodeURIComponent(node || ""), ctx);
      });
    }

    var howBtn = root.querySelector(".js-how-works");
    if (howBtn) {
      howBtn.addEventListener("click", function () {
        openStudioWalkthrough(opts.studioSlug, ctx, opts.currentNode);
      });
    }

    Array.prototype.forEach.call(root.querySelectorAll(".js-prof-filter"), function (btn) {
      btn.addEventListener("click", function () {
        ui.professionFilter = btn.getAttribute("data-prof") || "all";
        if (typeof opts.onFilterChange === "function") opts.onFilterChange(ui.professionFilter);
      });
    });

    var sel = root.querySelector(".js-item-select");
    if (sel) {
      sel.addEventListener("change", function () {
        if (typeof opts.onSelectId === "function") opts.onSelectId(sel.value);
      });
    }
    var prevBtn = root.querySelector(".js-item-prev");
    if (prevBtn) {
      prevBtn.addEventListener("click", function () {
        if (typeof opts.onStep === "function") opts.onStep(-1);
      });
    }
    var nextBtn = root.querySelector(".js-item-next");
    if (nextBtn) {
      nextBtn.addEventListener("click", function () {
        if (typeof opts.onStep === "function") opts.onStep(1);
      });
    }

    // Automatic first-time studio walkthrough modal (once per studio)
    if (!hasSeenWalkthrough(opts.studioSlug) && !ui.walkthroughDismissedAuto[opts.studioSlug]) {
      ui.walkthroughDismissedAuto[opts.studioSlug] = true;
      setTimeout(function () {
        if (typeof document !== "undefined" && root.isConnected !== false) {
          openStudioWalkthrough(opts.studioSlug, ctx, opts.currentNode);
        }
      }, 40);
    }
  }

  function renderCertaintyBarHtml(selectedVal, needsPick) {
    return (
      '<div class="oet-certainty-bar' + (needsPick ? " needs-pick" : "") + '" role="group" aria-label="Certainty before reveal">' +
        '<div class="small" style="font-weight:700;color:var(--ink,#0f172a);">' +
          (needsPick ? "Tap how sure you are to check &amp; reveal:" : "How sure are you?") +
        '</div>' +
        '<div class="oet-cert-pills">' +
          CONFIDENCE_STEPS.map(function (st) {
            var active = selectedVal === st.value;
            return (
              '<button type="button" class="oet-cert-btn js-cert-btn' + (active ? " active" : "") + '" data-confidence="' + st.value + '" aria-pressed="' + active + '">' +
                esc(st.label) + ' <span class="muted small" style="font-weight:600;color:' + (active ? "#cbd5e1" : "inherit") + ';">(' + st.hint + ')</span>' +
              '</button>'
            );
          }).join("") +
        '</div>' +
      '</div>'
    );
  }

  function renderPermanentReplayWidgetHtml(recId, elementId) {
    if (!recId) return "";
    return (
      '<div class="card-soft" style="margin-top:10px;padding:10px 12px;border-radius:12px;border:1px solid var(--line,#e2e8f0);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">' +
        '<div>' +
          '<div style="font-weight:700;font-size:13px;">Saved Voice Recording</div>' +
          '<div class="muted small">Stored securely in your private clinic library</div>' +
        '</div>' +
        '<div id="' + esc(elementId) + '" class="row" style="gap:8px;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-outline btn-sm js-load-saved-rec" data-rec-id="' + esc(recId) + '">' + svgIcon("volume") + '<span>Replay Your Recording</span></button>' +
        '</div>' +
      '</div>'
    );
  }

  function wirePermanentReplayWidgets(root, ctx) {
    Array.prototype.forEach.call(root.querySelectorAll(".js-load-saved-rec"), function (btn) {
      btn.addEventListener("click", async function () {
        var recId = btn.getAttribute("data-rec-id");
        if (!recId) return;
        var host = btn.parentElement;
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner" aria-hidden="true"></span> <span>Loading recording…</span>';
        try {
          var res = await apiCall(ctx, "/api/v1/recordings/" + encodeURIComponent(recId) + "/url");
          var playUrl = resolveApiUrl(ctx, res.url || "");
          if (!playUrl) throw new Error("Playback URL unavailable");
          stopUserPlayback();
          var eng = getAudioEngine();
          if (eng && typeof eng.stopAll === "function") eng.stopAll();
          host.innerHTML = '<audio controls autoplay preload="auto" src="' + esc(playUrl) + '" style="height:36px;max-width:100%;"></audio>';
          var audioEl = host.querySelector("audio");
          if (audioEl) {
            _activeAudioTag = audioEl;
            audioEl.play().catch(function () {});
          }
        } catch (err) {
          btn.disabled = false;
          btn.innerHTML = svgIcon("volume") + ' <span>Replay Your Recording</span>';
          callToast(ctx, err.message || "Could not load recording.", "error");
        }
      });
    });
  }

  /* --------------------------------------------------------------------------
   * STUDIO 1: Pronunciation & 10s Empathy Studio
   * -------------------------------------------------------------------------- */
  function renderSyllableMarkupHtml(stressGuide, ipaHint) {
    if (!stressGuide) return "";
    var raw = String(stressGuide).trim();
    var mainPart = raw.split(/\s*\(/)[0].trim();
    var notePart = raw.indexOf("(") !== -1 ? "(" + raw.split("(").slice(1).join("(") : "";
    var tokens = mainPart.split(/[-·•]+/).map(function (t) { return t.trim(); }).filter(Boolean);
    return (
      '<div class="oet-stress-guide-box">' +
        '<span style="font-weight:800;font-size:12px;text-transform:uppercase;letter-spacing:.04em;">Stress &amp; Pause Guide</span>' +
        tokens.map(function (tok) {
          var letters = tok.replace(/[^A-Za-z]/g, "");
          var isStressed = letters.length > 0 && letters === letters.toUpperCase();
          return '<span class="oet-syl-chip' + (isStressed ? " stressed" : "") + '">' + esc(tok) + '</span>';
        }).join("") +
        (ipaHint ? '<span class="chip chip-neutral">' + esc(ipaHint) + '</span>' : '') +
        (notePart ? '<span class="small">' + esc(notePart) + '</span>' : '') +
      '</div>'
    );
  }

  function resolveTimingWordIdx(chunkWord, approxIdx, timings) {
    if (!timings || !Array.isArray(timings.words) || !timings.words.length) return approxIdx;
    var norm = function (w) { return String(w || "").toLowerCase().replace(/[^a-z0-9]/g, ""); };
    var targetNorm = norm(chunkWord);
    if (!targetNorm) return approxIdx;
    var direct = timings.words[approxIdx];
    if (direct && norm(direct.w) === targetNorm) return approxIdx;
    var lo = Math.max(0, approxIdx - 3);
    var hi = Math.min(timings.words.length - 1, approxIdx + 6);
    for (var i = lo; i <= hi; i++) {
      if (norm(timings.words[i].w) === targetNorm) return i;
    }
    return clamp(approxIdx, 0, timings.words.length - 1);
  }

  function renderPronunciationStudio(root, ctx, catalog, seq) {
    var ui = getUiState(ctx);
    var eng = getAudioEngine();
    var drills = filterAndOrderItems(catalog.pronunciationDrills || [], ui.professionFilter, "pronunciation");
    var picked = pickActiveItem(drills, ui.pronDrillId);
    var d = picked.item;
    if (!d) {
      root.innerHTML = '<div class="card">No pronunciation drills available.</div>';
      return;
    }
    ui.pronDrillId = d.id;
    markItemSeen("pronunciation", d.id);

    var nextD = drills[(picked.index + 1) % drills.length];
    var itemRenderedAt = performance.now();
    var accent = ui.accent || getDefaultAccent(ctx);
    var modelClipId = d.id; // manifest stores pron-* directly & :model resolves cleanly
    var cueClipId = d.patientCue ? (d.id + "-cue") : null;
    var loadedTimings = null;

    if (eng) {
      try {
        eng.preload(modelClipId, accent).catch(function () { return null; });
        if (cueClipId) eng.preload(cueClipId, accent).catch(function () { return null; });
        if (nextD && nextD.id !== d.id && typeof eng.prefetchNext === "function") {
          eng.prefetchNext(nextD.id, { accent: accent });
        }
        var resUrl = eng.resolveClipUrl(modelClipId, accent);
        if (resUrl && resUrl.timingsUrl && typeof eng.loadTimings === "function") {
          eng.loadTimings(resUrl.timingsUrl, null, d.targetSentence || "").then(function (t) {
            loadedTimings = t;
          }).catch(function () { return null; });
        }
      } catch (_) {}
    }

    var dashboard = (ctx && ctx.dashboard) || {};
    var standingsMap = buildStandingsMap(dashboard);
    var firstMove = computeNodeFirstMove(d.node, standingsMap);
    var res = ui.pronResultById[d.id] || null;
    var memRec = ui.pronRecById[d.id] || null;
    var savedRecMap = getSavedRecordingMap();
    var persistedRecId = (res && res.recordingId) || savedRecMap[d.id] || null;

    var chunkWords = Array.isArray(d.chunkWords) && d.chunkWords.length
      ? d.chunkWords
      : (d.targetSentence ? d.targetSentence.split(/\s+/).filter(Boolean) : []);
    var showWordChips = d.kind === "medical_stress" || ui.pronShowStress || Boolean(res);
    var spokenWordSet = {};
    if (res && res.transcript) {
      String(res.transcript).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean).forEach(function (w) {
        spokenWordSet[w] = true;
      });
    }

    var wordChipsHtml = showWordChips && chunkWords.length
      ? '<div class="oet-word-chips-wrap" id="pron-word-chips">' +
          chunkWords.map(function (w, idx) {
            var clean = String(w).toLowerCase().replace(/[^a-z0-9]/g, "");
            var scoreCls = "";
            if (res && res.transcript && clean) {
              scoreCls = spokenWordSet[clean] ? " score-ok" : " score-miss";
            }
            var pauseMarker = (ui.pronShowStress && /[,.;:—-]$/.test(w) && idx < chunkWords.length - 1)
              ? ' <span class="muted small" aria-hidden="true" style="font-weight:800;color:#0d736a;">/</span>'
              : "";
            return (
              '<button type="button" class="word-chip js-pron-word-chip' + scoreCls + '" data-word-idx="' + idx + '" data-word-text="' + esc(w) + '">' +
                esc(w) +
              '</button>' + pauseMarker
            );
          }).join("") +
        '</div>'
      : "";

    var topbar = renderStudioTopbarHtml({
      studioSlug: "pronunciation",
      ui: ui,
      items: drills,
      index: picked.index,
      getId: function (x) { return x.id; },
      getLabel: function (x) { return x.title; },
      showRuleJump: true,
      firstMove: firstMove,
      currentNode: d.node
    });

    root.innerHTML =
      '<div class="oet-studio-shell">' +
        topbar +
        '<div class="card">' +
          '<div class="row-between" style="gap:10px;margin-bottom:12px;flex-wrap:wrap;">' +
            '<div class="row" style="gap:6px;flex-wrap:wrap;">' +
              '<span class="chip ' + (d.kind === "medical_stress" ? "chip-blue" : "chip-amber") + '">' + (d.kind === "medical_stress" ? "Medical Word Stress" : "10-Second Empathy Opener") + '</span>' +
              '<span class="chip chip-neutral">' + esc(d.profession === "medicine" ? "Medicine" : d.profession === "nursing" ? "Nursing" : "Nursing & Medicine") + '</span>' +
              (d.clinicalContext ? '<span class="muted small">' + esc(d.clinicalContext) + '</span>' : '') +
            '</div>' +
            '<div class="oet-seg-group" role="group" aria-label="Accent selector">' +
              VALID_ACCENTS.map(function (ac) {
                var active = accent === ac;
                return '<button type="button" class="oet-seg-pill js-pron-accent' + (active ? " active" : "") + '" data-accent="' + ac + '" title="' + esc(ACCENT_META[ac].label) + '">' + ACCENT_META[ac].code + ' · ' + ac + '</button>';
              }).join("") +
            '</div>' +
          '</div>' +

          '<div class="oet-alert oet-alert-blue" style="margin-bottom:12px;font-size:12.5px;">' +
            '<strong>OET Accent Assurance:</strong> OET accepts natural Nepali &amp; South Asian accents. The AU / UK / US selector trains your ear and stress clarity against Australian, UK, and US patient prompts.' +
          '</div>' +

          '<h3 style="margin:0 0 8px;font-size:18px;line-height:1.35;">' + esc(d.termOrPrompt) + '</h3>' +

          (d.patientCue
            ? '<div class="oet-alert oet-alert-amber" style="margin-bottom:12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">' +
                '<div><strong>Patient Cue:</strong> &ldquo;' + esc(d.patientCue) + '&rdquo;</div>' +
                '<button type="button" class="btn btn-outline btn-sm" id="pron-play-cue-btn">' + svgIcon("volume") + '<span>Hear Patient</span></button>' +
              '</div>'
            : '') +

          '<div class="oet-pron-audio-bar" style="margin-bottom:12px;">' +
            '<button type="button" class="oet-pron-btn primary" id="pron-play-btn">' + svgIcon("play") + '<span>Play</span></button>' +
            '<button type="button" class="oet-pron-btn' + (ui.pronRate === 0.75 ? " active" : "") + ' js-pron-rate" data-rate="0.75">0.75x</button>' +
            '<button type="button" class="oet-pron-btn' + (ui.pronRate === 1.0 ? " active" : "") + ' js-pron-rate" data-rate="1">1x</button>' +
            '<button type="button" class="oet-pron-btn' + (ui.pronLoop ? " active" : "") + '" id="pron-loop-btn" aria-pressed="' + ui.pronLoop + '">' + svgIcon("loop") + '<span>Loop</span></button>' +
            '<span class="muted small" id="pron-audio-status" style="margin-left:auto;white-space:nowrap;">Model (' + esc(ACCENT_META[accent].code) + ')</span>' +
          '</div>' +

          '<div class="row-between" style="margin-bottom:10px;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-outline btn-sm" id="pron-toggle-stress" aria-expanded="' + ui.pronShowStress + '">' +
              svgIcon("spark") + '<span>' + (ui.pronShowStress ? "Hide syllable stress &amp; pauses" : "Show syllable stress &amp; pauses") + '</span>' +
            '</button>' +
            (showWordChips ? '<span class="muted small">Tap any word chip below to study 1x / 0.75x &amp; compare with your voice</span>' : '') +
          '</div>' +

          (ui.pronShowStress ? '<div style="margin-bottom:12px;">' + renderSyllableMarkupHtml(d.stressGuide, d.ipaHint) + '</div>' : '') +

          wordChipsHtml +
          '<div id="pron-word-popover-host"></div>' +

          '<div class="oet-mic-panel" style="margin-top:14px;">' +
            '<div class="row" style="gap:12px;align-items:center;">' +
              '<button type="button" class="oet-mic-orb" id="pron-mic-btn" aria-label="Tap to speak" aria-pressed="false">' + svgIcon("mic") + '</button>' +
              '<div>' +
                '<div style="font-weight:700;font-size:14px;" id="pron-mic-label">Record Your Voice</div>' +
                '<div class="muted small" id="pron-mic-status">Safe private recording — compare word-by-word and replay anytime</div>' +
              '</div>' +
            '</div>' +
            '<div class="row hidden" id="pron-live-strip" style="gap:10px;align-items:center;">' +
              '<div class="oet-vu-bars" aria-hidden="true"><span class="oet-vu-bar"></span><span class="oet-vu-bar"></span><span class="oet-vu-bar"></span><span class="oet-vu-bar"></span><span class="oet-vu-bar"></span><span class="oet-vu-bar"></span></div>' +
              '<span class="tabular small" style="font-weight:700;" id="pron-rec-timer">00:00</span>' +
              '<button type="button" class="btn btn-outline btn-sm" id="pron-rec-cancel">Cancel</button>' +
            '</div>' +
          '</div>' +
          '<div id="pron-mic-recovery" style="margin-top:8px;"></div>' +

          '<div style="margin-top:14px;">' +
            '<label for="pron-input" class="field-label" style="display:block;font-weight:700;font-size:13px;margin-bottom:5px;">' +
              (d.kind === "medical_stress" ? "Spoken / Typed Practice Input (silent study fallback)" : "Your 10-Second Empathetic Opening (spoken transcript or typed)") +
            '</label>' +
            '<textarea id="pron-input" class="input-area" rows="3" data-clinical-draft="true" placeholder="' + (d.kind === "medical_stress" ? "Speak using the microphone above, or type the target phrase here…" : "Validate their exact worry first before giving medical instructions…") + '">' + esc((res && res.transcript) || "") + '</textarea>' +
          '</div>' +

          '<div class="row-between" style="margin-top:12px;gap:10px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-primary" id="pron-check-btn">Check Clarity &amp; Stress</button>' +
            '<button type="button" class="btn btn-outline btn-sm" id="pron-next-drill">Next Drill &rarr;</button>' +
          '</div>' +
          '<div class="muted small" style="margin-top:10px;"><strong>Clinical Tip:</strong> ' + esc(d.clinicalTip) + '</div>' +
          '<div id="pron-result" style="margin-top:14px;"></div>' +
        '</div>' +
      '</div>';

    wireStudioTopbar(root, ctx, {
      studioSlug: "pronunciation",
      ui: ui,
      firstMove: firstMove,
      currentNode: d.node,
      onFilterChange: function () {
        ui.pronDrillId = null;
        renderPronunciationStudio(root, ctx, catalog, seq);
      },
      onSelectId: function (id) {
        stopActiveMedia();
        ui.pronDrillId = id;
        ui.pronShowStress = false;
        ui.pronSelectedWordIdx = null;
        renderPronunciationStudio(root, ctx, catalog, seq);
      },
      onStep: function (delta) {
        stopActiveMedia();
        var nextItem = drills[(picked.index + delta + drills.length) % drills.length];
        ui.pronDrillId = nextItem.id;
        ui.pronShowStress = false;
        ui.pronSelectedWordIdx = null;
        renderPronunciationStudio(root, ctx, catalog, seq);
      }
    });

    // Accent toggle
    Array.prototype.forEach.call(root.querySelectorAll(".js-pron-accent"), function (btn) {
      btn.addEventListener("click", function () {
        stopActiveMedia();
        ui.accent = btn.getAttribute("data-accent") || "en-AU";
        try { global.localStorage && global.localStorage.setItem(PREF_ACCENT_KEY, ui.accent); } catch (_) {}
        renderPronunciationStudio(root, ctx, catalog, seq);
      });
    });

    // Stress toggle
    var toggleStressBtn = root.querySelector("#pron-toggle-stress");
    if (toggleStressBtn) {
      toggleStressBtn.addEventListener("click", function () {
        ui.pronShowStress = !ui.pronShowStress;
        renderPronunciationStudio(root, ctx, catalog, seq);
      });
    }

    // Audio playback controls via window.OetAudioEngine
    var playBtn = root.querySelector("#pron-play-btn");
    var loopBtn = root.querySelector("#pron-loop-btn");
    var audioStatus = root.querySelector("#pron-audio-status");

    if (eng && typeof eng.subscribe === "function") {
      var unsub = eng.subscribe(function (st) {
        if (seq !== _renderSeq) return;
        var playingModel = st.clipId === modelClipId && st.status === "playing";
        var pausedModel = st.clipId === modelClipId && st.status === "paused";
        if (playBtn) {
          playBtn.innerHTML = (playingModel ? svgIcon("pause") : svgIcon("play")) + '<span>' + (playingModel ? "Pause" : pausedModel ? "Resume" : "Play") + '</span>';
        }
        if (audioStatus && st.clipId === modelClipId) {
          audioStatus.textContent = playingModel
            ? "Playing (" + ACCENT_META[accent].code + " · " + ui.pronRate + "x)"
            : pausedModel ? "Paused" : "Model (" + ACCENT_META[accent].code + ")";
        }
        var chips = root.querySelectorAll(".js-pron-word-chip");
        Array.prototype.forEach.call(chips, function (ch, idx) {
          var mappedIdx = resolveTimingWordIdx(ch.getAttribute("data-word-text"), idx, loadedTimings || st.timings);
          ch.classList.toggle("is-speaking", playingModel && st.activeWordIdx === mappedIdx);
        });
      });
      registerCleanup(unsub);
    }

    if (playBtn) {
      playBtn.addEventListener("click", function () {
        if (!eng) {
          callToast(ctx, "Audio engine unavailable.", "error");
          return;
        }
        var st = eng.getState();
        if (st.clipId === modelClipId && (st.status === "playing" || st.status === "paused")) {
          eng.togglePause();
          return;
        }
        eng.play({
          clipId: modelClipId,
          accent: accent,
          text: d.targetSentence || (chunkWords.join(" ")),
          rate: ui.pronRate,
          loop: ui.pronLoop,
          ttsEnabled: true,
          allowBrowserTtsFallback: true,
          onError: function () {
            callToast(ctx, "Could not play audio clip — try typing or recording directly.", "info");
          }
        });
      });
    }

    var cueBtn = root.querySelector("#pron-play-cue-btn");
    if (cueBtn && cueClipId) {
      cueBtn.addEventListener("click", function () {
        if (!eng) return;
        eng.play({
          clipId: cueClipId,
          accent: accent,
          text: d.patientCue,
          rate: ui.pronRate,
          loop: false,
          ttsEnabled: true,
          allowBrowserTtsFallback: true
        });
      });
    }

    Array.prototype.forEach.call(root.querySelectorAll(".js-pron-rate"), function (btn) {
      btn.addEventListener("click", function () {
        ui.pronRate = Number(btn.getAttribute("data-rate")) || 1.0;
        Array.prototype.forEach.call(root.querySelectorAll(".js-pron-rate"), function (b) {
          b.classList.toggle("active", Number(b.getAttribute("data-rate")) === ui.pronRate);
        });
        if (eng && typeof eng.setRate === "function") eng.setRate(ui.pronRate);
      });
    });

    if (loopBtn) {
      loopBtn.addEventListener("click", function () {
        ui.pronLoop = !ui.pronLoop;
        loopBtn.classList.toggle("active", ui.pronLoop);
        loopBtn.setAttribute("aria-pressed", String(ui.pronLoop));
        if (eng && typeof eng.setLoop === "function") eng.setLoop(ui.pronLoop);
      });
    }

    // Interactive word chips + Dark floating word-comparison popover
    var popHost = root.querySelector("#pron-word-popover-host");
    function openWordPopover(chipIdx, wordText) {
      if (!popHost) return;
      ui.pronSelectedWordIdx = chipIdx;
      Array.prototype.forEach.call(root.querySelectorAll(".js-pron-word-chip"), function (c, i) {
        c.classList.toggle("is-active", i === chipIdx);
      });
      var timingIdx = resolveTimingWordIdx(wordText, chipIdx, loadedTimings || (eng && eng.getState().timings));
      var currentRec = ui.pronRecById[d.id];
      var canHearYours = Boolean(currentRec && (currentRec.recordingId || currentRec.audioBuffer || currentRec.audioUrl));
      var cleanW = String(wordText).toLowerCase().replace(/[^a-z0-9]/g, "");
      var matched = res && res.transcript ? Boolean(spokenWordSet[cleanW]) : null;
      var badgeHtml = matched === null
        ? '<span class="chip chip-blue" style="font-size:11px;">Word Study</span>'
        : matched
          ? '<span class="chip chip-emerald" style="font-size:11px;">Heard Clearly</span>'
          : '<span class="chip chip-rose" style="font-size:11px;">Needs Stress Focus</span>';

      popHost.innerHTML =
        '<div class="word-popover-dark word-popover" role="region" aria-label="Word comparison">' +
          '<div class="oet-wp-head">' +
            '<div>' +
              '<div class="row" style="gap:8px;align-items:center;">' +
                '<span class="oet-wp-word">' + esc(wordText) + '</span>' +
                badgeHtml +
              '</div>' +
              '<div class="small" style="color:#cbd5e1;margin-top:3px;">Accent: ' + esc(ACCENT_META[accent].label) + '</div>' +
            '</div>' +
            '<button type="button" class="oet-wp-close js-wp-close" aria-label="Close word comparison">&times;</button>' +
          '</div>' +
          '<div class="oet-wp-actions">' +
            '<button type="button" class="oet-wp-btn ideal js-wp-ideal-1x">' + svgIcon("play") + '<span>Ideal 1x</span></button>' +
            '<button type="button" class="oet-wp-btn js-wp-ideal-slow">' + svgIcon("play") + '<span>Ideal 0.75x</span></button>' +
            (canHearYours ? '<button type="button" class="oet-wp-btn yours js-wp-yours">' + svgIcon("volume") + '<span>Hear Your Word</span></button>' : '') +
          '</div>' +
          '<div class="small" style="color:#cbd5e1;border-top:1px solid rgba(255,255,255,0.14);padding-top:8px;">' + esc(d.clinicalTip) + '</div>' +
        '</div>';

      popHost.querySelector(".js-wp-close").addEventListener("click", function () {
        ui.pronSelectedWordIdx = null;
        Array.prototype.forEach.call(root.querySelectorAll(".js-pron-word-chip"), function (c) { c.classList.remove("is-active"); });
        popHost.innerHTML = "";
      });
      popHost.querySelector(".js-wp-ideal-1x").addEventListener("click", function () {
        if (eng && typeof eng.playWord === "function") {
          eng.playWord(modelClipId, timingIdx, { rate: 1.0, accent: accent, text: d.targetSentence || chunkWords.join(" ") });
        }
      });
      popHost.querySelector(".js-wp-ideal-slow").addEventListener("click", function () {
        if (eng && typeof eng.playWord === "function") {
          eng.playWord(modelClipId, timingIdx, { rate: 0.75, accent: accent, text: d.targetSentence || chunkWords.join(" ") });
        }
      });
      var yoursBtn = popHost.querySelector(".js-wp-yours");
      if (yoursBtn && currentRec) {
        yoursBtn.addEventListener("click", function () {
          var spokenTxt = (res && res.transcript) || d.targetSentence || chunkWords.join(" ");
          if (eng && typeof eng.playUserWordSlice === "function") {
            eng.playUserWordSlice(currentRec.recordingId || currentRec, chipIdx, { spokenText: spokenTxt, rate: 1.0 }).catch(function () {
              if (currentRec.audioUrl) {
                stopUserPlayback();
                var a = new Audio(currentRec.audioUrl);
                _activeAudioTag = a;
                a.play().catch(function () {});
              }
            });
          }
        });
      }
    }

    Array.prototype.forEach.call(root.querySelectorAll(".js-pron-word-chip"), function (ch) {
      ch.addEventListener("click", function () {
        var idx = Number(ch.getAttribute("data-word-idx"));
        var wText = ch.getAttribute("data-word-text") || ch.textContent;
        openWordPopover(idx, wText);
        var timingIdx = resolveTimingWordIdx(wText, idx, loadedTimings || (eng && eng.getState().timings));
        if (eng && typeof eng.playWord === "function") {
          eng.playWord(modelClipId, timingIdx, { rate: 1.0, accent: accent, text: d.targetSentence || chunkWords.join(" ") });
        }
      });
    });

    // Result rendering
    var resBox = root.querySelector("#pron-result");
    var inputEl = root.querySelector("#pron-input");
    var checkBtn = root.querySelector("#pron-check-btn");

    function renderPronResultBox(r) {
      if (!r || !resBox) return;
      var recId = r.recordingId || savedRecMap[d.id] || null;
      resBox.innerHTML =
        '<div class="oet-alert ' + (r.passed ? "oet-alert-green" : "oet-alert-amber") + '">' +
          '<div class="row-between" style="margin-bottom:4px;">' +
            '<strong class="tabular">' + (r.passed ? "Clear &amp; Ready!" : "Needs Another Rep") + ' — Clarity ' + Math.round(r.clarityPct || 0) + '%</strong>' +
            '<span class="chip ' + (r.passed ? "chip-emerald" : "chip-amber") + '">' + (r.passed ? "PASS" : "Queued for Repair") + '</span>' +
          '</div>' +
          '<div>' + esc(r.feedback) + '</div>' +
          (r.missingTerms && r.missingTerms.length ? '<div class="small" style="margin-top:6px;"><strong>Focus on:</strong> ' + esc(r.missingTerms.join(", ")) + '</div>' : '') +
        '</div>' +
        '<div class="card-soft" style="margin-top:10px;padding:12px 14px;border-radius:12px;border:1px solid var(--line,#e2e8f0);background:#f8fafc;">' +
          '<div style="font-weight:700;font-size:12.5px;color:var(--teal-dark,#095952);margin-bottom:4px;">AI Clinical Coach</div>' +
          '<div class="small" style="margin-bottom:8px;">' + esc(r.aiCoachTip || r.feedback) + '</div>' +
          '<div style="padding:8px 10px;border-radius:9px;background:#ffffff;border:1px solid var(--line,#e2e8f0);font-size:13.5px;">' +
            '<div class="muted small" style="font-weight:700;margin-bottom:2px;">Grade B Model Phrase</div>' +
            '&ldquo;' + esc(r.upgradedPhrase || r.modelPhrase) + '&rdquo;' +
          '</div>' +
        '</div>' +
        renderPermanentReplayWidgetHtml(recId, "pron-saved-rec-host");
      wirePermanentReplayWidgets(resBox, ctx);
    }

    if (res) renderPronResultBox(res);
    else if (persistedRecId && resBox) {
      resBox.innerHTML = renderPermanentReplayWidgetHtml(persistedRecId, "pron-saved-rec-host");
      wirePermanentReplayWidgets(resBox, ctx);
    }

    // Voice Recording via OetAudioEngine (prepareForMicrophone + startRecording + stopRecording)
    var micBtn = root.querySelector("#pron-mic-btn");
    var micLbl = root.querySelector("#pron-mic-label");
    var micSub = root.querySelector("#pron-mic-status");
    var liveStrip = root.querySelector("#pron-live-strip");
    var recTimer = root.querySelector("#pron-rec-timer");
    var recCancel = root.querySelector("#pron-rec-cancel");
    var recRecovery = root.querySelector("#pron-mic-recovery");
    var vuBars = liveStrip ? Array.prototype.slice.call(liveStrip.querySelectorAll(".oet-vu-bar")) : [];
    var isRec = false;

    async function submitPronunciation(payload) {
      checkBtn.disabled = true;
      var origBtnHtml = checkBtn.innerHTML;
      checkBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>Checking…</span>';
      try {
        var r = await apiCall(ctx, "/api/v1/learn/pronunciation/check", {
          method: "POST",
          body: Object.assign({
            drillId: d.id,
            latencyMs: Math.max(1, Math.round(performance.now() - itemRenderedAt)),
            evidenceId: makeEvidenceId(ctx, "ln")
          }, payload)
        });
        ui.pronResultById[d.id] = r;
        if (r.recordingId) saveRecordingId(d.id, r.recordingId);
        if (r.transcript && inputEl) inputEl.value = r.transcript;
        emitTel("studio_check_outcome", { studio: "pronunciation", drillId: d.id, passed: Boolean(r.passed) });
        renderPronResultBox(r);
        if (ctx && typeof ctx.refreshDashboard === "function") ctx.refreshDashboard().catch(function () {});
        if (ctx && typeof ctx.awardXp === "function") ctx.awardXp(r.passed ? 25 : 15, "Pronunciation Studio");
      } catch (err) {
        if (resBox) resBox.innerHTML = '<div class="oet-alert oet-alert-red">' + esc(err.message || "Check failed.") + '</div>';
      } finally {
        checkBtn.disabled = false;
        checkBtn.innerHTML = origBtnHtml;
      }
    }

    function resetMicUi() {
      isRec = false;
      if (micBtn) {
        micBtn.classList.remove("is-recording");
        micBtn.setAttribute("aria-pressed", "false");
        micBtn.innerHTML = svgIcon("mic");
      }
      if (micLbl) micLbl.textContent = "Record Your Voice";
      if (liveStrip) liveStrip.classList.add("hidden");
      if (recTimer) recTimer.textContent = "00:00";
      vuBars.forEach(function (b) { b.style.height = "5px"; });
    }

    async function handleVoiceFinish(rec) {
      resetMicUi();
      if (!rec || rec.cancelled) return;
      ui.pronRecById[d.id] = rec;
      if (micSub) micSub.textContent = "Uploading & evaluating voice…";
      var wordTimestamps = null;
      if (rec.audioBuffer && chunkWords.length && eng && typeof eng.estimateUserWordTimestamps === "function") {
        wordTimestamps = eng.estimateUserWordTimestamps(rec.audioBuffer, chunkWords);
      }
      await submitPronunciation({
        audioBase64: rec.base64,
        mimeType: rec.mimeType,
        mime: rec.mimeType,
        durationMs: Math.round((rec.durationSec || 0) * 1000),
        wordTimestamps: wordTimestamps
      });
      if (micSub) micSub.textContent = "Recorded & saved — tap any word chip above for Hear Your Word";
    }

    if (micBtn) {
      micBtn.addEventListener("click", async function () {
        if (!eng || typeof eng.startRecording !== "function") {
          if (recRecovery) recRecovery.innerHTML = '<div class="oet-alert oet-alert-amber">Voice recorder unavailable in this browser — type your phrase below.</div>';
          return;
        }
        if (isRec) {
          var finished = await eng.stopRecording("manual");
          await handleVoiceFinish(finished);
          return;
        }
        if (recRecovery) recRecovery.innerHTML = "";
        try {
          if (typeof eng.prepareForMicrophone === "function") await eng.prepareForMicrophone();
          isRec = true;
          micBtn.classList.add("is-recording");
          micBtn.setAttribute("aria-pressed", "true");
          micBtn.innerHTML = svgIcon("stop");
          if (micLbl) micLbl.textContent = "Tap to Stop & Check";
          if (micSub) micSub.textContent = "Listening — speak clearly at a steady clinical pace";
          if (liveStrip) liveStrip.classList.remove("hidden");
          await eng.startRecording({
            maxDurationSec: 25,
            silenceAutoStopMs: 3200,
            initialSilenceAutoStopMs: 6000,
            onLevel: function (lvl) {
              vuBars.forEach(function (b, idx) {
                var w = [0.6, 0.9, 1.2, 1.0, 0.85, 0.65][idx] || 0.8;
                b.style.height = Math.round(4 + clamp(lvl, 0, 1) * 16 * w) + "px";
              });
            },
            onTick: function (sec) {
              if (recTimer) recTimer.textContent = fmtClock(sec);
            },
            onAutoStop: function (rec) {
              handleVoiceFinish(rec);
            }
          });
        } catch (err) {
          resetMicUi();
          if (recRecovery) {
            recRecovery.innerHTML =
              '<div class="oet-alert oet-alert-amber">Microphone permission needed (' + esc(err && err.name ? err.name : "blocked") + '). Allow mic access or type below.</div>';
          }
        }
      });
    }

    if (recCancel) {
      recCancel.addEventListener("click", function () {
        if (eng && typeof eng.cancelRecording === "function") eng.cancelRecording();
        resetMicUi();
        if (micSub) micSub.textContent = "Recording cancelled — tap mic or type below";
      });
    }

    var runPronCheck = function () {
      var transcript = (inputEl && inputEl.value || "").trim();
      if (!transcript) {
        if (resBox) resBox.innerHTML = '<div class="oet-alert oet-alert-amber">Speak into the microphone or type your phrase first.</div>';
        return;
      }
      submitPronunciation({ transcript: transcript });
    };
    checkBtn.addEventListener("click", runPronCheck);
    if (inputEl) {
      inputEl.addEventListener("keydown", function (e) {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
          e.preventDefault();
          runPronCheck();
        }
      });
    }

    root.querySelector("#pron-next-drill").addEventListener("click", function () {
      stopActiveMedia();
      ui.pronDrillId = nextD.id;
      ui.pronShowStress = false;
      ui.pronSelectedWordIdx = null;
      renderPronunciationStudio(root, ctx, catalog, seq);
    });
  }

  /* --------------------------------------------------------------------------
   * STUDIO 2: Clinical Consultation Dictation (Listening Part A)
   * -------------------------------------------------------------------------- */
  function renderDictationStudio(root, ctx, catalog, seq) {
    var ui = getUiState(ctx);
    var eng = getAudioEngine();
    var drills = filterAndOrderItems(catalog.dictationDrills || [], ui.professionFilter, "dictation");
    var picked = pickActiveItem(drills, ui.dictDrillId);
    var d = picked.item;
    if (!d) {
      root.innerHTML = '<div class="card">No dictation dialogues available.</div>';
      return;
    }
    ui.dictDrillId = d.id;
    markItemSeen("dictation", d.id);

    var nextD = drills[(picked.index + 1) % drills.length];
    var itemRenderedAt = performance.now();
    var loadedTimings = null;

    if (eng) {
      try {
        eng.preload(d.id).catch(function () { return null; });
        if (nextD && nextD.id !== d.id && typeof eng.prefetchNext === "function") {
          eng.prefetchNext(nextD.id);
        }
        var resClip = eng.resolveClipUrl(d.id);
        if (resClip && resClip.timingsUrl && typeof eng.loadTimings === "function") {
          eng.loadTimings(resClip.timingsUrl).then(function (t) {
            loadedTimings = t;
          }).catch(function () { return null; });
        }
      } catch (_) {}
    }

    // Distinct speakers list from dialogue (speaker labels ONLY — zero dialogue text leaked pre-check!)
    var speakerOrder = [];
    (d.dialogue || []).forEach(function (turn) {
      if (turn.speaker && speakerOrder.indexOf(turn.speaker) === -1) speakerOrder.push(turn.speaker);
    });

    var dashboard = (ctx && ctx.dashboard) || {};
    var standingsMap = buildStandingsMap(dashboard);
    var firstMove = computeNodeFirstMove(d.node, standingsMap);
    var res = ui.dictResultById[d.id] || null;
    var showTranscript = Boolean(res && ui.dictShowTranscriptById[d.id]);

    var topbar = renderStudioTopbarHtml({
      studioSlug: "dictation",
      ui: ui,
      items: drills,
      index: picked.index,
      getId: function (x) { return x.id; },
      getLabel: function (x) { return x.title; },
      showRuleJump: true,
      firstMove: firstMove,
      currentNode: d.node
    });

    root.innerHTML =
      '<div class="oet-studio-shell">' +
        topbar +
        '<div class="card">' +
          '<div class="row-between" style="margin-bottom:10px;gap:8px;flex-wrap:wrap;">' +
            '<div>' +
              '<h3 style="margin:0 0 3px;font-size:18px;">' + esc(d.title) + '</h3>' +
              '<div class="muted small">' + esc(d.focus) + '</div>' +
            '</div>' +
            '<span class="chip chip-blue">' + esc(d.profession === "medicine" ? "Medicine" : d.profession === "nursing" ? "Nursing" : "Nursing & Medicine") + '</span>' +
          '</div>' +

          '<div class="card-soft" style="padding:12px 14px;border-radius:12px;border:1px solid var(--line,#e2e8f0);background:#f8fafc;margin-bottom:12px;font-size:13.5px;">' +
            '<strong>Clinical Context:</strong> ' + esc(d.context) +
          '</div>' +

          '<div class="oet-dict-player">' +
            '<div class="row-between" style="gap:10px;flex-wrap:wrap;">' +
              '<div class="row" style="gap:8px;">' +
                '<button type="button" class="btn btn-primary btn-sm" id="dict-play-btn">' + svgIcon("play") + '<span>Play</span></button>' +
                '<button type="button" class="btn btn-outline btn-sm" id="dict-stop-btn">' + svgIcon("stop") + '<span>Stop</span></button>' +
              '</div>' +
              '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
                '<div class="oet-seg-group" role="group" aria-label="Playback speed">' +
                  [0.85, 1.0, 1.15].map(function (sp) {
                    var active = ui.dictRate === sp;
                    return '<button type="button" class="oet-seg-pill js-dict-rate' + (active ? " active" : "") + '" data-rate="' + sp + '">' + sp + 'x</button>';
                  }).join("") +
                '</div>' +
                '<span class="tabular small" style="font-weight:700;" id="dict-time-label">00:00 / 00:00</span>' +
              '</div>' +
            '</div>' +
            '<div class="oet-track-bar" id="dict-track-bar" role="slider" aria-label="Timeline scrub" tabindex="0">' +
              '<div class="oet-track-fill" id="dict-track-fill"></div>' +
            '</div>' +
            '<div class="row-between" style="gap:8px;flex-wrap:wrap;">' +
              '<div class="oet-speakers-row" id="dict-speakers-row">' +
                '<span class="muted small" style="font-weight:700;">Speakers:</span>' +
                speakerOrder.map(function (sp) {
                  return '<span class="oet-speaker-chip" data-speaker="' + esc(sp) + '">' + esc(sp) + '</span>';
                }).join("") +
              '</div>' +
              '<span class="muted small" id="dict-status-text">Ready to play clinical handover</span>' +
            '</div>' +
          '</div>' +

          '<div class="grid-2" style="gap:12px;">' +
            (d.blanks || []).map(function (b, idx) {
              var savedAns = (ui.dictAnswersById[d.id] && ui.dictAnswersById[d.id][b.id]) || "";
              return (
                '<div class="card-soft" style="padding:12px 14px;border-radius:12px;border:1px solid var(--line,#e2e8f0);background:#ffffff;">' +
                  '<label for="dict-ans-' + esc(b.id) + '" style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-weight:700;font-size:13px;margin-bottom:6px;">' +
                    '<span>' + (idx + 1) + '. ' + esc(b.label) + '</span>' +
                    (b.unitRequired ? '<span class="chip chip-neutral" style="font-size:11px;">Unit: ' + esc(b.unitRequired) + '</span>' : '') +
                  '</label>' +
                  '<input type="text" id="dict-ans-' + esc(b.id) + '" class="input-area js-dict-blank" data-blank-id="' + esc(b.id) + '" data-clinical-draft="true" autocomplete="off" value="' + esc(savedAns) + '" placeholder="Type exact dose, unit, or value…" style="padding:8px 11px;min-height:40px;" />' +
                '</div>'
              );
            }).join("") +
          '</div>' +

          '<div class="row-between" style="margin-top:14px;gap:10px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-primary" id="dict-check-btn">Check Spelling &amp; Units</button>' +
            '<button type="button" class="btn btn-outline btn-sm" id="dict-next-drill">Next Dictation &rarr;</button>' +
          '</div>' +

          '<div id="dict-postcheck-transcript" style="margin-top:14px;"></div>' +
          '<div id="dict-result" style="margin-top:12px;"></div>' +
        '</div>' +
      '</div>';

    wireStudioTopbar(root, ctx, {
      studioSlug: "dictation",
      ui: ui,
      firstMove: firstMove,
      currentNode: d.node,
      onFilterChange: function () {
        ui.dictDrillId = null;
        renderDictationStudio(root, ctx, catalog, seq);
      },
      onSelectId: function (id) {
        stopActiveMedia();
        ui.dictDrillId = id;
        renderDictationStudio(root, ctx, catalog, seq);
      },
      onStep: function (delta) {
        stopActiveMedia();
        var nextItem = drills[(picked.index + delta + drills.length) % drills.length];
        ui.dictDrillId = nextItem.id;
        renderDictationStudio(root, ctx, catalog, seq);
      }
    });

    var playBtn = root.querySelector("#dict-play-btn");
    var stopBtn = root.querySelector("#dict-stop-btn");
    var timeLabel = root.querySelector("#dict-time-label");
    var trackBar = root.querySelector("#dict-track-bar");
    var trackFill = root.querySelector("#dict-track-fill");
    var statusText = root.querySelector("#dict-status-text");

    if (eng && typeof eng.subscribe === "function") {
      var unsub = eng.subscribe(function (st) {
        if (seq !== _renderSeq) return;
        var isThis = st.clipId === d.id;
        var playing = isThis && st.status === "playing";
        var paused = isThis && st.status === "paused";
        if (playBtn) {
          playBtn.innerHTML = (playing ? svgIcon("pause") : svgIcon("play")) + '<span>' + (playing ? "Pause" : paused ? "Resume" : "Play") + '</span>';
        }
        var cur = isThis ? Number(st.offsetSec || 0) : 0;
        var dur = isThis ? Number(st.durationSec || 0) : 0;
        if (timeLabel) timeLabel.textContent = fmtClock(cur) + " / " + fmtClock(dur);
        if (trackFill) trackFill.style.width = (dur > 0 ? clamp((cur / dur) * 100, 0, 100) : 0).toFixed(1) + "%";

        var activeSpeaker = null;
        var turns = (loadedTimings && loadedTimings.speakerTurns) || (st.timings && st.timings.speakerTurns) || null;
        if (playing && Array.isArray(turns)) {
          var ms = cur * 1000;
          for (var i = 0; i < turns.length; i++) {
            if (ms >= turns[i].startMs && ms <= turns[i].endMs) {
              activeSpeaker = turns[i].speaker;
              break;
            }
          }
        }
        Array.prototype.forEach.call(root.querySelectorAll(".oet-speaker-chip"), function (ch) {
          ch.classList.toggle("speaking", Boolean(activeSpeaker && ch.getAttribute("data-speaker") === activeSpeaker));
        });
        if (statusText && isThis) {
          statusText.textContent = playing
            ? (activeSpeaker ? "Speaking: " + activeSpeaker : "Playing clinical dialogue…")
            : paused ? "Paused" : "Ready";
        }
      });
      registerCleanup(unsub);
    }

    playBtn.addEventListener("click", function () {
      if (!eng) return;
      var st = eng.getState();
      if (st.clipId === d.id && (st.status === "playing" || st.status === "paused")) {
        eng.togglePause();
        return;
      }
      eng.play({
        clipId: d.id,
        dialogue: d.dialogue,
        rate: ui.dictRate,
        ttsEnabled: true,
        allowBrowserTtsFallback: true
      });
    });

    stopBtn.addEventListener("click", function () {
      if (eng) eng.stop();
    });

    Array.prototype.forEach.call(root.querySelectorAll(".js-dict-rate"), function (btn) {
      btn.addEventListener("click", function () {
        ui.dictRate = Number(btn.getAttribute("data-rate")) || 1.0;
        Array.prototype.forEach.call(root.querySelectorAll(".js-dict-rate"), function (b) {
          b.classList.toggle("active", Number(b.getAttribute("data-rate")) === ui.dictRate);
        });
        if (eng && typeof eng.setRate === "function") eng.setRate(ui.dictRate);
      });
    });

    if (trackBar) {
      trackBar.addEventListener("click", function (ev) {
        if (!eng) return;
        var st = eng.getState();
        if (st.clipId !== d.id || !st.durationSec) return;
        var rect = trackBar.getBoundingClientRect();
        if (rect.width > 0) eng.seekRatio(clamp((ev.clientX - rect.left) / rect.width, 0, 1));
      });
    }

    var postTranscriptHost = root.querySelector("#dict-postcheck-transcript");
    var resBox = root.querySelector("#dict-result");

    function renderPostCheckOutput(r) {
      if (!r) return;
      // Transcript toggle ONLY appears AFTER checking!
      if (postTranscriptHost) {
        var visible = Boolean(ui.dictShowTranscriptById[d.id]);
        postTranscriptHost.innerHTML =
          '<div class="row-between" style="margin-bottom:8px;">' +
            '<button type="button" class="btn btn-outline btn-sm" id="dict-toggle-transcript">' + (visible ? "Hide Transcript" : "Show Transcript") + '</button>' +
            '<span class="muted small">Unlocked after checking</span>' +
          '</div>' +
          (visible
            ? '<div class="card-soft" id="dict-script" style="padding:12px 14px;border-radius:12px;border:1px solid var(--line,#e2e8f0);background:#f8fafc;">' +
                (d.dialogue || []).map(function (l) {
                  return '<div class="small" style="margin-bottom:5px;"><strong>' + esc(l.speaker) + ':</strong> ' + esc(l.line) + '</div>';
                }).join("") +
              '</div>'
            : '');
        var tBtn = postTranscriptHost.querySelector("#dict-toggle-transcript");
        if (tBtn) {
          tBtn.addEventListener("click", function () {
            ui.dictShowTranscriptById[d.id] = !ui.dictShowTranscriptById[d.id];
            renderPostCheckOutput(r);
          });
        }
      }
      if (resBox) {
        resBox.innerHTML =
          '<div class="oet-alert ' + (r.scorePct >= 75 ? "oet-alert-green" : "oet-alert-amber") + '" style="margin-bottom:10px;">' +
            '<strong class="tabular">Dictation Score: ' + r.correct + ' / ' + r.total + ' (' + r.scorePct + '%)</strong>' +
          '</div>' +
          '<div class="stack-xs">' +
            (r.items || []).map(function (it) {
              var badge = it.status === "exact"
                ? '<span class="chip chip-emerald">Exact Match</span>'
                : it.status === "missing_unit"
                  ? '<span class="chip chip-amber">Missing Unit</span>'
                  : it.status === "close_spelling"
                    ? '<span class="chip chip-amber">Close Spelling</span>'
                    : '<span class="chip chip-rose">Missed</span>';
              return (
                '<div class="card-soft" style="padding:10px 12px;border-radius:10px;border:1px solid var(--line,#e2e8f0);background:#ffffff;">' +
                  '<div class="row-between" style="margin-bottom:4px;"><strong>' + esc(it.label) + '</strong>' + badge + '</div>' +
                  '<div class="small">Your note: <code>' + esc(it.userAnswer || "(blank)") + '</code> &middot; Accepted: <strong>' + esc(it.canonical) + '</strong></div>' +
                  '<div class="muted small" style="margin-top:3px;">' + esc(it.tip) + '</div>' +
                '</div>'
              );
            }).join("") +
          '</div>';
      }
    }

    if (res) renderPostCheckOutput(res);

    Array.prototype.forEach.call(root.querySelectorAll(".js-dict-blank"), function (inp) {
      inp.addEventListener("input", function () {
        if (!ui.dictAnswersById[d.id]) ui.dictAnswersById[d.id] = {};
        ui.dictAnswersById[d.id][inp.getAttribute("data-blank-id")] = inp.value;
      });
    });

    var checkBtn = root.querySelector("#dict-check-btn");
    checkBtn.addEventListener("click", async function () {
      var answers = {};
      Array.prototype.forEach.call(root.querySelectorAll(".js-dict-blank"), function (inp) {
        answers[inp.getAttribute("data-blank-id")] = inp.value;
      });
      ui.dictAnswersById[d.id] = answers;
      checkBtn.disabled = true;
      var orig = checkBtn.innerHTML;
      checkBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>Checking…</span>';
      try {
        var r = await apiCall(ctx, "/api/v1/learn/dictation/check", {
          method: "POST",
          body: {
            drillId: d.id,
            answers: answers,
            latencyMs: Math.max(1, Math.round(performance.now() - itemRenderedAt)),
            evidenceId: makeEvidenceId(ctx, "ln")
          }
        });
        ui.dictResultById[d.id] = r;
        emitTel("studio_check_outcome", { studio: "dictation", drillId: d.id, passed: r.scorePct >= 75 });
        renderPostCheckOutput(r);
        if (ctx && typeof ctx.refreshDashboard === "function") ctx.refreshDashboard().catch(function () {});
        if (ctx && typeof ctx.awardXp === "function") ctx.awardXp(r.scorePct >= 75 ? 25 : 15, "Dictation Studio");
      } catch (err) {
        if (resBox) resBox.innerHTML = '<div class="oet-alert oet-alert-red">' + esc(err.message || "Dictation check failed.") + '</div>';
      } finally {
        checkBtn.disabled = false;
        checkBtn.innerHTML = orig;
      }
    });

    root.querySelector("#dict-next-drill").addEventListener("click", function () {
      stopActiveMedia();
      ui.dictDrillId = nextD.id;
      renderDictationStudio(root, ctx, catalog, seq);
    });
  }

  /* --------------------------------------------------------------------------
   * STUDIO 3: Referral & Discharge Writing Craft (3 Sub-Modes)
   * -------------------------------------------------------------------------- */
  function renderWritingCraftStudio(root, ctx, catalog, seq) {
    var ui = getUiState(ctx);
    var submode = ui.wcSubmode || "triage";
    var items = [];
    var picked = { item: null, index: 0 };
    var currentNode = "writing-case-note-selection";

    if (submode === "triage") {
      items = filterAndOrderItems(catalog.triageDrills || [], ui.professionFilter, "writing-craft");
      picked = pickActiveItem(items, ui.triageDrillId);
      if (picked.item) ui.triageDrillId = picked.item.id;
      currentNode = (picked.item && picked.item.node) || "writing-case-note-selection";
    } else if (submode === "purpose") {
      items = filterAndOrderItems(catalog.purposeDrills || [], ui.professionFilter, "writing-craft");
      picked = pickActiveItem(items, ui.purposeDrillId);
      if (picked.item) ui.purposeDrillId = picked.item.id;
      currentNode = (picked.item && picked.item.node) || "writing-purpose";
    } else {
      items = filterAndOrderItems(catalog.registerDrills || [], ui.professionFilter, "writing-craft");
      picked = pickActiveItem(items, ui.registerDrillId);
      if (picked.item) ui.registerDrillId = picked.item.id;
      currentNode = "writing-clinical-tone";
    }

    if (picked.item) markItemSeen("writing-craft", picked.item.id);
    var itemRenderedAt = performance.now();
    var dashboard = (ctx && ctx.dashboard) || {};
    var standingsMap = buildStandingsMap(dashboard);
    var firstMove = computeNodeFirstMove(currentNode, standingsMap);

    var topbar = renderStudioTopbarHtml({
      studioSlug: "writing-craft",
      ui: ui,
      items: items,
      index: picked.index,
      getId: function (x) { return x.id; },
      getLabel: function (x, i) { return x.title || x.issue || ("Item " + (i + 1)); },
      showRuleJump: true,
      firstMove: firstMove,
      currentNode: currentNode
    });

    var submodeBarHtml =
      '<div class="row-between" style="gap:10px;flex-wrap:wrap;margin-bottom:14px;">' +
        '<div class="oet-seg-group" role="tablist" aria-label="Writing Craft Sub-modes">' +
          '<button type="button" class="oet-seg-pill js-wc-sub' + (submode === "triage" ? " active" : "") + '" data-sub="triage" role="tab" aria-selected="' + (submode === "triage") + '">Case-Note Triage</button>' +
          '<button type="button" class="oet-seg-pill js-wc-sub' + (submode === "purpose" ? " active" : "") + '" data-sub="purpose" role="tab" aria-selected="' + (submode === "purpose") + '">Opening Purpose</button>' +
          '<button type="button" class="oet-seg-pill js-wc-sub' + (submode === "register" ? " active" : "") + '" data-sub="register" role="tab" aria-selected="' + (submode === "register") + '">180–200 Word Conciseness &amp; Tone</button>' +
        '</div>' +
        '<span class="muted small">Target: Grade B (350+)</span>' +
      '</div>';

    var bodyHtml = "";
    var d = picked.item;
    if (!d) {
      bodyHtml = '<div class="oet-alert oet-alert-amber">No drills found in this filter.</div>';
    } else if (submode === "triage") {
      var picks = ui.triagePicksById[d.id] || {};
      var classifiedCount = Object.keys(picks).length;
      bodyHtml =
        '<div class="row-between" style="margin-bottom:10px;gap:8px;flex-wrap:wrap;">' +
          '<div><h3 style="margin:0 0 2px;font-size:17.5px;">' + esc(d.title) + '</h3><div class="muted small">Recipient: <strong>' + esc(d.recipient) + '</strong></div></div>' +
          '<span class="chip ' + (classifiedCount === d.bullets.length ? "chip-emerald" : "chip-neutral") + '" id="triage-progress-chip">Classified ' + classifiedCount + ' / ' + d.bullets.length + '</span>' +
        '</div>' +
        '<p class="muted small" style="margin:0 0 12px;">Classify each case-note bullet: <strong>Safety Critical</strong> (must include), <strong>Relevant</strong>, or <strong>Cut</strong> (distractor noise).</p>' +
        '<div id="triage-bullets">' +
          d.bullets.map(function (b) {
            var cur = picks[b.id] || "";
            return (
              '<div class="oet-triage-row' + (cur ? " state-" + cur : "") + '" data-bid="' + esc(b.id) + '">' +
                '<div style="flex:1 1 280px;font-size:13.5px;line-height:1.45;">' + esc(b.text) + '</div>' +
                '<div class="row" style="gap:6px;">' +
                  '<button type="button" class="oet-tag-btn js-triage-pick' + (cur === "safety_critical" ? " active-safety" : "") + '" data-bid="' + esc(b.id) + '" data-cat="safety_critical">Safety</button>' +
                  '<button type="button" class="oet-tag-btn js-triage-pick' + (cur === "relevant" ? " active-relevant" : "") + '" data-bid="' + esc(b.id) + '" data-cat="relevant">Relevant</button>' +
                  '<button type="button" class="oet-tag-btn js-triage-pick' + (cur === "cut_irrelevant" ? " active-cut" : "") + '" data-bid="' + esc(b.id) + '" data-cat="cut_irrelevant">Cut</button>' +
                '</div>' +
              '</div>'
            );
          }).join("") +
        '</div>' +
        '<div class="row-between" style="margin-top:12px;">' +
          '<button type="button" class="btn btn-primary" id="triage-check-btn">Grade Case-Note Triage</button>' +
          '<button type="button" class="btn btn-outline btn-sm js-wc-next">Next Case &rarr;</button>' +
        '</div>' +
        '<div id="wc-result" style="margin-top:14px;"></div>';
    } else if (submode === "purpose") {
      var savedPurp = ui.purposeTextById[d.id] || "";
      var initWc = savedPurp.trim() ? savedPurp.trim().split(/\s+/).length : 0;
      bodyHtml =
        '<div class="row-between" style="margin-bottom:10px;gap:8px;flex-wrap:wrap;">' +
          '<div><h3 style="margin:0 0 2px;font-size:17.5px;">' + esc(d.title) + '</h3><div class="muted small">Recipient: <strong>' + esc(d.recipient) + '</strong></div></div>' +
          '<span class="chip chip-neutral" id="purp-word-chip">' + initWc + ' words · target 25–45</span>' +
        '</div>' +
        '<div class="card-soft" style="padding:12px 14px;border-radius:12px;border:1px solid var(--line,#e2e8f0);background:#f8fafc;margin-bottom:12px;font-size:13.5px;">' +
          '<strong>Clinical Case Brief:</strong> ' + esc(d.patientSummary) +
        '</div>' +
        '<label for="purp-input" style="display:block;font-weight:700;font-size:13px;margin-bottom:6px;">Write Paragraph 1 (lead immediately with the requested clinical action)</label>' +
        '<textarea id="purp-input" class="input-area" rows="3" data-clinical-draft="true" placeholder="I am writing to request…">' + esc(savedPurp) + '</textarea>' +
        '<div class="row-between" style="margin-top:12px;">' +
          '<button type="button" class="btn btn-primary" id="purp-check-btn">Grade Opening Purpose (0–3)</button>' +
          '<button type="button" class="btn btn-outline btn-sm js-wc-next">Next Prompt &rarr;</button>' +
        '</div>' +
        '<div id="wc-result" style="margin-top:14px;"></div>';
    } else {
      var kindTag = d.kind === "conciseness_surgery"
        ? "180–200 Word Conciseness Surgery"
        : d.kind === "grammar_precision"
          ? "Clinical Grammar Precision"
          : "Clinical Tone Upgrade";
      bodyHtml =
        '<div class="row-between" style="margin-bottom:10px;gap:8px;flex-wrap:wrap;">' +
          '<div><h3 style="margin:0 0 2px;font-size:17.5px;">' + esc(d.issue) + '</h3><div class="muted small">Select the natural Grade B clinical phrasing.</div></div>' +
          '<div class="row" style="gap:6px;">' +
            '<span class="chip chip-amber">' + esc(kindTag) + '</span>' +
            (d.wordCountBefore && d.wordCountAfter ? '<span class="chip chip-teal tabular">' + d.wordCountBefore + 'w &rarr; ' + d.wordCountAfter + 'w</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="oet-alert oet-alert-red" style="margin-bottom:12px;">' +
          '<strong>Flawed C+ Draft:</strong> &ldquo;' + esc(d.flawed) + '&rdquo;' +
        '</div>' +
        '<div id="reg-certainty-host">' + renderCertaintyBarHtml(null, false) + '</div>' +
        '<div class="oet-choice-list" id="reg-choices">' +
          d.options.map(function (o) {
            return (
              '<button type="button" class="oet-choice-btn js-reg-opt" data-key="' + esc(o.key) + '">' +
                '<strong>' + esc(o.key) + '</strong>' +
                '<span>' + esc(o.text) + '</span>' +
              '</button>'
            );
          }).join("") +
        '</div>' +
        '<div class="row-between" style="margin-top:12px;">' +
          '<span></span>' +
          '<button type="button" class="btn btn-outline btn-sm js-wc-next">Next Sentence &rarr;</button>' +
        '</div>' +
        '<div id="wc-result" style="margin-top:14px;"></div>';
    }

    root.innerHTML =
      '<div class="oet-studio-shell">' +
        topbar +
        '<div class="card">' +
          submodeBarHtml +
          bodyHtml +
        '</div>' +
      '</div>';

    wireStudioTopbar(root, ctx, {
      studioSlug: "writing-craft",
      ui: ui,
      firstMove: firstMove,
      currentNode: currentNode,
      onFilterChange: function () {
        ui.triageDrillId = null;
        ui.purposeDrillId = null;
        ui.registerDrillId = null;
        renderWritingCraftStudio(root, ctx, catalog, seq);
      },
      onSelectId: function (id) {
        if (submode === "triage") ui.triageDrillId = id;
        else if (submode === "purpose") ui.purposeDrillId = id;
        else ui.registerDrillId = id;
        renderWritingCraftStudio(root, ctx, catalog, seq);
      },
      onStep: function (delta) {
        if (!items.length) return;
        var nextIt = items[(picked.index + delta + items.length) % items.length];
        if (submode === "triage") ui.triageDrillId = nextIt.id;
        else if (submode === "purpose") ui.purposeDrillId = nextIt.id;
        else ui.registerDrillId = nextIt.id;
        renderWritingCraftStudio(root, ctx, catalog, seq);
      }
    });

    Array.prototype.forEach.call(root.querySelectorAll(".js-wc-sub"), function (btn) {
      btn.addEventListener("click", function () {
        ui.wcSubmode = btn.getAttribute("data-sub") || "triage";
        renderWritingCraftStudio(root, ctx, catalog, seq);
      });
    });

    var nextWc = root.querySelector(".js-wc-next");
    if (nextWc && items.length) {
      nextWc.addEventListener("click", function () {
        var nextIt = items[(picked.index + 1) % items.length];
        if (submode === "triage") ui.triageDrillId = nextIt.id;
        else if (submode === "purpose") ui.purposeDrillId = nextIt.id;
        else ui.registerDrillId = nextIt.id;
        renderWritingCraftStudio(root, ctx, catalog, seq);
      });
    }

    var resBox = root.querySelector("#wc-result");
    if (!d) return;

    if (submode === "triage") {
      if (!ui.triagePicksById[d.id]) ui.triagePicksById[d.id] = {};
      var triagePicks = ui.triagePicksById[d.id];
      var progressChip = root.querySelector("#triage-progress-chip");
      Array.prototype.forEach.call(root.querySelectorAll(".js-triage-pick"), function (btn) {
        btn.addEventListener("click", function () {
          var bid = btn.getAttribute("data-bid");
          var cat = btn.getAttribute("data-cat");
          triagePicks[bid] = cat;
          var row = root.querySelector('[data-bid="' + bid + '"]');
          if (row) {
            row.className = "oet-triage-row state-" + cat;
            Array.prototype.forEach.call(row.querySelectorAll(".js-triage-pick"), function (b) {
              b.classList.remove("active-safety", "active-relevant", "active-cut");
            });
            btn.classList.add(cat === "safety_critical" ? "active-safety" : cat === "relevant" ? "active-relevant" : "active-cut");
          }
          var cnt = Object.keys(triagePicks).length;
          if (progressChip) {
            progressChip.textContent = "Classified " + cnt + " / " + d.bullets.length;
            progressChip.className = "chip " + (cnt === d.bullets.length ? "chip-emerald" : "chip-neutral");
          }
        });
      });

      var tCheckBtn = root.querySelector("#triage-check-btn");
      var renderTriageResult = function (r) {
        if (!r || !resBox) return;
        resBox.innerHTML =
          '<div class="oet-alert ' + (r.passed ? "oet-alert-green" : "oet-alert-amber") + '" style="margin-bottom:10px;">' +
            '<strong class="tabular">Triage Accuracy: ' + r.correct + ' / ' + r.total + ' (' + r.scorePct + '%)</strong> — ' +
            (r.passed ? "Sharp clinical prioritization!" : "Missed items queued to Mistake Clinic.") +
          '</div>' +
          '<div class="stack-xs">' +
            r.items.map(function (it) {
              return (
                '<div style="padding:8px 12px;border-radius:10px;border:1px solid var(--line,#e2e8f0);border-left:4px solid ' + (it.correct ? "#16a34a" : "#dc2626") + ';background:#ffffff;">' +
                  '<div class="small"><strong>' + (it.correct ? "Correct" : "Missed") + '</strong> &middot; Expected: <code>' + esc(it.expected) + '</code> ' + (it.picked ? '(Picked: ' + esc(it.picked) + ')' : '(Unclassified)') + '</div>' +
                  '<div class="muted small" style="margin-top:2px;">' + esc(it.why) + '</div>' +
                '</div>'
              );
            }).join("") +
          '</div>';
      };
      if (ui.triageResultById[d.id]) renderTriageResult(ui.triageResultById[d.id]);

      tCheckBtn.addEventListener("click", async function () {
        tCheckBtn.disabled = true;
        var orig = tCheckBtn.innerHTML;
        tCheckBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>Scoring…</span>';
        try {
          var r = await apiCall(ctx, "/api/v1/learn/triage/check", {
            method: "POST",
            body: {
              drillId: d.id,
              picks: triagePicks,
              latencyMs: Math.max(1, Math.round(performance.now() - itemRenderedAt)),
              evidenceId: makeEvidenceId(ctx, "ln")
            }
          });
          ui.triageResultById[d.id] = r;
          emitTel("studio_check_outcome", { studio: "writing-craft", submode: "triage", drillId: d.id, passed: Boolean(r.passed) });
          renderTriageResult(r);
          if (ctx && typeof ctx.refreshDashboard === "function") ctx.refreshDashboard().catch(function () {});
          if (ctx && typeof ctx.awardXp === "function") ctx.awardXp(r.passed ? 25 : 15, "Writing Triage");
        } catch (err) {
          resBox.innerHTML = '<div class="oet-alert oet-alert-red">' + esc(err.message || "Triage check failed.") + '</div>';
        } finally {
          tCheckBtn.disabled = false;
          tCheckBtn.innerHTML = orig;
        }
      });
    } else if (submode === "purpose") {
      var pInp = root.querySelector("#purp-input");
      var wChip = root.querySelector("#purp-word-chip");
      var pBtn = root.querySelector("#purp-check-btn");
      pInp.addEventListener("input", function () {
        ui.purposeTextById[d.id] = pInp.value;
        var wc = pInp.value.trim() ? pInp.value.trim().split(/\s+/).length : 0;
        if (wChip) {
          wChip.textContent = wc + " words · target 25–45";
          wChip.className = "chip " + (wc >= 25 && wc <= 45 ? "chip-emerald" : wc > 55 ? "chip-amber" : "chip-neutral");
        }
      });
      var renderPurposeRes = function (r) {
        if (!r || !resBox) return;
        resBox.innerHTML =
          '<div class="oet-alert ' + (r.passed ? "oet-alert-green" : "oet-alert-amber") + '">' +
            '<strong class="tabular">Opening Purpose Score: ' + r.marks + ' / ' + r.fullMarks + '</strong> (' + r.wordCount + ' words)' +
            '<ul style="margin:6px 0 8px 18px;padding:0;">' + (r.tips || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join("") + '</ul>' +
            '<div style="padding:9px 11px;border-radius:10px;background:#ffffff;border:1px solid var(--line,#e2e8f0);font-size:13.5px;color:#0f172a;">' +
              '<div class="muted small" style="font-weight:700;margin-bottom:2px;">Upgraded Grade B Opening</div>' +
              esc(r.modelOpening) +
            '</div>' +
          '</div>';
      };
      if (ui.purposeResultById[d.id]) renderPurposeRes(ui.purposeResultById[d.id]);

      var runPurposeCheck = async function () {
        var opening = pInp.value.trim();
        ui.purposeTextById[d.id] = pInp.value;
        if (!opening) {
          resBox.innerHTML = '<div class="oet-alert oet-alert-amber">Write your opening paragraph first.</div>';
          return;
        }
        pBtn.disabled = true;
        var orig = pBtn.innerHTML;
        pBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>Grading…</span>';
        try {
          var r = await apiCall(ctx, "/api/v1/learn/purpose/check", {
            method: "POST",
            body: {
              drillId: d.id,
              opening: opening,
              latencyMs: Math.max(1, Math.round(performance.now() - itemRenderedAt)),
              evidenceId: makeEvidenceId(ctx, "ln")
            }
          });
          ui.purposeResultById[d.id] = r;
          emitTel("studio_check_outcome", { studio: "writing-craft", submode: "purpose", drillId: d.id, passed: Boolean(r.passed) });
          renderPurposeRes(r);
          if (ctx && typeof ctx.refreshDashboard === "function") ctx.refreshDashboard().catch(function () {});
          if (ctx && typeof ctx.awardXp === "function") ctx.awardXp(r.passed ? 20 : 12, "Opening Purpose");
        } catch (err) {
          resBox.innerHTML = '<div class="oet-alert oet-alert-red">' + esc(err.message || "Grading failed.") + '</div>';
        } finally {
          pBtn.disabled = false;
          pBtn.innerHTML = orig;
        }
      };
      pBtn.addEventListener("click", runPurposeCheck);
      pInp.addEventListener("keydown", function (e) {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
          e.preventDefault();
          runPurposeCheck();
        }
      });
    } else {
      var selectedConf = null;
      var pendingKey = null;
      var certHost = root.querySelector("#reg-certainty-host");
      var optBtns = Array.prototype.slice.call(root.querySelectorAll(".js-reg-opt"));

      var renderRegResult = function (r, chosenKey) {
        if (!r || !resBox) return;
        optBtns.forEach(function (b) {
          b.disabled = false;
          b.classList.remove("selected", "correct", "wrong");
          var k = b.getAttribute("data-key");
          if (k === r.correctKey) b.classList.add("correct");
          else if (k === chosenKey && !r.correct) b.classList.add("wrong");
        });
        resBox.innerHTML =
          '<div class="oet-alert ' + (r.correct ? "oet-alert-green" : "oet-alert-amber") + '">' +
            '<strong>' + (r.correct ? "Spot on!" : ("Best clinical phrasing is " + esc(r.correctKey) + ".")) + '</strong> ' + esc(r.why) +
            (r.correctText ? '<div style="margin-top:6px;padding:8px 10px;border-radius:9px;background:#ffffff;border:1px solid var(--line,#e2e8f0);color:#0f172a;"><strong>Grade B Phrasing:</strong> &ldquo;' + esc(r.correctText) + '&rdquo;</div>' : '') +
          '</div>';
      };

      if (ui.registerResultById[d.id]) {
        renderRegResult(ui.registerResultById[d.id].res, ui.registerResultById[d.id].pick);
      }

      async function submitRegister(pickKey, confVal) {
        optBtns.forEach(function (b) { b.disabled = true; });
        resBox.innerHTML = '<div class="muted small row"><span class="spinner" aria-hidden="true"></span><span>Checking clinical phrasing…</span></div>';
        try {
          var r = await apiCall(ctx, "/api/v1/learn/register/check", {
            method: "POST",
            body: {
              itemId: d.id,
              pick: pickKey,
              confidence: confVal,
              latencyMs: Math.max(1, Math.round(performance.now() - itemRenderedAt)),
              evidenceId: makeEvidenceId(ctx, "ln")
            }
          });
          ui.registerResultById[d.id] = { res: r, pick: pickKey };
          emitTel("studio_check_outcome", { studio: "writing-craft", submode: "register", drillId: d.id, passed: Boolean(r.correct) });
          renderRegResult(r, pickKey);
          if (ctx && typeof ctx.refreshDashboard === "function") ctx.refreshDashboard().catch(function () {});
          if (ctx && typeof ctx.awardXp === "function") ctx.awardXp(r.correct ? 20 : 10, "Clinical Tone");
        } catch (err) {
          optBtns.forEach(function (b) { b.disabled = false; });
          resBox.innerHTML = '<div class="oet-alert oet-alert-red">' + esc(err.message || "Check failed.") + '</div>';
        }
      }

      function wireCertHost(needsPick) {
        if (!certHost) return;
        certHost.innerHTML = renderCertaintyBarHtml(selectedConf, needsPick);
        Array.prototype.forEach.call(certHost.querySelectorAll(".js-cert-btn"), function (cb) {
          cb.addEventListener("click", function () {
            selectedConf = Number(cb.getAttribute("data-confidence"));
            wireCertHost(false);
            if (pendingKey) {
              var chosen = pendingKey;
              pendingKey = null;
              submitRegister(chosen, selectedConf);
            }
          });
        });
      }
      wireCertHost(false);

      optBtns.forEach(function (btn) {
        btn.addEventListener("click", function () {
          var k = btn.getAttribute("data-key");
          if (selectedConf !== null) {
            submitRegister(k, selectedConf);
          } else {
            pendingKey = k;
            optBtns.forEach(function (b) { b.classList.toggle("selected", b.getAttribute("data-key") === k); });
            wireCertHost(true);
          }
        });
      });
    }
  }

  /* --------------------------------------------------------------------------
   * STUDIO 4: Lay-Language Patient Translator (`jargon`)
   * -------------------------------------------------------------------------- */
  function renderJargonStudio(root, ctx, catalog, seq) {
    var ui = getUiState(ctx);
    var eng = getAudioEngine();
    var drills = filterAndOrderItems(catalog.translationDrills || [], ui.professionFilter, "jargon");
    var picked = pickActiveItem(drills, ui.jargonDrillId);
    var d = picked.item;
    if (!d) {
      root.innerHTML = '<div class="card">No jargon translation drills available.</div>';
      return;
    }
    ui.jargonDrillId = d.id;
    markItemSeen("jargon", d.id);

    var nextD = drills[(picked.index + 1) % drills.length];
    var itemRenderedAt = performance.now();
    var dashboard = (ctx && ctx.dashboard) || {};
    var standingsMap = buildStandingsMap(dashboard);
    var firstMove = computeNodeFirstMove(d.node, standingsMap);
    var res = ui.jargonResultById[d.id] || null;
    var savedRecMap = getSavedRecordingMap();
    var persistedRecId = (res && res.recordingId) || savedRecMap[d.id] || null;

    var topbar = renderStudioTopbarHtml({
      studioSlug: "jargon",
      ui: ui,
      items: drills,
      index: picked.index,
      getId: function (x) { return x.id; },
      getLabel: function (x, i) { return "Case " + (i + 1) + ": " + String(x.clinicalTerm).slice(0, 44); },
      showRuleJump: true,
      firstMove: firstMove,
      currentNode: d.node
    });

    root.innerHTML =
      '<div class="oet-studio-shell">' +
        topbar +
        '<div class="card">' +
          '<div class="row-between" style="margin-bottom:10px;gap:8px;flex-wrap:wrap;">' +
            '<span class="chip chip-rose">Chart Terminology</span>' +
            '<span class="chip chip-neutral">' + esc(d.profession === "medicine" ? "Medicine" : d.profession === "nursing" ? "Nursing" : "Nursing & Medicine") + '</span>' +
          '</div>' +
          '<h3 style="margin:0 0 8px;font-size:18px;line-height:1.35;">' + esc(d.clinicalTerm) + '</h3>' +
          '<div class="muted small" style="margin-bottom:10px;"><strong>Scenario:</strong> ' + esc(d.patientContext) + '</div>' +
          (d.spokenPrompt ? '<div class="oet-alert oet-alert-amber" style="margin-bottom:12px;"><strong>Patient asks:</strong> &ldquo;' + esc(d.spokenPrompt) + '&rdquo;</div>' : '') +

          '<div class="oet-mic-panel" style="margin-bottom:12px;">' +
            '<div class="row" style="gap:12px;align-items:center;">' +
              '<button type="button" class="oet-mic-orb" id="tr-mic-btn" aria-label="Speak plain-English explanation" aria-pressed="false">' + svgIcon("mic") + '</button>' +
              '<div>' +
                '<div style="font-weight:700;font-size:14px;" id="tr-mic-label">Speak to Patient</div>' +
                '<div class="muted small" id="tr-mic-status">Practice aloud in warm, everyday English — or type below</div>' +
              '</div>' +
            '</div>' +
            '<div class="row hidden" id="tr-live-strip" style="gap:10px;align-items:center;">' +
              '<div class="oet-vu-bars" aria-hidden="true"><span class="oet-vu-bar"></span><span class="oet-vu-bar"></span><span class="oet-vu-bar"></span><span class="oet-vu-bar"></span><span class="oet-vu-bar"></span><span class="oet-vu-bar"></span></div>' +
              '<span class="tabular small" style="font-weight:700;" id="tr-rec-timer">00:00</span>' +
              '<button type="button" class="btn btn-outline btn-sm" id="tr-rec-cancel">Cancel</button>' +
            '</div>' +
          '</div>' +
          '<div id="tr-mic-recovery"></div>' +

          '<div style="margin-top:8px;">' +
            '<label for="tr-input" style="display:block;font-weight:700;font-size:13px;margin-bottom:6px;">Your warm, plain-English patient explanation</label>' +
            '<textarea id="tr-input" class="input-area" rows="3" data-clinical-draft="true" placeholder="e.g. This daily injection under the skin of your tummy prevents blood clots while you heal…">' + esc(ui.jargonTextById[d.id] || "") + '</textarea>' +
          '</div>' +

          '<div class="row-between" style="margin-top:12px;gap:10px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-primary" id="tr-check-btn">Check Plain-English Clarity</button>' +
            '<button type="button" class="btn btn-outline btn-sm" id="tr-next-btn">Next Term &rarr;</button>' +
          '</div>' +
          '<div id="tr-result" style="margin-top:14px;"></div>' +
        '</div>' +
      '</div>';

    wireStudioTopbar(root, ctx, {
      studioSlug: "jargon",
      ui: ui,
      firstMove: firstMove,
      currentNode: d.node,
      onFilterChange: function () {
        ui.jargonDrillId = null;
        renderJargonStudio(root, ctx, catalog, seq);
      },
      onSelectId: function (id) {
        stopActiveMedia();
        ui.jargonDrillId = id;
        renderJargonStudio(root, ctx, catalog, seq);
      },
      onStep: function (delta) {
        stopActiveMedia();
        var nextIt = drills[(picked.index + delta + drills.length) % drills.length];
        ui.jargonDrillId = nextIt.id;
        renderJargonStudio(root, ctx, catalog, seq);
      }
    });

    var inp = root.querySelector("#tr-input");
    var checkBtn = root.querySelector("#tr-check-btn");
    var resBox = root.querySelector("#tr-result");

    function renderJargonResult(r) {
      if (!r || !resBox) return;
      var recId = r.recordingId || savedRecMap[d.id] || null;
      resBox.innerHTML =
        '<div class="oet-alert ' + (r.passed ? "oet-alert-green" : "oet-alert-amber") + '">' +
          '<div class="row-between"><strong class="tabular">Plain-English Score: ' + r.scorePct + '%</strong><span class="chip ' + (r.passed ? "chip-emerald" : "chip-amber") + '">' + (r.passed ? "Jargon-Free" : "Refine") + '</span></div>' +
          '<div style="margin-top:5px;">' + esc(r.feedback) + '</div>' +
          (r.jargonLeft && r.jargonLeft.length ? '<div class="small" style="margin-top:6px;"><strong>Flagged Jargon:</strong> ' + r.jargonLeft.map(function (j) { return '<span class="chip chip-rose" style="font-size:11px;">' + esc(j) + '</span>'; }).join(" ") + '</div>' : '') +
        '</div>' +
        '<div class="card-soft" style="margin-top:10px;padding:12px 14px;border-radius:12px;border:1px solid var(--line,#e2e8f0);background:#f8fafc;">' +
          '<div style="font-weight:700;font-size:12.5px;color:var(--teal-dark,#095952);margin-bottom:4px;">AI Clinical Coach</div>' +
          '<div class="small" style="margin-bottom:8px;">' + esc(r.aiCoachTip || r.feedback) + '</div>' +
          '<div style="padding:8px 10px;border-radius:9px;background:#ffffff;border:1px solid var(--line,#e2e8f0);font-size:13.5px;">' +
            '<div class="muted small" style="font-weight:700;margin-bottom:2px;">Model Patient-Friendly Phrasing</div>' +
            '&ldquo;' + esc(r.upgradedPhrase || r.modelPlainEnglish) + '&rdquo;' +
          '</div>' +
          (r.why ? '<div class="muted small" style="margin-top:6px;"><strong>Why this works:</strong> ' + esc(r.why) + '</div>' : '') +
        '</div>' +
        renderPermanentReplayWidgetHtml(recId, "tr-saved-rec-host");
      wirePermanentReplayWidgets(resBox, ctx);
    }

    if (res) renderJargonResult(res);
    else if (persistedRecId && resBox) {
      resBox.innerHTML = renderPermanentReplayWidgetHtml(persistedRecId, "tr-saved-rec-host");
      wirePermanentReplayWidgets(resBox, ctx);
    }

    async function submitTranslation(payload) {
      checkBtn.disabled = true;
      var orig = checkBtn.innerHTML;
      checkBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>Checking clarity…</span>';
      try {
        var r = await apiCall(ctx, "/api/v1/learn/translation/check", {
          method: "POST",
          body: Object.assign({
            drillId: d.id,
            latencyMs: Math.max(1, Math.round(performance.now() - itemRenderedAt)),
            evidenceId: makeEvidenceId(ctx, "ln")
          }, payload)
        });
        ui.jargonResultById[d.id] = r;
        if (r.recordingId) saveRecordingId(d.id, r.recordingId);
        emitTel("studio_check_outcome", { studio: "jargon", drillId: d.id, passed: Boolean(r.passed) });
        renderJargonResult(r);
        if (ctx && typeof ctx.refreshDashboard === "function") ctx.refreshDashboard().catch(function () {});
        if (ctx && typeof ctx.awardXp === "function") ctx.awardXp(r.passed ? 20 : 12, "Jargon Translator");
      } catch (err) {
        if (resBox) resBox.innerHTML = '<div class="oet-alert oet-alert-red">' + esc(err.message || "Check failed.") + '</div>';
      } finally {
        checkBtn.disabled = false;
        checkBtn.innerHTML = orig;
      }
    }

    var micBtn = root.querySelector("#tr-mic-btn");
    var micLbl = root.querySelector("#tr-mic-label");
    var micSub = root.querySelector("#tr-mic-status");
    var liveStrip = root.querySelector("#tr-live-strip");
    var recTimer = root.querySelector("#tr-rec-timer");
    var recCancel = root.querySelector("#tr-rec-cancel");
    var recRecovery = root.querySelector("#tr-mic-recovery");
    var vuBars = liveStrip ? Array.prototype.slice.call(liveStrip.querySelectorAll(".oet-vu-bar")) : [];
    var isRec = false;

    function resetMicUi() {
      isRec = false;
      if (micBtn) {
        micBtn.classList.remove("is-recording");
        micBtn.setAttribute("aria-pressed", "false");
        micBtn.innerHTML = svgIcon("mic");
      }
      if (micLbl) micLbl.textContent = "Speak to Patient";
      if (liveStrip) liveStrip.classList.add("hidden");
      if (recTimer) recTimer.textContent = "00:00";
      vuBars.forEach(function (b) { b.style.height = "5px"; });
    }

    async function handleVoiceFinish(rec) {
      resetMicUi();
      if (!rec || rec.cancelled) return;
      ui.jargonRecById[d.id] = rec;
      if (micSub) micSub.textContent = "Saving & evaluating spoken explanation…";
      await submitTranslation({
        audioBase64: rec.base64,
        mimeType: rec.mimeType,
        mime: rec.mimeType,
        durationMs: Math.round((rec.durationSec || 0) * 1000),
        response: inp.value.trim()
      });
      if (micSub) micSub.textContent = "Spoken recording saved — replay below";
    }

    if (micBtn) {
      micBtn.addEventListener("click", async function () {
        if (!eng || typeof eng.startRecording !== "function") {
          if (recRecovery) recRecovery.innerHTML = '<div class="oet-alert oet-alert-amber">Voice recorder unavailable — type below.</div>';
          return;
        }
        if (isRec) {
          var fin = await eng.stopRecording("manual");
          await handleVoiceFinish(fin);
          return;
        }
        if (recRecovery) recRecovery.innerHTML = "";
        try {
          if (typeof eng.prepareForMicrophone === "function") await eng.prepareForMicrophone();
          isRec = true;
          micBtn.classList.add("is-recording");
          micBtn.setAttribute("aria-pressed", "true");
          micBtn.innerHTML = svgIcon("stop");
          if (micLbl) micLbl.textContent = "Tap to Stop & Check";
          if (micSub) micSub.textContent = "Listening — explain calmly as if to the patient";
          if (liveStrip) liveStrip.classList.remove("hidden");
          await eng.startRecording({
            maxDurationSec: 30,
            silenceAutoStopMs: 3200,
            initialSilenceAutoStopMs: 6000,
            onLevel: function (lvl) {
              vuBars.forEach(function (b, idx) {
                var w = [0.6, 0.9, 1.2, 1.0, 0.85, 0.65][idx] || 0.8;
                b.style.height = Math.round(4 + clamp(lvl, 0, 1) * 16 * w) + "px";
              });
            },
            onTick: function (sec) {
              if (recTimer) recTimer.textContent = fmtClock(sec);
            },
            onAutoStop: function (rec) {
              handleVoiceFinish(rec);
            }
          });
        } catch (err) {
          resetMicUi();
          if (recRecovery) recRecovery.innerHTML = '<div class="oet-alert oet-alert-amber">Microphone unavailable (' + esc(err && err.name ? err.name : "blocked") + '). Type your explanation below.</div>';
        }
      });
    }

    if (recCancel) {
      recCancel.addEventListener("click", function () {
        if (eng && typeof eng.cancelRecording === "function") eng.cancelRecording();
        resetMicUi();
      });
    }

    inp.addEventListener("input", function () {
      ui.jargonTextById[d.id] = inp.value;
    });

    var runJargonCheck = function () {
      var response = inp.value.trim();
      ui.jargonTextById[d.id] = inp.value;
      if (!response) {
        resBox.innerHTML = '<div class="oet-alert oet-alert-amber">Speak into the mic or write your plain-English explanation first.</div>';
        return;
      }
      submitTranslation({ response: response });
    };
    checkBtn.addEventListener("click", runJargonCheck);
    inp.addEventListener("keydown", function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        runJargonCheck();
      }
    });

    root.querySelector("#tr-next-btn").addEventListener("click", function () {
      stopActiveMedia();
      ui.jargonDrillId = nextD.id;
      renderJargonStudio(root, ctx, catalog, seq);
    });
  }

  /* --------------------------------------------------------------------------
   * STUDIO 5: Reading Part A/B/C Trap Spotter (`reading-traps`)
   * -------------------------------------------------------------------------- */
  function renderReadingTrapsStudio(root, ctx, catalog, seq) {
    var ui = getUiState(ctx);
    var pool = catalog.readingTrapDrills || [];
    if (ui.trapPartFilter === "A" || ui.trapPartFilter === "B" || ui.trapPartFilter === "C") {
      var partFiltered = pool.filter(function (t) { return t.part === ui.trapPartFilter; });
      if (partFiltered.length) pool = partFiltered;
    }
    var drills = filterAndOrderItems(pool, ui.professionFilter, "reading-traps");
    var picked = pickActiveItem(drills, ui.trapDrillId);
    var d = picked.item;
    if (!d) {
      root.innerHTML = '<div class="card">No reading trap drills available.</div>';
      return;
    }
    ui.trapDrillId = d.id;
    markItemSeen("reading-traps", d.id);

    var nextD = drills[(picked.index + 1) % drills.length];
    var itemRenderedAt = performance.now();
    var targetSec = d.part === "A" ? 45 : 75;
    var dashboard = (ctx && ctx.dashboard) || {};
    var standingsMap = buildStandingsMap(dashboard);
    var firstMove = computeNodeFirstMove(d.node, standingsMap);
    var savedState = ui.trapResultById[d.id] || null;

    var topbar = renderStudioTopbarHtml({
      studioSlug: "reading-traps",
      ui: ui,
      items: drills,
      index: picked.index,
      getId: function (x) { return x.id; },
      getLabel: function (x) { return "[Part " + x.part + "] " + x.title; },
      showRuleJump: true,
      firstMove: firstMove,
      currentNode: d.node
    });

    root.innerHTML =
      '<div class="oet-studio-shell">' +
        topbar +
        '<div class="card">' +
          '<div class="row-between" style="margin-bottom:12px;gap:8px;flex-wrap:wrap;">' +
            '<div class="oet-seg-group" role="tablist" aria-label="Filter by Reading Part">' +
              ["all", "A", "B", "C"].map(function (pt) {
                var lbl = pt === "all" ? "All Parts" : "Part " + pt + (pt === "A" ? " Scan" : pt === "B" ? " Gist" : " Inference");
                var active = ui.trapPartFilter === pt;
                return '<button type="button" class="oet-seg-pill js-trap-part' + (active ? " active" : "") + '" data-part="' + pt + '">' + lbl + '</button>';
              }).join("") +
            '</div>' +
            '<span class="chip chip-violet tabular" id="trap-scan-timer">' + svgIcon("clock") + ' <span>00:00 · Target ' + targetSec + 's</span></span>' +
          '</div>' +

          '<div class="card-soft" style="padding:14px 16px;border-radius:14px;border:1.5px solid var(--line,#e2e8f0);background:#f8fafc;margin-bottom:14px;">' +
            '<div class="row-between" style="margin-bottom:6px;">' +
              '<span class="chip chip-blue">OET Reading Part ' + esc(d.part) + '</span>' +
              '<strong class="small muted">' + esc(d.title) + '</strong>' +
            '</div>' +
            '<p id="trap-passage" style="margin:6px 0 0;font-size:14.5px;line-height:1.65;color:var(--ink,#0f172a);">' + esc(d.passage) + '</p>' +
          '</div>' +

          '<div style="font-weight:700;font-size:15px;margin-bottom:10px;">' + esc(d.question) + '</div>' +
          '<div id="trap-certainty-host">' + renderCertaintyBarHtml(null, false) + '</div>' +

          '<div class="oet-choice-list" id="trap-choices">' +
            d.options.map(function (o) {
              return (
                '<button type="button" class="oet-choice-btn js-trap-opt" data-key="' + esc(o.key) + '">' +
                  '<strong>' + esc(o.key) + '</strong>' +
                  '<span>' + esc(o.text) + '</span>' +
                '</button>'
              );
            }).join("") +
          '</div>' +

          '<div class="row-between" style="margin-top:12px;">' +
            '<span></span>' +
            '<button type="button" class="btn btn-outline btn-sm" id="trap-next-btn">Next Trap Drill &rarr;</button>' +
          '</div>' +
          '<div id="trap-result" style="margin-top:14px;"></div>' +
        '</div>' +
      '</div>';

    wireStudioTopbar(root, ctx, {
      studioSlug: "reading-traps",
      ui: ui,
      firstMove: firstMove,
      currentNode: d.node,
      onFilterChange: function () {
        ui.trapDrillId = null;
        renderReadingTrapsStudio(root, ctx, catalog, seq);
      },
      onSelectId: function (id) {
        stopActiveMedia();
        ui.trapDrillId = id;
        renderReadingTrapsStudio(root, ctx, catalog, seq);
      },
      onStep: function (delta) {
        stopActiveMedia();
        var nextIt = drills[(picked.index + delta + drills.length) % drills.length];
        ui.trapDrillId = nextIt.id;
        renderReadingTrapsStudio(root, ctx, catalog, seq);
      }
    });

    Array.prototype.forEach.call(root.querySelectorAll(".js-trap-part"), function (btn) {
      btn.addEventListener("click", function () {
        ui.trapPartFilter = btn.getAttribute("data-part") || "all";
        ui.trapDrillId = null;
        renderReadingTrapsStudio(root, ctx, catalog, seq);
      });
    });

    // Live scan timer
    var timerEl = root.querySelector("#trap-scan-timer span");
    var timerHandle = setInterval(function () {
      if (seq !== _renderSeq || ui.trapResultById[d.id]) return;
      var elapsed = Math.floor((performance.now() - itemRenderedAt) / 1000);
      if (timerEl) timerEl.textContent = fmtClock(elapsed) + " · Target " + targetSec + "s";
    }, 500);
    registerCleanup(function () { clearInterval(timerHandle); });

    var resBox = root.querySelector("#trap-result");
    var certHost = root.querySelector("#trap-certainty-host");
    var optBtns = Array.prototype.slice.call(root.querySelectorAll(".js-trap-opt"));
    var selectedConf = null;
    var pendingPick = null;

    function renderTrapResult(r, chosenPick, latencyMs, confUsed) {
      if (!r || !resBox) return;
      var passEl = root.querySelector("#trap-passage");
      if (passEl && r.evidenceQuote) {
        var safePass = esc(d.passage);
        var safeQuote = esc(r.evidenceQuote);
        passEl.innerHTML = safePass.replace(safeQuote, '<mark class="oet-evidence-hl">' + safeQuote + '</mark>');
      }
      optBtns.forEach(function (b) {
        b.disabled = false;
        b.classList.remove("selected", "correct", "wrong");
        var k = b.getAttribute("data-key");
        if (k === r.correctKey) b.classList.add("correct");
        else if (k === chosenPick && !r.correct) b.classList.add("wrong");
      });

      var hyperNote = (!r.correct && confUsed >= 0.85)
        ? '<div class="oet-alert oet-alert-blue" style="margin-bottom:10px;"><strong>High-Confidence Trap Caught:</strong> You marked <em>Certain</em> — study the highlighted qualifier carefully so this distractor mechanic never catches you on test day.</div>'
        : "";

      resBox.innerHTML =
        hyperNote +
        '<div class="oet-alert ' + (r.correct ? "oet-alert-green" : "oet-alert-amber") + '" style="margin-bottom:10px;">' +
          '<div class="row-between" style="margin-bottom:4px;">' +
            '<strong>' + (r.correct ? "Trap Avoided!" : "Distractor Trap Caught You") + '</strong>' +
            '<span class="chip chip-neutral tabular">Solved in ' + fmtMsShort(latencyMs) + '</span>' +
          '</div>' +
          '<div>' + esc(r.chosenFeedback) + '</div>' +
        '</div>' +
        '<div class="stack-xs">' +
          (r.allOptions || []).map(function (o) {
            return (
              '<div style="padding:9px 12px;border-radius:10px;border:1px solid var(--line,#e2e8f0);background:#ffffff;">' +
                '<div class="row" style="gap:8px;margin-bottom:3px;">' +
                  '<strong>Option ' + esc(o.key) + '</strong>' +
                  (o.trapType ? '<span class="chip chip-rose" style="font-size:11px;">' + esc(o.trapType) + '</span>' : '<span class="chip chip-emerald" style="font-size:11px;">Correct Evidence</span>') +
                '</div>' +
                '<div class="muted small">' + esc(o.trapWhy) + '</div>' +
              '</div>'
            );
          }).join("") +
        '</div>';
    }

    if (savedState) {
      renderTrapResult(savedState.res, savedState.pick, savedState.latencyMs, savedState.confidence);
    }

    async function submitTrap(pickKey, confVal) {
      var latencyMs = Math.max(1, Math.round(performance.now() - itemRenderedAt));
      optBtns.forEach(function (b) { b.disabled = true; });
      resBox.innerHTML = '<div class="muted small row"><span class="spinner" aria-hidden="true"></span><span>Checking passage evidence…</span></div>';
      try {
        var r = await apiCall(ctx, "/api/v1/learn/reading-trap/check", {
          method: "POST",
          body: {
            drillId: d.id,
            pick: pickKey,
            confidence: confVal,
            latencyMs: latencyMs,
            evidenceId: makeEvidenceId(ctx, "ln")
          }
        });
        ui.trapResultById[d.id] = { res: r, pick: pickKey, latencyMs: latencyMs, confidence: confVal };
        emitTel("studio_check_outcome", { studio: "reading-traps", drillId: d.id, passed: Boolean(r.correct), latencyMs: latencyMs });
        renderTrapResult(r, pickKey, latencyMs, confVal);
        if (ctx && typeof ctx.refreshDashboard === "function") ctx.refreshDashboard().catch(function () {});
        if (ctx && typeof ctx.awardXp === "function") ctx.awardXp(r.correct ? 25 : 12, "Reading Trap Spotter");
      } catch (err) {
        optBtns.forEach(function (b) { b.disabled = false; });
        resBox.innerHTML = '<div class="oet-alert oet-alert-red">' + esc(err.message || "Check failed.") + '</div>';
      }
    }

    function wireCertHost(needsPick) {
      if (!certHost) return;
      certHost.innerHTML = renderCertaintyBarHtml(selectedConf, needsPick);
      Array.prototype.forEach.call(certHost.querySelectorAll(".js-cert-btn"), function (cb) {
        cb.addEventListener("click", function () {
          selectedConf = Number(cb.getAttribute("data-confidence"));
          wireCertHost(false);
          if (pendingPick) {
            var k = pendingPick;
            pendingPick = null;
            submitTrap(k, selectedConf);
          }
        });
      });
    }
    wireCertHost(false);

    optBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var k = btn.getAttribute("data-key");
        if (selectedConf !== null) {
          submitTrap(k, selectedConf);
        } else {
          pendingPick = k;
          optBtns.forEach(function (b) { b.classList.toggle("selected", b.getAttribute("data-key") === k); });
          wireCertHost(true);
        }
      });
    });

    root.querySelector("#trap-next-btn").addEventListener("click", function () {
      stopActiveMedia();
      ui.trapDrillId = nextD.id;
      renderReadingTrapsStudio(root, ctx, catalog, seq);
    });
  }

  /* --------------------------------------------------------------------------
   * STUDIO 6: Root 14.25.0 Interactive Clinical Mastery Cycles
   * -------------------------------------------------------------------------- */
  function renderClinicalFigureHtml(scene) {
    if (!scene) return "";
    var els = Array.isArray(scene.elements) ? scene.elements : [];
    var byId = {};
    els.forEach(function (e) { byId[e.id] = e; });
    var arrow = (scene.arrows && scene.arrows[0]) || null;

    if (byId.before && byId.after) {
      return (
        '<div class="oet-figure-grid">' +
          '<div class="oet-figure-box before"><div class="small muted" style="font-weight:700;margin-bottom:3px;">Before (C+ Pitfall)</div><strong>' + esc(byId.before.content) + '</strong></div>' +
          '<div style="text-align:center;">' +
            '<span class="chip chip-teal">' + esc((arrow && arrow.label) || (byId.lbl_tr && byId.lbl_tr.content) || "Shift") + ' &rarr;</span>' +
          '</div>' +
          '<div class="oet-figure-box after"><div class="small muted" style="font-weight:700;margin-bottom:3px;">Grade B Standard</div><strong>' + esc(byId.after.content) + '</strong></div>' +
        '</div>'
      );
    }
    if (byId.keep && byId.cut) {
      return (
        '<div class="oet-figure-grid">' +
          '<div class="oet-figure-box after"><div class="small muted" style="font-weight:700;margin-bottom:3px;">Essential Clinical Action</div><strong>' + esc(byId.keep.content) + '</strong></div>' +
          '<div style="text-align:center;"><span class="chip chip-neutral">vs</span></div>' +
          '<div class="oet-figure-box before"><div class="small muted" style="font-weight:700;margin-bottom:3px;">Leave Aside / Cut</div><strong>' + esc(byId.cut.content) + '</strong></div>' +
        '</div>'
      );
    }
    if (byId.cue && byId.rule) {
      return (
        '<div class="oet-figure-grid">' +
          '<div class="oet-figure-box"><div class="small muted" style="font-weight:700;margin-bottom:3px;">Clinical Cue</div><strong>' + esc(byId.cue.content) + '</strong></div>' +
          '<div style="text-align:center;"><span class="chip chip-teal">' + esc((arrow && arrow.label) || "Rule") + ' &rarr;</span></div>' +
          '<div class="oet-figure-box after"><div class="small muted" style="font-weight:700;margin-bottom:3px;">OET Decision</div><strong>' + esc(byId.rule.content) + '</strong></div>' +
        '</div>'
      );
    }
    if (scene.labels && scene.labels.length) {
      return (
        '<div class="card-soft" style="padding:12px 14px;border-radius:12px;border:1.5px solid #99f6e4;background:#f0fdfa;margin:10px 0;">' +
          scene.labels.map(function (l) { return '<span class="chip chip-neutral" style="margin:3px;">' + esc(l) + '</span>'; }).join("") +
        '</div>'
      );
    }
    return "";
  }

  function orderCyclesByStanding(cycles, standingsMap, requestedNode) {
    var list = Array.isArray(cycles) ? cycles.slice() : [];
    var rank = function (st) {
      if (!st || st.attempts === 0 || st.status === "not_started") return 0;
      if (st.learnedStanding === "unsteady" || st.learnedStanding === "to_check") return 1;
      if (st.learnedStanding === "on_track" || st.status === "learning") return 2;
      if (st.isHeld || st.learnedStanding === "held") return 3;
      return 2;
    };
    list.sort(function (a, b) {
      if (requestedNode) {
        if (a.nodeId === requestedNode) return -1;
        if (b.nodeId === requestedNode) return 1;
      }
      return rank(standingsMap[a.nodeId]) - rank(standingsMap[b.nodeId]);
    });
    return list;
  }

  function renderClinicalCyclesStudio(root, ctx, catalog, seq, requestedNode) {
    var ui = getUiState(ctx);
    var dashboard = (ctx && ctx.dashboard) || {};
    var standingsMap = buildStandingsMap(dashboard);
    var rawCycles = catalog.clinicalCycles || [];
    var cycles = orderCyclesByStanding(rawCycles, standingsMap, requestedNode);
    if (requestedNode && cycles.some(function (c) { return c.nodeId === requestedNode; })) {
      ui.cycleNodeId = requestedNode;
    }
    var picked = pickActiveItem(cycles, ui.cycleNodeId, function (c) { return c.nodeId; });
    var c = picked.item;
    if (!c) {
      root.innerHTML = '<div class="card">No clinical cycles available.</div>';
      return;
    }
    ui.cycleNodeId = c.nodeId;
    markItemSeen("clinical-cycles", c.nodeId);

    if (!ui.cycleSessionByNode[c.nodeId]) {
      ui.cycleSessionByNode[c.nodeId] = {
        sessionId: "cy_" + Math.random().toString(36).slice(2, 9),
        stage: "probe", // probe | meaning | rule | hinge | reteach | practice | close | completed
        startedAtMs: performance.now(),
        probeIdx: 0,
        probeQuestion: (c.probes && c.probes[0]) || null,
        lastFeedback: null,
        practiceStepIdx: 0,
        workedAttempts: [],
        practiceFeedback: null,
        closePauseLeft: 6,
        closeResult: null,
        serverState: null
      };
    }
    var cy = ui.cycleSessionByNode[c.nodeId];
    var stageRenderedAt = performance.now();

    // Fetch live Root cycle state silently on initial entry if needed
    if (!cy.serverState && !cy._stateFetching) {
      cy._stateFetching = true;
      apiCall(ctx, "/api/v1/learn/cycles/step", {
        method: "POST",
        body: { nodeId: c.nodeId, stage: "state", sessionId: cy.sessionId }
      }).then(function (stRes) {
        if (stRes && stRes.state) cy.serverState = stRes.state;
        if (seq === _renderSeq && ui.cycleNodeId === c.nodeId) {
          var ceBox = root.querySelector("#cycle-confident-errors");
          if (ceBox && cy.serverState && Array.isArray(cy.serverState.openConfidentErrors) && cy.serverState.openConfidentErrors.length) {
            ceBox.innerHTML = '<div class="oet-alert oet-alert-amber" style="margin-bottom:12px;"><strong>Prior High-Confidence Slip Detected:</strong> Clearing this misconception before timed practice improves long-term hold.</div>';
          }
        }
      }).catch(function () {});
    }

    var nextC = cycles[(picked.index + 1) % cycles.length];
    var stBadge = standingBadgeInfo(standingsMap[c.nodeId]);
    var firstMove = computeNodeFirstMove(c.nodeId, standingsMap);

    var STAGE_TABS = [
      { id: "probe", label: "1. Probe" },
      { id: "meaning", label: "2. Meaning" },
      { id: "rule", label: "3. Rule" },
      { id: "hinge", label: "4. Hinge" },
      { id: "practice", label: "5. Practice" },
      { id: "close", label: "6. Close" }
    ];
    var stageOrderMap = { probe: 0, meaning: 1, rule: 2, hinge: 3, reteach: 3, practice: 4, close: 5, completed: 6 };
    var activeIdx = stageOrderMap[cy.stage] || 0;

    var stepperHtml =
      '<div class="oet-cycle-stepper" aria-label="6-stage cycle progress">' +
        STAGE_TABS.map(function (st, idx) {
          var cls = idx < activeIdx ? "done" : idx === activeIdx ? "active" : "";
          return '<div class="oet-step-pill ' + cls + '">' + esc(st.label) + '</div>';
        }).join("") +
      '</div>';

    var stageBodyHtml = "";
    if (cy.stage === "probe") {
      var pq = cy.probeQuestion || (c.probes && c.probes[0]);
      stageBodyHtml =
        '<span class="chip chip-blue" style="margin-bottom:8px;">Stage 1 · Diagnostic Misconception Probe</span>' +
        '<h3 style="margin:0 0 8px;font-size:17.5px;">' + esc(pq ? pq.prompt : c.meaningHook.question) + '</h3>' +
        (cy.lastFeedback ? '<div class="oet-alert oet-alert-blue" style="margin-bottom:10px;">' + esc(cy.lastFeedback) + '</div>' : '') +
        '<div id="cycle-certainty-host">' + renderCertaintyBarHtml(null, false) + '</div>' +
        '<div class="oet-choice-list" id="cycle-choices">' +
          (pq ? pq.options : []).map(function (o) {
            return '<button type="button" class="oet-choice-btn js-cycle-opt" data-key="' + esc(o.key) + '"><strong>' + esc(o.key) + '</strong><span>' + esc(o.text) + '</span></button>';
          }).join("") +
        '</div>';
    } else if (cy.stage === "meaning") {
      var mh = c.meaningHook;
      stageBodyHtml =
        '<span class="chip chip-teal" style="margin-bottom:8px;">Stage 2 · Meaning &amp; Clinical Comparison</span>' +
        (cy.lastFeedback ? '<div class="oet-alert oet-alert-blue" style="margin-bottom:10px;">' + esc(cy.lastFeedback) + '</div>' : '') +
        '<p style="margin:0 0 8px;font-size:15px;font-weight:600;">' + esc(mh.hook) + '</p>' +
        '<div class="muted small" style="margin-bottom:10px;"><strong>Clinical Stakes:</strong> ' + esc(mh.stakes) + '</div>' +
        renderClinicalFigureHtml(mh.figure) +
        '<div class="card-soft" style="padding:11px 14px;border-radius:12px;border:1px solid var(--line,#e2e8f0);background:#f8fafc;margin-bottom:12px;font-size:13.5px;">' +
          esc(mh.spokenExplanation || mh.meaningClaim) +
        '</div>' +
        (mh.check
          ? '<div style="font-weight:700;margin-bottom:8px;">' + esc(mh.check.prompt) + '</div>' +
            '<div id="cycle-certainty-host">' + renderCertaintyBarHtml(null, false) + '</div>' +
            '<div class="oet-choice-list" id="cycle-choices">' +
              mh.check.options.map(function (o) {
                return '<button type="button" class="oet-choice-btn js-cycle-opt" data-key="' + esc(o.key) + '"><strong>' + esc(o.key) + '</strong><span>' + esc(o.text) + '</span></button>';
              }).join("") +
            '</div>'
          : '<button type="button" class="btn btn-primary" id="cycle-meaning-continue">Continue to Direct Rule &rarr;</button>');
    } else if (cy.stage === "rule") {
      var re = c.ruleExplanation;
      stageBodyHtml =
        '<span class="chip chip-teal" style="margin-bottom:8px;">Stage 3 · Direct Usable Rule &amp; Why</span>' +
        (cy.lastFeedback ? '<div class="oet-alert oet-alert-green" style="margin-bottom:10px;">' + esc(cy.lastFeedback) + '</div>' : '') +
        '<div class="card-soft" style="padding:14px 16px;border-radius:14px;border:1.5px solid #99f6e4;background:#f0fdfa;margin-bottom:12px;">' +
          '<div style="font-weight:800;font-size:16px;color:#073835;margin-bottom:6px;">Core Clinical Rule</div>' +
          '<p style="margin:0 0 8px;font-size:14.5px;line-height:1.55;">' + esc(re.spokenRule || re.rule) + '</p>' +
          '<div class="small" style="color:#0f172a;"><strong>Why this scores Grade B:</strong> ' + esc(re.throughlineAnswer) + '</div>' +
        '</div>' +
        '<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:14px;">' +
          '<span class="muted small" style="font-weight:700;">OET Rubric Terms:</span>' +
          (re.terms || c.terms || []).map(function (t) { return '<span class="chip chip-blue">' + esc(t) + '</span>'; }).join("") +
        '</div>' +
        '<button type="button" class="btn btn-primary" id="cycle-rule-continue">Test With Hinge Check &rarr;</button>';
    } else if (cy.stage === "hinge" || cy.stage === "reteach") {
      var isReteach = cy.stage === "reteach";
      var chkObj = isReteach ? c.reteach.recheck : c.hingeCheck;
      stageBodyHtml =
        '<span class="chip ' + (isReteach ? "chip-amber" : "chip-violet") + '" style="margin-bottom:8px;">' + (isReteach ? "Stage 4B · Alternative Visual Breakdown &amp; Recheck" : "Stage 4 · Hinge Check (Misconception Test)") + '</span>' +
        (cy.lastFeedback ? '<div class="oet-alert ' + (isReteach ? "oet-alert-amber" : "oet-alert-blue") + '" style="margin-bottom:10px;">' + esc(cy.lastFeedback) + '</div>' : '') +
        (isReteach ? renderClinicalFigureHtml(cy.reteachScene || c.reteach.figure) : '') +
        '<h3 style="margin:0 0 10px;font-size:17px;">' + esc(chkObj.prompt) + '</h3>' +
        '<div id="cycle-certainty-host">' + renderCertaintyBarHtml(null, false) + '</div>' +
        '<div class="oet-choice-list" id="cycle-choices">' +
          chkObj.options.map(function (o) {
            return '<button type="button" class="oet-choice-btn js-cycle-opt" data-key="' + esc(o.key) + '"><strong>' + esc(o.key) + '</strong><span>' + esc(o.text) + '</span></button>';
          }).join("") +
        '</div>';
    } else if (cy.stage === "practice") {
      var stepsList = c.fadedPrompts || [];
      var curStep = stepsList[cy.practiceStepIdx] || stepsList[stepsList.length - 1];
      var rungLabel = cy.practiceStepIdx === 0 ? "Worked Step (Guided)" : cy.practiceStepIdx === 1 ? "Faded Scaffold" : "Own Clinical Draft";
      stageBodyHtml =
        '<div class="row-between" style="margin-bottom:8px;gap:8px;flex-wrap:wrap;">' +
          '<span class="chip chip-emerald">Stage 5 · Worked &rarr; Faded &rarr; Own Practice</span>' +
          '<span class="chip chip-blue">' + esc(rungLabel) + ' (' + (cy.practiceStepIdx + 1) + ' / ' + stepsList.length + ')</span>' +
        '</div>' +
        (cy.lastFeedback ? '<div class="oet-alert oet-alert-green" style="margin-bottom:10px;">' + esc(cy.lastFeedback) + '</div>' : '') +
        '<div class="card-soft" style="padding:12px 14px;border-radius:12px;border:1px solid var(--line,#e2e8f0);background:#f8fafc;margin-bottom:12px;">' +
          '<div class="small" style="font-weight:700;color:var(--teal-dark,#095952);margin-bottom:4px;">' + esc(curStep.stepLabel) + '</div>' +
          '<div class="small"><strong>Model Scaffold:</strong> <code>' + esc(curStep.prefilledExample) + '</code></div>' +
        '</div>' +
        '<label for="cycle-response-input" style="display:block;font-weight:700;font-size:13.5px;margin-bottom:6px;">' + esc(curStep.learnerPrompt) + '</label>' +
        '<textarea id="cycle-response-input" class="input-area" rows="3" data-clinical-draft="true" placeholder="Write your clinical completion here…"></textarea>' +
        (cy.practiceFeedback ? '<div class="oet-alert ' + (cy.practiceFeedback.passed ? "oet-alert-green" : "oet-alert-amber") + '" style="margin-top:10px;">' + esc(cy.practiceFeedback.text) + (cy.practiceFeedback.modelAnswer ? '<div class="small" style="margin-top:5px;"><strong>Model:</strong> ' + esc(cy.practiceFeedback.modelAnswer) + '</div>' : '') + '</div>' : '') +
        '<div class="row-between" style="margin-top:12px;gap:8px;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-primary" id="cycle-practice-submit">Check Step</button>' +
          (cy.practiceFeedback && cy.practiceStepIdx < stepsList.length - 1
            ? '<button type="button" class="btn btn-secondary" id="cycle-next-step">Next Step &rarr;</button>'
            : cy.practiceStepIdx >= stepsList.length - 1 && cy.practiceFeedback
              ? '<button type="button" class="btn btn-emerald" id="cycle-go-close">Continue to Teach-Back Close &rarr;</button>'
              : '') +
        '</div>';
    } else if (cy.stage === "close") {
      stageBodyHtml =
        '<div class="row-between" style="margin-bottom:8px;gap:8px;flex-wrap:wrap;">' +
          '<span class="chip chip-teal">Stage 6 · Own-Words Teach-Back Pause</span>' +
          '<span class="chip chip-amber tabular" id="cycle-pause-pill">Pause &amp; recall: ' + cy.closePauseLeft + 's</span>' +
        '</div>' +
        '<p style="margin:0 0 10px;font-size:15px;font-weight:600;">' + esc(c.closePrompt.prompt) + '</p>' +
        '<label for="cycle-response-input" style="display:block;font-weight:700;font-size:13px;margin-bottom:6px;">Summarize the core clinical rule in your own words</label>' +
        '<textarea id="cycle-response-input" class="input-area" rows="3" data-clinical-draft="true" placeholder="Explain the clinical principle in plain words before revealing the full recap…"></textarea>' +
        '<div class="row-between" style="margin-top:12px;">' +
          '<button type="button" class="btn btn-primary" id="cycle-close-submit">Finish Cycle &amp; Reveal Whole Rule</button>' +
        '</div>';
    } else {
      var cr = cy.closeResult || {};
      var matchingNodeMeta = NODE_META[c.nodeId] || { studio: "writing-craft" };
      stageBodyHtml =
        '<div class="oet-alert oet-alert-green" style="margin-bottom:12px;">' +
          '<strong style="font-size:16px;">Clinical Mastery Cycle Complete!</strong>' +
          '<div style="margin-top:4px;">' + esc(cr.feedback || "Cycle complete — your >=24h delayed retention check is scheduled.") + '</div>' +
        '</div>' +
        '<div class="card-soft" style="padding:14px 16px;border-radius:14px;border:1.5px solid #99f6e4;background:#f0fdfa;margin-bottom:14px;">' +
          '<div style="font-weight:800;font-size:14px;margin-bottom:4px;">Whole Clinical Rule Recap</div>' +
          '<p style="margin:0;font-size:14.5px;line-height:1.55;">' + esc(cr.modelAnswer || c.ruleExplanation.throughlineAnswer) + '</p>' +
        '</div>' +
        '<div class="row-between" style="gap:10px;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-outline btn-sm" id="cycle-restart-btn">Replay Cycle</button>' +
          '<div class="row" style="gap:8px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-secondary btn-sm" id="cycle-open-studio">Practice in Studio</button>' +
            '<button type="button" class="btn btn-primary btn-sm" id="cycle-next-node">Next Clinical Cycle &rarr;</button>' +
          '</div>' +
        '</div>';
    }

    var topbar = renderStudioTopbarHtml({
      studioSlug: "clinical-cycles",
      ui: ui,
      items: cycles,
      index: picked.index,
      getId: function (x) { return x.nodeId; },
      getLabel: function (x) {
        var sb = standingBadgeInfo(standingsMap[x.nodeId]);
        return "[" + sb.label + "] " + x.title;
      },
      showRuleJump: false,
      firstMove: firstMove,
      currentNode: c.nodeId
    });

    root.innerHTML =
      '<div class="oet-studio-shell">' +
        topbar +
        '<div class="card">' +
          '<div class="row-between" style="margin-bottom:10px;gap:8px;flex-wrap:wrap;">' +
            '<div class="row" style="gap:6px;flex-wrap:wrap;">' +
              '<span class="chip chip-blue">' + esc(String(c.subtest || "").toUpperCase()) + '</span>' +
              '<span class="chip ' + stBadge.cls + '">' + esc(stBadge.label) + '</span>' +
            '</div>' +
            (ctx && typeof ctx.openKnowledgeDrawer === "function"
              ? '<button type="button" class="btn btn-ghost btn-sm" id="cycle-open-drawer">' + svgIcon("book") + '<span>Rubric Drawer</span></button>'
              : '') +
          '</div>' +
          '<h2 style="margin:0 0 12px;font-size:19px;line-height:1.3;">' + esc(c.title) + '</h2>' +
          stepperHtml +
          '<div id="cycle-confident-errors"></div>' +
          '<div id="cycle-stage-body">' + stageBodyHtml + '</div>' +
        '</div>' +
      '</div>';

    wireStudioTopbar(root, ctx, {
      studioSlug: "clinical-cycles",
      ui: ui,
      firstMove: firstMove,
      currentNode: c.nodeId,
      onFilterChange: function () {
        renderClinicalCyclesStudio(root, ctx, catalog, seq, null);
      },
      onSelectId: function (id) {
        ui.cycleNodeId = id;
        renderClinicalCyclesStudio(root, ctx, catalog, seq, null);
      },
      onStep: function (delta) {
        var nIt = cycles[(picked.index + delta + cycles.length) % cycles.length];
        ui.cycleNodeId = nIt.nodeId;
        renderClinicalCyclesStudio(root, ctx, catalog, seq, null);
      }
    });

    var drawerBtn = root.querySelector("#cycle-open-drawer");
    if (drawerBtn) {
      drawerBtn.addEventListener("click", function () {
        ctx.openKnowledgeDrawer(c.nodeId);
      });
    }

    // Stage event wiring
    if (cy.stage === "probe" || cy.stage === "meaning" || cy.stage === "hinge" || cy.stage === "reteach") {
      var certHost = root.querySelector("#cycle-certainty-host");
      var optBtns = Array.prototype.slice.call(root.querySelectorAll(".js-cycle-opt"));
      var selectedConf = null;
      var pendingPick = null;

      async function submitStagePick(pickKey, confVal) {
        optBtns.forEach(function (b) { b.disabled = true; });
        try {
          var bodyPayload = {
            nodeId: c.nodeId,
            stage: cy.stage,
            sessionId: cy.sessionId,
            confidence: confVal,
            latencyMs: Math.max(1, Math.round(performance.now() - stageRenderedAt)),
            evidenceId: makeEvidenceId(ctx, "ln")
          };
          if (cy.stage === "probe") {
            var pqId = (cy.probeQuestion && cy.probeQuestion.id) || "";
            bodyPayload.itemId = pqId;
            bodyPayload.pick = pickKey;
            bodyPayload.probeAnswers = [{ item: pqId, given: pickKey }];
          } else {
            bodyPayload.stepPick = pickKey;
          }
          var res = await apiCall(ctx, "/api/v1/learn/cycles/step", { method: "POST", body: bodyPayload });
          cy.lastFeedback = res.feedback || null;
          if (cy.stage === "probe") {
            if (res.nextStage === "probe" && res.nextProbeQuestion) {
              cy.probeQuestion = res.nextProbeQuestion;
              cy.probeIdx += 1;
            } else {
              cy.stage = res.nextStage || "meaning";
            }
          } else if (cy.stage === "meaning") {
            cy.stage = res.nextStage || "rule";
          } else if (cy.stage === "hinge") {
            if (res.needsReteach || res.nextStage === "reteach") {
              cy.stage = "reteach";
              cy.reteachScene = res.reteachScene || c.reteach.figure;
            } else {
              cy.stage = "practice";
            }
          } else if (cy.stage === "reteach") {
            if (res.passed || res.nextStage === "practice") {
              cy.stage = "practice";
            }
          }
          emitTel("studio_check_outcome", { studio: "clinical-cycles", nodeId: c.nodeId, stage: cy.stage, passed: Boolean(res.passed) });
          if (ctx && typeof ctx.refreshDashboard === "function") ctx.refreshDashboard().catch(function () {});
          renderClinicalCyclesStudio(root, ctx, catalog, seq, null);
        } catch (err) {
          optBtns.forEach(function (b) { b.disabled = false; });
          callToast(ctx, err.message || "Could not advance cycle.", "error");
        }
      }

      function wireCertHost(needsPick) {
        if (!certHost) return;
        certHost.innerHTML = renderCertaintyBarHtml(selectedConf, needsPick);
        Array.prototype.forEach.call(certHost.querySelectorAll(".js-cert-btn"), function (cb) {
          cb.addEventListener("click", function () {
            selectedConf = Number(cb.getAttribute("data-confidence"));
            wireCertHost(false);
            if (pendingPick) {
              var k = pendingPick;
              pendingPick = null;
              submitStagePick(k, selectedConf);
            }
          });
        });
      }
      if (certHost) wireCertHost(false);

      optBtns.forEach(function (btn) {
        btn.addEventListener("click", function () {
          var k = btn.getAttribute("data-key");
          if (selectedConf !== null) {
            submitStagePick(k, selectedConf);
          } else {
            pendingPick = k;
            optBtns.forEach(function (b) { b.classList.toggle("selected", b.getAttribute("data-key") === k); });
            wireCertHost(true);
          }
        });
      });

      var mCont = root.querySelector("#cycle-meaning-continue");
      if (mCont) {
        mCont.addEventListener("click", async function () {
          mCont.disabled = true;
          try {
            var res = await apiCall(ctx, "/api/v1/learn/cycles/step", {
              method: "POST",
              body: { nodeId: c.nodeId, stage: "meaning", sessionId: cy.sessionId, evidenceId: makeEvidenceId(ctx, "ln") }
            });
            cy.lastFeedback = res.feedback || null;
            cy.stage = "rule";
            renderClinicalCyclesStudio(root, ctx, catalog, seq, null);
          } catch (err) {
            mCont.disabled = false;
            callToast(ctx, err.message || "Error advancing.", "error");
          }
        });
      }
    } else if (cy.stage === "rule") {
      var ruleBtn = root.querySelector("#cycle-rule-continue");
      if (ruleBtn) {
        ruleBtn.addEventListener("click", async function () {
          ruleBtn.disabled = true;
          try {
            var res = await apiCall(ctx, "/api/v1/learn/cycles/step", {
              method: "POST",
              body: {
                nodeId: c.nodeId,
                stage: "rule",
                sessionId: cy.sessionId,
                latencyMs: Math.max(1, Math.round(performance.now() - stageRenderedAt)),
                evidenceId: makeEvidenceId(ctx, "ln")
              }
            });
            cy.lastFeedback = res.feedback || null;
            cy.stage = "hinge";
            renderClinicalCyclesStudio(root, ctx, catalog, seq, null);
          } catch (err) {
            ruleBtn.disabled = false;
            callToast(ctx, err.message || "Could not record rule.", "error");
          }
        });
      }
    } else if (cy.stage === "practice") {
      var pSubmit = root.querySelector("#cycle-practice-submit");
      var pInput = root.querySelector("#cycle-response-input");
      var nextStepBtn = root.querySelector("#cycle-next-step");
      var goClose = root.querySelector("#cycle-go-close");
      var stepsList = c.fadedPrompts || [];
      var curStep = stepsList[cy.practiceStepIdx] || stepsList[stepsList.length - 1];

      var submitPracticeStep = async function () {
        var txt = (pInput && pInput.value || "").trim();
        if (!txt) {
          callToast(ctx, "Write your clinical completion first.", "info");
          return;
        }
        if (pSubmit) pSubmit.disabled = true;
        try {
          var res = await apiCall(ctx, "/api/v1/learn/cycles/step", {
            method: "POST",
            body: {
              nodeId: c.nodeId,
              stage: "practice",
              sessionId: cy.sessionId,
              workedStepId: curStep.id,
              workedResponse: txt,
              workedAttempts: cy.workedAttempts,
              latencyMs: Math.max(1, Math.round(performance.now() - stageRenderedAt)),
              evidenceId: makeEvidenceId(ctx, "ln")
            }
          });
          cy.workedAttempts.push(Boolean(res.passed));
          cy.practiceFeedback = { passed: Boolean(res.passed), text: res.feedback, modelAnswer: res.modelAnswer };
          if (res.nextStage === "close") {
            cy.lastFeedback = res.feedback;
            cy.practiceFeedback = null;
            cy.stage = "close";
          } else if (res.passed && cy.practiceStepIdx < stepsList.length - 1) {
            cy.practiceStepIdx += 1;
            cy.lastFeedback = res.feedback;
            cy.practiceFeedback = null;
          }
          if (ctx && typeof ctx.refreshDashboard === "function") ctx.refreshDashboard().catch(function () {});
          renderClinicalCyclesStudio(root, ctx, catalog, seq, null);
        } catch (err) {
          if (pSubmit) pSubmit.disabled = false;
          callToast(ctx, err.message || "Practice step failed.", "error");
        }
      };

      if (pSubmit) pSubmit.addEventListener("click", submitPracticeStep);
      if (pInput) {
        pInput.addEventListener("keydown", function (e) {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            submitPracticeStep();
          }
        });
      }
      if (nextStepBtn) {
        nextStepBtn.addEventListener("click", function () {
          if (cy.practiceStepIdx < stepsList.length - 1) cy.practiceStepIdx += 1;
          cy.lastFeedback = null;
          cy.practiceFeedback = null;
          renderClinicalCyclesStudio(root, ctx, catalog, seq, null);
        });
      }
      if (goClose) {
        goClose.addEventListener("click", function () {
          cy.stage = "close";
          cy.lastFeedback = null;
          cy.practiceFeedback = null;
          renderClinicalCyclesStudio(root, ctx, catalog, seq, null);
        });
      }
    } else if (cy.stage === "close") {
      var pausePill = root.querySelector("#cycle-pause-pill");
      var pauseHandle = setInterval(function () {
        if (seq !== _renderSeq || cy.stage !== "close") {
          clearInterval(pauseHandle);
          return;
        }
        if (cy.closePauseLeft > 0) {
          cy.closePauseLeft -= 1;
          if (pausePill) {
            pausePill.textContent = cy.closePauseLeft > 0 ? ("Pause & recall: " + cy.closePauseLeft + "s") : "Ready to teach back";
            if (cy.closePauseLeft === 0) pausePill.className = "chip chip-emerald";
          }
        }
      }, 1000);
      registerCleanup(function () { clearInterval(pauseHandle); });

      var closeBtn = root.querySelector("#cycle-close-submit");
      var cInput = root.querySelector("#cycle-response-input");
      var submitCloseTeachBack = async function () {
        var tb = (cInput && cInput.value || "").trim();
        if (!tb) {
          callToast(ctx, "Write a brief 1-sentence summary in your own words.", "info");
          return;
        }
        if (closeBtn) closeBtn.disabled = true;
        var minsSpent = Math.max(1, Math.round(((performance.now() - cy.startedAtMs) / 60000) * 10) / 10);
        try {
          var res = await apiCall(ctx, "/api/v1/learn/cycles/step", {
            method: "POST",
            body: {
              nodeId: c.nodeId,
              stage: "close",
              sessionId: cy.sessionId,
              teachBackText: tb,
              minutesSpent: minsSpent,
              latencyMs: Math.max(1, Math.round(performance.now() - stageRenderedAt)),
              evidenceId: makeEvidenceId(ctx, "ln")
            }
          });
          cy.closeResult = res;
          cy.stage = "completed";
          emitTel("studio_check_outcome", { studio: "clinical-cycles", nodeId: c.nodeId, stage: "close", passed: Boolean(res.passed) });
          if (ctx && typeof ctx.refreshDashboard === "function") ctx.refreshDashboard().catch(function () {});
          if (ctx && typeof ctx.awardXp === "function") ctx.awardXp(35, "Clinical Cycle Mastered");
          renderClinicalCyclesStudio(root, ctx, catalog, seq, null);
        } catch (err) {
          if (closeBtn) closeBtn.disabled = false;
          callToast(ctx, err.message || "Could not finish cycle.", "error");
        }
      };
      if (closeBtn) closeBtn.addEventListener("click", submitCloseTeachBack);
      if (cInput) {
        cInput.addEventListener("keydown", function (e) {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            submitCloseTeachBack();
          }
        });
      }
    } else {
      var replayBtn = root.querySelector("#cycle-restart-btn");
      if (replayBtn) {
        replayBtn.addEventListener("click", function () {
          delete ui.cycleSessionByNode[c.nodeId];
          renderClinicalCyclesStudio(root, ctx, catalog, seq, null);
        });
      }
      var openStudioBtn = root.querySelector("#cycle-open-studio");
      if (openStudioBtn) {
        openStudioBtn.addEventListener("click", function () {
          var meta = NODE_META[c.nodeId] || { studio: "pronunciation" };
          var targetHash = "#/learn/" + meta.studio + (meta.submode ? "?submode=" + encodeURIComponent(meta.submode) : "");
          if (ctx && typeof ctx.navigate === "function") ctx.navigate(targetHash);
          else renderStudio(meta.studio, ctx);
        });
      }
      var nextNodeBtn = root.querySelector("#cycle-next-node");
      if (nextNodeBtn) {
        nextNodeBtn.addEventListener("click", function () {
          ui.cycleNodeId = nextC.nodeId;
          renderClinicalCyclesStudio(root, ctx, catalog, seq, null);
        });
      }
    }
  }

  /* --------------------------------------------------------------------------
   * Public Studio Router (`renderStudio(studioSlug, ctx)`)
   * -------------------------------------------------------------------------- */
  async function renderStudio(studioSlug, ctx) {
    bindGlobalHashCleanup();
    ensureLearnStyles();
    ensureManifestLoaded();
    stopActiveMedia();

    var seq = ++_renderSeq;
    var root = (ctx && ctx.rootEl) || (typeof document !== "undefined" ? document.getElementById("view-learn") : null);
    if (!root) return;

    var parsed = parseStudioSlugAndParams(studioSlug);
    var ui = getUiState(ctx);
    if (parsed.flow) {
      ui.explicitFlow = parsed.flow;
    }
    if (parsed.submode && parsed.studio === "writing-craft") {
      ui.wcSubmode = parsed.submode;
    }
    if (parsed.part && parsed.studio === "reading-traps" && (parsed.part === "A" || parsed.part === "B" || parsed.part === "C")) {
      ui.trapPartFilter = parsed.part;
    }

    emitTel("studio_change", { studio: parsed.studio, node: parsed.node || undefined });

    root.innerHTML =
      '<div class="oet-studio-shell">' +
        '<div class="card"><div class="skeleton" style="height:26px;width:48%;margin-bottom:12px;"></div><div class="skeleton" style="height:180px;width:100%;"></div></div>' +
      '</div>';

    var catalog;
    try {
      catalog = await ensureCatalogAndDashboard(ctx);
    } catch (err) {
      if (seq !== _renderSeq) return;
      root.innerHTML = '<div class="oet-alert oet-alert-red">Could not load studio items: ' + esc(err.message || "network error") + '</div>';
      return;
    }
    if (seq !== _renderSeq) return;

    if (parsed.studio === "pronunciation") return renderPronunciationStudio(root, ctx, catalog, seq);
    if (parsed.studio === "dictation") return renderDictationStudio(root, ctx, catalog, seq);
    if (parsed.studio === "writing-craft") return renderWritingCraftStudio(root, ctx, catalog, seq);
    if (parsed.studio === "jargon") return renderJargonStudio(root, ctx, catalog, seq);
    if (parsed.studio === "reading-traps") return renderReadingTrapsStudio(root, ctx, catalog, seq);
    if (parsed.studio === "clinical-cycles") return renderClinicalCyclesStudio(root, ctx, catalog, seq, parsed.node);
    return renderPronunciationStudio(root, ctx, catalog, seq);
  }

  global.OetLearnUI = {
    renderLearnHub: renderLearnHub,
    renderStudio: renderStudio,
    stopActiveMedia: stopActiveMedia,
    normalizeStudioSlug: function (slug) {
      return parseStudioSlugAndParams(slug).studio;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
