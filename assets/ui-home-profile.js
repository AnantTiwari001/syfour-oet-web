/* Syfour Prep — OET AI (v2): Clinical Study Hub, 4-Step Clinical Onboarding,
 * Profile & Settings (Google PKCE + 6-Digit Email OTP + Atomic Guest Merge),
 * 24h+ / 7-Day Held-Out Retention Check Modal, and Clinical Knowledge Guide Drawer.
 *
 * Self-contained classic browser <script> (zero bundler, zero external deps).
 * Exposes `window.OetHomeProfileUI = { renderHome, renderOnboarding, renderProfile, openKnowledgeDrawer, openHeldOutCheckModal }`.
 */
(function (global) {
  "use strict";

  var STYLE_ID = "oet-home-profile-styles";
  var ONBOARDING_DRAFT_KEY = "syfour_oet_onboarding_draft";
  var ENTRY_FLOW_KEY = "syfour_oet_entry_flow";
  var FLOW_DISMISSED_KEY = "syfour_oet_flow_banner_dismissed";
  var CHECK_STABILITY_EPS = 0;

  var DEFAULT_LEGAL_DISCLAIMER =
    "Syfour Prep is an independent English communication study tool for OET™ preparation. " +
    "Not medical advice or clinical decision support. Not affiliated with Cambridge Boxhill Language Assessment (OET).";

  var FALLBACK_REGULATORS = {
    au_ahpra: {
      id: "au_ahpra",
      label: "Australia AHPRA (Nursing / Medicine)",
      profession: "nursing",
      supportedProfessions: ["nursing", "medicine"],
      defaultAccent: "en-AU",
      sittingMode: "two_sittings_12m",
      acceptsOetAtHome: false,
      minScores: { listening: 350, reading: 360, speaking: 360, writing: 350 },
      perSittingFloors: { listening: 320, reading: 340, speaking: 350, writing: 350 },
      clubbingNote:
        "Combine up to 2 full test-centre sittings within 12 months (all 4 subtests each time); no score below 320 L / 340 R / 350 W / 350 S. OET@Home is NOT accepted.",
      note: "Effective 23 April 2026, Australia AHPRA requires 360 in Reading & Speaking and 350 (Grade B) in Listening & Writing.",
      professionOverrides: {
        nursing: {
          label: "Australia AHPRA / NMBA (Nursing & Midwifery)",
          pathwayName: "Australia AHPRA / NMBA (Nursing & Midwifery)",
          minScores: { listening: 350, reading: 360, speaking: 360, writing: 350 },
          perSittingFloors: { listening: 320, reading: 340, speaking: 350, writing: 350 }
        },
        medicine: {
          label: "Australia AHPRA / Medical Board (Medicine)",
          pathwayName: "Australia AHPRA / Medical Board of Australia",
          minScores: { listening: 350, reading: 360, speaking: 360, writing: 350 },
          perSittingFloors: { listening: 320, reading: 340, speaking: 350, writing: 350 },
          note: "Medical Board of Australia (AHPRA) requires 360 in Reading & Speaking and 350 in Listening & Writing (OET Medicine, test centre only)."
        }
      }
    },
    uk_nmc: {
      id: "uk_nmc",
      label: "UK NMC (Nursing & Midwifery)",
      profession: "nursing",
      supportedProfessions: ["nursing"],
      defaultAccent: "en-GB",
      sittingMode: "two_sittings_12m",
      acceptsOetAtHome: true,
      minScores: { listening: 350, reading: 350, speaking: 350, writing: 300 },
      perSittingFloors: { listening: 300, reading: 300, speaking: 300, writing: 250 },
      clubbingNote:
        "Combine up to 2 full OET Nursing sittings within 12 months if neither sitting falls below 300 in L/R/S or 250 in Writing. OET@Home is accepted.",
      note: "UK NMC requires Grade B (350) in Listening, Reading & Speaking, and at least C+ (300) in Writing."
    },
    nz: {
      id: "nz",
      label: "New Zealand (NCNZ / MCNZ)",
      profession: "nursing",
      supportedProfessions: ["nursing", "medicine"],
      defaultAccent: "en-AU",
      sittingMode: "two_sittings_12m",
      acceptsOetAtHome: false,
      minScores: { listening: 350, reading: 350, speaking: 350, writing: 300 },
      perSittingFloors: { listening: 300, reading: 300, speaking: 300, writing: 300 },
      clubbingNote:
        "NCNZ (Nursing) lets you combine passing subtests within 12 months; MCNZ (Medicine) allows up to 2 full sittings within 12 months with no subtest below 300. Test centre only.",
      note: "New Zealand NCNZ requires 350 in Listening, Reading & Speaking and 300 in Writing (MCNZ doctors: 350 across all four).",
      professionOverrides: {
        nursing: {
          label: "New Zealand NCNZ (Nursing & Midwifery)",
          pathwayName: "Nursing Council of New Zealand (NCNZ)",
          minScores: { listening: 350, reading: 350, speaking: 350, writing: 300 },
          perSittingFloors: { listening: 300, reading: 300, speaking: 300, writing: 300 },
          note: "NCNZ requires 350 in Listening, Reading & Speaking and 300 in Writing at an approved test centre."
        },
        medicine: {
          label: "New Zealand MCNZ (Medicine)",
          pathwayName: "Medical Council of New Zealand (MCNZ)",
          minScores: { listening: 350, reading: 350, speaking: 350, writing: 350 },
          perSittingFloors: { listening: 300, reading: 300, speaking: 300, writing: 300 },
          note: "MCNZ pathway (OET Medicine, test centre only) targets 350 across all four subtests, with two-sitting clubbing floor of 300 within 12 months."
        }
      }
    },
    uk_gmc: {
      id: "uk_gmc",
      label: "UK GMC / PLAB (Medicine)",
      profession: "medicine",
      supportedProfessions: ["medicine"],
      defaultAccent: "en-GB",
      sittingMode: "single_sitting",
      acceptsOetAtHome: true,
      minScores: { listening: 350, reading: 350, speaking: 350, writing: 350 },
      perSittingFloors: { listening: 350, reading: 350, speaking: 350, writing: 350 },
      clubbingNote:
        "Single sitting only: UK GMC requires Grade B (350+) across all four subtests in your most recent OET Medicine sitting (no clubbing; OET@Home accepted).",
      note: "UK GMC requires Grade B (350+) in all four sub-tests in a single OET Medicine sitting."
    },
    us_nclex: {
      id: "us_nclex",
      label: "United States TruMerit VisaScreen / ECFMG",
      profession: "nursing",
      supportedProfessions: ["nursing", "medicine"],
      defaultAccent: "en-US",
      sittingMode: "single_sitting",
      acceptsOetAtHome: false,
      minScores: { listening: 320, reading: 340, speaking: 360, writing: 350 },
      perSittingFloors: { listening: 320, reading: 340, speaking: 360, writing: 350 },
      clubbingNote:
        "Single in-person test-centre sitting required (OET@Home is NOT accepted for TruMerit/CGFNS VisaScreen or ECFMG).",
      note: "US TruMerit (CGFNS) VisaScreen requires 320 L, 340 R, 350 W & 360 S (Nurses); ECFMG requires 350 L/R/S & 300 W (Doctors).",
      professionOverrides: {
        nursing: {
          label: "United States TruMerit / CGFNS VisaScreen (Nursing)",
          pathwayName: "US TruMerit (CGFNS) VisaScreen / NCLEX-RN",
          minScores: { listening: 320, reading: 340, speaking: 360, writing: 350 },
          perSittingFloors: { listening: 320, reading: 340, speaking: 360, writing: 350 },
          note: "TruMerit (CGFNS) VisaScreen requires 320 Listening, 340 Reading, 350 Writing, and 360 Speaking (eff. 12 May 2026; test centre only)."
        },
        medicine: {
          label: "United States ECFMG Pathways (Medicine)",
          pathwayName: "US ECFMG Certification Pathways",
          minScores: { listening: 350, reading: 350, speaking: 350, writing: 300 },
          perSittingFloors: { listening: 350, reading: 350, speaking: 350, writing: 300 },
          note: "US ECFMG requires 350 in Listening, Reading & Speaking and 300 in Writing in a single OET Medicine sitting."
        }
      }
    }
  };

  var REGULATOR_ORDER = ["au_ahpra", "uk_nmc", "nz", "uk_gmc", "us_nclex"];

  var SUBTEST_META = {
    listening: { label: "Listening", short: "L", studio: "dictation", cycleNode: "listening-part-a-consultation-notes", chipCls: "chip-blue" },
    reading: { label: "Reading", short: "R", studio: "reading-traps", cycleNode: "reading-part-a-scanning", chipCls: "chip-teal" },
    writing: { label: "Writing", short: "W", studio: "writing-craft", cycleNode: "writing-case-note-selection", chipCls: "chip-violet" },
    speaking: { label: "Speaking", short: "S", studio: "pronunciation", cycleNode: "speaking-relationship-empathy", chipCls: "chip-emerald" }
  };

  var NODE_META = {
    "writing-purpose": {
      title: "Writing: Clear Clinical Purpose & Reader Orientation",
      subtest: "writing",
      studio: "writing-craft",
      tip: "Lead paragraph 1 with the exact referral action and patient problem."
    },
    "writing-case-note-selection": {
      title: "Writing: Case-Note Selection & Safety Accuracy",
      subtest: "writing",
      studio: "writing-craft",
      tip: "Include every drug allergy, dose, and urgent date while cutting ward trivia."
    },
    "writing-conciseness": {
      title: "Writing: Clinical Conciseness & Body-Word Control",
      subtest: "writing",
      studio: "writing-craft",
      tip: "Synthesize findings cleanly within 180–200 body words."
    },
    "writing-clinical-tone": {
      title: "Writing: Professional Clinical Tone, Genre & Layout",
      subtest: "writing",
      studio: "writing-craft",
      tip: "Use objective, collegial prose free of archaic idioms or blame."
    },
    "speaking-relationship-empathy": {
      title: "Speaking: Empathy & Plain-Language Translation",
      subtest: "speaking",
      studio: "jargon",
      tip: "Validate the patient's worry before explaining medical steps."
    },
    "speaking-information-structuring": {
      title: "Speaking: Structured Consultation & Clear Delivery",
      subtest: "speaking",
      studio: "pronunciation",
      tip: "Signpost transitions, chunk explanations, and confirm understanding."
    },
    "reading-part-a-scanning": {
      title: "Reading Part A: 15-Min Expeditious Clinical Scanning",
      subtest: "reading",
      studio: "reading-traps",
      tip: "Index headings and tables first to locate doses and protocols fast."
    },
    "reading-part-b-workplace-gist": {
      title: "Reading Part B: Hospital Policy & Memo Gist",
      subtest: "reading",
      studio: "reading-traps",
      tip: "Check who the policy applies to and watch exception clauses."
    },
    "reading-part-c-inference": {
      title: "Reading Part C: Clinical Article Attitude & Inference",
      subtest: "reading",
      studio: "reading-traps",
      tip: "Separate quoted critics from the author's hedged conclusion."
    },
    "listening-part-a-consultation-notes": {
      title: "Listening Part A: Consultation Case-Note Gap-Fill",
      subtest: "listening",
      studio: "dictation",
      tip: "Predict answer type during preview and keep exact units (mg vs mcg)."
    },
    "listening-part-b-workplace-extracts": {
      title: "Listening Part B: Ward Handover & Briefing Extracts",
      subtest: "listening",
      studio: "dictation",
      tip: "Track paraphrased purpose rather than latching onto single echoed nouns."
    },
    "listening-part-c-presentations": {
      title: "Listening Part C: Clinical Interviews & Speaker Attitude",
      subtest: "listening",
      studio: "dictation",
      tip: "Listen past pivot markers ('however', 'in reality') before locking answers."
    }
  };

  var MISCONCEPTION_COPY = {
    "mis-bury-purpose": "Background demographics or ward chronology came before stating why the patient is being referred.",
    "mis-chronological-dump": "Listing every date and settled ward event chronologically adds clutter and hides priority care.",
    "mis-drop-safety-for-words": "Trimming body length must never remove documented allergies, critical doses, or follow-up dates.",
    "mis-copy-case-bullets": "Copying raw chart shorthand directly penalizes Conciseness, Style, and Purpose.",
    "mis-archaic-or-judgmental-tone": "Avoid stiff idioms ('do the needful', 'your good self') and judgmental labels ('stubborn', 'non-compliant').",
    "mis-reassure-before-listen": "Saying 'Don't worry' before acknowledging the patient's fear undermines Relationship Building.",
    "mis-raw-jargon-to-patient": "Unexplained medical jargon raises anxiety — translate terms into everyday plain language.",
    "mis-monologue-infodump": "Long uninterrupted explanations lower Information Giving; chunk advice and check understanding.",
    "mis-part-a-linear-read": "Reading Texts A–D linearly word-for-word burns the 15-minute Part A clock.",
    "mis-part-b-word-match": "Matching repeated nouns across clauses misses who the policy scope or exception actually covers.",
    "mis-part-c-lexical-lure": "Absolute words ('always', 'never') or quoted critics are classic Part C distractors.",
    "mis-listen-omit-units": "Bare numbers without units (mg vs mcg, days vs hours) or stalling on spelling loses Part A marks.",
    "mis-listen-b-verbatim-trap": "Echoed background phrases often hide the speaker's actual handover action.",
    "mis-listen-c-first-mention-trap": "Speakers frequently state an assumption first before pivoting after 'actually' or 'however'."
  };

  var SHIFT_PATTERNS = [
    { id: "rotating_shifts", label: "Rotating Ward Shifts", sub: "Morning / evening / night duty rotation" },
    { id: "night_shifts", label: "Night Duty Shifts", sub: "15–30 min pre-shift or post-shift sprints" },
    { id: "day_shifts", label: "Day Clinic / Ward Shifts", sub: "Consistent morning or evening study blocks" },
    { id: "full_time_study", label: "Full-Time Exam Prep", sub: "Dedicated daily blocks + regular mocks" }
  ];

  var BASELINE_EXPERIENCE_OPTIONS = [
    { id: "first_time", label: "First-time OET candidate", sub: "Build solid 0–500 fundamentals from day one" },
    { id: "retaker_writing_speaking", label: "Retaking to raise Writing or Speaking", sub: "Target safety caps, conciseness & patient empathy" },
    { id: "retaker_reading_listening", label: "Retaking to raise Reading or Listening", sub: "Sharpen Part A speed, units & Part B/C inference" },
    { id: "ielts_switcher", label: "Switching from IELTS", sub: "Adapt clinical communication into OET's workplace format" }
  ];

  var ACCENT_OPTIONS = [
    {
      id: "en-AU",
      label: "Australian Clinical English",
      sub: "Ideal for Australia AHPRA & New Zealand NCNZ/MCNZ",
      sampleClip: "pron-enoxaparin",
      sampleText: "Please continue enoxaparin forty milligrams subcutaneously once daily as DVT prophylaxis."
    },
    {
      id: "en-GB",
      label: "British NHS Clinical English",
      sub: "Ideal for UK NMC & UK GMC / PLAB pathways",
      sampleClip: "pron-enoxaparin",
      sampleText: "Please continue enoxaparin forty milligrams subcutaneously once daily as DVT prophylaxis."
    },
    {
      id: "en-US",
      label: "North American Clinical English",
      sub: "Ideal for US TruMerit VisaScreen & ECFMG pathways",
      sampleClip: "pron-enoxaparin",
      sampleText: "Please continue enoxaparin forty milligrams subcutaneously once daily as DVT prophylaxis."
    }
  ];

  var ENTRY_FLOW_COPY = {
    bundle: {
      badge: "Guided Clinical Tour",
      title: "Explore Syfour Prep OET AI in 3 Quick Wins",
      sub: "Practice freely as a Guest — sign in anytime to merge your scores, Mistake Clinic boxes, and recordings.",
      actions: [
        { label: "Try Clinical Cycle Lesson", hash: "#/learn/clinical-cycles", tone: "btn-primary" },
        { label: "Practise Case-Note Triage", hash: "#/learn/writing-craft", tone: "btn-secondary" },
        { label: "Take Quick Exam Sprint", hash: "#/exams", tone: "btn-emerald" }
      ]
    },
    "ahpra-nurse": {
      badge: "Australia AHPRA 2026 Nursing",
      title: "Targeted to AHPRA 2026 Floors (360 R/S · 350 L/W)",
      sub: "Build Reading & Speaking up to 360 and eliminate Writing safety omissions before test day.",
      actions: [
        { label: "Start Writing & Reading Studio", hash: "#/learn/writing-craft", tone: "btn-primary" },
        { label: "Run Quick Speaking Sprint", hash: "#/exams", tone: "btn-secondary" }
      ]
    },
    "uk-nmc": {
      badge: "UK NMC Nursing & Midwifery",
      title: "Calibrated for UK NMC (350 L/R/S · 300 W)",
      sub: "OET@Home is accepted and up to 2 sittings within 12 months can be combined.",
      actions: [
        { label: "Practise Listening Part A", hash: "#/learn/dictation", tone: "btn-primary" },
        { label: "Try Empathy & Jargon Studio", hash: "#/learn/jargon", tone: "btn-secondary" }
      ]
    },
    "doctors-gmc": {
      badge: "UK GMC / OET Medicine",
      title: "OET Medicine Single-Sitting Readiness (350 All Four)",
      sub: "Train GP/specialist referrals, complex diagnostic consultations, and rapid clinical inference.",
      actions: [
        { label: "Open OET Medicine Writing Craft", hash: "#/learn/writing-craft", tone: "btn-primary" },
        { label: "Launch Timed Medicine Sprint", hash: "#/exams", tone: "btn-secondary" }
      ]
    },
    "nz-nurse": {
      badge: "New Zealand NCNZ / MCNZ",
      title: "Tailored to New Zealand Clinical Standards",
      sub: "Practice test-centre timing with accurate 2026 NCNZ (300 W / 350 LRS) and MCNZ targets.",
      actions: [
        { label: "Start Clinical Cycle", hash: "#/learn/clinical-cycles", tone: "btn-primary" },
        { label: "Open Exam Center", hash: "#/exams", tone: "btn-secondary" }
      ]
    }
  };

  var _lastCtx = null;
  var _onboardingStep = 1;
  var _onboardingDraft = null;
  var _profileDraft = null;
  var _profileDraftOwner = null;
  var _profileOtpState = { step: "form", email: "", password: "", fullName: "", busy: false, error: "", info: "", cooldownLeft: 0 };
  var _profileOtpTimer = null;
  var _accentPlayingId = null;
  var _escBound = false;
  var _guideReturnFocus = null;
  var _checkReturnFocus = null;
  var _activeCheckState = null;

  // -------------------------------------------------------------------------
  // 0. Scoped Styles + Utility Helpers
  // -------------------------------------------------------------------------

  function injectScopedStyles() {
    if (typeof document === "undefined") return;
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent =
      ".ohp-wrap{display:flex;flex-direction:column;gap:18px;max-width:100%;min-width:0;}" +
      ".ohp-wrap *,.ohp-modal *,.ohp-drawer *{box-sizing:border-box;}" +
      ".ohp-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px;}" +
      ".ohp-title{margin:0;font-size:clamp(22px,2.5vw,28px);line-height:1.2;font-weight:800;letter-spacing:-0.02em;color:var(--ink,#0f172a);}" +
      ".ohp-sub{margin:4px 0 0;font-size:14px;color:var(--muted,#475569);line-height:1.5;overflow-wrap:anywhere;}" +
      ".ohp-reg-lock{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 15px;border-radius:14px;background:var(--surface,#fff);border:1.5px solid var(--line,#cbd5e1);}" +
      ".ohp-reg-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0;}" +
      ".ohp-hero-grid{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:16px;align-items:stretch;}" +
      ".ohp-hero-main{display:flex;flex-wrap:wrap;align-items:center;gap:18px;margin-top:10px;}" +
      ".ohp-score-badge{min-width:132px;padding:14px 16px;border-radius:18px;background:linear-gradient(145deg,#f0fdfa 0%,#e0f2fe 100%);border:2px solid #99f6e4;text-align:center;flex-shrink:0;}" +
      ".ohp-score-num{font-size:32px;font-weight:800;line-height:1.05;color:#0f766e;font-variant-numeric:tabular-nums;}" +
      ".ohp-score-cap{font-size:11.5px;font-weight:700;color:#0f766e;margin-top:4px;text-transform:uppercase;letter-spacing:0.03em;}" +
      ".ohp-subtest-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;}" +
      ".ohp-subtest-card{background:var(--surface,#fff);border:1.5px solid var(--line,#cbd5e1);border-radius:16px;padding:14px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;min-width:0;}" +
      ".ohp-track{position:relative;height:9px;border-radius:999px;background:#e2e8f0;overflow:visible;margin:4px 0;}" +
      ".ohp-track-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#0284c7,#0d9488);transition:width 240ms ease;}" +
      ".ohp-track-fill.ok{background:linear-gradient(90deg,#059669,#10b981);}" +
      ".ohp-track-fill.warn{background:linear-gradient(90deg,#f59e0b,#ea580c);}" +
      ".ohp-floor-tick{position:absolute;top:-3px;width:3px;height:15px;border-radius:2px;background:#0f172a;transform:translateX(-50%);}" +
      ".ohp-queue-list{display:flex;flex-direction:column;gap:10px;}" +
      ".ohp-queue-item{width:100%;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 14px;border-radius:14px;border:1.5px solid var(--line,#cbd5e1);background:var(--surface,#fff);text-align:left;cursor:pointer;transition:border-color 120ms ease,transform 100ms ease;}" +
      ".ohp-queue-item:hover{border-color:#0d9488;transform:translateY(-1px);}" +
      ".ohp-queue-left{display:flex;align-items:flex-start;gap:11px;min-width:0;flex:1;}" +
      ".ohp-step-num{width:28px;height:28px;border-radius:999px;background:#e0f2fe;color:#0369a1;font-weight:800;font-size:13px;display:grid;place-items:center;flex-shrink:0;font-variant-numeric:tabular-nums;}" +
      ".ohp-due-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px;}" +
      ".ohp-due-card{padding:14px;border-radius:14px;border:1.5px solid #fed7aa;background:#fffaf0;display:flex;flex-direction:column;justify-content:space-between;gap:10px;min-width:0;}" +
      ".ohp-flow-banner{padding:18px 20px;border-radius:18px;border:2px solid #99f6e4;background:linear-gradient(125deg,#f0fdfa 0%,#ecfeff 55%,#eff6ff 100%);display:flex;flex-direction:column;gap:12px;}" +
      ".ohp-save-strip{padding:13px 16px;border-radius:14px;border:1.5px solid #bfdbfe;background:#eff6ff;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;}" +
      ".ohp-traj-wrap{width:100%;overflow:hidden;}" +
      ".ohp-traj-svg{width:100%;height:auto;display:block;}" +
      ".ohp-onb-shell{max-width:780px;margin:0 auto;display:flex;flex-direction:column;gap:16px;}" +
      ".ohp-choice-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-top:10px;}" +
      ".ohp-choice-card{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:13px 14px;border-radius:14px;border:2px solid var(--line,#cbd5e1);background:var(--surface,#fff);text-align:left;cursor:pointer;width:100%;min-width:0;transition:border-color 120ms ease,background 120ms ease;}" +
      ".ohp-choice-card:hover{border-color:#0ea5e9;background:#f8fafc;}" +
      ".ohp-choice-card.selected{border-color:#0d736a;background:#f0fdfa;box-shadow:0 0 0 2px rgba(13,115,106,0.14);}" +
      ".ohp-choice-title{font-weight:800;font-size:14.5px;color:var(--ink,#0f172a);overflow-wrap:anywhere;}" +
      ".ohp-choice-sub{font-size:12.5px;color:var(--muted,#475569);line-height:1.4;overflow-wrap:anywhere;}" +
      ".ohp-profile-grid{display:grid;grid-template-columns:minmax(0,340px) minmax(0,1fr);gap:18px;align-items:start;}" +
      ".ohp-consent-row{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:13px;border:1.5px solid var(--line,#cbd5e1);background:#f8fafc;cursor:pointer;}" +
      ".ohp-disclaimer-box{padding:12px 14px;border-radius:12px;border:1.5px solid #cbd5e1;background:#f8fafc;font-size:12.5px;line-height:1.5;color:#475569;}" +
      ".ohp-check-opts{display:flex;flex-direction:column;gap:9px;margin:12px 0;}" +
      ".ohp-check-opt{display:flex;align-items:flex-start;gap:10px;width:100%;padding:12px 14px;border-radius:13px;border:2px solid var(--line,#cbd5e1);background:#fff;text-align:left;cursor:pointer;transition:border-color 120ms ease,background 120ms ease;}" +
      ".ohp-check-opt:hover:not(:disabled){border-color:#0284c7;background:#f8fafc;}" +
      ".ohp-check-opt.selected{border-color:#0284c7;background:#eff6ff;}" +
      ".ohp-check-opt.is-right{border-color:#059669;background:#ecfdf5;}" +
      ".ohp-check-opt.is-wrong{border-color:#e11d48;background:#fff1f5;}" +
      ".ohp-opt-key{width:26px;height:26px;border-radius:8px;background:#e2e8f0;color:#0f172a;font-weight:800;font-size:13px;display:grid;place-items:center;flex-shrink:0;}" +
      ".ohp-check-opt.selected .ohp-opt-key{background:#0284c7;color:#fff;}" +
      ".ohp-check-opt.is-right .ohp-opt-key{background:#059669;color:#fff;}" +
      ".ohp-check-opt.is-wrong .ohp-opt-key{background:#e11d48;color:#fff;}" +
      ".ohp-certainty-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:8px 0 14px;}" +
      ".ohp-certainty-chip{padding:9px 10px;border-radius:12px;border:1.5px solid var(--line,#cbd5e1);background:#fff;font-size:13px;font-weight:700;text-align:center;cursor:pointer;}" +
      ".ohp-certainty-chip.selected{border-color:#7c3aed;background:#f5f3ff;color:#5b21b6;}" +
      ".ohp-guide-table-wrap{width:100%;overflow-x:auto;border:1.5px solid #cbd5e1;border-radius:12px;margin:10px 0;}" +
      ".ohp-guide-table{width:100%;border-collapse:collapse;font-size:12.5px;text-align:left;}" +
      ".ohp-guide-table th,.ohp-guide-table td{padding:8px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top;}" +
      ".ohp-guide-table th{background:#f8fafc;font-weight:800;color:#0f172a;}" +
      ".ohp-callout{padding:11px 13px;border-radius:12px;border:1.5px solid #cbd5e1;border-left:4px solid #0284c7;background:#f8fafc;font-size:13px;line-height:1.5;}" +
      ".ohp-callout.ok{border-color:#6ee7b7;border-left-color:#059669;background:#ecfdf5;}" +
      ".ohp-callout.warn{border-color:#fde68a;border-left-color:#d97706;background:#fffbeb;}" +
      ".ohp-callout.err{border-color:#fecdd3;border-left-color:#e11d48;background:#fff1f5;}" +
      ".ohp-floor-pills{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;}" +
      ".ohp-floor-pill{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;background:#f1f5f9;border:1px solid #cbd5e1;font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums;color:#0f172a;}" +
      ":where(.guide-drawer-backdrop,.modal-backdrop){position:fixed;inset:0;z-index:90;background:rgba(15,23,42,0.45);display:flex;align-items:center;justify-content:center;padding:16px;}" +
      ":where(.guide-drawer-backdrop){justify-content:flex-end;padding:0;}" +
      ":where(.guide-drawer){width:min(480px,100vw);height:100%;background:#fff;padding:20px;overflow-y:auto;display:flex;flex-direction:column;gap:14px;box-shadow:-12px 0 32px rgba(15,23,42,0.18);}" +
      ":where(.guide-drawer-head,.modal-head){display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}" +
      ":where(.guide-drawer-tabs){display:flex;flex-wrap:wrap;gap:6px;}" +
      ":where(.guide-tab-pill){padding:6px 11px;border-radius:999px;border:1.5px solid #cbd5e1;background:#f8fafc;font-size:12.5px;font-weight:700;cursor:pointer;}" +
      ":where(.guide-tab-pill.active){background:#0d736a;border-color:#0d736a;color:#fff;}" +
      ":where(.modal-card){background:#fff;border-radius:18px;padding:20px;max-height:92vh;overflow-y:auto;box-shadow:0 20px 44px rgba(15,23,42,0.22);}" +
      "@media (max-width:960px){.ohp-hero-grid,.ohp-profile-grid{grid-template-columns:minmax(0,1fr);}.ohp-subtest-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}" +
      "@media (max-width:560px){.ohp-subtest-grid{grid-template-columns:minmax(0,1fr);}.ohp-certainty-row{grid-template-columns:minmax(0,1fr);}}";
    document.head.appendChild(st);
  }

  function rememberCtx(ctx) {
    if (ctx && typeof ctx === "object" && !ctx.nodeType) _lastCtx = ctx;
    return (ctx && typeof ctx === "object" && !ctx.nodeType) ? ctx : (_lastCtx || {});
  }

  function triggerKnowledgeDrawer(ctx, topicId) {
    var c = rememberCtx(ctx);
    if (typeof c.openKnowledgeDrawer === "function") c.openKnowledgeDrawer(topicId);
    else openKnowledgeDrawer(topicId, c);
  }

  function unwrapRenderArgs(arg1, arg2, fallbackId) {
    if (arg1 && typeof arg1 === "object" && arg1.nodeType === 1) {
      return { host: arg1, ctx: rememberCtx(arg2) };
    }
    var ctx = rememberCtx(arg1);
    var host = (ctx && ctx.rootEl) || (typeof document !== "undefined" ? document.getElementById(fallbackId) : null);
    return { host: host, ctx: ctx };
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeUserText(raw, fallback) {
    if (!raw || !String(raw).trim()) return fallback || "";
    var s = String(raw).trim();
    s = s
      .replace(/\b(?:pron|dict|triage|purp|reg|tr|trap|lesson|hc|es|ms|ln|ex|rec|stu|gst)[_-][a-z0-9_-]+\b/gi, "")
      .replace(/\s+[—–-]\s*$/g, "")
      .replace(/^\s*[—–:-]+\s*/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    return s || (fallback || "");
  }

  function fmtDateShort(ymd) {
    if (!ymd || !/^\d{4}-\d{2}-\d{2}/.test(String(ymd))) return String(ymd || "");
    try {
      var dt = new Date(String(ymd).slice(0, 10) + "T12:00:00Z");
      return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    } catch (_e) {
      return String(ymd).slice(0, 10);
    }
  }

  function todayYmd() {
    return new Date().toISOString().slice(0, 10);
  }

  function addDaysYmd(days) {
    return new Date(Date.now() + Math.round(days) * 86400000).toISOString().slice(0, 10);
  }

  function getDash(ctx) {
    var c = rememberCtx(ctx);
    return c.dashboard || (c.state && c.state.dashboard) || {};
  }

  function getCfg(ctx) {
    var c = rememberCtx(ctx);
    return c.config || (c.state && c.state.config) || {};
  }

  function getLegalDisclaimer(ctx) {
    var cfg = getCfg(ctx);
    return (cfg && cfg.legalDisclaimer) || DEFAULT_LEGAL_DISCLAIMER;
  }

  function getRegulatorCatalog(ctx) {
    var cfg = getCfg(ctx);
    return (cfg && cfg.regulators) || FALLBACK_REGULATORS;
  }

  function getEffectiveRegulator(ctx, regulatorId, profession) {
    var catalog = getRegulatorCatalog(ctx);
    var key = regulatorId && catalog[regulatorId] ? regulatorId : (regulatorId && FALLBACK_REGULATORS[regulatorId] ? regulatorId : "au_ahpra");
    var base = catalog[key] || FALLBACK_REGULATORS[key] || FALLBACK_REGULATORS.au_ahpra;
    var fb = FALLBACK_REGULATORS[key] || FALLBACK_REGULATORS.au_ahpra;
    var prof = profession === "medicine" || profession === "nursing" ? profession : (base.profession || fb.profession || "nursing");
    var override = (base.professionOverrides && base.professionOverrides[prof]) || (fb.professionOverrides && fb.professionOverrides[prof]) || null;
    var supported = Array.isArray(base.supportedProfessions) ? base.supportedProfessions : fb.supportedProfessions;
    return {
      id: base.id || key,
      label: (override && override.label) || base.label || fb.label,
      pathwayName: (override && (override.pathwayName || override.label)) || base.label || fb.label,
      profession: prof,
      professionSupported: supported.indexOf(prof) >= 0,
      supportedProfessions: supported,
      defaultAccent: base.defaultAccent || fb.defaultAccent || "en-AU",
      sittingMode: (override && override.sittingMode) || base.sittingMode || fb.sittingMode,
      acceptsOetAtHome: override && typeof override.acceptsOetAtHome === "boolean" ? override.acceptsOetAtHome : (typeof base.acceptsOetAtHome === "boolean" ? base.acceptsOetAtHome : fb.acceptsOetAtHome),
      minScores: (override && override.minScores) || base.minScores || fb.minScores,
      perSittingFloors: (override && override.perSittingFloors) || base.perSittingFloors || fb.perSittingFloors,
      clubbingNote: (override && override.clubbingNote) || base.clubbingNote || fb.clubbingNote,
      note: (override && override.note) || base.note || fb.note
    };
  }

  function isGuestUser(ctx) {
    var c = rememberCtx(ctx);
    var d = getDash(c);
    if (d.authenticated === true) return false;
    if (d.student && d.student.isGuest === false) return false;
    if (c.state && c.state.auth && c.state.auth.accessToken) return false;
    return true;
  }

  function getActiveProfile(ctx) {
    var d = getDash(ctx);
    return d.profile || d.student || {};
  }

  function navigateTo(ctx, hash) {
    var c = rememberCtx(ctx);
    var target = String(hash || "#/home");
    if (target.charAt(0) !== "#") target = "#/" + target.replace(/^\/+/, "");
    if (typeof c.navigate === "function") {
      c.navigate(target);
      return;
    }
    if (typeof global.location !== "undefined") {
      global.location.hash = target;
    }
  }

  function notifyToast(ctx, msg, tone) {
    var c = rememberCtx(ctx);
    if (typeof c.showToast === "function") {
      c.showToast(msg, tone || "info");
      return;
    }
    if (typeof document === "undefined") return;
    var host = document.getElementById("toastHost") || document.body;
    var el = document.getElementById("appToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "appToast";
      el.className = "toast";
      el.setAttribute("role", "status");
      host.appendChild(el);
    }
    el.textContent = msg;
    el.className = "toast toast-" + (tone || "info") + " show";
    setTimeout(function () { if (el) el.classList.remove("show"); }, 3200);
  }

  async function callApi(ctx, path, opts) {
    var c = rememberCtx(ctx);
    if (typeof c.api === "function") {
      return c.api(path, opts);
    }
    var base = ((global.SYFOUR_OET_CONFIG && global.SYFOUR_OET_CONFIG.apiBase) || "").replace(/\/+$/, "");
    var o = opts && typeof opts === "object" ? opts : {};
    var method = o.method || (o.body !== undefined ? "POST" : "GET");
    var headers = Object.assign({}, o.headers || {});
    if (o.body !== undefined && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    var tok = c.state && c.state.auth && c.state.auth.accessToken;
    if (tok && !headers.Authorization) headers.Authorization = "Bearer " + tok;
    var res = await fetch(/^https?:\/\//i.test(path) ? path : base + path, {
      method: method,
      headers: headers,
      body: o.body !== undefined && method !== "GET" ? JSON.stringify(o.body) : undefined
    });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      var err = new Error(data.message || data.error || "Request failed (" + res.status + ")");
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function saveProfilePatch(ctx, patch) {
    var c = rememberCtx(ctx);
    if (typeof c.updateProfile === "function") {
      return c.updateProfile(patch);
    }
    var res = await callApi(c, "/api/v1/profile", { method: "PATCH", body: patch });
    if (typeof c.refreshDashboard === "function") {
      await c.refreshDashboard().catch(function () {});
    }
    return res;
  }

  function makeEvId(ctx, prefix) {
    var c = rememberCtx(ctx);
    if (typeof c.makeEvidenceId === "function") return c.makeEvidenceId(prefix);
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return (prefix || "ev") + "_" + global.crypto.randomUUID();
    }
    return (prefix || "ev") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function readEntryFlowSlug(ctx) {
    var c = rememberCtx(ctx);
    var prof = getActiveProfile(c);
    var fromState = c.state && c.state.entryFlow;
    if (typeof fromState === "string" && fromState.trim()) return fromState.trim().toLowerCase();
    if (fromState && typeof fromState.flow === "string" && fromState.flow.trim()) return fromState.flow.trim().toLowerCase();
    if (prof && typeof prof.acquisitionFlow === "string" && prof.acquisitionFlow.trim()) return prof.acquisitionFlow.trim().toLowerCase();
    try {
      if (typeof global.location !== "undefined") {
        var sp = new URLSearchParams(global.location.search || "");
        var qf = sp.get("flow");
        if (qf) return qf.trim().toLowerCase();
      }
      var stored = global.sessionStorage.getItem(ENTRY_FLOW_KEY);
      if (stored) {
        if (stored.charAt(0) === "{") {
          var parsed = JSON.parse(stored);
          if (parsed && parsed.flow) return String(parsed.flow).trim().toLowerCase();
        }
        return stored.trim().toLowerCase();
      }
    } catch (_e) {}
    return null;
  }

  function isFlowDismissed() {
    try { return global.sessionStorage.getItem(FLOW_DISMISSED_KEY) === "1"; } catch (_e) { return false; }
  }

  function dismissFlowBanner() {
    try { global.sessionStorage.setItem(FLOW_DISMISSED_KEY, "1"); } catch (_e) {}
  }

  function shiftLabelFor(id) {
    var hit = SHIFT_PATTERNS.find(function (s) { return s.id === id; });
    return hit ? hit.label : "Flexible Study Schedule";
  }

  function bindGlobalEscOnce() {
    if (_escBound || typeof document === "undefined") return;
    _escBound = true;
    document.addEventListener("keydown", function (ev) {
      if (ev.key !== "Escape") return;
      var checkModal = document.getElementById("heldOutCheckModal");
      if (checkModal && !checkModal.classList.contains("hidden")) {
        ev.preventDefault();
        closeHeldOutCheckModal();
        return;
      }
      var guide = document.getElementById("guideDrawer");
      if (guide && !guide.classList.contains("hidden")) {
        ev.preventDefault();
        closeKnowledgeDrawer();
      }
    });
  }

  async function playAccentSample(ctx, accent, onStateChange) {
    var eng = global.OetAudioEngine;
    var sample = ACCENT_OPTIONS.find(function (a) { return a.id === accent; }) || ACCENT_OPTIONS[0];
    if (_accentPlayingId === accent && eng && typeof eng.stop === "function") {
      eng.stop();
      _accentPlayingId = null;
      if (onStateChange) onStateChange(null);
      return;
    }
    if (!eng || typeof eng.play !== "function") {
      notifyToast(ctx, "Audio preview requires browser audio support.", "info");
      return;
    }
    _accentPlayingId = accent;
    if (onStateChange) onStateChange(accent);
    try {
      await eng.play({
        clipId: sample.sampleClip,
        accent: sample.id,
        text: sample.sampleText,
        allowBrowserTtsFallback: true,
        onEnd: function () {
          _accentPlayingId = null;
          if (onStateChange) onStateChange(null);
        },
        onError: function () {
          _accentPlayingId = null;
          if (onStateChange) onStateChange(null);
        }
      });
    } catch (_err) {
      _accentPlayingId = null;
      if (onStateChange) onStateChange(null);
    }
  }

  // -------------------------------------------------------------------------
  // 1. Study Hub (`renderHome(ctx)`)
  // -------------------------------------------------------------------------

  function computeProjectedBottleneck(cr) {
    if (!cr || !cr.subtests) return { score: null, band: null, ciLow: null, ciHigh: null, subtest: null };
    var list = ["listening", "reading", "writing", "speaking"]
      .map(function (k) { return cr.subtests[k]; })
      .filter(function (s) { return s && typeof s.score === "number"; });
    if (list.length === 0) return { score: null, band: null, ciLow: null, ciHigh: null, subtest: null };
    list.sort(function (a, b) {
      var gapA = typeof a.gapToFloor === "number" ? a.gapToFloor : (a.floor - a.score);
      var gapB = typeof b.gapToFloor === "number" ? b.gapToFloor : (b.floor - b.score);
      if (gapB !== gapA) return gapB - gapA;
      return a.score - b.score;
    });
    var bottleneck = list[0];
    return {
      score: bottleneck.score,
      band: bottleneck.band,
      ciLow: bottleneck.ciLow,
      ciHigh: bottleneck.ciHigh,
      subtest: bottleneck.subtest
    };
  }

  function computeShiftScheduleNote(cr, prof) {
    var dailyMins = Number(prof.dailyMinutes) || 30;
    var daysPerWk = Number(prof.studyDaysPerWeek) || 5;
    var mockGoal = typeof prof.weeklyMockGoal === "number" ? prof.weeklyMockGoal : 1;
    var shiftName = shiftLabelFor(prof.shiftPattern);
    var weeklyHours = Math.round(((dailyMins * daysPerWk) / 60) * 10) / 10;

    var baseDate = cr && cr.projectedReadyDate ? cr.projectedReadyDate : null;
    var adjustedDate = baseDate;
    if (baseDate && cr && cr.velocitySource === "estimated_pace" && daysPerWk !== 5 && !cr.regulatorReady) {
      var daysUntilBase = Math.max(1, Math.round((Date.parse(baseDate + "T12:00:00Z") - Date.now()) / 86400000));
      var factor = Math.max(0.5, Math.min(1.6, 5 / Math.max(1, daysPerWk)));
      adjustedDate = addDaysYmd(Math.max(1, Math.round(daysUntilBase * factor)));
    }
    return {
      dailyMins: dailyMins,
      daysPerWk: daysPerWk,
      mockGoal: mockGoal,
      shiftName: shiftName,
      weeklyHours: weeklyHours,
      projectedDate: adjustedDate
    };
  }

  function buildHomeTrajectorySvg(d, cr, reg) {
    var snaps = Array.isArray(d.readinessSnapshots) ? d.readinessSnapshots : [];
    var points = snaps
      .filter(function (s) { return s && typeof s.overallScore === "number"; })
      .slice(-7)
      .map(function (s) {
        return {
          label: fmtDateShort(s.snapshotDate || s.date || todayYmd()),
          score: Math.max(0, Math.min(500, Math.round(s.overallScore)))
        };
      });

    if (points.length === 0 && Array.isArray(d.scoreHistory)) {
      points = d.scoreHistory
        .filter(function (h) { return h && typeof h.scaledScore === "number"; })
        .slice(-7)
        .map(function (h) {
          return {
            label: fmtDateShort(String(h.createdAt || todayYmd()).slice(0, 10)),
            score: Math.max(0, Math.min(500, Math.round(h.scaledScore)))
          };
        });
    }

    var targetFloor = Math.max(
      reg.minScores.listening || 350,
      reg.minScores.reading || 350,
      reg.minScores.writing || 300,
      reg.minScores.speaking || 350
    );

    if (points.length === 0) {
      return (
        '<div class="ohp-callout" style="margin-top:8px;">' +
          "<strong>Trajectory unlocks automatically</strong> after your first 2 clinical drills or Quick Exam Sprint. " +
          "Your target floor line is set at <strong>" + esc(targetFloor) + " / 500</strong>." +
        "</div>"
      );
    }

    var minY = Math.max(0, Math.min.apply(null, points.map(function (p) { return p.score; }).concat([targetFloor])) - 40);
    var maxY = Math.min(500, Math.max.apply(null, points.map(function (p) { return p.score; }).concat([targetFloor])) + 40);
    if (maxY - minY < 100) {
      minY = Math.max(0, minY - 40);
      maxY = Math.min(500, maxY + 40);
    }

    var W = 440;
    var left = 40;
    var right = 412;
    var top = 22;
    var bot = 142;

    var mapY = function (v) { return bot - ((v - minY) / Math.max(1, maxY - minY)) * (bot - top); };
    var mapX = function (i) {
      if (points.length === 1) return left + (right - left) * 0.45;
      return left + (i * (right - left)) / (points.length - 1);
    };

    var coords = points.map(function (p, i) {
      return { x: mapX(i), y: mapY(p.score), score: p.score, label: p.label };
    });
    var poly = coords.map(function (p) { return p.x.toFixed(1) + "," + p.y.toFixed(1); }).join(" ");
    var floorY = mapY(targetFloor).toFixed(1);

    return (
      '<div class="ohp-traj-wrap">' +
        '<svg class="ohp-traj-svg" viewBox="0 0 ' + W + ' 170" role="img" aria-label="OET 0 to 500 readiness trajectory">' +
          '<line x1="36" y1="' + top + '" x2="36" y2="' + bot + '" stroke="#cbd5e1" />' +
          '<line x1="36" y1="' + bot + '" x2="424" y2="' + bot + '" stroke="#cbd5e1" />' +
          '<line x1="36" y1="' + floorY + '" x2="424" y2="' + floorY + '" stroke="#0d9488" stroke-dasharray="5 4" stroke-width="1.6" />' +
          '<text x="42" y="' + (Number(floorY) - 5).toFixed(1) + '" font-size="10.5" font-weight="700" fill="#0f766e">Target ' + targetFloor + '</text>' +
          (coords.length > 1 ? '<polyline fill="none" stroke="#0284c7" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="' + poly + '" />' : "") +
          coords.map(function (p) {
            return (
              '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="4.5" fill="#fff" stroke="#0284c7" stroke-width="2.4" />' +
              '<text x="' + p.x.toFixed(1) + '" y="' + (p.y - 9).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">' + p.score + "</text>" +
              '<text x="' + p.x.toFixed(1) + '" y="160" text-anchor="middle" font-size="10" fill="#64748b">' + esc(p.label) + "</text>"
            );
          }).join("") +
        "</svg>" +
      "</div>"
    );
  }

  function buildClinicalQueue(ctx, d, cr) {
    var queue = [];
    var topicStandings = d.topicStandings || {};
    var inProg = Array.isArray(d.inProgressExams) ? d.inProgressExams : [];
    var dueChecks = Array.isArray(d.dueChecks) ? d.dueChecks : [];
    var confidentErrors = Array.isArray(d.confidentErrors) ? d.confidentErrors : [];
    var openMistakesCount = Number(d.openMistakesCount || 0);
    var dueMistakesCount = Number(d.dueMistakesCount || 0);

    if (inProg.length > 0) {
      var activeEx = inProg[0];
      var subMeta = SUBTEST_META[activeEx.subtest] || SUBTEST_META.reading;
      queue.push({
        id: "resume_exam",
        kicker: "In-Progress Mock",
        title: "Resume Saved " + subMeta.label + " Exam",
        reason: "Your answers & phase clock are preserved.",
        timeLabel: "Resume",
        tone: "chip-blue",
        action: function () { navigateTo(ctx, "#/exam/" + encodeURIComponent(activeEx.id)); }
      });
    }

    if (dueChecks.length > 0) {
      var topCheck = dueChecks[0];
      queue.push({
        id: "due_check",
        kicker: topCheck.proof === "resist" ? "7-Day Trap Check" : "24h+ Retention Check",
        title: sanitizeUserText(topCheck.title, "Verify Clinical Rule Transfer"),
        reason: "Delayed unseen check builds Learned → Held (7d+) mastery.",
        timeLabel: "2 min",
        tone: "chip-amber",
        action: function () {
          if (typeof ctx.openHeldOutCheckModal === "function") ctx.openHeldOutCheckModal(topCheck);
          else openHeldOutCheckModal(topCheck, ctx);
        }
      });
    }

    if (confidentErrors.length > 0) {
      var ce = confidentErrors[0];
      var ceMeta = NODE_META[ce.node] || { title: "High-Confidence Clinical Pitfall", studio: "writing-craft" };
      queue.push({
        id: "confident_error",
        kicker: "Priority Hypercorrection",
        title: "Clear Confident Pitfall: " + ceMeta.title,
        reason: "High-certainty slips heal fastest when reviewed alongside an easy win.",
        timeLabel: "4 min",
        tone: "chip-rose",
        action: function () { navigateTo(ctx, "#/progress"); }
      });
    } else if (dueMistakesCount > 0 || openMistakesCount > 0) {
      queue.push({
        id: "mistake_clinic",
        kicker: "Mistake Clinic",
        title: (dueMistakesCount > 0 ? dueMistakesCount + " Due" : openMistakesCount + " Open") + " Spaced-Repetition Repairs",
        reason: "Advance items through 4-Box Leitner memory intervals (1d → 3d → 7d → 21d).",
        timeLabel: "5 min",
        tone: "chip-amber",
        action: function () { navigateTo(ctx, "#/progress"); }
      });
    }

    // firstMove logic on weakest/next clinical node
    var nextSkills = (d.studyPlan && d.studyPlan.nextPractice && Array.isArray(d.studyPlan.nextPractice.skills)) ? d.studyPlan.nextPractice.skills : [];
    var weakSub = cr && cr.weakestSubtest ? cr.weakestSubtest : null;
    var candidateNode = null;
    if (weakSub) {
      var weakMatch = nextSkills.find(function (s) { return s.id && s.id.indexOf(weakSub + "-") === 0; });
      candidateNode = (weakMatch && weakMatch.id) || (SUBTEST_META[weakSub] && SUBTEST_META[weakSub].cycleNode);
    }
    if (!candidateNode && nextSkills.length > 0) {
      candidateNode = nextSkills[0].id;
    }
    if (!candidateNode) candidateNode = "writing-purpose";

    var nodeInfo = NODE_META[candidateNode] || NODE_META["writing-purpose"];
    var nodeStanding = topicStandings[candidateNode];
    var isFirstMoveInstruction = !nodeStanding || Number(nodeStanding.attempts || 0) === 0 || nodeStanding.status === "not_started";

    queue.push({
      id: "next_node",
      kicker: isFirstMoveInstruction ? "First Move · Clinical Cycle" : "Targeted Studio Practice",
      title: isFirstMoveInstruction ? "Learn Rule First: " + nodeInfo.title : "Practise " + nodeInfo.title,
      reason: isFirstMoveInstruction
        ? "Zero prior attempts logged — build the clinical rule before timed drills."
        : nodeInfo.tip,
      timeLabel: "8 min",
      tone: "chip-teal",
      action: function () {
        if (isFirstMoveInstruction) navigateTo(ctx, "#/learn/clinical-cycles?node=" + encodeURIComponent(candidateNode));
        else navigateTo(ctx, "#/learn/" + nodeInfo.studio);
      }
    });

    var examSub = weakSub || "writing";
    var examMeta = SUBTEST_META[examSub] || SUBTEST_META.writing;
    queue.push({
      id: "timed_exam",
      kicker: "Timed Calibration",
      title: "Quick " + examMeta.label + " Exam Sprint",
      reason: "Benchmark your 0–500 projection under authentic OET timing.",
      timeLabel: "10–15 min",
      tone: "chip-violet",
      action: function () { navigateTo(ctx, "#/exams"); }
    });

    return queue;
  }

  function renderHome(arg1, arg2) {
    injectScopedStyles();
    bindGlobalEscOnce();
    var resolved = unwrapRenderArgs(arg1, arg2, "view-home");
    var host = resolved.host;
    var ctx = resolved.ctx;
    if (!host) return;

    var d = getDash(ctx);
    if (!d || (!d.learnerId && !d.continuousReadiness && !d.studyPlan)) {
      host.innerHTML =
        '<div class="ohp-wrap"><div class="card"><div class="skeleton" style="height:24px;width:240px;margin-bottom:10px;"></div>' +
        '<p class="ohp-sub">Loading your clinical readiness hub…</p></div></div>';
      return;
    }

    var prof = getActiveProfile(ctx);
    var guest = isGuestUser(ctx);
    var reg = getEffectiveRegulator(ctx, prof.targetRegulator || (d.regulatorRule && d.regulatorRule.id), prof.profession || (d.regulatorRule && d.regulatorRule.profession));
    var cr = d.continuousReadiness || {};
    var act = d.activity || {};
    var sched = computeShiftScheduleNote(cr, prof);
    var bottleneck = computeProjectedBottleneck(cr);
    var summary = d.topicStandingsSummary || {};
    var dueChecks = Array.isArray(d.dueChecks) ? d.dueChecks : [];
    var flowSlug = readEntryFlowSlug(ctx);
    var displayName = prof.name && !/^guest/i.test(prof.name) ? prof.name : "";

    // 1. ?flow= welcome banner (guest or active campaign)
    var flowHtml = "";
    if (flowSlug && !isFlowDismissed()) {
      var flowDef = ENTRY_FLOW_COPY[flowSlug] || {
        badge: "Focused Clinical Track",
        title: "Welcome — Jump straight into your selected OET skill",
        sub: "No signup gate required. Try the studio below or explore all 6 clinical trainers anytime.",
        actions: [
          { label: "Open Learn Hub", hash: "#/learn", tone: "btn-primary" },
          { label: "Complete 1-Min Clinical Setup", hash: "#/onboarding", tone: "btn-secondary" }
        ]
      };
      flowHtml =
        '<div class="ohp-flow-banner" id="homeFlowBanner">' +
          '<div class="row-between" style="flex-wrap:wrap;gap:8px;">' +
            '<div><span class="chip chip-teal">' + esc(flowDef.badge) + '</span>' +
            '<h2 style="margin:6px 0 4px;font-size:18px;font-weight:800;">' + esc(flowDef.title) + '</h2>' +
            '<p class="ohp-sub" style="margin:0;">' + esc(flowDef.sub) + "</p></div>" +
            '<button type="button" class="btn btn-ghost btn-sm" id="btnHomeDismissFlow" aria-label="Dismiss welcome tour">Dismiss</button>' +
          "</div>" +
          '<div class="row" style="flex-wrap:wrap;gap:8px;">' +
            flowDef.actions.map(function (a, idx) {
              return '<button type="button" class="btn btn-sm ' + a.tone + '" data-home-nav="' + esc(a.hash) + '" id="btnFlowAct_' + idx + '">' + esc(a.label) + "</button>";
            }).join("") +
          "</div>" +
        "</div>";
    }

    // 2. Read-Only Locked Regulator & Profession Header Badge (ZERO mutable dropdown!)
    var sittingLabel = reg.sittingMode === "single_sitting" ? "Single sitting only" : "Up to 2 sittings in 12m";
    var homeTestLabel = reg.acceptsOetAtHome ? "OET@Home accepted" : "Test centre only";
    var lockedRegHtml =
      '<div class="ohp-reg-lock" id="homeLockedRegulatorBar">' +
        '<div class="ohp-reg-meta">' +
          '<span class="chip chip-teal">' + esc(reg.profession === "medicine" ? "Medicine" : "Nursing & Midwifery") + "</span>" +
          '<strong style="font-size:14px;">' + esc(reg.pathwayName) + "</strong>" +
          '<span class="ohp-floor-pill tabular">L ' + reg.minScores.listening + " · R " + reg.minScores.reading + " · W " + reg.minScores.writing + " · S " + reg.minScores.speaking + "</span>" +
          '<span class="chip chip-blue">' + esc(sittingLabel) + " · " + esc(homeTestLabel) + "</span>" +
        "</div>" +
        '<div class="row" style="flex-wrap:wrap;gap:8px;">' +
          '<button type="button" class="btn btn-ghost btn-sm" id="btnHomeRegRules">Rules &amp; Floors</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btnHomeChangeProfile">Change in Profile</button>' +
        "</div>" +
      "</div>";

    // 3. Clinical Readiness Hero (0-500 continuous projection + trajectory + shift cadence)
    var sourceBadge =
      cr.source === "mock_blended"
        ? "Practice + Mock Blend"
        : cr.source === "mock_only"
          ? "Mock Benchmark"
          : cr.source === "practice_provisional"
            ? "Provisional Practice Forecast"
            : "Day-1 Clinical Baseline";
    var paceChipCls =
      cr.paceStatus === "ready" || cr.paceStatus === "ahead"
        ? "chip-emerald"
        : cr.paceStatus === "on_track"
          ? "chip-blue"
          : cr.paceStatus === "behind"
            ? "chip-rose"
            : "chip-teal";
    var paceChipText =
      cr.paceStatus === "ready"
        ? "Regulator Target Met ✓"
        : cr.paceStatus === "ahead"
          ? "Ahead of Exam Date"
          : cr.paceStatus === "on_track"
            ? "On Track"
            : cr.paceStatus === "behind"
              ? "Increase Study Pace"
              : (prof.examDate ? "Exam " + fmtDateShort(prof.examDate) : "Set Exam Date in Profile");

    var heroScoreText = bottleneck.score !== null ? String(bottleneck.score) : "—";
    var heroScoreCaption = bottleneck.score !== null
      ? (cr.regulatorReady ? "All 4 Subtests / 500" : "Limiting: " + (SUBTEST_META[bottleneck.subtest] ? SUBTEST_META[bottleneck.subtest].label : "Subtest"))
      : "0–500 Scale";

    var heroHtml =
      '<div class="ohp-hero-grid">' +
        '<div class="card card-hero">' +
          '<div class="row-between" style="flex-wrap:wrap;gap:8px;">' +
            '<span class="chip chip-blue">' + esc(sourceBadge) + "</span>" +
            '<span class="chip ' + paceChipCls + '">' + esc(paceChipText) + "</span>" +
          "</div>" +
          '<div class="ohp-hero-main">' +
            '<div class="ohp-score-badge">' +
              '<div class="ohp-score-num tabular">' + esc(heroScoreText) + "</div>" +
              '<div class="ohp-score-cap">' + esc(heroScoreCaption) + "</div>" +
              (bottleneck.ciLow !== null && bottleneck.ciHigh !== null
                ? '<div class="small muted tabular" style="margin-top:4px;">Range ' + bottleneck.ciLow + "–" + bottleneck.ciHigh + "</div>"
                : "") +
            "</div>" +
            '<div class="stack-xs" style="flex:1;min-width:200px;">' +
              '<h2 style="margin:0;font-size:19px;font-weight:800;">' +
                (cr.regulatorReady
                  ? "Ready for " + esc(reg.pathwayName) + "!"
                  : (cr.subtestsReadyCount || 0) + " of 4 independent subtests at regulator floor") +
              "</h2>" +
              '<p class="ohp-sub" style="margin:0;">' + esc(sanitizeUserText(cr.verdict, "Complete two short clinical drills or a Quick Exam Sprint to unlock your 0–500 forecast.")) + "</p>" +
              '<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:4px;">' +
                (sched.projectedDate
                  ? '<span class="chip chip-emerald tabular">Projected Ready: ' + esc(fmtDateShort(sched.projectedDate)) + "</span>"
                  : "") +
                (cr.weeklyVelocityPts > 0 && cr.source !== "none"
                  ? '<span class="chip chip-blue tabular">Pace: +' + esc(cr.weeklyVelocityPts) + " pts/wk</span>"
                  : "") +
                '<span class="chip chip-violet tabular">' + esc(summary.heldCount || 0) + "/12 Held (7d+)</span>" +
              "</div>" +
              '<div class="small muted">' +
                esc(sched.shiftName) + " · " + esc(sched.dailyMins) + "m/day × " + esc(sched.daysPerWk) + "d/wk (" + esc(sched.weeklyHours) + " hrs/wk) · " +
                (sched.mockGoal > 0 ? esc(sched.mockGoal) + " mock/wk goal" : "Flexible mocks") +
              "</div>" +
            "</div>" +
          "</div>" +
          '<div class="row" style="flex-wrap:wrap;gap:8px;margin-top:14px;">' +
            '<button type="button" class="btn btn-primary btn-sm" id="btnHomePrimaryCycle">Open Clinical Cycles</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="btnHomeGoExams">Exam Center</button>' +
            (!prof.onboardingComplete ? '<button type="button" class="btn btn-outline btn-sm" id="btnHomeRunOnb">4-Step Setup</button>' : "") +
          "</div>" +
        "</div>" +
        '<div class="card">' +
          '<div class="row-between" style="gap:8px;">' +
            '<div><h3 style="margin:0;font-size:16px;font-weight:800;">0–500 Readiness Trajectory &amp; Drivers</h3>' +
            '<p class="small muted" style="margin:2px 0 0;">Independent subtest scoring — high Reading never compensates for Writing.</p></div>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="btnHomeHowHeld">Learned vs. Held</button>' +
          "</div>" +
          buildHomeTrajectorySvg(d, cr, reg) +
          '<div class="ohp-callout" style="margin-top:10px;font-size:12.5px;">' +
            esc(cr.clubbingAdvice || reg.clubbingNote) +
          "</div>" +
        "</div>" +
      "</div>";

    // 4. 4 Independent Subtest 0-500 Cards
    var subtestsHtml =
      '<div class="ohp-subtest-grid">' +
      ["listening", "reading", "writing", "speaking"].map(function (stKey) {
        var meta = SUBTEST_META[stKey];
        var st = (cr.subtests && cr.subtests[stKey]) || {};
        var score = typeof st.score === "number" ? st.score : null;
        var floor = typeof st.floor === "number" ? st.floor : reg.minScores[stKey];
        var floorMet = score !== null && score >= floor;
        var gap = score !== null ? Math.max(0, floor - score) : null;
        var pct = score !== null ? Math.max(4, Math.min(100, Math.round((score / 500) * 100))) : 0;
        var tickPct = Math.max(8, Math.min(96, Math.round((floor / 500) * 100)));

        return (
          '<div class="ohp-subtest-card">' +
            '<div>' +
              '<div class="row-between" style="gap:6px;">' +
                '<strong style="font-size:15px;">' + esc(meta.label) + "</strong>" +
                '<span class="chip ' + (score === null ? "chip-blue" : floorMet ? "chip-emerald" : "chip-amber") + '">' +
                  (score === null ? "Untested" : floorMet ? "Band " + esc(st.band || "B") + " ✓" : gap + " pts left") +
                "</span>" +
              "</div>" +
              '<div class="row-between" style="margin-top:8px;align-items:baseline;">' +
                '<span class="tabular" style="font-size:24px;font-weight:800;">' + (score !== null ? score : "—") + '<span class="small muted"> / 500</span></span>' +
                '<span class="small muted tabular">Floor ' + floor + "</span>" +
              "</div>" +
              '<div class="ohp-track" role="progressbar" aria-valuemin="0" aria-valuemax="500" aria-valuenow="' + (score || 0) + '" aria-label="' + esc(meta.label) + ' readiness">' +
                '<div class="ohp-track-fill ' + (floorMet ? "ok" : score !== null ? "warn" : "") + '" style="width:' + pct + '%"></div>' +
                '<div class="ohp-floor-tick" style="left:' + tickPct + '%" title="Target floor ' + floor + '"></div>' +
              "</div>" +
              '<div class="small muted tabular">' +
                (score !== null && st.ciLow !== null
                  ? "CI " + st.ciLow + "–" + st.ciHigh + " · " + (st.confidence || "provisional")
                  : "Complete a drill or sprint") +
              "</div>" +
            "</div>" +
            '<button type="button" class="btn btn-outline btn-sm btn-full" data-home-nav="#/learn/' + esc(meta.studio) + '">' +
              (score !== null && !floorMet ? "Fix " + esc(meta.label) + " →" : "Practise " + esc(meta.label) + " →") +
            "</button>" +
          "</div>"
        );
      }).join("") +
      "</div>";

    // 5. Due Held-Out Checks Card (24h+ / 7-day mastery verification)
    var dueHtml = "";
    if (dueChecks.length > 0) {
      dueHtml =
        '<div class="card" id="homeDueChecksCard">' +
          '<div class="row-between" style="flex-wrap:wrap;gap:8px;margin-bottom:10px;">' +
            '<div><span class="chip chip-amber">' + dueChecks.length + " Held-Out Verification Due</span>" +
            '<h3 style="margin:6px 0 2px;font-size:17px;font-weight:800;">Verify 24h+ &amp; 7-Day Clinical Retention</h3>' +
            '<p class="small muted" style="margin:0;">Unseen clinical vignettes prove durable Held mastery outside the lesson you practiced.</p></div>' +
          "</div>" +
          '<div class="ohp-due-grid">' +
            dueChecks.slice(0, 4).map(function (chk, idx) {
              var sMeta = SUBTEST_META[chk.subtest] || SUBTEST_META.writing;
              var proofBadge = chk.proof === "resist" ? "7-Day Trap Resistance" : "24h+ Rule Application";
              return (
                '<div class="ohp-due-card">' +
                  '<div class="stack-xs">' +
                    '<div class="row" style="flex-wrap:wrap;gap:6px;">' +
                      '<span class="chip ' + sMeta.chipCls + '">' + esc(sMeta.label) + "</span>" +
                      '<span class="chip chip-amber">' + esc(proofBadge) + "</span>" +
                    "</div>" +
                    '<strong style="font-size:14.5px;">' + esc(sanitizeUserText(chk.title, "Clinical Retention Check")) + "</strong>" +
                    '<div class="small muted">' + esc((NODE_META[chk.node] && NODE_META[chk.node].title) || "Clinical Rule Verification") + "</div>" +
                  "</div>" +
                  '<button type="button" class="btn btn-primary btn-sm btn-full" data-home-due-check="' + idx + '">Verify Now →</button>' +
                "</div>"
              );
            }).join("") +
          "</div>" +
        "</div>";
    } else {
      dueHtml =
        '<div class="card" id="homeDueChecksEmpty">' +
          '<div class="row-between" style="flex-wrap:wrap;gap:10px;">' +
            '<div><strong style="font-size:15px;">24h+ &amp; 7-Day Held Retention Checks</strong>' +
            '<p class="small muted" style="margin:3px 0 0;">' +
              ((summary.learnedCount || 0) > 0 || (summary.heldCount || 0) > 0
                ? esc(summary.heldCount || 0) + " of 12 nodes verified Held · Next delayed check unlocks 24h after a Clinical Cycle."
                : "Finish any Clinical Cycle lesson to schedule your 24-hour and 7-day unseen verification checks.") +
            "</p></div>" +
            '<button type="button" class="btn btn-outline btn-sm" data-home-nav="#/learn/clinical-cycles">Start Clinical Cycle →</button>' +
          "</div>" +
        "</div>";
    }

    // 6. Today's Clinical Queue (`firstMove`)
    var queue = buildClinicalQueue(ctx, d, cr);
    var queueHtml =
      '<div class="card" id="homeClinicalQueue">' +
        '<div class="row-between" style="flex-wrap:wrap;gap:8px;margin-bottom:12px;">' +
          '<div><h3 style="margin:0;font-size:17px;font-weight:800;">Today\'s Clinical Queue</h3>' +
          '<p class="small muted" style="margin:2px 0 0;">Prioritized by your first-move rule, Mistake Clinic boxes &amp; regulator gaps.</p></div>' +
          '<span class="chip chip-teal tabular">' + esc(act.todayMinutes || 0) + " / " + esc(sched.dailyMins) + "m today</span>" +
        "</div>" +
        '<div class="ohp-queue-list">' +
          queue.map(function (q, idx) {
            return (
              '<button type="button" class="ohp-queue-item" data-home-queue="' + idx + '">' +
                '<div class="ohp-queue-left">' +
                  '<span class="ohp-step-num">' + (idx + 1) + "</span>" +
                  '<div style="min-width:0;">' +
                    '<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:3px;">' +
                      '<span class="chip ' + q.tone + '">' + esc(q.kicker) + "</span>" +
                      '<span class="small muted tabular">' + esc(q.timeLabel) + "</span>" +
                    "</div>" +
                    '<div style="font-weight:800;font-size:14.5px;color:var(--ink,#0f172a);">' + esc(q.title) + "</div>" +
                    '<div class="small muted" style="margin-top:2px;">' + esc(q.reason) + "</div>" +
                  "</div>" +
                "</div>" +
                '<span class="chip chip-blue" aria-hidden="true">Go →</span>' +
              "</button>"
            );
          }).join("") +
        "</div>" +
      "</div>";

    // 7. Subtle Guest Save-Progress Strip
    var hasActivity =
      Number(d.xpTotal || 0) > 0 ||
      (Array.isArray(d.recentAttempts) && d.recentAttempts.length > 0) ||
      (Array.isArray(d.recentDrills) && d.recentDrills.length > 0) ||
      Number(d.openMistakesCount || 0) > 0;
    var saveStripHtml = guest && hasActivity
      ? '<div class="ohp-save-strip" id="homeGuestSaveStrip">' +
          '<div><strong>Save your clinical progress across shifts</strong>' +
          '<div class="small muted">Sign in with Google or 6-digit Email OTP — all guest scores &amp; voice recordings merge automatically.</div></div>' +
          '<button type="button" class="btn btn-primary btn-sm" id="btnHomePromptSave">Save Progress</button>' +
        "</div>"
      : "";

    var headerHtml =
      '<div class="ohp-head">' +
        '<div>' +
          '<h1 class="ohp-title">' + (guest ? "Clinical Study Hub" : displayName ? "Welcome back, " + esc(displayName) : "Clinical Study Hub") + "</h1>" +
          '<p class="ohp-sub">Independent 4-subtest OET preparation calibrated for Nepali &amp; South Asian nurses and doctors.</p>' +
        "</div>" +
        '<div class="row" style="flex-wrap:wrap;gap:8px;">' +
          '<span class="chip chip-amber tabular">🔥 ' + esc(act.currentStreakDays || 0) + "d shift streak</span>" +
          '<span class="chip chip-violet tabular">⚡ ' + esc(d.xpTotal || 0) + " XP</span>" +
        "</div>" +
      "</div>";

    host.innerHTML =
      '<div class="ohp-wrap">' +
        headerHtml +
        flowHtml +
        lockedRegHtml +
        saveStripHtml +
        heroHtml +
        subtestsHtml +
        dueHtml +
        queueHtml +
      "</div>";

    // Wire Home events
    var dismissFlowBtn = document.getElementById("btnHomeDismissFlow");
    if (dismissFlowBtn) {
      dismissFlowBtn.onclick = function () {
        dismissFlowBanner();
        var el = document.getElementById("homeFlowBanner");
        if (el) el.remove();
      };
    }
    var regRulesBtn = document.getElementById("btnHomeRegRules");
    if (regRulesBtn) regRulesBtn.onclick = function () { triggerKnowledgeDrawer(ctx, "regulators"); };
    var changeProfBtn = document.getElementById("btnHomeChangeProfile");
    if (changeProfBtn) changeProfBtn.onclick = function () { navigateTo(ctx, "#/profile"); };
    var howHeldBtn = document.getElementById("btnHomeHowHeld");
    if (howHeldBtn) howHeldBtn.onclick = function () { triggerKnowledgeDrawer(ctx, "learned-vs-held"); };
    var cycleBtn = document.getElementById("btnHomePrimaryCycle");
    if (cycleBtn) cycleBtn.onclick = function () { navigateTo(ctx, "#/learn/clinical-cycles"); };
    var examsBtn = document.getElementById("btnHomeGoExams");
    if (examsBtn) examsBtn.onclick = function () { navigateTo(ctx, "#/exams"); };
    var onbBtn = document.getElementById("btnHomeRunOnb");
    if (onbBtn) onbBtn.onclick = function () { navigateTo(ctx, "#/onboarding"); };

    var promptSaveBtn = document.getElementById("btnHomePromptSave");
    if (promptSaveBtn) {
      promptSaveBtn.onclick = function () {
        if (typeof ctx.promptSaveProgress === "function") ctx.promptSaveProgress("practice_win");
        else if (typeof ctx.openAuthModal === "function") ctx.openAuthModal("signup");
        else navigateTo(ctx, "#/profile");
      };
    }

    host.querySelectorAll("[data-home-nav]").forEach(function (btn) {
      btn.onclick = function () { navigateTo(ctx, btn.dataset.homeNav); };
    });
    host.querySelectorAll("[data-home-due-check]").forEach(function (btn) {
      btn.onclick = function () {
        var idx = Number(btn.dataset.homeDueCheck);
        var chk = dueChecks[idx];
        if (!chk) return;
        if (typeof ctx.openHeldOutCheckModal === "function") ctx.openHeldOutCheckModal(chk);
        else openHeldOutCheckModal(chk, ctx);
      };
    });
    host.querySelectorAll("[data-home-queue]").forEach(function (btn) {
      btn.onclick = function () {
        var idx = Number(btn.dataset.homeQueue);
        if (queue[idx] && typeof queue[idx].action === "function") queue[idx].action();
      };
    });
  }

  // -------------------------------------------------------------------------
  // 2. 4-Step Clinical Onboarding (`renderOnboarding(ctx)`)
  // -------------------------------------------------------------------------

  function getOnboardingDraft(ctx) {
    if (_onboardingDraft) return _onboardingDraft;
    var prof = getActiveProfile(ctx);
    try {
      var raw = global.sessionStorage.getItem(ONBOARDING_DRAFT_KEY);
      if (raw) {
        _onboardingDraft = JSON.parse(raw);
        return _onboardingDraft;
      }
    } catch (_e) {}
    var initialProf = prof.profession === "medicine" ? "medicine" : "nursing";
    var initialReg = prof.targetRegulator || (initialProf === "medicine" ? "uk_gmc" : "au_ahpra");
    var regInfo = getEffectiveRegulator(ctx, initialReg, initialProf);
    var acc = prof.preferredAccent && ACCENT_OPTIONS.some(function (a) { return a.id === prof.preferredAccent; })
      ? prof.preferredAccent
      : regInfo.defaultAccent;
    _onboardingDraft = {
      profession: initialProf,
      targetRegulator: initialReg,
      baselineExperience: prof.baselineExperience || "first_time",
      examDate: prof.examDate || "",
      examDateUnsure: !prof.examDate,
      shiftPattern: prof.shiftPattern || "rotating_shifts",
      dailyMinutes: Number(prof.dailyMinutes) || 30,
      studyDaysPerWeek: Number(prof.studyDaysPerWeek) || 5,
      weeklyMockGoal: typeof prof.weeklyMockGoal === "number" ? prof.weeklyMockGoal : 1,
      preferredAccent: acc,
      accentTouched: false,
      researchConsent: prof.researchConsent === true
    };
    return _onboardingDraft;
  }

  function saveOnboardingDraft() {
    try {
      if (_onboardingDraft) global.sessionStorage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify(_onboardingDraft));
    } catch (_e) {}
  }

  function renderOnboarding(arg1, arg2) {
    injectScopedStyles();
    bindGlobalEscOnce();
    var resolved = unwrapRenderArgs(arg1, arg2, "view-onboarding");
    var host = resolved.host;
    var ctx = resolved.ctx;
    if (!host) return;

    var draft = getOnboardingDraft(ctx);
    var step = Math.max(1, Math.min(4, _onboardingStep || 1));
    var pct = Math.round((step / 4) * 100);
    var activeReg = getEffectiveRegulator(ctx, draft.targetRegulator, draft.profession);

    var bodyHtml = "";
    if (step === 1) {
      bodyHtml =
        '<div class="stack-md">' +
          '<div><h1 class="ohp-title" style="font-size:22px;">Step 1: Clinical Profession &amp; Destination Regulator</h1>' +
          '<p class="ohp-sub">OET scores all 4 sub-tests independently on 0–500. Select your role and regulator to lock exact pass floors.</p></div>' +
          '<div>' +
            '<div class="field-label">Your Clinical Track</div>' +
            '<div class="ohp-choice-grid">' +
              [
                { id: "nursing", title: "Nursing & Midwifery", sub: "RN / Midwife · Clinical handovers, ward care & discharge letters" },
                { id: "medicine", title: "Medicine", sub: "Doctor / Resident / MO · Specialist referrals & diagnostic roleplays" }
              ].map(function (p) {
                var on = draft.profession === p.id;
                return (
                  '<button type="button" class="ohp-choice-card ' + (on ? "selected" : "") + '" data-onb-prof="' + p.id + '" aria-pressed="' + on + '">' +
                    '<span class="ohp-choice-title">' + esc(p.title) + "</span>" +
                    '<span class="ohp-choice-sub">' + esc(p.sub) + "</span>" +
                  "</button>"
                );
              }).join("") +
            "</div>" +
          "</div>" +
          '<div>' +
            '<div class="row-between" style="flex-wrap:wrap;gap:6px;">' +
              '<span class="field-label" style="margin:0;">Destination Regulator Pathway</span>' +
              '<button type="button" class="btn btn-ghost btn-sm" id="btnOnbCompareReg">Compare Rules &amp; Floors →</button>' +
            "</div>" +
            '<div class="ohp-choice-grid">' +
              REGULATOR_ORDER.map(function (regId) {
                var info = getEffectiveRegulator(ctx, regId, draft.profession);
                var on = draft.targetRegulator === regId;
                var supBadge = info.professionSupported
                  ? (info.sittingMode === "single_sitting" ? "Single sitting" : "2 sittings / 12m")
                  : (info.supportedProfessions[0] === "medicine" ? "Medicine pathway" : "Nursing pathway");
                return (
                  '<button type="button" class="ohp-choice-card ' + (on ? "selected" : "") + '" data-onb-reg="' + regId + '" aria-pressed="' + on + '">' +
                    '<div class="row-between" style="width:100%;gap:6px;align-items:flex-start;">' +
                      '<span class="ohp-choice-title">' + esc(info.pathwayName) + "</span>" +
                      '<span class="chip ' + (on ? "chip-teal" : "chip-blue") + '">' + esc(supBadge) + "</span>" +
                    "</div>" +
                    '<div class="ohp-floor-pills">' +
                      '<span class="ohp-floor-pill">L ' + info.minScores.listening + "</span>" +
                      '<span class="ohp-floor-pill">R ' + info.minScores.reading + "</span>" +
                      '<span class="ohp-floor-pill">W ' + info.minScores.writing + "</span>" +
                      '<span class="ohp-floor-pill">S ' + info.minScores.speaking + "</span>" +
                    "</div>" +
                    '<span class="ohp-choice-sub">' + (info.acceptsOetAtHome ? "OET@Home accepted" : "Test centre required (no OET@Home)") + " · " + esc(info.note) + "</span>" +
                  "</button>"
                );
              }).join("") +
            "</div>" +
          "</div>" +
        "</div>";
    } else if (step === 2) {
      bodyHtml =
        '<div class="stack-md">' +
          '<div><h1 class="ohp-title" style="font-size:22px;">Step 2: Experience, Shift Pattern &amp; Study Cadence</h1>' +
          '<p class="ohp-sub">We adapt your readiness target date around real ward shifts and weekly study days.</p></div>' +
          '<div>' +
            '<div class="field-label">Baseline OET Experience</div>' +
            '<div class="ohp-choice-grid">' +
              BASELINE_EXPERIENCE_OPTIONS.map(function (b) {
                var on = draft.baselineExperience === b.id;
                return (
                  '<button type="button" class="ohp-choice-card ' + (on ? "selected" : "") + '" data-onb-exp="' + b.id + '" aria-pressed="' + on + '">' +
                    '<span class="ohp-choice-title">' + esc(b.label) + "</span>" +
                    '<span class="ohp-choice-sub">' + esc(b.sub) + "</span>" +
                  "</button>"
                );
              }).join("") +
            "</div>" +
          "</div>" +
          '<div>' +
            '<div class="field-label">Hospital / Study Shift Pattern</div>' +
            '<div class="ohp-choice-grid">' +
              SHIFT_PATTERNS.map(function (s) {
                var on = draft.shiftPattern === s.id;
                return (
                  '<button type="button" class="ohp-choice-card ' + (on ? "selected" : "") + '" data-onb-shift="' + s.id + '" aria-pressed="' + on + '">' +
                    '<span class="ohp-choice-title">' + esc(s.label) + "</span>" +
                    '<span class="ohp-choice-sub">' + esc(s.sub) + "</span>" +
                  "</button>"
                );
              }).join("") +
            "</div>" +
          "</div>" +
          '<div class="grid-2">' +
            '<div class="stack-xs">' +
              '<label class="field-label" for="onbExamDateInput">Target OET Exam Date</label>' +
              '<input type="date" id="onbExamDateInput" class="input-area" min="' + todayYmd() + '" value="' + esc(draft.examDateUnsure ? "" : draft.examDate) + '" />' +
              '<div class="row" style="flex-wrap:wrap;gap:6px;">' +
                [[21, "3 weeks"], [45, "6 weeks"], [90, "3 months"]].map(function (qd) {
                  var y = addDaysYmd(qd[0]);
                  var on = !draft.examDateUnsure && draft.examDate === y;
                  return '<button type="button" class="btn btn-sm ' + (on ? "btn-primary" : "btn-outline") + '" data-onb-date="' + y + '">' + qd[1] + "</button>";
                }).join("") +
                '<button type="button" class="btn btn-sm ' + (draft.examDateUnsure ? "btn-primary" : "btn-outline") + '" id="btnOnbDateUnsure">Not booked yet</button>' +
              "</div>" +
            "</div>" +
            '<div class="stack-sm">' +
              '<div><div class="field-label">Minutes per Study Day</div>' +
                '<div class="row" style="flex-wrap:wrap;gap:6px;">' +
                  [15, 30, 45, 60, 90].map(function (m) {
                    var on = Number(draft.dailyMinutes) === m;
                    return '<button type="button" class="btn btn-sm ' + (on ? "btn-primary" : "btn-outline") + '" data-onb-mins="' + m + '">' + m + "m</button>";
                  }).join("") +
                "</div>" +
              "</div>" +
              '<div><div class="field-label">Study Days per Week</div>' +
                '<div class="row" style="flex-wrap:wrap;gap:6px;">' +
                  [3, 4, 5, 6, 7].map(function (dWk) {
                    var on = Number(draft.studyDaysPerWeek) === dWk;
                    return '<button type="button" class="btn btn-sm ' + (on ? "btn-primary" : "btn-outline") + '" data-onb-days="' + dWk + '">' + dWk + "d/wk</button>";
                  }).join("") +
                "</div>" +
              "</div>" +
              '<div><div class="field-label">Weekly Timed Mock Goal</div>' +
                '<div class="row" style="flex-wrap:wrap;gap:6px;">' +
                  [[0, "Flexible"], [1, "1 / wk"], [2, "2 / wk"]].map(function (mg) {
                    var on = Number(draft.weeklyMockGoal) === mg[0];
                    return '<button type="button" class="btn btn-sm ' + (on ? "btn-primary" : "btn-outline") + '" data-onb-mocks="' + mg[0] + '">' + mg[1] + "</button>";
                  }).join("") +
                "</div>" +
              "</div>" +
            "</div>" +
          "</div>" +
        "</div>";
    } else if (step === 3) {
      bodyHtml =
        '<div class="stack-md">' +
          '<div><h1 class="ohp-title" style="font-size:22px;">Step 3: Preferred Clinical Listening Accent</h1>' +
          '<p class="ohp-sub">Preview reference audio used in Dictation &amp; Pronunciation clarity training.</p></div>' +
          '<div class="ohp-callout ok">' +
            "<strong>Accent-Tolerant Speaking Guarantee:</strong> OET accepts natural Nepali and South Asian clinical accents whenever meaning is intelligible — this preference only tunes your reference audio playback." +
          "</div>" +
          '<div class="stack-sm">' +
            ACCENT_OPTIONS.map(function (ac) {
              var on = draft.preferredAccent === ac.id;
              var playing = _accentPlayingId === ac.id;
              return (
                '<div class="ohp-choice-card ' + (on ? "selected" : "") + '" style="flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">' +
                  '<button type="button" class="btn btn-ghost" style="flex:1;justify-content:flex-start;text-align:left;padding:0;min-width:200px;" data-onb-accent="' + ac.id + '" aria-pressed="' + on + '">' +
                    '<div><div class="ohp-choice-title">' + esc(ac.label) + (on ? " ✓" : "") + "</div>" +
                    '<div class="ohp-choice-sub">' + esc(ac.sub) + "</div></div>" +
                  "</button>" +
                  '<button type="button" class="btn btn-sm ' + (playing ? "btn-amber" : "btn-outline") + '" data-onb-play-accent="' + ac.id + '">' +
                    (playing ? "Stop Sample" : "▶ Play Sample") +
                  "</button>" +
                "</div>"
              );
            }).join("") +
          "</div>" +
        "</div>";
    } else {
      bodyHtml =
        '<div class="stack-md">' +
          '<div><h1 class="ohp-title" style="font-size:22px;">Step 4: Confirm Your Clinical Plan</h1>' +
          '<p class="ohp-sub">Review your pathway requirements, optional research consent, and study notice.</p></div>' +
          '<div class="ohp-callout">' +
            '<strong>' + esc(activeReg.pathwayName) + "</strong> (" + esc(draft.profession === "medicine" ? "Medicine" : "Nursing & Midwifery") + ")<br>" +
            "Floors: <strong>L " + activeReg.minScores.listening + " · R " + activeReg.minScores.reading + " · W " + activeReg.minScores.writing + " · S " + activeReg.minScores.speaking + "</strong><br>" +
            "Schedule: " + esc(shiftLabelFor(draft.shiftPattern)) + " · " + esc(draft.dailyMinutes) + "m × " + esc(draft.studyDaysPerWeek) + " days/wk · Accent: " + esc(draft.preferredAccent) +
          "</div>" +
          '<label class="ohp-consent-row">' +
            '<input type="checkbox" id="onbResearchConsent" ' + (draft.researchConsent ? "checked" : "") + " />" +
            '<div><strong style="font-size:14px;">Optional: Contribute anonymized study science metrics</strong>' +
            '<div class="small muted" style="margin-top:2px;">Strictly opt-in. Pseudonymized timing and delayed-retention patterns help calibrate OET forgetting curves. Never includes your name, email, referral letters, or voice clips, and never affects your access.</div></div>' +
          "</label>" +
          '<div class="ohp-disclaimer-box" id="onbLegalDisclaimer">' +
            '<strong style="display:block;margin-bottom:3px;">Independent Study Notice</strong>' +
            esc(getLegalDisclaimer(ctx)) +
          "</div>" +
        "</div>";
    }

    host.innerHTML =
      '<div class="ohp-onb-shell">' +
        '<div class="card">' +
          '<div class="row-between" style="margin-bottom:8px;">' +
            '<span class="chip chip-teal tabular">Step ' + step + " of 4</span>" +
            '<button type="button" class="btn btn-ghost btn-sm" id="btnOnbSkipHome">Skip to Study Hub</button>' +
          "</div>" +
          '<div class="progress-bar" role="progressbar" aria-valuemin="1" aria-valuemax="4" aria-valuenow="' + step + '">' +
            '<div style="height:100%;width:' + pct + '%;background:linear-gradient(90deg,#0d736a,#0284c7);border-radius:999px;transition:width 200ms ease;"></div>' +
          "</div>" +
          '<div style="margin-top:16px;">' + bodyHtml + "</div>" +
          '<div class="row-between" style="margin-top:20px;flex-wrap:wrap;gap:10px;">' +
            (step > 1 ? '<button type="button" class="btn btn-outline" id="btnOnbBack">← Back</button>' : "<span></span>") +
            (step < 4
              ? '<button type="button" class="btn btn-primary" id="btnOnbNext">Continue →</button>'
              : '<button type="button" class="btn btn-emerald" id="btnOnbSubmit">Save Clinical Plan &amp; Start →</button>') +
          "</div>" +
        "</div>" +
      "</div>";

    var skipBtn = document.getElementById("btnOnbSkipHome");
    if (skipBtn) skipBtn.onclick = function () { navigateTo(ctx, "#/home"); };
    var cmpBtn = document.getElementById("btnOnbCompareReg");
    if (cmpBtn) cmpBtn.onclick = function () { triggerKnowledgeDrawer(ctx, "regulators"); };

    host.querySelectorAll("[data-onb-prof]").forEach(function (btn) {
      btn.onclick = function () {
        var nextProf = btn.dataset.onbProf === "medicine" ? "medicine" : "nursing";
        draft.profession = nextProf;
        var currInfo = getEffectiveRegulator(ctx, draft.targetRegulator, nextProf);
        if (!currInfo.professionSupported) {
          draft.targetRegulator = nextProf === "medicine" ? "uk_gmc" : "au_ahpra";
        }
        var updatedInfo = getEffectiveRegulator(ctx, draft.targetRegulator, nextProf);
        if (!draft.accentTouched) draft.preferredAccent = updatedInfo.defaultAccent;
        saveOnboardingDraft();
        renderOnboarding(host, ctx);
      };
    });

    host.querySelectorAll("[data-onb-reg]").forEach(function (btn) {
      btn.onclick = function () {
        draft.targetRegulator = btn.dataset.onbReg;
        var updatedInfo = getEffectiveRegulator(ctx, draft.targetRegulator, draft.profession);
        if (!updatedInfo.professionSupported && updatedInfo.supportedProfessions.length === 1) {
          draft.profession = updatedInfo.supportedProfessions[0];
        }
        if (!draft.accentTouched) draft.preferredAccent = updatedInfo.defaultAccent;
        saveOnboardingDraft();
        renderOnboarding(host, ctx);
      };
    });

    host.querySelectorAll("[data-onb-exp]").forEach(function (btn) {
      btn.onclick = function () {
        draft.baselineExperience = btn.dataset.onbExp;
        saveOnboardingDraft();
        renderOnboarding(host, ctx);
      };
    });

    host.querySelectorAll("[data-onb-shift]").forEach(function (btn) {
      btn.onclick = function () {
        draft.shiftPattern = btn.dataset.onbShift;
        saveOnboardingDraft();
        renderOnboarding(host, ctx);
      };
    });

    var dateInp = document.getElementById("onbExamDateInput");
    if (dateInp) {
      dateInp.onchange = function () {
        draft.examDate = dateInp.value;
        draft.examDateUnsure = !dateInp.value;
        saveOnboardingDraft();
        renderOnboarding(host, ctx);
      };
    }
    host.querySelectorAll("[data-onb-date]").forEach(function (btn) {
      btn.onclick = function () {
        draft.examDate = btn.dataset.onbDate;
        draft.examDateUnsure = false;
        saveOnboardingDraft();
        renderOnboarding(host, ctx);
      };
    });
    var unsureBtn = document.getElementById("btnOnbDateUnsure");
    if (unsureBtn) {
      unsureBtn.onclick = function () {
        draft.examDate = "";
        draft.examDateUnsure = true;
        saveOnboardingDraft();
        renderOnboarding(host, ctx);
      };
    }

    host.querySelectorAll("[data-onb-mins]").forEach(function (btn) {
      btn.onclick = function () {
        draft.dailyMinutes = Number(btn.dataset.onbMins);
        saveOnboardingDraft();
        renderOnboarding(host, ctx);
      };
    });
    host.querySelectorAll("[data-onb-days]").forEach(function (btn) {
      btn.onclick = function () {
        draft.studyDaysPerWeek = Number(btn.dataset.onbDays);
        saveOnboardingDraft();
        renderOnboarding(host, ctx);
      };
    });
    host.querySelectorAll("[data-onb-mocks]").forEach(function (btn) {
      btn.onclick = function () {
        draft.weeklyMockGoal = Number(btn.dataset.onbMocks);
        saveOnboardingDraft();
        renderOnboarding(host, ctx);
      };
    });

    host.querySelectorAll("[data-onb-accent]").forEach(function (btn) {
      btn.onclick = function () {
        draft.preferredAccent = btn.dataset.onbAccent;
        draft.accentTouched = true;
        saveOnboardingDraft();
        renderOnboarding(host, ctx);
      };
    });
    host.querySelectorAll("[data-onb-play-accent]").forEach(function (btn) {
      btn.onclick = function () {
        var acId = btn.dataset.onbPlayAccent;
        draft.preferredAccent = acId;
        draft.accentTouched = true;
        saveOnboardingDraft();
        playAccentSample(ctx, acId, function () { renderOnboarding(host, ctx); });
      };
    });

    var consentEl = document.getElementById("onbResearchConsent");
    if (consentEl) {
      consentEl.onchange = function () {
        draft.researchConsent = Boolean(consentEl.checked);
        saveOnboardingDraft();
      };
    }

    var backBtn = document.getElementById("btnOnbBack");
    if (backBtn) backBtn.onclick = function () { _onboardingStep = Math.max(1, step - 1); renderOnboarding(host, ctx); };
    var nextBtn = document.getElementById("btnOnbNext");
    if (nextBtn) nextBtn.onclick = function () { _onboardingStep = Math.min(4, step + 1); renderOnboarding(host, ctx); };

    var submitBtn = document.getElementById("btnOnbSubmit");
    if (submitBtn) {
      submitBtn.onclick = async function () {
        submitBtn.disabled = true;
        submitBtn.textContent = "Saving plan…";
        try {
          await saveProfilePatch(ctx, {
            profession: draft.profession,
            targetRegulator: draft.targetRegulator,
            baselineExperience: draft.baselineExperience,
            examDate: draft.examDateUnsure ? null : (draft.examDate || null),
            shiftPattern: draft.shiftPattern,
            dailyMinutes: Number(draft.dailyMinutes),
            studyDaysPerWeek: Number(draft.studyDaysPerWeek),
            weeklyMockGoal: Number(draft.weeklyMockGoal),
            preferredAccent: draft.preferredAccent,
            researchConsent: Boolean(draft.researchConsent),
            onboardingComplete: true
          });
          try { global.sessionStorage.removeItem(ONBOARDING_DRAFT_KEY); } catch (_e) {}
          _onboardingDraft = null;
          _onboardingStep = 1;
          _profileDraft = null;
          notifyToast(ctx, "Your clinical OET plan is active!", "ok");
          navigateTo(ctx, "#/home");
        } catch (err) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Save Clinical Plan & Start →";
          notifyToast(ctx, "Could not save clinical setup: " + ((err && err.message) || "retry"), "err");
        }
      };
    }
  }

  // -------------------------------------------------------------------------
  // 3. Dedicated Clinical Profile, Auth & Schedule (`renderProfile(ctx)`)
  // -------------------------------------------------------------------------

  function getProfileDraft(ctx) {
    var d = getDash(ctx);
    var prof = getActiveProfile(ctx);
    var owner = d.learnerId || prof.id || "guest";
    if (!_profileDraft || _profileDraftOwner !== owner) {
      _profileDraftOwner = owner;
      var p = prof.profession === "medicine" ? "medicine" : "nursing";
      var reg = prof.targetRegulator || (p === "medicine" ? "uk_gmc" : "au_ahpra");
      var acc = prof.preferredAccent && ACCENT_OPTIONS.some(function (a) { return a.id === prof.preferredAccent; })
        ? prof.preferredAccent
        : getEffectiveRegulator(ctx, reg, p).defaultAccent;
      _profileDraft = {
        name: prof.name && !/^guest/i.test(prof.name) ? prof.name : "",
        profession: p,
        targetRegulator: reg,
        examDate: prof.examDate || "",
        examDateUnsure: !prof.examDate,
        shiftPattern: prof.shiftPattern || "rotating_shifts",
        dailyMinutes: Number(prof.dailyMinutes) || 30,
        studyDaysPerWeek: Number(prof.studyDaysPerWeek) || 5,
        weeklyMockGoal: typeof prof.weeklyMockGoal === "number" ? prof.weeklyMockGoal : 1,
        preferredAccent: acc,
        researchConsent: prof.researchConsent === true
      };
    }
    return _profileDraft;
  }

  function startProfileOtpCooldown() {
    clearInterval(_profileOtpTimer);
    _profileOtpState.cooldownLeft = 30;
    _profileOtpTimer = setInterval(function () {
      _profileOtpState.cooldownLeft -= 1;
      if (_profileOtpState.cooldownLeft <= 0) {
        clearInterval(_profileOtpTimer);
        _profileOtpTimer = null;
        _profileOtpState.cooldownLeft = 0;
      }
      var btn = document.getElementById("btnProfResendOtp");
      if (btn) {
        btn.disabled = _profileOtpState.cooldownLeft > 0;
        btn.textContent = _profileOtpState.cooldownLeft > 0 ? "Resend in " + _profileOtpState.cooldownLeft + "s" : "Resend 6-digit code";
      }
    }, 1000);
  }

  function renderProfile(arg1, arg2) {
    injectScopedStyles();
    bindGlobalEscOnce();
    var resolved = unwrapRenderArgs(arg1, arg2, "view-profile");
    var host = resolved.host;
    var ctx = resolved.ctx;
    if (!host) return;

    var d = getDash(ctx);
    var prof = getActiveProfile(ctx);
    var guest = isGuestUser(ctx);
    var draft = getProfileDraft(ctx);
    var effectiveReg = getEffectiveRegulator(ctx, draft.targetRegulator, draft.profession);
    var authEmail = prof.authEmail || prof.contact || (ctx.state && ctx.state.auth && ctx.state.auth.email) || "";
    var providers = Array.isArray(prof.authProviders) ? prof.authProviders : [];

    var accountCardHtml = "";
    if (guest) {
      accountCardHtml =
        '<div class="card stack-sm" id="profileAccountCard">' +
          '<div class="row-between" style="gap:8px;">' +
            '<h2 style="margin:0;font-size:17px;font-weight:800;">Account &amp; Sync</h2>' +
            '<span class="chip chip-amber">Guest Mode</span>' +
          "</div>" +
          '<div class="ohp-callout" style="font-size:12.5px;">' +
            "<strong>Atomic Guest Progress Merge:</strong> Sign in with Google or 6-digit Email OTP to back up your practice drills, 4-box Mistake Clinic queue, XP, voice recordings, and 0–500 projection across shifts and devices." +
          "</div>" +
          '<button type="button" class="btn btn-google btn-full" id="btnProfGoogleSignIn">' +
            "<span>Continue with Google</span>" +
          "</button>" +
          '<div class="small muted" style="text-align:center;">— or create &amp; verify with 6-digit Email OTP —</div>' +
          (_profileOtpState.step === "otp"
            ? '<div class="stack-xs" id="profOtpBox">' +
                '<div class="ohp-callout ok">Enter the 6-digit code sent to <strong>' + esc(_profileOtpState.email) + "</strong>.</div>" +
                '<label class="field-label" for="profOtpInput">6-Digit Verification Code</label>' +
                '<input type="text" id="profOtpInput" class="input-area tabular" data-sensitive="true" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" />' +
                '<button type="button" class="btn btn-emerald btn-full" id="btnProfVerifyOtp">Verify &amp; Merge Guest Progress</button>' +
                '<div class="row-between" style="gap:8px;">' +
                  '<button type="button" class="btn btn-ghost btn-sm" id="btnProfBackOtp">← Change email</button>' +
                  '<button type="button" class="btn btn-ghost btn-sm" id="btnProfResendOtp" ' + (_profileOtpState.cooldownLeft > 0 ? "disabled" : "") + ">" +
                    (_profileOtpState.cooldownLeft > 0 ? "Resend in " + _profileOtpState.cooldownLeft + "s" : "Resend 6-digit code") +
                  "</button>" +
                "</div>" +
              "</div>"
            : '<form id="profOtpSignupForm" class="stack-xs" novalidate>' +
                '<div><label class="field-label" for="profOtpName">Your Name (optional)</label>' +
                '<input type="text" id="profOtpName" class="input-area" placeholder="e.g. Sunita Gurung, RN" value="' + esc(_profileOtpState.fullName || draft.name) + '" /></div>' +
                '<div><label class="field-label" for="profOtpEmail">Email Address</label>' +
                '<input type="email" id="profOtpEmail" class="input-area" data-sensitive="true" placeholder="you@example.com" value="' + esc(_profileOtpState.email) + '" required /></div>' +
                '<div><label class="field-label" for="profOtpPass">Password (min 6 characters)</label>' +
                '<input type="password" id="profOtpPass" class="input-area" data-sensitive="true" placeholder="Create password" autocomplete="new-password" required /></div>' +
                '<button type="submit" class="btn btn-primary btn-full" id="btnProfSendOtp">Send 6-Digit Email Code</button>' +
              "</form>" +
              '<button type="button" class="btn btn-ghost btn-sm btn-full" id="btnProfExistingSignIn">Already have an account? Sign in →</button>') +
          (_profileOtpState.error ? '<div class="ohp-callout err" role="alert">' + esc(_profileOtpState.error) + "</div>" : "") +
          (_profileOtpState.info ? '<div class="ohp-callout ok" role="status">' + esc(_profileOtpState.info) + "</div>" : "") +
        "</div>";
    } else {
      accountCardHtml =
        '<div class="card stack-sm" id="profileAccountCard">' +
          '<div class="row-between" style="gap:8px;">' +
            '<h2 style="margin:0;font-size:17px;font-weight:800;">Verified Account</h2>' +
            '<span class="chip chip-emerald">Synced ✓</span>' +
          "</div>" +
          '<div class="stack-xs">' +
            '<div style="font-weight:800;font-size:16px;">' + esc(prof.name || "Clinician") + "</div>" +
            '<div class="small muted">' + esc(authEmail || "Verified OET Learner") + "</div>" +
            '<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:4px;">' +
              (providers.length > 0 ? providers : ["email"]).map(function (pr) {
                return '<span class="chip chip-blue">' + esc(String(pr).charAt(0).toUpperCase() + String(pr).slice(1)) + " connected</span>";
              }).join("") +
            "</div>" +
          "</div>" +
          '<button type="button" class="btn btn-outline btn-full" id="btnProfSignOut">Sign Out</button>' +
        "</div>";
    }

    var disclaimerCardHtml =
      '<div class="card stack-sm">' +
        '<h3 style="margin:0;font-size:15px;font-weight:800;">Clinical Guide &amp; Notice</h3>' +
        '<div class="ohp-disclaimer-box">' + esc(getLegalDisclaimer(ctx)) + "</div>" +
        '<button type="button" class="btn btn-outline btn-sm btn-full" id="btnProfOpenGuide">Open OET Clinical Knowledge Guide →</button>' +
      "</div>";

    var formHtml =
      '<div class="card stack-md" id="profileSettingsFormCard">' +
        '<div class="row-between" style="flex-wrap:wrap;gap:8px;">' +
          '<div><h2 style="margin:0;font-size:18px;font-weight:800;">Clinical Profile &amp; Study Schedule</h2>' +
          '<p class="small muted" style="margin:2px 0 0;">Changes immediately re-calibrate your Study Hub regulator floors and timeline.</p></div>' +
          '<button type="button" class="btn btn-ghost btn-sm" id="btnProfRerunOnb">4-Step Guided Setup</button>' +
        "</div>" +
        '<div class="grid-2">' +
          '<div><label class="field-label" for="profNameInput">Display Name</label>' +
          '<input type="text" id="profNameInput" class="input-area" placeholder="e.g. Sunita Gurung, RN" value="' + esc(draft.name) + '" /></div>' +
          '<div><div class="field-label">Clinical Profession</div>' +
          '<div class="segmented">' +
            '<button type="button" class="seg-btn ' + (draft.profession === "nursing" ? "active" : "") + '" data-prof-track="nursing">Nursing &amp; Midwifery</button>' +
            '<button type="button" class="seg-btn ' + (draft.profession === "medicine" ? "active" : "") + '" data-prof-track="medicine">Medicine</button>' +
          "</div></div>" +
        "</div>" +
        '<div>' +
          '<label class="field-label" for="profRegSelect">Destination Regulator</label>' +
          '<select id="profRegSelect" class="input-area">' +
            REGULATOR_ORDER.map(function (regId) {
              var info = getEffectiveRegulator(ctx, regId, draft.profession);
              return '<option value="' + regId + '"' + (draft.targetRegulator === regId ? " selected" : "") + ">" + esc(info.pathwayName) + "</option>";
            }).join("") +
          "</select>" +
          '<div class="ohp-callout" id="profRegFloorPreview" style="margin-top:8px;">' +
            '<div class="row-between" style="flex-wrap:wrap;gap:6px;">' +
              '<strong>' + esc(effectiveReg.pathwayName) + "</strong>" +
              '<span class="chip chip-teal">' + (effectiveReg.sittingMode === "single_sitting" ? "Single sitting" : "Up to 2 sittings in 12m") + " · " + (effectiveReg.acceptsOetAtHome ? "OET@Home OK" : "Test centre only") + "</span>" +
            "</div>" +
            '<div class="ohp-floor-pills" style="margin-top:6px;">' +
              '<span class="ohp-floor-pill">Listening ' + effectiveReg.minScores.listening + "</span>" +
              '<span class="ohp-floor-pill">Reading ' + effectiveReg.minScores.reading + "</span>" +
              '<span class="ohp-floor-pill">Writing ' + effectiveReg.minScores.writing + "</span>" +
              '<span class="ohp-floor-pill">Speaking ' + effectiveReg.minScores.speaking + "</span>" +
            "</div>" +
            '<div class="small muted" style="margin-top:6px;">' + esc(effectiveReg.clubbingNote) + "</div>" +
          "</div>" +
        "</div>" +
        '<div class="grid-2">' +
          '<div>' +
            '<label class="field-label" for="profExamDateInput">Target OET Exam Date</label>' +
            '<input type="date" id="profExamDateInput" class="input-area" min="' + todayYmd() + '" value="' + esc(draft.examDateUnsure ? "" : draft.examDate) + '" ' + (draft.examDateUnsure ? "disabled" : "") + " />" +
            '<label class="row" style="gap:6px;margin-top:6px;cursor:pointer;font-size:12.5px;"><input type="checkbox" id="profExamUnsureChk" ' + (draft.examDateUnsure ? "checked" : "") + " /><span>Not booked yet</span></label>" +
          "</div>" +
          '<div>' +
            '<label class="field-label" for="profShiftSelect">Shift Schedule Pattern</label>' +
            '<select id="profShiftSelect" class="input-area">' +
              SHIFT_PATTERNS.map(function (s) {
                return '<option value="' + s.id + '"' + (draft.shiftPattern === s.id ? " selected" : "") + ">" + esc(s.label) + "</option>";
              }).join("") +
            "</select>" +
          "</div>" +
        "</div>" +
        '<div class="grid-3">' +
          '<div><label class="field-label" for="profDailyMins">Daily Minutes</label>' +
            '<select id="profDailyMins" class="input-area">' +
              [15, 20, 30, 45, 60, 90, 120].map(function (m) {
                return '<option value="' + m + '"' + (Number(draft.dailyMinutes) === m ? " selected" : "") + ">" + m + " min / day</option>";
              }).join("") +
            "</select></div>" +
          '<div><label class="field-label" for="profDaysPerWk">Study Days / Week</label>' +
            '<select id="profDaysPerWk" class="input-area">' +
              [1, 2, 3, 4, 5, 6, 7].map(function (dw) {
                return '<option value="' + dw + '"' + (Number(draft.studyDaysPerWeek) === dw ? " selected" : "") + ">" + dw + (dw === 1 ? " day / wk" : " days / wk") + "</option>";
              }).join("") +
            "</select></div>" +
          '<div><label class="field-label" for="profMockGoal">Weekly Mock Goal</label>' +
            '<select id="profMockGoal" class="input-area">' +
              [[0, "Flexible (0 / wk)"], [1, "1 mock / week"], [2, "2 mocks / week"], [3, "3 mocks / week"]].map(function (mg) {
                return '<option value="' + mg[0] + '"' + (Number(draft.weeklyMockGoal) === mg[0] ? " selected" : "") + ">" + esc(mg[1]) + "</option>";
              }).join("") +
            "</select></div>" +
        "</div>" +
        '<div>' +
          '<div class="row-between" style="flex-wrap:wrap;gap:6px;">' +
            '<span class="field-label" style="margin:0;">Preferred Clinical Listening Accent</span>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="btnProfPlayAccent">' + (_accentPlayingId === draft.preferredAccent ? "Stop Sample" : "▶ Play Sample") + "</button>" +
          "</div>" +
          '<div class="segmented" style="margin-top:6px;">' +
            ACCENT_OPTIONS.map(function (ac) {
              return '<button type="button" class="seg-btn ' + (draft.preferredAccent === ac.id ? "active" : "") + '" data-prof-accent="' + ac.id + '">' + esc(ac.id === "en-AU" ? "Australian" : ac.id === "en-GB" ? "British NHS" : "US Clinical") + "</button>";
            }).join("") +
          "</div>" +
        "</div>" +
        '<label class="ohp-consent-row">' +
          '<input type="checkbox" id="profResearchConsent" ' + (draft.researchConsent ? "checked" : "") + " />" +
          '<div><strong style="font-size:13.5px;">Anonymized Learning-Science Research Opt-In</strong>' +
          '<div class="small muted">Share pseudonymized spaced-repetition &amp; calibration metrics only (never PII, letters, or voice clips).</div></div>' +
        "</label>" +
        '<div class="row" style="justify-content:flex-end;gap:10px;">' +
          '<button type="button" class="btn btn-primary" id="btnProfSave">Save Profile &amp; Schedule</button>' +
        "</div>" +
      "</div>";

    host.innerHTML =
      '<div class="ohp-wrap">' +
        '<div class="ohp-head"><div><h1 class="ohp-title">Profile &amp; Clinical Settings</h1>' +
        '<p class="ohp-sub">Manage your account sync, destination regulator pathway, shift cadence, and learning-science preferences.</p></div></div>' +
        '<div class="ohp-profile-grid">' +
          '<div class="stack-md">' + accountCardHtml + disclaimerCardHtml + "</div>" +
          formHtml +
        "</div>" +
      "</div>";

    // Account bindings
    var gBtn = document.getElementById("btnProfGoogleSignIn");
    if (gBtn) {
      gBtn.onclick = async function () {
        if (typeof ctx.startGoogleSignIn === "function") {
          gBtn.disabled = true;
          try {
            await ctx.startGoogleSignIn();
          } catch (err) {
            gBtn.disabled = false;
            notifyToast(ctx, (err && err.message) || "Google Sign-In could not start.", "err");
          }
        } else {
          notifyToast(ctx, "Google OAuth requires cloud auth configuration.", "info");
        }
      };
    }

    var signInModalBtn = document.getElementById("btnProfExistingSignIn");
    if (signInModalBtn) {
      signInModalBtn.onclick = function () {
        if (typeof ctx.openAuthModal === "function") ctx.openAuthModal("signin");
      };
    }

    var otpForm = document.getElementById("profOtpSignupForm");
    if (otpForm) {
      otpForm.onsubmit = async function (ev) {
        ev.preventDefault();
        var nameVal = (document.getElementById("profOtpName") && document.getElementById("profOtpName").value || "").trim();
        var emailVal = (document.getElementById("profOtpEmail") && document.getElementById("profOtpEmail").value || "").trim().toLowerCase();
        var passVal = (document.getElementById("profOtpPass") && document.getElementById("profOtpPass").value) || "";
        _profileOtpState.fullName = nameVal;
        _profileOtpState.email = emailVal;
        _profileOtpState.password = passVal;
        _profileOtpState.error = "";
        _profileOtpState.info = "";
        if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
          _profileOtpState.error = "Enter a valid email address.";
          renderProfile(host, ctx);
          return;
        }
        if (passVal.length < 6) {
          _profileOtpState.error = "Password must be at least 6 characters.";
          renderProfile(host, ctx);
          return;
        }
        var sendBtn = document.getElementById("btnProfSendOtp");
        if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = "Sending code…"; }
        try {
          var meta = {
            password: passVal,
            fullName: nameVal || undefined,
            name: nameVal || undefined,
            profession: draft.profession,
            targetRegulator: draft.targetRegulator,
            examDate: draft.examDateUnsure ? null : (draft.examDate || null),
            dailyMinutes: draft.dailyMinutes
          };
          var signupRes = typeof ctx.sendEmailOtp === "function"
            ? await ctx.sendEmailOtp(emailVal, meta)
            : await callApi(ctx, "/api/v1/auth/signup", { method: "POST", body: Object.assign({ email: emailVal }, meta) });
          if (signupRes && (signupRes.token || signupRes.access_token || signupRes.accessToken) && !signupRes.requiresOtp && !signupRes.otpRequired) {
            _profileOtpState = { step: "form", email: "", password: "", fullName: "", busy: false, error: "", info: "", cooldownLeft: 0 };
            _profileDraft = null;
            if (typeof ctx.refreshDashboard === "function") await ctx.refreshDashboard().catch(function () {});
            notifyToast(ctx, "Signed in & guest progress saved!", "ok");
            renderProfile(host, ctx);
            return;
          }
          _profileOtpState.step = "otp";
          _profileOtpState.info = "6-digit code sent! Check your email inbox.";
          startProfileOtpCooldown();
          renderProfile(host, ctx);
        } catch (err) {
          _profileOtpState.error = (err && err.message) || "Could not send verification code.";
          renderProfile(host, ctx);
        }
      };
    }

    var verifyOtpBtn = document.getElementById("btnProfVerifyOtp");
    if (verifyOtpBtn) {
      verifyOtpBtn.onclick = async function () {
        var inp = document.getElementById("profOtpInput");
        var code = (inp && inp.value || "").replace(/\D+/g, "");
        if (code.length < 4) {
          _profileOtpState.error = "Enter the 6-digit verification code from your email.";
          renderProfile(host, ctx);
          return;
        }
        verifyOtpBtn.disabled = true;
        verifyOtpBtn.textContent = "Verifying & merging…";
        try {
          var res = typeof ctx.verifyEmailOtp === "function"
            ? await ctx.verifyEmailOtp(_profileOtpState.email, code)
            : await callApi(ctx, "/api/v1/auth/verify-otp", {
                method: "POST",
                body: { email: _profileOtpState.email, token: code, guestId: d.learnerId }
              });
          clearInterval(_profileOtpTimer);
          _profileOtpState = { step: "form", email: "", password: "", fullName: "", busy: false, error: "", info: "", cooldownLeft: 0 };
          _profileDraft = null;
          if (typeof ctx.refreshDashboard === "function") await ctx.refreshDashboard().catch(function () {});
          notifyToast(ctx, res && res.migrated ? "Verified & guest progress merged!" : "Email verified & signed in!", "ok");
          renderProfile(host, ctx);
        } catch (err) {
          _profileOtpState.error = (err && err.message) || "Invalid or expired code.";
          renderProfile(host, ctx);
        }
      };
    }

    var resendOtpBtn = document.getElementById("btnProfResendOtp");
    if (resendOtpBtn) {
      resendOtpBtn.onclick = async function () {
        resendOtpBtn.disabled = true;
        try {
          if (typeof ctx.resendEmailOtp === "function") await ctx.resendEmailOtp(_profileOtpState.email);
          else await callApi(ctx, "/api/v1/auth/resend-otp", { method: "POST", body: { email: _profileOtpState.email } });
          _profileOtpState.info = "Fresh 6-digit code sent to " + _profileOtpState.email + ".";
          _profileOtpState.error = "";
          startProfileOtpCooldown();
          renderProfile(host, ctx);
        } catch (err) {
          _profileOtpState.error = (err && err.message) || "Could not resend code.";
          renderProfile(host, ctx);
        }
      };
    }

    var backOtpBtn = document.getElementById("btnProfBackOtp");
    if (backOtpBtn) {
      backOtpBtn.onclick = function () {
        _profileOtpState.step = "form";
        _profileOtpState.error = "";
        _profileOtpState.info = "";
        renderProfile(host, ctx);
      };
    }

    var signOutBtn = document.getElementById("btnProfSignOut");
    if (signOutBtn) {
      signOutBtn.onclick = async function () {
        signOutBtn.disabled = true;
        try {
          if (typeof ctx.signOut === "function") await ctx.signOut();
          else await callApi(ctx, "/api/v1/auth/logout", { method: "POST", body: {} });
          _profileDraft = null;
          notifyToast(ctx, "Signed out — switched to Guest mode.", "info");
          renderProfile(host, ctx);
        } catch (err) {
          signOutBtn.disabled = false;
          notifyToast(ctx, "Sign out failed: " + ((err && err.message) || "retry"), "err");
        }
      };
    }

    // Form bindings
    var nameInp = document.getElementById("profNameInput");
    if (nameInp) nameInp.oninput = function () { draft.name = nameInp.value; };

    host.querySelectorAll("[data-prof-track]").forEach(function (btn) {
      btn.onclick = function () {
        draft.profession = btn.dataset.profTrack === "medicine" ? "medicine" : "nursing";
        var checkReg = getEffectiveRegulator(ctx, draft.targetRegulator, draft.profession);
        if (!checkReg.professionSupported) {
          draft.targetRegulator = draft.profession === "medicine" ? "uk_gmc" : "au_ahpra";
        }
        renderProfile(host, ctx);
      };
    });

    var regSel = document.getElementById("profRegSelect");
    if (regSel) {
      regSel.onchange = function () {
        draft.targetRegulator = regSel.value;
        var checkReg = getEffectiveRegulator(ctx, draft.targetRegulator, draft.profession);
        if (!checkReg.professionSupported && checkReg.supportedProfessions.length === 1) {
          draft.profession = checkReg.supportedProfessions[0];
        }
        renderProfile(host, ctx);
      };
    }

    var pDate = document.getElementById("profExamDateInput");
    if (pDate) {
      pDate.onchange = function () {
        draft.examDate = pDate.value;
        draft.examDateUnsure = !pDate.value;
        var chk = document.getElementById("profExamUnsureChk");
        if (chk) chk.checked = draft.examDateUnsure;
      };
    }
    var pUnsure = document.getElementById("profExamUnsureChk");
    if (pUnsure) {
      pUnsure.onchange = function () {
        draft.examDateUnsure = Boolean(pUnsure.checked);
        if (draft.examDateUnsure) draft.examDate = "";
        renderProfile(host, ctx);
      };
    }

    var shiftSel = document.getElementById("profShiftSelect");
    if (shiftSel) shiftSel.onchange = function () { draft.shiftPattern = shiftSel.value; };
    var minsSel = document.getElementById("profDailyMins");
    if (minsSel) minsSel.onchange = function () { draft.dailyMinutes = Number(minsSel.value) || 30; };
    var daysSel = document.getElementById("profDaysPerWk");
    if (daysSel) daysSel.onchange = function () { draft.studyDaysPerWeek = Number(daysSel.value) || 5; };
    var mockSel = document.getElementById("profMockGoal");
    if (mockSel) mockSel.onchange = function () { draft.weeklyMockGoal = Number(mockSel.value) || 0; };

    host.querySelectorAll("[data-prof-accent]").forEach(function (btn) {
      btn.onclick = function () {
        draft.preferredAccent = btn.dataset.profAccent;
        renderProfile(host, ctx);
      };
    });

    var playAccBtn = document.getElementById("btnProfPlayAccent");
    if (playAccBtn) {
      playAccBtn.onclick = function () {
        playAccentSample(ctx, draft.preferredAccent, function () { renderProfile(host, ctx); });
      };
    }

    var consChk = document.getElementById("profResearchConsent");
    if (consChk) consChk.onchange = function () { draft.researchConsent = Boolean(consChk.checked); };

    var guideBtn = document.getElementById("btnProfOpenGuide");
    if (guideBtn) guideBtn.onclick = function () { triggerKnowledgeDrawer(ctx, "learned-vs-held"); };

    var rerunBtn = document.getElementById("btnProfRerunOnb");
    if (rerunBtn) {
      rerunBtn.onclick = function () {
        _onboardingDraft = null;
        _onboardingStep = 1;
        navigateTo(ctx, "#/onboarding");
      };
    }

    var saveBtn = document.getElementById("btnProfSave");
    if (saveBtn) {
      saveBtn.onclick = async function () {
        saveBtn.disabled = true;
        saveBtn.textContent = "Saving…";
        try {
          var patchPayload = {
            profession: draft.profession,
            targetRegulator: draft.targetRegulator,
            examDate: draft.examDateUnsure ? null : (draft.examDate || null),
            shiftPattern: draft.shiftPattern,
            dailyMinutes: Number(draft.dailyMinutes),
            studyDaysPerWeek: Number(draft.studyDaysPerWeek),
            weeklyMockGoal: Number(draft.weeklyMockGoal),
            preferredAccent: draft.preferredAccent,
            researchConsent: Boolean(draft.researchConsent)
          };
          if (draft.name.trim().length >= 2) patchPayload.name = draft.name.trim();
          await saveProfilePatch(ctx, patchPayload);
          _profileDraft = null;
          notifyToast(ctx, "Clinical profile & schedule updated!", "ok");
          renderProfile(host, ctx);
        } catch (err) {
          saveBtn.disabled = false;
          saveBtn.textContent = "Save Profile & Schedule";
          notifyToast(ctx, "Could not save profile: " + ((err && err.message) || "retry"), "err");
        }
      };
    }
  }

  // -------------------------------------------------------------------------
  // 4. Held-Out Retention Check Modal (`openHeldOutCheckModal(checkItem, ctx)`)
  // -------------------------------------------------------------------------

  function ensureHeldOutModalDom() {
    if (typeof document === "undefined") return null;
    var modal = document.getElementById("heldOutCheckModal");
    if (!modal) {
      var wrap = document.createElement("div");
      wrap.innerHTML =
        '<div id="heldOutCheckModal" class="modal-backdrop hidden no-print" role="dialog" aria-modal="true" aria-labelledby="heldOutCheckTitle">' +
          '<div class="modal-card" style="max-width:640px;width:calc(100% - 24px);">' +
            '<div class="modal-head">' +
              '<div><span class="chip chip-amber">Held-Out Retention Check</span>' +
              '<h2 class="modal-title" id="heldOutCheckTitle">Clinical Rule Transfer</h2></div>' +
              '<button type="button" class="btn btn-ghost btn-icon" id="btnCloseHeldOutCheck" aria-label="Close check">✕</button>' +
            "</div>" +
            '<div id="heldOutCheckBody"></div>' +
          "</div>" +
        "</div>";
      if (wrap.firstElementChild) document.body.appendChild(wrap.firstElementChild);
      modal = document.getElementById("heldOutCheckModal");
    }
    return modal;
  }

  function closeHeldOutCheckModal() {
    if (typeof document === "undefined") return;
    var modal = document.getElementById("heldOutCheckModal");
    if (!modal || modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    _activeCheckState = null;
    try {
      if (_checkReturnFocus && typeof _checkReturnFocus.focus === "function") _checkReturnFocus.focus();
    } catch (_e) {}
  }

  function renderHeldOutCheckBody() {
    var bodyEl = document.getElementById("heldOutCheckBody");
    var st = _activeCheckState;
    if (!bodyEl || !st) return;

    var ctx = st.ctx;
    var item = st.item;
    var options = Array.isArray(item.options) ? item.options : [];
    var sMeta = SUBTEST_META[item.subtest] || SUBTEST_META.writing;
    var nMeta = NODE_META[item.node] || { title: "Clinical Reasoning" };
    var proofLabel = item.proof === "resist" ? "7-Day Misconception Resistance" : "24h+ Clinical Application";
    var res = st.result;

    var optsHtml = options.map(function (o) {
      var cls = "ohp-check-opt";
      if (res) {
        if (o.key === res.correctKey) cls += " is-right";
        else if (o.key === st.selectedPick && !res.correct) cls += " is-wrong";
      } else if (o.key === st.selectedPick) {
        cls += " selected";
      }
      return (
        '<button type="button" class="' + cls + '" data-check-opt="' + esc(o.key) + '"' + (res || st.submitting ? " disabled" : "") + ">" +
          '<span class="ohp-opt-key">' + esc(o.key) + "</span>" +
          '<span style="flex:1;font-size:14px;line-height:1.45;">' + esc(o.text) + "</span>" +
        "</button>"
      );
    }).join("");

    var certaintySteps = [
      { value: 0.25, label: "Guessing" },
      { value: 0.65, label: "Somewhat sure" },
      { value: 0.95, label: "Pretty sure" }
    ];

    var resultHtml = "";
    if (res) {
      var dashTopics = getDash(ctx).topicStandings || {};
      var standing = res.standing || dashTopics[item.node] || {};
      var standingLabel = standing.learnedStanding === "held" || standing.isHeld
        ? "Held (7d+ Verified ✓)"
        : standing.learnedStanding === "on_track"
          ? "On Track"
          : standing.learnedStanding === "unsteady"
            ? "Unsteady — Needs Review"
            : standing.learnedStanding === "to_check"
              ? "To Check"
              : (standing.status === "learned" ? "Learned" : "In Progress");
      var hp = standing.heldProgress;
      var misText = res.misconceptionDetected ? (MISCONCEPTION_COPY[res.misconceptionDetected] || "Watch for the common clinical trap highlighted below.") : "";
      var nextDue = (getDash(ctx).dueChecks || []).find(function (c) {
        return (c.id || c.itemId) !== (item.id || item.itemId);
      });

      resultHtml =
        '<div class="stack-sm" style="margin-top:12px;">' +
          '<div class="ohp-callout ' + (res.correct ? "ok" : "err") + '">' +
            '<strong>' + (res.correct ? "Clinical Check Passed ✓" : "Trap Triggered — Review Clinical Rule") + "</strong>" +
            '<div style="margin-top:4px;">' + esc(res.explanation) + "</div>" +
          "</div>" +
          (misText
            ? '<div class="ohp-callout warn"><strong>Misconception Caught:</strong> ' + esc(misText) +
              (st.selectedConfidence >= 0.75 ? " Because you felt pretty sure, this item is flagged for hypercorrection review." : "") +
              "</div>"
            : "") +
          '<div class="ohp-callout">' +
            '<div class="row-between" style="flex-wrap:wrap;gap:6px;">' +
              '<strong>Learned → Held Standing: ' + esc(standingLabel) + "</strong>" +
              (hp ? '<span class="chip chip-teal tabular">' + esc(hp.have) + " of " + esc(hp.need) + " delayed checks</span>" : "") +
            "</div>" +
            '<div class="small muted" style="margin-top:4px;">' +
              (Array.isArray(standing.metProofs) && standing.metProofs.length > 0
                ? "Verified proofs: " + esc(standing.metProofs.join(", "))
                : "Complete another delayed check later to lock in Held mastery.") +
            "</div>" +
          "</div>" +
          '<div class="row-between" style="flex-wrap:wrap;gap:8px;margin-top:4px;">' +
            (nextDue ? '<button type="button" class="btn btn-primary" id="btnHeldCheckNext">Next Due Check →</button>' : "<span></span>") +
            '<button type="button" class="btn btn-emerald" id="btnHeldCheckDone">Done</button>' +
          "</div>" +
        "</div>";
    }

    bodyEl.innerHTML =
      '<div class="stack-sm">' +
        '<div class="row" style="flex-wrap:wrap;gap:6px;">' +
          '<span class="chip ' + sMeta.chipCls + '">' + esc(sMeta.label) + "</span>" +
          '<span class="chip chip-amber">' + esc(proofLabel) + "</span>" +
          '<span class="small muted">' + esc(nMeta.title) + "</span>" +
        "</div>" +
        '<h3 style="margin:2px 0 0;font-size:16px;font-weight:800;">' + esc(sanitizeUserText(item.title, "Held-Out Clinical Check")) + "</h3>" +
        '<p style="margin:0;font-size:14.5px;line-height:1.55;color:var(--ink,#0f172a);">' + esc(item.prompt) + "</p>" +
        '<div class="ohp-check-opts">' + optsHtml + "</div>" +
        (!res
          ? '<div>' +
              '<div class="field-label">How sure are you?</div>' +
              '<div class="ohp-certainty-row">' +
                certaintySteps.map(function (cs) {
                  var on = st.selectedConfidence === cs.value;
                  return '<button type="button" class="ohp-certainty-chip ' + (on ? "selected" : "") + '" data-check-conf="' + cs.value + '" aria-pressed="' + on + '">' + esc(cs.label) + "</button>";
                }).join("") +
              "</div>" +
              (st.error ? '<div class="ohp-callout err" style="margin-bottom:8px;">' + esc(st.error) + "</div>" : "") +
              '<button type="button" class="btn btn-primary btn-full" id="btnHeldCheckSubmit"' + (st.submitting ? " disabled" : "") + ">" +
                (st.submitting ? "Checking answer…" : "Submit Held-Out Check") +
              "</button>" +
            "</div>"
          : resultHtml) +
      "</div>";

    bodyEl.querySelectorAll("[data-check-opt]").forEach(function (btn) {
      btn.onclick = function () {
        if (st.result || st.submitting) return;
        st.selectedPick = btn.dataset.checkOpt;
        st.error = "";
        renderHeldOutCheckBody();
      };
    });
    bodyEl.querySelectorAll("[data-check-conf]").forEach(function (btn) {
      btn.onclick = function () {
        if (st.result || st.submitting) return;
        st.selectedConfidence = Number(btn.dataset.checkConf);
        st.error = "";
        renderHeldOutCheckBody();
      };
    });

    var subBtn = document.getElementById("btnHeldCheckSubmit");
    if (subBtn) {
      subBtn.onclick = async function () {
        if (!st.selectedPick) {
          st.error = "Choose an answer option (A–D) first.";
          renderHeldOutCheckBody();
          return;
        }
        if (st.selectedConfidence === null) {
          st.error = "Tap how sure you feel (Guessing, Somewhat sure, or Pretty sure).";
          renderHeldOutCheckBody();
          return;
        }
        st.submitting = true;
        st.error = "";
        renderHeldOutCheckBody();
        var latencyMs = Math.max(0, Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - st.renderedAt));
        var guessing = Number((1 / Math.max(2, options.length || 4)).toFixed(2)) + CHECK_STABILITY_EPS;
        var itemId = item.id || item.itemId || item.checkId;
        try {
          var resPayload = await callApi(ctx, "/api/v1/learn/checks/submit", {
            method: "POST",
            body: {
              itemId: itemId,
              pick: st.selectedPick,
              confidence: st.selectedConfidence,
              guessing: guessing,
              latencyMs: latencyMs,
              hints: 0,
              evidenceId: makeEvId(ctx, "held_out"),
              occasion: "held_out_" + (item.node || "check")
            }
          });
          st.submitting = false;
          st.result = resPayload;
          if (typeof ctx.awardXp === "function") {
            ctx.awardXp(resPayload.correct ? 25 : 10, "Held-Out Verification");
          }
          if (typeof ctx.refreshDashboard === "function") {
            await ctx.refreshDashboard().catch(function () {});
          }
          renderHeldOutCheckBody();
        } catch (err) {
          st.submitting = false;
          st.error = (err && err.message) || "Could not submit check right now.";
          renderHeldOutCheckBody();
        }
      };
    }

    var doneBtn = document.getElementById("btnHeldCheckDone");
    if (doneBtn) doneBtn.onclick = closeHeldOutCheckModal;
    var nextBtn = document.getElementById("btnHeldCheckNext");
    if (nextBtn) {
      nextBtn.onclick = function () {
        var nextDue = (getDash(ctx).dueChecks || []).find(function (c) {
          return (c.id || c.itemId) !== (item.id || item.itemId);
        });
        if (nextDue) openHeldOutCheckModal(nextDue, ctx);
        else closeHeldOutCheckModal();
      };
    }
  }

  function openHeldOutCheckModal(checkItem, ctx) {
    injectScopedStyles();
    bindGlobalEscOnce();
    var c = rememberCtx(ctx);
    var item = typeof checkItem === "string"
      ? (getDash(c).dueChecks || []).find(function (d) { return (d.id || d.itemId) === checkItem; })
      : checkItem;
    if (!item) {
      notifyToast(c, "No held-out verification check is currently due.", "info");
      return;
    }

    var modal = ensureHeldOutModalDom();
    if (!modal) return;
    if (!modal.dataset.ohpBound) {
      modal.dataset.ohpBound = "1";
      var closeBtn = document.getElementById("btnCloseHeldOutCheck");
      if (closeBtn) closeBtn.onclick = closeHeldOutCheckModal;
      modal.addEventListener("click", function (ev) {
        if (ev.target === modal) closeHeldOutCheckModal();
      });
    }

    _checkReturnFocus = typeof document !== "undefined" ? document.activeElement : null;
    _activeCheckState = {
      ctx: c,
      item: item,
      selectedPick: null,
      selectedConfidence: null,
      renderedAt: typeof performance !== "undefined" ? performance.now() : Date.now(),
      submitting: false,
      error: "",
      result: null
    };

    renderHeldOutCheckBody();
    modal.classList.remove("hidden");
  }

  // -------------------------------------------------------------------------
  // 5. Clinical Knowledge Guide Drawer (`openKnowledgeDrawer(topicId, ctx)`)
  // -------------------------------------------------------------------------

  var GUIDE_TOPICS = {
    "learned-vs-held": {
      tabLabel: "Learned vs. Held",
      kicker: "Mastery Science",
      title: "How 'Learned' vs 'Held' (7-Day) Mastery Works",
      render: function () {
        return (
          '<p style="margin:0 0 10px;">Getting an answer right once inside a lesson means a concept is <strong>Learned for today</strong> — not yet proven under real exam pressure.</p>' +
          '<div class="stack-sm">' +
            '<div class="ohp-callout"><strong>1. Clinical Cycle (Today):</strong> Diagnose misconceptions → compare before/after examples → practice with fading scaffolding → summarize the rule in your own words.</div>' +
            '<div class="ohp-callout warn"><strong>2. 24h+ Transfer Check:</strong> At least 24 hours later, an unseen clinical vignette tests whether you can <em>apply</em> the rule and <em>resist</em> the old trap without hints.</div>' +
            '<div class="ohp-callout ok"><strong>3. Held Mastery (7 Days+):</strong> Passing delayed checks across ≥ 7 days upgrades the skill to <strong>Held</strong> — durable enough for a stressful exam day or night shift.</div>' +
            '<div class="ohp-callout"><strong>4-Box Mistake Clinic:</strong> Slipped items enter Box 1 (1d) and graduate through Box 2 (3d) → Box 3 (7d) → Box 4 (21d) → Mastered.</div>' +
          "</div>"
        );
      }
    },
    regulators: {
      tabLabel: "Regulator Rules",
      kicker: "2026 Pathway Floors",
      title: "Regulator Sitting Rules & 0–500 Sub-Test Floors",
      render: function (ctx) {
        var rows = [
          { id: "au_ahpra", prof: "nursing" },
          { id: "uk_nmc", prof: "nursing" },
          { id: "nz", prof: "nursing" },
          { id: "nz", prof: "medicine" },
          { id: "uk_gmc", prof: "medicine" },
          { id: "us_nclex", prof: "nursing" },
          { id: "us_nclex", prof: "medicine" }
        ].map(function (entry) {
          var r = getEffectiveRegulator(ctx, entry.id, entry.prof);
          return (
            "<tr>" +
              "<td><strong>" + esc(r.pathwayName) + "</strong></td>" +
              "<td class='tabular'>" + r.minScores.listening + "/" + r.minScores.reading + "/" + r.minScores.writing + "/" + r.minScores.speaking + "</td>" +
              "<td>" + (r.sittingMode === "single_sitting" ? "Single sitting" : "2 sittings / 12m") + "</td>" +
              "<td>" + (r.acceptsOetAtHome ? "Accepted" : "Test centre only") + "</td>" +
            "</tr>"
          );
        }).join("");
        return (
          '<p style="margin:0 0 8px;">Healthcare regulators verify each sub-test independently (Listening / Reading / Writing / Speaking). High Reading never offsets low Writing.</p>' +
          '<div class="ohp-guide-table-wrap"><table class="ohp-guide-table">' +
            "<thead><tr><th>Pathway</th><th>L/R/W/S</th><th>Sittings</th><th>OET@Home</th></tr></thead>" +
            "<tbody>" + rows + "</tbody>" +
          "</table></div>" +
          '<div class="ohp-callout warn"><strong>Clubbing Note:</strong> Australia AHPRA requires at least 320 L / 340 R / 350 W / 350 S in each combined test-centre sitting.</div>'
        );
      }
    },
    scoring: {
      tabLabel: "0–500 Scoring",
      kicker: "Sub-Test Bands",
      title: "OET 0–500 Scoring & Grade Bands",
      render: function () {
        return (
          '<div class="ohp-guide-table-wrap"><table class="ohp-guide-table">' +
            "<thead><tr><th>Grade</th><th>0–500 Range</th><th>Meaning</th></tr></thead>" +
            "<tbody>" +
              "<tr><td><strong>A</strong></td><td class='tabular'>450 – 500</td><td>Distinction clinical communication</td></tr>" +
              "<tr><td><strong>B</strong></td><td class='tabular'>350 – 440</td><td>Standard registration target (30+/42 objective)</td></tr>" +
              "<tr><td><strong>C+</strong></td><td class='tabular'>300 – 340</td><td>Meets UK NMC &amp; NZ Nursing Writing (300), short of 350</td></tr>" +
              "<tr><td><strong>C</strong></td><td class='tabular'>200 – 290</td><td>Approaching C+ — fix caps or scanning bottlenecks</td></tr>" +
            "</tbody>" +
          "</table></div>" +
          '<div class="ohp-callout ok"><strong>Speaking 50/50 Calibration:</strong> Half Linguistic clarity (accent-tolerant for Nepali &amp; South Asian clinicians) and half Clinical Communication (empathy, perspective, structure).</div>'
        );
      }
    },
    "safety-caps": {
      tabLabel: "Safety Caps",
      kicker: "Clinical Writing & Speaking",
      title: "Clinical Case-Note Selection & Safety Caps",
      render: function () {
        return (
          '<div class="stack-sm">' +
            '<div class="ohp-callout err"><strong>Critical Safety Cap (≤ 330 C+):</strong> Omitting drug allergies, exact medication doses, or urgent follow-up dates caps Writing Content below Grade B regardless of fluent grammar.</div>' +
            '<div class="ohp-callout warn"><strong>Body Word Budget (180–200 words):</strong> Dates, addresses, <code>Re:</code>, salutation, and sign-off are excluded from official body counts. Letters under 120 body words or copied verbatim from notes cap at ≤ 220–260.</div>' +
            '<div class="ohp-callout"><strong>Speaking Empathy Floor:</strong> Jumping straight to clinical facts or Saying "Don\'t worry" before acknowledging the patient\'s specific fear caps Clinical Communication.</div>' +
          "</div>"
        );
      }
    },
    legal: {
      tabLabel: "Disclaimer",
      kicker: "Study Notice & Privacy",
      title: "Independent Study Notice & Privacy",
      render: function (ctx) {
        return (
          '<div class="stack-sm">' +
            '<div class="ohp-disclaimer-box"><strong>Official Disclaimer:</strong><br>' + esc(getLegalDisclaimer(ctx)) + "</div>" +
            '<div class="ohp-callout"><strong>Private Voice Recordings:</strong> Spoken turns are stored privately for your own playback review and never shared publicly. You can export or sign out anytime in Profile.</div>' +
            '<div class="ohp-callout"><strong>Optional Learning-Science Consent:</strong> Only enabled if you opt in inside Onboarding or Profile; uses pseudonymized timing rows with zero personal identifiers.</div>' +
          "</div>"
        );
      }
    }
  };

  var GUIDE_ALIASES = {
    "learned-vs-held": "learned-vs-held",
    "smart-review": "learned-vs-held",
    "held-out": "learned-vs-held",
    mastery: "learned-vs-held",
    regulators: "regulators",
    "regulator-rules": "regulators",
    "visa-tiers": "regulators",
    scoring: "scoring",
    "safety-caps": "safety-caps",
    "writing-caps": "safety-caps",
    "case-notes": "safety-caps",
    legal: "legal",
    disclaimer: "legal",
    privacy: "legal"
  };

  function ensureGuideDrawerDom() {
    if (typeof document === "undefined") return null;
    var drawer = document.getElementById("guideDrawer");
    if (!drawer) {
      var wrap = document.createElement("div");
      wrap.innerHTML =
        '<div id="guideDrawer" class="guide-drawer-backdrop hidden no-print" role="dialog" aria-modal="true" aria-labelledby="guideDrawerTitle">' +
          '<aside class="guide-drawer" tabindex="-1">' +
            '<div class="guide-drawer-head">' +
              '<div><span class="chip chip-blue" id="guideDrawerKicker">Clinical Guide</span>' +
              '<h2 class="guide-drawer-title" id="guideDrawerTitle">OET Clinical Guide</h2></div>' +
              '<button type="button" class="btn btn-ghost btn-icon" id="btnCloseGuideDrawer" aria-label="Close guide">✕</button>' +
            "</div>" +
            '<div class="guide-drawer-tabs" id="guideDrawerTabs" role="tablist"></div>' +
            '<div class="guide-drawer-body" id="guideDrawerBody"></div>' +
            '<div class="guide-drawer-foot"><button type="button" class="btn btn-primary btn-full" id="btnGuideDrawerDone">Got it</button></div>' +
          "</aside>" +
        "</div>";
      if (wrap.firstElementChild) document.body.appendChild(wrap.firstElementChild);
      drawer = document.getElementById("guideDrawer");
    }
    return drawer;
  }

  function closeKnowledgeDrawer() {
    if (typeof document === "undefined") return;
    var wrap = document.getElementById("guideDrawer");
    if (!wrap || wrap.classList.contains("hidden")) return;
    wrap.classList.add("hidden");
    try {
      if (_guideReturnFocus && typeof _guideReturnFocus.focus === "function") _guideReturnFocus.focus();
    } catch (_e) {}
  }

  function renderGuideTab(topicId, ctx) {
    var key = GUIDE_ALIASES[String(topicId || "").toLowerCase()] || "learned-vs-held";
    var def = GUIDE_TOPICS[key] || GUIDE_TOPICS["learned-vs-held"];
    var kickerEl = document.getElementById("guideDrawerKicker");
    var titleEl = document.getElementById("guideDrawerTitle");
    var tabsEl = document.getElementById("guideDrawerTabs");
    var bodyEl = document.getElementById("guideDrawerBody");

    if (kickerEl) kickerEl.textContent = def.kicker;
    if (titleEl) titleEl.textContent = def.title;
    if (tabsEl) {
      var order = ["learned-vs-held", "regulators", "scoring", "safety-caps", "legal"];
      tabsEl.innerHTML = order.map(function (tKey) {
        var tDef = GUIDE_TOPICS[tKey];
        var active = tKey === key;
        return (
          '<button type="button" class="guide-tab-pill ' + (active ? "active" : "") + '" role="tab" aria-selected="' + active + '" data-oet-guide-tab="' + tKey + '">' +
            esc(tDef.tabLabel) +
          "</button>"
        );
      }).join("");
      tabsEl.querySelectorAll("[data-oet-guide-tab]").forEach(function (btn) {
        btn.onclick = function () { renderGuideTab(btn.dataset.oetGuideTab, ctx); };
      });
    }
    if (bodyEl) {
      bodyEl.innerHTML = def.render(ctx);
    }
  }

  function openKnowledgeDrawer(topicId, ctx) {
    injectScopedStyles();
    bindGlobalEscOnce();
    var c = rememberCtx(ctx);
    var wrap = ensureGuideDrawerDom();
    if (!wrap) return;
    if (!wrap.dataset.ohpBound) {
      wrap.dataset.ohpBound = "1";
      var closeBtn = document.getElementById("btnCloseGuideDrawer");
      var doneBtn = document.getElementById("btnGuideDrawerDone");
      if (closeBtn) closeBtn.onclick = closeKnowledgeDrawer;
      if (doneBtn) doneBtn.onclick = closeKnowledgeDrawer;
      wrap.addEventListener("click", function (ev) {
        if (ev.target === wrap) closeKnowledgeDrawer();
      });
    }
    _guideReturnFocus = typeof document !== "undefined" ? document.activeElement : null;
    renderGuideTab(topicId, c);
    wrap.classList.remove("hidden");
  }

  // -------------------------------------------------------------------------
  // Public Global Export
  // -------------------------------------------------------------------------

  var apiExport = {
    renderHome: renderHome,
    renderOnboarding: renderOnboarding,
    renderProfile: renderProfile,
    openKnowledgeDrawer: openKnowledgeDrawer,
    openHeldOutCheckModal: openHeldOutCheckModal
  };

  if (global) {
    global.OetHomeProfileUI = apiExport;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = apiExport;
  }
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : this);
