/* ============================================================================
 * Syfour Prep — OET AI (v2): Classic Shell Coordinator, Router, Auth,
 * Confirmation / Guide / Held-Out Modals, Audio Config & dom_svg Bug Snipper.
 *
 * Exposes classic global `window.OetApp` (zero bundler, zero ES module imports).
 * ============================================================================ */
(function (global) {
  "use strict";

  var APP_VERSION = "v2";
  var DEVICE_ID_KEY = "oet_device_id";
  var AFFILIATE_REF_KEY = "oet_affiliate_ref";
  var WHATSAPP_CONCIERGE_NUMBER = "9779701338341";
  var AUTH_STORAGE_KEY = "syfour_oet_auth_session";
  var TOKEN_KEY = "syfour_oet_session_token";
  var LEARNER_STORAGE_KEY = "syfour_oet_learner_id";
  var GUEST_KEY = "syfour_oet_guest_id";
  var PKCE_STORAGE_KEY = "syfour_oet_pkce_state";
  var ENTRY_META_STORAGE_KEY = "syfour_oet_entry_flow_meta";
  var REG_KEY = "syfour_oet_regulator";
  var PROF_KEY = "syfour_oet_profession";
  var ACCENT_KEY = "syfour_oet_preferred_accent";
  var ONBOARDING_PROMPT_KEY = "syfour_oet_onboarding_prompted";
  var SOFT_SIGNUP_SESSION_KEY = "syfour_oet_soft_signup_shown";
  var SOFT_SIGNUP_DISMISS_KEY = "syfour_oet_soft_signup_dismissed_at";
  var SOFT_SIGNUP_COOLDOWN_MS = 24 * 60 * 60 * 1000;

  var OET_LEGAL_DISCLAIMER =
    "Syfour Prep is an independent English communication study tool for OET™ preparation. " +
    "Not medical advice or clinical decision support. Not affiliated with Cambridge Boxhill Language Assessment (OET).";

  var VALID_VIEWS = ["home", "learn", "exams", "progress", "profile", "onboarding"];
  var VALID_ACCENTS = ["en-AU", "en-GB", "en-US"];
  var VALID_PROGRESS_TABS = ["overview", "retention", "standings", "mistakes", "history"];

  var STUDIO_ALIASES = {
    "pronunciation": "pronunciation",
    "pron": "pronunciation",
    "empathy": "pronunciation",
    "speaking-stress": "pronunciation",
    "dictation": "dictation",
    "dict": "dictation",
    "listening-part-a": "dictation",
    "listening-dictation": "dictation",
    "writing-craft": "writing-craft",
    "triage": "writing-craft",
    "purpose": "writing-craft",
    "register": "writing-craft",
    "writing-triage": "writing-craft",
    "jargon": "jargon",
    "translation": "jargon",
    "lay-language": "jargon",
    "reading-traps": "reading-traps",
    "reading-trap": "reading-traps",
    "traps": "reading-traps",
    "clinical-cycles": "clinical-cycles",
    "cycles": "clinical-cycles",
    "cycle": "clinical-cycles",
    "playbooks": "clinical-cycles",
    "lessons": "clinical-cycles",
    "rules": "clinical-cycles"
  };

  var FLOW_PRESETS = {
    "bundle": { track: "bundle" },
    "full": { track: "bundle" },
    "explore": { track: "bundle" },
    "ahpra-nurse": { track: "bundle", profession: "nursing", targetRegulator: "au_ahpra", preferredAccent: "en-AU" },
    "nursing-ahpra": { track: "bundle", profession: "nursing", targetRegulator: "au_ahpra", preferredAccent: "en-AU" },
    "ahpra": { track: "bundle", profession: "nursing", targetRegulator: "au_ahpra", preferredAccent: "en-AU" },
    "uk-nmc": { track: "bundle", profession: "nursing", targetRegulator: "uk_nmc", preferredAccent: "en-GB" },
    "nmc": { track: "bundle", profession: "nursing", targetRegulator: "uk_nmc", preferredAccent: "en-GB" },
    "ie-nmbi": { track: "bundle", profession: "nursing", targetRegulator: "ie_nmbi", preferredAccent: "en-GB" },
    "ireland": { track: "bundle", profession: "nursing", targetRegulator: "ie_nmbi", preferredAccent: "en-GB" },
    "doctors-gmc": { track: "bundle", profession: "medicine", targetRegulator: "uk_gmc", preferredAccent: "en-GB" },
    "medicine-gmc": { track: "bundle", profession: "medicine", targetRegulator: "uk_gmc", preferredAccent: "en-GB" },
    "uk-gmc": { track: "bundle", profession: "medicine", targetRegulator: "uk_gmc", preferredAccent: "en-GB" },
    "gmc": { track: "bundle", profession: "medicine", targetRegulator: "uk_gmc", preferredAccent: "en-GB" },
    "nz-nurse": { track: "bundle", profession: "nursing", targetRegulator: "nz", preferredAccent: "en-AU" },
    "nz": { track: "bundle", profession: "nursing", targetRegulator: "nz", preferredAccent: "en-AU" },
    "us-visascreen": { track: "bundle", profession: "nursing", targetRegulator: "us_nclex", preferredAccent: "en-US" },
    "us-ecfmg": { track: "bundle", profession: "medicine", targetRegulator: "us_nclex", preferredAccent: "en-US" },
    "pronunciation": { track: "feature", studio: "pronunciation" },
    "dictation": { track: "feature", studio: "dictation" },
    "listening-part-a": { track: "feature", studio: "dictation" },
    "writing-craft": { track: "feature", studio: "writing-craft" },
    "writing-triage": { track: "feature", studio: "writing-craft" },
    "jargon": { track: "feature", studio: "jargon" },
    "reading-traps": { track: "feature", studio: "reading-traps" },
    "clinical-cycles": { track: "feature", studio: "clinical-cycles" },
    "speaking-roleplay": { track: "feature", quickExam: "speaking" },
    "writing-letter": { track: "feature", quickExam: "writing" },
    "listening-mock": { track: "feature", quickExam: "listening" },
    "reading-mock": { track: "feature", quickExam: "reading" }
  };

  var AUTH_REASON_COPY = {
    recordings: {
      kicker: "Save Voice Roleplays",
      title: "Keep your consultation recordings",
      sub: "Sign in to save your spoken roleplay turns, pronunciation progress, and 0–500 scorecard history across devices."
    },
    exam_date: {
      kicker: "Save Study Schedule",
      title: "Keep your exam date & shift plan",
      sub: "Sign in so your regulator target, shift pattern, and daily clinical study plan stay synced."
    },
    targets: {
      kicker: "Personalize & Save",
      title: "Save your regulator pathway",
      sub: "Create a free account in seconds so your target regulator floors and readiness forecast aren't lost."
    },
    practice_win: {
      kicker: "Strong Clinical Progress",
      title: "Save your OET study streak",
      sub: "You're building clinical mastery — sign in so your XP, Leitner reviews, and 7-day retention checks stay backed up."
    },
    mock_report: {
      kicker: "Scorecard Ready",
      title: "Save your 0–500 exam report",
      sub: "Keep your mock transcripts, Grade B rewrite diffs, and Mistake Clinic queue across every device."
    },
    link_google: {
      kicker: "Account Sync",
      title: "Sign in to connect Google",
      sub: "Sign in or verify your email first, then connect Google from Profile & Settings."
    },
    guest_ip_cap: {
      kicker: "Free Trial Security Check",
      title: "Sign in to continue your free OET practice",
      sub: "This network reached the guest preview limit. Sign in free with Google or Email in 10 seconds to save your work and unlock full access."
    },
    tutor_audit: {
      kicker: "Human Tutor Letter Audit",
      title: "Sign in to request a Human Tutor Audit",
      sub: "Sign in so we can attach this graded referral letter to your 90-Day Nursing Pass and deliver your examiner review."
    }
  };

  var AUTH_REASON_COPY_PHASE1 = {
    recordings: {
      kicker: "Save Voice Roleplays",
      title: "Keep your consultation recordings",
      sub: "Sign in to keep your graded referral letters, patient voice roleplay recordings, and 0–500 scorecard across devices."
    },
    exam_date: {
      kicker: "Save Study Schedule",
      title: "Keep your exam date & regulator target",
      sub: "Sign in so your destination Nursing regulator floors and exam date stay synced across devices."
    },
    targets: {
      kicker: "Personalize & Save",
      title: "Save your Nursing regulator pathway",
      sub: "Create a free account in seconds so your target Nursing regulator floors and graded letters stay backed up."
    },
    practice_win: {
      kicker: "Save Your Nursing Prep",
      title: "Keep your graded letters & voice roleplays",
      sub: "Sign in with Google or Email to back up your 0–500 Nursing Writing and Speaking reports across shifts and devices."
    },
    mock_report: {
      kicker: "Scorecard Ready",
      title: "Save your 0–500 OET report",
      sub: "Keep your graded referral letters, Grade B rewrite diffs, and voice roleplay recordings across every device."
    },
    link_google: {
      kicker: "Account Sync",
      title: "Sign in to connect Google",
      sub: "Sign in or verify your email first, then connect Google from Profile & Settings."
    },
    guest_ip_cap: {
      kicker: "Free Trial Security Check",
      title: "Sign in to continue your OET Nursing prep",
      sub: "This shared network reached the guest preview limit. Sign in free with Google or Email in 10 seconds to keep your letters and continue."
    },
    tutor_audit: {
      kicker: "Human Tutor Letter Audit",
      title: "Sign in to request your Human Tutor Audit",
      sub: "Sign in so our OET Nursing examiner can review this exact letter and deliver your line-by-line feedback."
    }
  };

  // ---------- Storage & Cryptographic Guest / Evidence ID Helpers ----------
  function readStorage(key, fallback) {
    try {
      var v = global.localStorage.getItem(key);
      return v == null ? fallback : v;
    } catch (_e) {
      return fallback;
    }
  }

  function writeStorage(key, val) {
    try {
      if (val == null || val === "") global.localStorage.removeItem(key);
      else global.localStorage.setItem(key, String(val));
    } catch (_e) {}
  }

  function mintGuestId() {
    try {
      if (global.crypto && typeof global.crypto.getRandomValues === "function") {
        var bytes = new Uint8Array(6);
        global.crypto.getRandomValues(bytes);
        var hex = "";
        for (var i = 0; i < bytes.length; i += 1) {
          hex += ("0" + bytes[i].toString(16)).slice(-2);
        }
        return "gst_" + hex;
      }
    } catch (_e) {}
    return "gst_" + (Math.random().toString(36).slice(2) + "0000000000").slice(0, 10);
  }

  function getOrMintDeviceId() {
    var existing = readStorage(DEVICE_ID_KEY, "");
    if (existing && /^[a-z0-9_-]{8,80}$/i.test(existing)) return existing;
    var fresh = "";
    try {
      if (global.crypto && typeof global.crypto.randomUUID === "function") {
        fresh = global.crypto.randomUUID();
      }
    } catch (_e) {}
    if (!fresh) {
      fresh = "dev_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 12);
    }
    writeStorage(DEVICE_ID_KEY, fresh);
    return fresh;
  }

  function normalizeAffiliateCode(raw) {
    if (raw == null) return null;
    var up = String(raw).trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,32}$/.test(up)) return null;
    if (up.indexOf("SYF-") === 0) return null;
    return up;
  }

  function getStoredAffiliateCode() {
    return normalizeAffiliateCode(readStorage(AFFILIATE_REF_KEY, ""));
  }

  function stripStripeCheckoutParams() {
    try {
      if (!global.location || !global.history || !global.history.replaceState) return;
      var url = new URL(global.location.href);
      var changed = false;
      if (url.searchParams.has("stripe_checkout")) {
        url.searchParams.delete("stripe_checkout");
        changed = true;
      }
      if (url.searchParams.has("stripe_ref")) {
        url.searchParams.delete("stripe_ref");
        changed = true;
      }
      var hash = url.hash || "";
      var qIdx = hash.indexOf("?");
      if (qIdx >= 0) {
        var hashPath = hash.slice(0, qIdx);
        var hp = new URLSearchParams(hash.slice(qIdx + 1));
        var hashChanged = false;
        if (hp.has("stripe_checkout")) {
          hp.delete("stripe_checkout");
          hashChanged = true;
        }
        if (hp.has("stripe_ref")) {
          hp.delete("stripe_ref");
          hashChanged = true;
        }
        if (hashChanged) {
          var nextHq = hp.toString();
          url.hash = nextHq ? hashPath + "?" + nextHq : hashPath;
          changed = true;
        }
      }
      if (changed) {
        var nextQs = url.searchParams.toString();
        var nextRel = url.pathname + (nextQs ? "?" + nextQs : "") + (url.hash || "");
        global.history.replaceState(null, "", nextRel);
      }
    } catch (_e) {}
  }

  function hasV2ModeQueryParam() {
    try {
      var search = (global.location && global.location.search) || "";
      if (search) {
        var sp = new URLSearchParams(search.replace(/^\?/, ""));
        var sm = String(sp.get("mode") || "").trim().toLowerCase();
        if (sm === "v2" || sm === "v2_full") return true;
      }
      var hash = (global.location && global.location.hash) || "";
      var qIdx = hash.indexOf("?");
      if (qIdx >= 0) {
        var hp = new URLSearchParams(hash.slice(qIdx + 1));
        var hm = String(hp.get("mode") || "").trim().toLowerCase();
        if (hm === "v2" || hm === "v2_full") return true;
      }
    } catch (_e) {}
    return false;
  }

  function isPhase1Nursing() {
    if (hasV2ModeQueryParam()) return false;
    var uiMode = state && state.config && state.config.uiMode;
    if (uiMode === "v2_full") return false;
    return true;
  }

  function syncUiModeClass() {
    if (typeof document === "undefined" || !document.body) return;
    document.body.classList.toggle("ui-phase1-nursing", isPhase1Nursing());
  }

  function makeEvidenceId(prefix) {
    var p = String(prefix || "ev").replace(/[^a-z0-9_-]/gi, "").slice(0, 16) || "ev";
    var uuid = "";
    try {
      if (global.crypto && typeof global.crypto.randomUUID === "function") {
        uuid = global.crypto.randomUUID();
      }
    } catch (_e) {}
    if (!uuid) {
      var bytes = new Uint8Array(16);
      try {
        global.crypto.getRandomValues(bytes);
      } catch (_e2) {
        for (var i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
      }
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      var hex = "";
      for (var j = 0; j < bytes.length; j += 1) {
        hex += ("0" + bytes[j].toString(16)).slice(-2);
      }
      uuid =
        hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
    }
    return p + "_" + uuid;
  }

  function loadSavedAuth() {
    try {
      var raw = global.localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed.accessToken === "string" && parsed.accessToken.length > 6) {
          return parsed;
        }
      }
      var legacyTok = global.localStorage.getItem(TOKEN_KEY);
      if (legacyTok && legacyTok.length > 10) {
        return { accessToken: legacyTok, refreshToken: null, expiresAt: 0, email: "", providers: [] };
      }
    } catch (_e) {}
    return null;
  }

  function saveAuthSession(sess) {
    state.auth = sess || null;
    if (sess && sess.accessToken) {
      writeStorage(AUTH_STORAGE_KEY, JSON.stringify(sess));
      writeStorage(TOKEN_KEY, sess.accessToken);
    } else {
      writeStorage(AUTH_STORAGE_KEY, null);
      writeStorage(TOKEN_KEY, null);
    }
    state.isGuest = isGuestUser();
  }

  function loadOrMintLearnerId(hasAuth) {
    var saved = readStorage(LEARNER_STORAGE_KEY, "") || readStorage(GUEST_KEY, "");
    var valid = Boolean(saved && /^(?:gst|stu)_[a-z0-9_-]{4,44}$/i.test(saved));
    if (valid && (hasAuth || /^gst_/i.test(saved))) {
      writeStorage(LEARNER_STORAGE_KEY, saved);
      if (/^gst_/i.test(saved)) writeStorage(GUEST_KEY, saved);
      return saved;
    }
    var fresh = mintGuestId();
    writeStorage(LEARNER_STORAGE_KEY, fresh);
    writeStorage(GUEST_KEY, fresh);
    return fresh;
  }

  var initialAuth = loadSavedAuth();
  var LEARNER_ID = loadOrMintLearnerId(Boolean(initialAuth && initialAuth.accessToken));

  var cfgFromWindow = global.SYFOUR_OET_CONFIG || {};
  var API_BASE = String(cfgFromWindow.apiBase || "").replace(/\/+$/, "");
  var AUDIO_CDN_BASE = String(cfgFromWindow.audioCdnBase || cfgFromWindow.audioBase || "/assets/audio").replace(/\/+$/, "");

  var savedReg = readStorage(REG_KEY, "au_ahpra");
  var savedProf = readStorage(PROF_KEY, savedReg === "uk_gmc" ? "medicine" : "nursing");
  if (savedProf !== "nursing" && savedProf !== "medicine") savedProf = "nursing";
  var savedAcc = readStorage(ACCENT_KEY, "");
  if (VALID_ACCENTS.indexOf(savedAcc) < 0) {
    savedAcc = savedReg === "uk_nmc" || savedReg === "uk_gmc" || savedReg === "ie_nmbi" ? "en-GB" : savedReg === "us_nclex" ? "en-US" : "en-AU";
  }

  var state = {
    view: "home",
    studio: null,
    studioQuery: null,
    routeQuery: {},
    activeLearnSession: null,
    examId: null,
    progressTab: "overview",
    learnerId: LEARNER_ID,
    isGuest: !(initialAuth && initialAuth.accessToken),
    auth: initialAuth,
    authTab: "signin",
    config: {
      apiBase: API_BASE,
      audioCdnBase: AUDIO_CDN_BASE,
      legalDisclaimer: OET_LEGAL_DISCLAIMER,
      googleAuthEnabled: true,
      emailOtpEnabled: true,
      uiMode: hasV2ModeQueryParam() ? "v2_full" : "phase1_nursing",
      launchBetaActive: true,
      activePassPriceNpr: 3999,
      stripeEnabled: false,
      stripePriceUsd: 49,
      stripeTopupPriceUsd: 9
    },
    dashboard: null,
    learnCatalog: null,
    examCatalog: null,
    profession: savedProf,
    targetRegulator: savedReg,
    accent: savedAcc,
    preferredAccent: savedAcc,
    entryFlow: null,
    entryMode: null,
    guestExploreOrigin: null,
    lastExamReport: null,
    mistakeDrill: null,
    coachExplanations: {}
  };

  function setLearnerId(nextId) {
    if (!nextId || typeof nextId !== "string") return;
    LEARNER_ID = nextId;
    state.learnerId = nextId;
    writeStorage(LEARNER_STORAGE_KEY, nextId);
    if (/^gst_/i.test(nextId)) writeStorage(GUEST_KEY, nextId);
    try {
      if (global.OetAudioEngine && typeof global.OetAudioEngine.configure === "function") {
        global.OetAudioEngine.configure({ learnerId: nextId });
      }
    } catch (_e) {}
  }

  function isGuestUser() {
    if (state.auth && state.auth.accessToken) return false;
    if (state.dashboard && state.dashboard.authenticated) return false;
    return true;
  }

  function getDefaultAccent() {
    var d = state.dashboard || {};
    var stu = d.student || d.profile || null;
    var explicit = stu && stu.preferredAccent;
    if (VALID_ACCENTS.indexOf(explicit) >= 0) return explicit;
    if (VALID_ACCENTS.indexOf(state.accent) >= 0) return state.accent;
    var regAcc = d.regulatorRule && d.regulatorRule.defaultAccent;
    if (VALID_ACCENTS.indexOf(regAcc) >= 0) return regAcc;
    var reg = (stu && stu.targetRegulator) || state.targetRegulator || "au_ahpra";
    if (reg === "uk_nmc" || reg === "uk_gmc" || reg === "ie_nmbi") return "en-GB";
    if (reg === "us_nclex") return "en-US";
    return "en-AU";
  }

  // ---------- Escaping, Icons, Announcements, Toast & Confirm ----------
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  var ICONS = {
    mic: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z"/><path d="M19 11a7 7 0 0 1-14 0"/><path d="M12 18v3"/>',
    micOff: '<path d="M3 3l18 18"/><path d="M9 9v3a3 3 0 0 0 5.1 2.1"/><path d="M15 9.3V6a3 3 0 0 0-5.7-1.3"/><path d="M19 11a7 7 0 0 1-1.2 3.9M5 11a7 7 0 0 0 10.4 6.1"/><path d="M12 18v3"/>',
    stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    play: '<path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    redo: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    refresh: '<path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
    left: '<path d="M15 18l-6-6 6-6"/>',
    right: '<path d="M9 18l6-6-6-6"/>',
    up: '<path d="M18 15l-6-6-6 6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    arrowLeft: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    alert: '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17h.01"/>',
    headphones: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z"/><path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3Z"/>',
    volume: '<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
    sparkle: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>'
  };
  ICONS.chevLeft = ICONS.chevronLeft = ICONS.left;
  ICONS.chevRight = ICONS.chevronRight = ICONS.right;
  ICONS.close = ICONS.x;
  ICONS.volume2 = ICONS.volume;
  ICONS.sparkles = ICONS.sparkle;

  function icon(name, cls) {
    return (
      '<svg class="' +
      (cls ? "ico " + esc(cls) : "ico") +
      '" viewBox="0 0 24 24" aria-hidden="true">' +
      (ICONS[name] || ICONS.sparkle) +
      "</svg>"
    );
  }

  function telEmit(kind, payload, immediate) {
    try {
      if (global.__syfourOetTel && typeof global.__syfourOetTel.emit === "function") {
        global.__syfourOetTel.emit(kind, payload || {}, Boolean(immediate));
      }
    } catch (_e) {}
  }

  function announce(msg) {
    var el = document.getElementById("srAnnouncer");
    if (!el) return;
    el.textContent = "";
    setTimeout(function () {
      el.textContent = String(msg || "");
    }, 30);
  }

  var _toastTimer = null;
  var _lastToastMsg = "";
  function showToast(message, tone) {
    var normTone = tone === "error" ? "err" : tone || "info";
    _lastToastMsg = normTone + ": " + String(message || "").slice(0, 140);
    var host = document.getElementById("toastHost") || document.body;
    if (!host) return;
    host.innerHTML = "";
    var el = document.createElement("div");
    el.id = "appToast";
    el.className = "toast toast-" + normTone + (normTone === "err" ? " toast-error" : "");
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.innerHTML =
      icon(normTone === "err" ? "alert" : normTone === "ok" ? "check" : "info") +
      "<span>" +
      esc(message) +
      "</span>";
    host.appendChild(el);
    requestAnimationFrame(function () {
      el.classList.add("show");
    });
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(function () {
      el.classList.remove("show");
      setTimeout(function () {
        if (el.parentNode === host) el.remove();
      }, 220);
    }, 3400);
  }
  global.showOetToast = showToast;

  var _cancelActiveConfirm = null;

  function showConfirm(opts) {
    if (typeof _cancelActiveConfirm === "function") {
      _cancelActiveConfirm();
    }
    var o = opts && typeof opts === "object" ? opts : {};
    return new Promise(function (resolve) {
      var modal = document.getElementById("confirm-modal");
      var titleEl = document.getElementById("confirm-title");
      var bodyEl = document.getElementById("confirm-body");
      var okBtn = document.getElementById("confirm-ok-btn");
      var cancelBtn = document.getElementById("confirm-cancel-btn");
      var closeBtn = document.getElementById("confirm-close-btn");
      if (!modal || !okBtn || !cancelBtn) {
        resolve(true);
        return;
      }
      var prevFocus = document.activeElement;
      if (titleEl) titleEl.textContent = o.title || "Confirm action";
      if (bodyEl) bodyEl.textContent = o.body || "";
      var tone = o.tone === "danger" || o.danger ? "danger" : o.tone === "amber" ? "amber" : "primary";
      okBtn.textContent = o.confirmText || o.confirmLabel || "Continue";
      okBtn.className =
        "btn " + (tone === "danger" ? "btn-danger" : tone === "amber" ? "btn-amber" : "btn-primary");
      cancelBtn.textContent = o.cancelText || o.cancelLabel || "Keep Working";

      var settled = false;
      function finish(ans, restoreFocus) {
        if (settled) return;
        settled = true;
        if (_cancelActiveConfirm === cancelSelf) _cancelActiveConfirm = null;
        modal.classList.add("hidden");
        modal.classList.remove("open");
        modal.setAttribute("aria-hidden", "true");
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        if (closeBtn) closeBtn.removeEventListener("click", onCancel);
        modal.removeEventListener("click", onBackdrop);
        document.removeEventListener("keydown", onEsc, true);
        if (restoreFocus !== false) {
          try {
            if (prevFocus && typeof prevFocus.focus === "function") prevFocus.focus();
          } catch (_e) {}
        }
        resolve(ans);
      }
      function cancelSelf() {
        finish(false, false);
      }
      function onOk() {
        finish(true);
      }
      function onCancel() {
        finish(false);
      }
      function onBackdrop(ev) {
        if (ev.target === modal) finish(false);
      }
      function onEsc(ev) {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          finish(false);
        }
      }

      _cancelActiveConfirm = cancelSelf;
      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
      if (closeBtn) closeBtn.addEventListener("click", onCancel);
      modal.addEventListener("click", onBackdrop);
      document.addEventListener("keydown", onEsc, true);

      modal.classList.remove("hidden");
      modal.classList.add("open");
      modal.setAttribute("aria-hidden", "false");
      setTimeout(function () {
        try {
          okBtn.focus();
        } catch (_e) {}
      }, 20);
    });
  }
  global.showOetConfirm = showConfirm;

  async function withBusy(btn, labelOrFn, maybeFn) {
    var fn = typeof labelOrFn === "function" ? labelOrFn : maybeFn;
    var busyLabel =
      typeof labelOrFn === "string"
        ? labelOrFn
        : (btn && btn.textContent && btn.textContent.trim().slice(0, 28)) || "Working…";
    if (typeof fn !== "function") return undefined;
    if (!btn) return fn();
    if (btn.disabled || btn.classList.contains("is-busy")) return undefined;
    var prevHtml = btn.innerHTML;
    btn.disabled = true;
    btn.classList.add("is-busy");
    btn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>' + esc(busyLabel) + "</span>";
    try {
      return await fn();
    } finally {
      if (btn.isConnected) {
        btn.disabled = false;
        btn.classList.remove("is-busy");
        btn.innerHTML = prevHtml;
      }
    }
  }

  // ---------- Audio Engine Configuration ----------
  function configureAudioEngine(overrideCdnBase) {
    var eng = global.OetAudioEngine;
    if (!eng || typeof eng.configure !== "function") return;
    var baseUrl = String(overrideCdnBase || AUDIO_CDN_BASE || "/assets/audio").replace(/\/+$/, "");
    eng.configure({
      audioCdnBase: baseUrl,
      audioBase: baseUrl,
      manifestUrl: baseUrl + "/manifest.json",
      apiBase: API_BASE,
      learnerId: LEARNER_ID,
      getAuthHeaders: function () {
        var hdrs = { "X-Oet-Device-Id": getOrMintDeviceId() };
        if (state.auth && state.auth.accessToken) {
          hdrs.Authorization = "Bearer " + state.auth.accessToken;
        }
        return hdrs;
      }
    });
    if (typeof eng.loadManifest === "function") {
      eng.loadManifest().catch(function () {});
    }
  }

  // ---------- Unified API Client + Silent JWT Auto-Refresh ----------
  function getAuthConfig() {
    var cfg = state.config || {};
    var supaUrl = (cfg.supabaseUrl || "").replace(/\/+$/, "");
    var supaAnon = String(cfg.supabaseAnonKey || "").trim();
    if (supaUrl && supaAnon) {
      return {
        enabled: true,
        supabaseUrl: supaUrl,
        supabaseAnonKey: supaAnon,
        googleAuthEnabled: cfg.googleAuthEnabled !== false
      };
    }
    return null;
  }

  function decodeJwtPayload(token) {
    try {
      var parts = String(token || "").split(".");
      if (parts.length < 2) return null;
      var b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      return JSON.parse(atob(b64));
    } catch (_e) {
      return null;
    }
  }

  function buildAuthSessionObject(raw, fallbackEmail, fallbackProviders) {
    var accessToken = (raw && (raw.accessToken || raw.access_token || raw.token)) || "";
    var refreshToken = (raw && (raw.refreshToken || raw.refresh_token)) || null;
    var jwt = decodeJwtPayload(accessToken);
    var expSec = Number((raw && (raw.expiresAt || raw.expires_at)) || (jwt && jwt.exp) || 0);
    var expiresAt =
      expSec > 1e11
        ? expSec
        : expSec > 0
          ? expSec * 1000
          : Date.now() + Number((raw && (raw.expiresIn || raw.expires_in)) || 3600) * 1000;
    var email =
      (raw && (raw.email || (raw.user && raw.user.email) || (raw.student && raw.student.authEmail))) ||
      (jwt && jwt.email) ||
      fallbackEmail ||
      "";
    var providers = (raw && ((raw.user && raw.user.providers) || raw.providers)) || fallbackProviders || [];
    return {
      accessToken: accessToken,
      refreshToken: refreshToken,
      expiresAt: expiresAt,
      email: email,
      userId: (raw && raw.user && raw.user.id) || (jwt && jwt.sub) || null,
      providers: Array.isArray(providers) ? providers : []
    };
  }

  var _refreshInFlight = null;
  async function ensureFreshAuthToken(opts) {
    var auth = state.auth;
    if (!auth || !auth.accessToken) return null;
    var jwt = decodeJwtPayload(auth.accessToken);
    var expMs = Number(auth.expiresAt || (jwt && jwt.exp ? jwt.exp * 1000 : 0));
    if (!opts || !opts.forceRefresh) {
      if (!expMs || expMs - Date.now() > 90 * 1000) return auth.accessToken;
    }
    if (!auth.refreshToken) {
      if (expMs && expMs <= Date.now()) {
        saveAuthSession(null);
        return null;
      }
      return auth.accessToken;
    }
    if (_refreshInFlight) return _refreshInFlight;

    _refreshInFlight = (async function () {
      try {
        var refreshRes = await fetch(API_BASE + "/api/v1/auth/refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken: auth.refreshToken }),
          credentials: API_BASE ? "omit" : "same-origin"
        });
        var data = await refreshRes.json().catch(function () {
          return {};
        });
        if (refreshRes.ok && (data.accessToken || data.access_token || data.token)) {
          var nextSess = buildAuthSessionObject(data, auth.email, auth.providers);
          saveAuthSession(nextSess);
          return nextSess.accessToken;
        }
        var cfg = getAuthConfig();
        if (cfg && cfg.supabaseUrl && cfg.supabaseAnonKey) {
          var goRes = await fetch(cfg.supabaseUrl + "/auth/v1/token?grant_type=refresh_token", {
            method: "POST",
            headers: { apikey: cfg.supabaseAnonKey, "Content-Type": "application/json" },
            body: JSON.stringify({ refresh_token: auth.refreshToken })
          });
          var goData = await goRes.json().catch(function () {
            return {};
          });
          if (goRes.ok && goData.access_token) {
            var nextGo = buildAuthSessionObject(goData, auth.email, auth.providers);
            saveAuthSession(nextGo);
            return nextGo.accessToken;
          }
        }
        if (refreshRes.status === 400 || refreshRes.status === 401) {
          saveAuthSession(null);
        }
        return null;
      } catch (_e) {
        return expMs && expMs > Date.now() ? auth.accessToken : null;
      } finally {
        _refreshInFlight = null;
      }
    })();
    return _refreshInFlight;
  }

  function isFetchOptionsObject(arg, extraHeaders) {
    if (extraHeaders !== undefined || !arg || typeof arg !== "object" || Array.isArray(arg)) return false;
    return (
      typeof arg.method === "string" ||
      Object.prototype.hasOwnProperty.call(arg, "body") ||
      arg.signal !== undefined ||
      arg.skipLearner !== undefined ||
      arg.skipPaywallModal !== undefined ||
      arg.headers !== undefined
    );
  }

  async function api(path, bodyOrOpts, extraHeaders) {
    var opts = isFetchOptionsObject(bodyOrOpts, extraHeaders) ? bodyOrOpts : null;
    var method = opts
      ? String(opts.method || (opts.body !== undefined ? "POST" : "GET")).toUpperCase()
      : bodyOrOpts !== undefined
        ? "POST"
        : "GET";
    var body = opts ? opts.body : bodyOrOpts;
    var baseHeaders = Object.assign({}, (opts && opts.headers) || extraHeaders || {});
    var skipLearner = Boolean(opts && opts.skipLearner);

    var reqPath = String(path || "");
    var isLearnerScoped =
      reqPath.indexOf("/api/") !== -1 &&
      !/\/api\/(?:v1\/)?(?:config|health|sample-proof|catalog|exams\/catalog|learn\/catalog|admin\/|auth\/(?:signup|verify-otp|resend-otp|refresh|login|register|logout))/i.test(
        reqPath
      );
    if (!skipLearner && isLearnerScoped) {
      if (method === "GET" && !/[?&]learner(?:Id)?=/i.test(reqPath)) {
        reqPath += (reqPath.indexOf("?") >= 0 ? "&" : "?") + "learner=" + encodeURIComponent(LEARNER_ID);
      } else if (method !== "GET" && body && typeof body === "object" && !Array.isArray(body) && body.learner == null && body.learnerId == null) {
        body = Object.assign({ learner: LEARNER_ID }, body);
      }
    }

    var targetUrl = /^https?:\/\//i.test(reqPath) ? reqPath : API_BASE + reqPath;
    var isPublicAuthCall = /\/api\/(?:v1\/)?(?:config|health|sample-proof|auth\/signup|auth\/verify-otp|auth\/resend-otp|auth\/refresh|auth\/login|auth\/register)/i.test(
      reqPath
    );
    var isPublicNoDeviceHeader = /\/api\/(?:v1\/)?(?:config|health|sample-proof)(?:[/?#]|$)/i.test(reqPath);

    async function sendOnce(forceRefresh) {
      var headers = Object.assign({}, baseHeaders);
      if (!isPublicNoDeviceHeader && !headers["X-Oet-Device-Id"] && !headers["x-oet-device-id"]) {
        headers["X-Oet-Device-Id"] = getOrMintDeviceId();
      }
      if (!headers.Authorization && !isPublicAuthCall && state.auth && state.auth.accessToken) {
        var fresh = await ensureFreshAuthToken(forceRefresh ? { forceRefresh: true } : undefined).catch(function () {
          return null;
        });
        var tok = fresh || (!forceRefresh && state.auth && state.auth.accessToken);
        if (tok) headers.Authorization = "Bearer " + tok;
      }
      if (body !== undefined && typeof body !== "string" && !(body instanceof FormData) && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
      }
      var init = {
        method: method,
        headers: headers,
        credentials: API_BASE ? "omit" : "same-origin"
      };
      if (method === "GET" && !(opts && opts.cache)) init.cache = "no-store";
      else if (opts && opts.cache) init.cache = opts.cache;
      if (opts && opts.signal) init.signal = opts.signal;
      if (body !== undefined && method !== "GET") {
        init.body = typeof body === "string" || body instanceof FormData ? body : JSON.stringify(body);
      }
      return fetch(targetUrl, init);
    }

    var res = await sendOnce(false);
    if (res.status === 401 && state.auth && state.auth.refreshToken && !baseHeaders.Authorization && !isPublicAuthCall) {
      res = await sendOnce(true);
    }

    var text = await res.text();
    var data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch (_e) {
      data = text ? { raw: text } : {};
    }

    if (!res.ok) {
      // Recover gracefully if an unauthenticated guest token was merged on another tab/device
      if (
        res.status === 403 &&
        (data.error === "guest_merged" || data.error === "auth_required") &&
        !(state.auth && state.auth.accessToken) &&
        /\/api\/v1\/(?:dashboard|progress)/i.test(reqPath)
      ) {
        var freshGuest = mintGuestId();
        setLearnerId(freshGuest);
        reqPath = reqPath.replace(/([?&])learner(?:Id)?=[^&]*/i, "$1learner=" + encodeURIComponent(freshGuest));
        targetUrl = /^https?:\/\//i.test(reqPath) ? reqPath : API_BASE + reqPath;
        res = await sendOnce(false);
        text = await res.text();
        try {
          data = text ? JSON.parse(text) : {};
        } catch (_e2) {
          data = {};
        }
        if (res.ok) return data;
      }

      var err = new Error(data.message || data.error || "Request failed (" + res.status + ")");
      err.status = res.status;
      err.code = (data && data.error) || null;
      err.data = data;

      if (res.status === 402 && !(opts && opts.skipPaywallModal)) {
        err.handledPaywall = true;
        openPaywallModal({
          reason: data.error || "paywall_required",
          action: data.action || data.bucket || null,
          message: data.message || "",
          quotas: data.quotas || null,
          planId: data.error === "pass_quota_exceeded" ? "oet-topup-pack" : "oet-mastery-90"
        });
      } else if (res.status === 429 && data.error === "guest_ip_cap_reached" && data.requireSignIn) {
        err.handledAuthPrompt = true;
        openAuthModal({ tab: "signup", reason: "guest_ip_cap" });
      } else if (res.status === 403 && data.error === "device_limit_reached") {
        err.handledDeviceLimit = true;
        showToast("2-device limit reached for this account. Message WhatsApp +977 970-1338341 for a quick reset.", "err");
        refreshDashboard().catch(function () {});
      }

      throw err;
    }
    return data;
  }

  // ---------- Dashboard, Catalogs, Profile & XP Helpers ----------
  async function refreshDashboard() {
    var regQ = state.auth && state.auth.accessToken ? "" : "&regulator=" + encodeURIComponent(state.targetRegulator || "au_ahpra");
    var dash = await api("/api/v1/dashboard?t=" + Date.now() + regQ);
    state.dashboard = dash;
    state.isGuest = isGuestUser();

    var stu = dash.student || dash.profile || null;
    if (stu) {
      if (stu.profession === "nursing" || stu.profession === "medicine") {
        state.profession = stu.profession;
        writeStorage(PROF_KEY, stu.profession);
      }
      if (stu.targetRegulator) {
        state.targetRegulator = stu.targetRegulator;
        writeStorage(REG_KEY, stu.targetRegulator);
      }
      if (stu.preferredAccent && VALID_ACCENTS.indexOf(stu.preferredAccent) >= 0 && !(state.entryFlow && state.entryFlow.accent)) {
        state.accent = stu.preferredAccent;
        state.preferredAccent = stu.preferredAccent;
        writeStorage(ACCENT_KEY, stu.preferredAccent);
      }
    } else if (dash.regulatorRule) {
      if (dash.regulatorRule.id) state.targetRegulator = dash.regulatorRule.id;
      if (dash.regulatorRule.profession) state.profession = dash.regulatorRule.profession;
    }

    syncShellChrome();
    var inExam = Boolean(global.OetExamsProgressUI && typeof global.OetExamsProgressUI.hasUnsavedActiveExam === "function" && state.view === "exam");
    if (!inExam && state.view !== "exam") {
      renderCurrentView();
    }
    return dash;
  }

  var _learnCatalogPromise = null;
  async function ensureLearnCatalog() {
    if (state.learnCatalog && Array.isArray(state.learnCatalog.clinicalCycles) && state.learnCatalog.clinicalCycles.length) {
      return state.learnCatalog;
    }
    if (!_learnCatalogPromise) {
      _learnCatalogPromise = api("/api/v1/learn/catalog", { skipLearner: true })
        .then(function (cat) {
          state.learnCatalog = cat;
          return cat;
        })
        .finally(function () {
          _learnCatalogPromise = null;
        });
    }
    return _learnCatalogPromise;
  }

  var _examCatalogPromise = null;
  async function ensureExamCatalog() {
    if (state.examCatalog && Array.isArray(state.examCatalog.specs) && state.examCatalog.specs.length) {
      return state.examCatalog;
    }
    if (!_examCatalogPromise) {
      _examCatalogPromise = api("/api/v1/exams/catalog", { skipLearner: true })
        .then(function (cat) {
          state.examCatalog = cat;
          return cat;
        })
        .finally(function () {
          _examCatalogPromise = null;
        });
    }
    return _examCatalogPromise;
  }

  async function updateProfile(patch) {
    var payload = Object.assign({ learner: LEARNER_ID }, patch || {});
    if (payload.profession === "nursing" || payload.profession === "medicine") {
      state.profession = payload.profession;
      writeStorage(PROF_KEY, payload.profession);
    }
    if (typeof payload.targetRegulator === "string" && payload.targetRegulator) {
      state.targetRegulator = payload.targetRegulator;
      writeStorage(REG_KEY, payload.targetRegulator);
    }
    if (payload.preferredAccent && VALID_ACCENTS.indexOf(payload.preferredAccent) >= 0) {
      state.accent = payload.preferredAccent;
      state.preferredAccent = payload.preferredAccent;
      writeStorage(ACCENT_KEY, payload.preferredAccent);
    }
    var res = await api("/api/v1/profile", { method: "PATCH", body: payload });
    await refreshDashboard().catch(function () {});
    syncShellChrome();
    return res;
  }

  function awardXp(pts, label) {
    var delta = Math.max(0, Math.round(Number(pts) || 0));
    var d = state.dashboard || (state.dashboard = {});
    if (delta > 0) {
      var curXp = Number(d.xpTotal || (d.continuousReadiness && d.continuousReadiness.xpTotal) || 0);
      var nextXp = curXp + delta;
      d.xpTotal = nextXp;
      if (d.continuousReadiness) d.continuousReadiness.xpTotal = nextXp;
      syncShellChrome();
      ["sbXp", "mobXp"].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) return;
        el.classList.remove("xp-bump");
        void el.offsetWidth;
        el.classList.add("xp-bump");
      });
      announce("+" + delta + " XP" + (label ? " — " + String(label) : ""));
    }
    if (label && typeof label === "string") {
      telEmit("studio_check_outcome", { xpDelta: delta, label: label });
    }
  }

  function initialsOf(name) {
    var parts = String(name || "")
      .replace(/,\s*(RN|MD|MBBS|Dr\.?)/gi, "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!parts.length) return "G";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function syncShellChrome() {
    state.isGuest = isGuestUser();
    var d = state.dashboard || {};
    var cr = d.continuousReadiness || {};
    var act = d.activity || {};
    var stu = d.student || d.profile || null;

    var xpTotal = Number(d.xpTotal != null ? d.xpTotal : cr.xpTotal || 0);
    var streak = Number(act.streakDays != null ? act.streakDays : cr.streakDays || 0);
    var level = Math.floor(xpTotal / 100) + 1;
    var xpIntoLevel = xpTotal % 100;

    var sbStreak = document.getElementById("sbStreak");
    var sbXp = document.getElementById("sbXp");
    var sbLevel = document.getElementById("sbLevel");
    var sbLevelNext = document.getElementById("sbLevelNext");
    var sbXpFill = document.getElementById("sbXpFill");
    var mobStreak = document.getElementById("mobStreak");
    var mobXp = document.getElementById("mobXp");

    if (sbStreak) sbStreak.textContent = streak + (streak === 1 ? " day" : " days");
    if (sbXp) sbXp.textContent = xpTotal + " XP";
    if (sbLevel) sbLevel.textContent = "Level " + level;
    if (sbLevelNext) sbLevelNext.textContent = xpIntoLevel + " / 100 XP";
    if (sbXpFill) sbXpFill.style.width = xpIntoLevel + "%";
    var lvlBar = document.querySelector(".level-bar[role='progressbar']");
    if (lvlBar) lvlBar.setAttribute("aria-valuenow", String(xpIntoLevel));
    if (mobStreak) mobStreak.textContent = streak + "d";
    if (mobXp) mobXp.textContent = xpTotal + " XP";

    var phase1Mode = isPhase1Nursing();
    var effectiveRegId = phase1Mode && state.targetRegulator === "uk_gmc" ? "au_ahpra" : (state.targetRegulator || "au_ahpra");
    var regShort =
      (d.regulatorRule && !(phase1Mode && d.regulatorRule.id === "uk_gmc") && d.regulatorRule.label && d.regulatorRule.label.split("(")[0].trim()) ||
      String(effectiveRegId || "AHPRA").toUpperCase();
    var profTitle = phase1Mode ? "Nursing" : (state.profession === "medicine" ? "Medicine" : "Nursing");
    var authedName = !state.isGuest && stu && stu.name ? stu.name : null;
    var displayName = authedName || (stu && stu.name && !/^guest/i.test(stu.name) ? stu.name : "Guest Clinician");
    var initials = authedName || (stu && stu.name && !/^guest/i.test(stu.name)) ? initialsOf(displayName) : "G";

    var sbAv = document.getElementById("sidebarAvatar");
    var mobAv = document.getElementById("mobileAvatar");
    var sbName = document.getElementById("sidebarProfileName");
    var sbSub = document.getElementById("sidebarProfileSub");
    if (sbAv) sbAv.textContent = initials;
    if (mobAv) mobAv.textContent = initials;
    if (sbName) sbName.textContent = displayName;
    if (sbSub) sbSub.textContent = state.isGuest ? regShort + " · Sign in to save" : regShort + " · " + profTitle;

    var dueCount = Number(
      d.dueMistakesCount != null
        ? d.dueMistakesCount
        : d.openMistakesCount != null
          ? d.openMistakesCount
          : 0
    );
    var checksCount = Array.isArray(d.dueChecks) ? d.dueChecks.length : 0;
    var badgeCount = dueCount + checksCount;
    ["sidebarMistakeCount", "mobileMistakeCount"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.textContent = badgeCount > 0 ? String(badgeCount) : "0";
      el.classList.toggle("hidden", badgeCount <= 0);
    });
  }

  // ---------- PKCE Google OAuth, 6-Digit Email OTP & Auth Modal ----------
  var _pendingOtpMeta = null;
  var _authModalBound = false;
  var _authResendTimer = null;
  var _authResendLeft = 0;
  var _authReturnFocus = null;

  function bytesToBase64Url(bytes) {
    var bin = "";
    for (var i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  async function generatePkcePair() {
    if (!global.crypto || !global.crypto.getRandomValues || !global.crypto.subtle) {
      throw new Error("Secure browser cryptography is required for Google Sign-In.");
    }
    var rand = new Uint8Array(32);
    global.crypto.getRandomValues(rand);
    var verifier = bytesToBase64Url(rand);
    var digest = await global.crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    return { verifier: verifier, challenge: bytesToBase64Url(new Uint8Array(digest)) };
  }

  function storePkceState(payload) {
    try {
      global.sessionStorage.setItem(PKCE_STORAGE_KEY, JSON.stringify(payload));
    } catch (_e) {}
  }

  function consumePkceState() {
    try {
      var raw = global.sessionStorage.getItem(PKCE_STORAGE_KEY);
      global.sessionStorage.removeItem(PKCE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_e) {
      return null;
    }
  }

  async function adoptAuthenticatedSession(rawPayload, fallbackEmail) {
    var sess = buildAuthSessionObject(rawPayload, fallbackEmail, []);
    if (sess.accessToken) saveAuthSession(sess);

    var finalLearnerId = (rawPayload && (rawPayload.learnerId || (rawPayload.student && rawPayload.student.id))) || null;
    if (sess.accessToken && !finalLearnerId) {
      var linked = await api("/api/v1/auth/link", {
        method: "POST",
        headers: { Authorization: "Bearer " + sess.accessToken },
        body: { guestId: LEARNER_ID, guestLearnerId: LEARNER_ID }
      });
      if (linked && linked.learnerId) finalLearnerId = linked.learnerId;
      if (linked && linked.token) {
        saveAuthSession(buildAuthSessionObject(linked, sess.email, linked.user && linked.user.providers));
      }
      rawPayload = linked || rawPayload;
    }

    if (finalLearnerId) setLearnerId(finalLearnerId);
    state.isGuest = false;
    state.lastExamReport = null;
    state.mistakeDrill = null;
    await refreshDashboard().catch(function () {});
    syncShellChrome();
    return rawPayload;
  }

  async function startGoogleSignIn(opts) {
    var cfg = getAuthConfig();
    if (!cfg || !cfg.supabaseUrl || !cfg.googleAuthEnabled) {
      showToast("Cloud Google Sign-In is unavailable in offline mode — use Email below or Guest.", "info");
      return false;
    }
    var o = opts && typeof opts === "object" ? opts : {};
    var pair;
    try {
      pair = await generatePkcePair();
    } catch (err) {
      showToast(err.message || "Google Sign-In requires HTTPS.", "err");
      return false;
    }

    var redirectTo = global.location ? global.location.origin + global.location.pathname : "";
    var returnHash = o.returnHash || (global.location && global.location.hash) || "#/home";
    var mode = o.mode || "signin";

    storePkceState({
      verifier: pair.verifier,
      guestLearnerId: LEARNER_ID,
      returnHash: returnHash,
      mode: mode,
      createdAt: Date.now()
    });

    if (mode === "link") {
      var freshTok = await ensureFreshAuthToken().catch(function () {
        return null;
      });
      if (!freshTok || !cfg.supabaseAnonKey) {
        consumePkceState();
        showToast("Sign in with email first before connecting Google.", "info");
        openAuthModal("signin");
        return false;
      }
      var linkRes = await fetch(
        cfg.supabaseUrl +
          "/auth/v1/user/identities/authorize?provider=google&skip_http_redirect=true" +
          "&redirect_to=" +
          encodeURIComponent(redirectTo) +
          "&code_challenge=" +
          encodeURIComponent(pair.challenge) +
          "&code_challenge_method=S256",
        {
          method: "GET",
          headers: { apikey: cfg.supabaseAnonKey, Authorization: "Bearer " + freshTok }
        }
      );
      var linkData = await linkRes.json().catch(function () {
        return {};
      });
      if (!linkRes.ok || !linkData.url) {
        consumePkceState();
        showToast(linkData.msg || linkData.message || "Could not start Google linking.", "info");
        return false;
      }
      global.location.assign(linkData.url);
      return true;
    }

    var authorizeUrl =
      cfg.supabaseUrl +
      "/auth/v1/authorize?provider=google" +
      "&redirect_to=" +
      encodeURIComponent(redirectTo) +
      "&code_challenge=" +
      encodeURIComponent(pair.challenge) +
      "&code_challenge_method=S256" +
      "&prompt=select_account";

    try {
      var probe = await fetch(authorizeUrl, { method: "GET", redirect: "manual" });
      if (!probe.ok && probe.type !== "opaqueredirect" && probe.status !== 0) {
        consumePkceState();
        showToast("Google OAuth isn't enabled on this host — sign in with Email below.", "info");
        return false;
      }
    } catch (_probeErr) {}

    global.location.assign(authorizeUrl);
    return true;
  }

  async function handleOAuthCallback(parsedEntry) {
    var search = (global.location && global.location.search) || "";
    var hash = (global.location && global.location.hash) || "";

    if (hash && hash.indexOf("access_token=") >= 0) {
      var hp = new URLSearchParams(hash.replace(/^#/, ""));
      var impAccess = hp.get("access_token");
      var impRefresh = hp.get("refresh_token");
      if (impAccess) {
        try {
          global.history.replaceState(null, "", (global.location.pathname || "/") + "#/home");
        } catch (_e) {}
        try {
          var linkedImp = await adoptAuthenticatedSession({ accessToken: impAccess, refreshToken: impRefresh }, "");
          showToast("Signed in & synced your clinical progress!", "ok");
          navigate("#/home", { replace: true });
          return { handled: true, ok: true, linked: linkedImp };
        } catch (err) {
          showToast("Could not finish sign-in: " + err.message, "err");
          return { handled: true, ok: false };
        }
      }
    }

    if (parsedEntry && parsedEntry.oauthError) {
      consumePkceState();
      try {
        global.history.replaceState(null, "", (global.location.pathname || "/") + "#/home");
      } catch (_e) {}
      showToast("Sign-in cancelled or failed: " + parsedEntry.oauthError, "info");
      return { handled: true, ok: false };
    }

    if (!parsedEntry || !parsedEntry.oauthCode) return { handled: false };

    var pkce = consumePkceState();
    var targetHash = (pkce && pkce.returnHash) || "#/home";
    try {
      global.history.replaceState(null, "", (global.location.pathname || "/") + targetHash);
    } catch (_e) {}

    var cfg = getAuthConfig();
    if (!pkce || !pkce.verifier || !cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
      showToast("Google sign-in session expired — please tap Continue with Google again.", "info");
      return { handled: true, ok: false };
    }

    try {
      var tokenRes = await fetch(cfg.supabaseUrl + "/auth/v1/token?grant_type=pkce", {
        method: "POST",
        headers: { apikey: cfg.supabaseAnonKey, "Content-Type": "application/json" },
        body: JSON.stringify({ auth_code: parsedEntry.oauthCode, code_verifier: pkce.verifier })
      });
      var tokenData = await tokenRes.json().catch(function () {
        return {};
      });
      if (!tokenRes.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.msg || "Could not verify Google login.");
      }
      var guestBackup = pkce.guestLearnerId || LEARNER_ID;
      setLearnerId(guestBackup);
      var linked = await adoptAuthenticatedSession(tokenData, (tokenData.user && tokenData.user.email) || "");
      showToast(
        linked && linked.migrated ? "Signed in & merged your guest clinical progress!" : "Signed in with Google!",
        "ok"
      );
      navigate(targetHash, { replace: true });
      return { handled: true, ok: true, linked: linked };
    } catch (err) {
      showToast("Could not complete Google sign-in: " + err.message, "err");
      return { handled: true, ok: false };
    }
  }

  async function sendEmailOtp(email, meta) {
    var m = meta && typeof meta === "object" ? meta : {};
    var cleanEmail = String(email || "").trim().toLowerCase();
    var password = String(m.password || "");
    var fullName = String(m.fullName || m.name || m.displayName || "").trim();
    _pendingOtpMeta = { email: cleanEmail, password: password, name: fullName };
    return api("/api/v1/auth/signup", {
      method: "POST",
      body: {
        email: cleanEmail,
        password: password,
        fullName: fullName || undefined,
        name: fullName || undefined,
        displayName: fullName || undefined,
        profession: m.profession || state.profession,
        targetRegulator: m.targetRegulator || state.targetRegulator,
        examDate: m.examDate || undefined,
        dailyMinutes: m.dailyMinutes || undefined,
        guestId: LEARNER_ID
      }
    });
  }

  async function verifyEmailOtp(email, token) {
    var cleanEmail = String(email || (_pendingOtpMeta && _pendingOtpMeta.email) || "").trim().toLowerCase();
    var cleanCode = String(token || "").trim();
    var res = await api("/api/v1/auth/verify-otp", {
      method: "POST",
      body: {
        email: cleanEmail,
        token: cleanCode,
        code: cleanCode,
        fullName: (_pendingOtpMeta && _pendingOtpMeta.name) || undefined,
        guestId: LEARNER_ID,
        guestLearnerId: LEARNER_ID
      }
    });
    await adoptAuthenticatedSession(res, cleanEmail);
    _pendingOtpMeta = null;
    return res;
  }

  async function resendEmailOtp(email) {
    var cleanEmail = String(email || (_pendingOtpMeta && _pendingOtpMeta.email) || "").trim().toLowerCase();
    return api("/api/v1/auth/resend-otp", {
      method: "POST",
      body: { email: cleanEmail }
    });
  }

  async function signInWithEmailPassword(email, password) {
    var cleanEmail = String(email || "").trim().toLowerCase();
    var cfg = getAuthConfig();
    var modeIsMock = state.config && state.config.mode === "mock";
    if (cfg && cfg.supabaseUrl && cfg.supabaseAnonKey && cleanEmail.indexOf("@") !== -1 && !modeIsMock) {
      var res = await fetch(cfg.supabaseUrl + "/auth/v1/token?grant_type=password", {
        method: "POST",
        headers: { apikey: cfg.supabaseAnonKey, "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, password: password })
      });
      var data = await res.json().catch(function () {
        return {};
      });
      if (!res.ok) {
        var msg = data.error_description || data.msg || data.message || "Sign-in failed.";
        var err = new Error(msg);
        err.status = res.status;
        err.unconfirmed = /not confirmed|confirm your email/i.test(msg);
        throw err;
      }
      return adoptAuthenticatedSession(data, cleanEmail);
    }

    var localRes = await api("/api/v1/auth/login", {
      method: "POST",
      body: { contact: cleanEmail, email: cleanEmail, password: password, guestId: LEARNER_ID }
    });
    return adoptAuthenticatedSession(localRes, cleanEmail);
  }

  async function signOut() {
    var tok = state.auth && state.auth.accessToken;
    var cfg = getAuthConfig();
    if (tok) {
      api("/api/v1/auth/logout", { method: "POST", body: {} }).catch(function () {});
      if (cfg && cfg.supabaseUrl && cfg.supabaseAnonKey) {
        fetch(cfg.supabaseUrl + "/auth/v1/logout", {
          method: "POST",
          headers: {
            apikey: cfg.supabaseAnonKey,
            Authorization: "Bearer " + tok,
            "Content-Type": "application/json"
          },
          body: "{}"
        }).catch(function () {});
      }
    }
    saveAuthSession(null);
    resetAuthModalFields();
    setLearnerId(mintGuestId());
    state.dashboard = null;
    state.lastExamReport = null;
    state.selectedHistoryReport = null;
    state.mistakeDrill = null;
    state.coachExplanations = {};
    if (global.OetExamsProgressUI && typeof global.OetExamsProgressUI.clearUserCaches === "function") {
      global.OetExamsProgressUI.clearUserCaches();
    }
    if (global.OetHomeProfileUI && typeof global.OetHomeProfileUI.clearProfileSessionState === "function") {
      global.OetHomeProfileUI.clearProfileSessionState();
    }
    if (global.OetAudioEngine && typeof global.OetAudioEngine.clearUserSessionData === "function") {
      global.OetAudioEngine.clearUserSessionData();
    }
    await refreshDashboard().catch(function () {});
    syncShellChrome();
    renderCurrentView();
    showToast("Signed out — switched to Guest mode.", "info");
  }

  // ---------- Auth Modal DOM Controls ----------
  function resetAuthModalFields() {
    _pendingOtpMeta = null;
    var form = document.getElementById("authEmailForm");
    if (form && typeof form.reset === "function") form.reset();
    ["authNameInput", "authEmailInput", "authPasswordInput", "authOtpInput"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = "";
    });
  }

  function setAuthStatus(text, tone) {
    var el = document.getElementById("authStatusLine");
    if (!el) return;
    el.textContent = text || "";
    el.className = "modal-status" + (tone === "err" ? " err" : "");
    if (tone === "warn") el.style.color = "var(--gold-ink)";
    else el.style.color = "";
  }

  function syncAuthModalStep(tab, showOtp) {
    var mode = tab || state.authTab || "signin";
    state.authTab = mode;
    var credEl = document.getElementById("authCredentialsStep");
    var otpEl = document.getElementById("authOtpStep");
    var nameWrap = document.getElementById("authNameWrap");
    var pwdInp = document.getElementById("authPasswordInput");
    var submitBtn = document.getElementById("btnAuthSubmit");
    if (credEl) credEl.classList.toggle("hidden", Boolean(showOtp));
    if (otpEl) otpEl.classList.toggle("hidden", !showOtp);
    document.querySelectorAll("[data-auth-tab]").forEach(function (btn) {
      var on = btn.dataset.authTab === mode;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    if (nameWrap) nameWrap.classList.toggle("hidden", mode !== "signup");
    if (pwdInp) pwdInp.setAttribute("autocomplete", mode === "signup" ? "new-password" : "current-password");
    if (submitBtn) submitBtn.textContent = mode === "signup" ? "Create account" : "Sign in";
  }

  function startOtpResendCooldown() {
    var btn = document.getElementById("btnAuthResendOtp");
    clearInterval(_authResendTimer);
    _authResendLeft = 30;
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = "Resend in 30s";
    _authResendTimer = setInterval(function () {
      _authResendLeft -= 1;
      if (_authResendLeft <= 0) {
        clearInterval(_authResendTimer);
        _authResendTimer = null;
        if (btn.isConnected) {
          btn.disabled = false;
          btn.textContent = "Resend code";
        }
      } else if (btn.isConnected) {
        btn.textContent = "Resend in " + _authResendLeft + "s";
      }
    }, 1000);
  }

  function closeAuthModal(dismissedByUser) {
    resetAuthModalFields();
    var modal = document.getElementById("authModal");
    if (!modal || modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    clearInterval(_authResendTimer);
    _authResendTimer = null;
    if (dismissedByUser) {
      try {
        global.sessionStorage.setItem(SOFT_SIGNUP_SESSION_KEY, "1");
        global.localStorage.setItem(SOFT_SIGNUP_DISMISS_KEY, String(Date.now()));
      } catch (_e) {}
    }
    try {
      if (_authReturnFocus && typeof _authReturnFocus.focus === "function") _authReturnFocus.focus();
    } catch (_e) {}
  }

  function bindAuthModal() {
    var modal = document.getElementById("authModal");
    if (!modal || _authModalBound) return;
    _authModalBound = true;

    document.getElementById("btnCloseAuthModal")?.addEventListener("click", function () {
      closeAuthModal(true);
    });
    document.getElementById("btnAuthContinueGuest")?.addEventListener("click", function () {
      closeAuthModal(true);
    });
    modal.addEventListener("click", function (ev) {
      if (ev.target === modal) closeAuthModal(true);
    });
    document.querySelectorAll("[data-auth-tab]").forEach(function (tabBtn) {
      tabBtn.addEventListener("click", function () {
        setAuthStatus("");
        syncAuthModalStep(tabBtn.dataset.authTab || "signin", false);
      });
    });

    var googleBtn = document.getElementById("btnAuthGoogle");
    if (googleBtn) {
      googleBtn.addEventListener("click", function () {
        withBusy(googleBtn, "Connecting Google…", function () {
          return startGoogleSignIn({ returnHash: (global.location && global.location.hash) || "#/home" });
        });
      });
    }

    var emailForm = document.getElementById("authEmailForm");
    if (emailForm) {
      emailForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var mode = state.authTab || "signin";
        var nameVal = ((document.getElementById("authNameInput") && document.getElementById("authNameInput").value) || "").trim();
        var emailVal = ((document.getElementById("authEmailInput") && document.getElementById("authEmailInput").value) || "").trim().toLowerCase();
        var pwdVal = (document.getElementById("authPasswordInput") && document.getElementById("authPasswordInput").value) || "";
        var submitBtn = document.getElementById("btnAuthSubmit");

        if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
          setAuthStatus("Enter a valid email address.", "err");
          document.getElementById("authEmailInput")?.focus();
          return;
        }
        if (pwdVal.length < 6) {
          setAuthStatus("Password must be at least 6 characters.", "err");
          document.getElementById("authPasswordInput")?.focus();
          return;
        }

        withBusy(submitBtn, mode === "signup" ? "Sending code…" : "Signing in…", async function () {
          setAuthStatus("");
          try {
            if (mode === "signup") {
              var out = await sendEmailOtp(emailVal, { password: pwdVal, fullName: nameVal });
              if (out.accessToken || out.access_token || out.token) {
                var linked = await adoptAuthenticatedSession(out, emailVal);
                closeAuthModal(false);
                showToast(
                  linked && linked.migrated ? "Account created & guest progress saved!" : "Account created & signed in!",
                  "ok"
                );
                return;
              }
              var hint = document.getElementById("authOtpHint");
              if (hint) hint.textContent = "Enter the 6-digit verification code we sent to " + emailVal + ".";
              var otpInp = document.getElementById("authOtpInput");
              if (otpInp) otpInp.value = "";
              syncAuthModalStep("signup", true);
              setAuthStatus(out.message || "Verification code sent — check your inbox.", "ok");
              startOtpResendCooldown();
              if (otpInp) setTimeout(function () { otpInp.focus(); }, 40);
              return;
            }

            var signed = await signInWithEmailPassword(emailVal, pwdVal);
            closeAuthModal(false);
            showToast(
              signed && signed.migrated ? "Signed in & merged your guest progress!" : "Signed in as " + emailVal,
              "ok"
            );
          } catch (err) {
            if (err && err.unconfirmed) {
              _pendingOtpMeta = { email: emailVal, password: pwdVal, name: nameVal };
              syncAuthModalStep("signup", true);
              var h2 = document.getElementById("authOtpHint");
              if (h2) h2.textContent = "Enter the 6-digit code sent to " + emailVal + ", or tap Resend code.";
              setAuthStatus("Verify your email code to finish signing in.", "warn");
              return;
            }
            setAuthStatus((err && err.message) || "Authentication failed.", "err");
          }
        });
      });
    }

    var otpInput = document.getElementById("authOtpInput");
    var verifyBtn = document.getElementById("btnAuthVerifyOtp");
    if (otpInput) {
      otpInput.addEventListener("input", function () {
        otpInput.value = otpInput.value.replace(/\D+/g, "").slice(0, 6);
      });
      otpInput.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" && verifyBtn && !verifyBtn.disabled) {
          ev.preventDefault();
          verifyBtn.click();
        }
      });
    }
    if (verifyBtn) {
      verifyBtn.addEventListener("click", function () {
        var code = ((otpInput && otpInput.value) || "").replace(/\D+/g, "");
        if (code.length < 4) {
          setAuthStatus("Enter the 6-digit verification code from your email.", "err");
          otpInput?.focus();
          return;
        }
        var emailVal =
          (_pendingOtpMeta && _pendingOtpMeta.email) ||
          ((document.getElementById("authEmailInput") && document.getElementById("authEmailInput").value) || "").trim().toLowerCase();
        withBusy(verifyBtn, "Verifying…", async function () {
          setAuthStatus("");
          try {
            var verified = await verifyEmailOtp(emailVal, code);
            closeAuthModal(false);
            showToast(
              verified && verified.migrated
                ? "Email verified & guest progress saved!"
                : "Welcome! Your clinical account is verified.",
              "ok"
            );
          } catch (err) {
            setAuthStatus((err && err.message) || "Invalid or expired verification code.", "err");
          }
        });
      });
    }

    document.getElementById("btnAuthBackToForm")?.addEventListener("click", function () {
      setAuthStatus("");
      syncAuthModalStep("signup", false);
    });

    var resendBtn = document.getElementById("btnAuthResendOtp");
    if (resendBtn) {
      resendBtn.addEventListener("click", function () {
        var emailVal =
          (_pendingOtpMeta && _pendingOtpMeta.email) ||
          ((document.getElementById("authEmailInput") && document.getElementById("authEmailInput").value) || "").trim().toLowerCase();
        if (!emailVal) return;
        withBusy(resendBtn, "Sending…", async function () {
          try {
            await resendEmailOtp(emailVal);
            setAuthStatus("Sent a fresh 6-digit code to " + emailVal + ".", "ok");
            showToast("Fresh 6-digit code sent.", "ok");
            startOtpResendCooldown();
          } catch (err) {
            setAuthStatus((err && err.message) || "Could not resend code right now.", "err");
          }
        });
      });
    }
  }

  function openAuthModal(tabOrOpts) {
    bindAuthModal();
    var modal = document.getElementById("authModal");
    if (!modal) return;
    var o =
      tabOrOpts && typeof tabOrOpts === "object"
        ? tabOrOpts
        : tabOrOpts === "signup" || tabOrOpts === "signin"
          ? { tab: tabOrOpts }
          : typeof tabOrOpts === "string"
            ? { reason: tabOrOpts, tab: "signup" }
            : {};

    var reasonMap = isPhase1Nursing() ? AUTH_REASON_COPY_PHASE1 : AUTH_REASON_COPY;
    var defaultCopy = isPhase1Nursing()
      ? {
          kicker: "Save Nursing Progress",
          title: "Back up your OET Nursing prep",
          sub: "Sign in to merge your graded referral letters, voice roleplay recordings, and Nursing regulator targets across devices."
        }
      : {
          kicker: "Save Clinical Progress",
          title: "Back up your OET progress",
          sub: "Sign in to merge your guest drills, saved voice roleplays, regulator target, and 0–500 forecast across devices."
        };
    var copy = reasonMap[o.reason] || defaultCopy;
    var kEl = document.getElementById("authModalKicker");
    var tEl = document.getElementById("authModalTitle");
    var sEl = document.getElementById("authModalSub");
    if (kEl) kEl.textContent = copy.kicker;
    if (tEl) tEl.textContent = copy.title;
    if (sEl) sEl.textContent = copy.sub;

    resetAuthModalFields();
    setAuthStatus("");
    syncAuthModalStep(o.tab || "signin", false);
    if (o.soft) {
      try {
        global.sessionStorage.setItem(SOFT_SIGNUP_SESSION_KEY, "1");
      } catch (_e) {}
    }
    _authReturnFocus = document.activeElement;
    modal.classList.remove("hidden");
    var focusEl = document.getElementById("btnAuthGoogle") || document.getElementById("authEmailInput");
    if (focusEl) {
      setTimeout(function () {
        try {
          focusEl.focus();
        } catch (_e) {}
      }, 40);
    }
  }

  function promptSaveProgress(reason) {
    if (!isGuestUser()) return false;
    try {
      var lastDismiss = Number(global.localStorage.getItem(SOFT_SIGNUP_DISMISS_KEY) || "0");
      if (lastDismiss > 0 && Date.now() - lastDismiss < SOFT_SIGNUP_COOLDOWN_MS && reason === "soft") {
        return false;
      }
    } catch (_e) {}
    openAuthModal({ tab: "signup", reason: reason || "practice_win", soft: true });
    return true;
  }

  // ---------- Concierge Checkout Modal (#paywallModal) ----------
  var _paywallBound = false;
  var _paywallReturnFocus = null;
  var _paywallState = {
    reason: "free_cap_reached",
    action: null,
    message: "",
    planId: "oet-mastery-90",
    checkoutTab: "nepal",
    paymentRail: "fonepay",
    contact: "",
    intentResult: null,
    submitting: false,
    error: ""
  };

  function closePaywallModal() {
    var modal = document.getElementById("paywallModal");
    if (!modal || modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    try {
      if (_paywallReturnFocus && typeof _paywallReturnFocus.focus === "function") _paywallReturnFocus.focus();
    } catch (_e) {}
    _paywallReturnFocus = null;
  }

  function bindPaywallModal() {
    var modal = document.getElementById("paywallModal");
    if (!modal || _paywallBound) return;
    _paywallBound = true;
    document.getElementById("btnClosePaywallModal")?.addEventListener("click", closePaywallModal);
    modal.addEventListener("click", function (ev) {
      if (ev.target === modal) closePaywallModal();
    });
  }

  function buildPaywallWhatsAppUrl(intent, planLabel, priceNpr, rail) {
    var ref = (intent && intent.referenceCode) || "";
    var text =
      "Hi Syfour OET Team! I want to activate my " +
      planLabel +
      " (NPR " +
      priceNpr +
      "). Reference: " +
      ref +
      " | Method: " +
      String(rail || "fonepay").toUpperCase() +
      " | Learner ID: " +
      LEARNER_ID +
      ". Sending payment screenshot now.";
    return "https://wa.me/" + WHATSAPP_CONCIERGE_NUMBER + "?text=" + encodeURIComponent(text);
  }

  function renderPaywallBody() {
    var body = document.getElementById("paywallModalBody");
    var kickerEl = document.getElementById("paywallModalKicker");
    var titleEl = document.getElementById("paywallModalTitle");
    var subEl = document.getElementById("paywallModalSub");
    if (!body) return;

    var cfg = state.config || {};
    var launchBetaActive = cfg.launchBetaActive !== false;
    var activePassPrice = Number(cfg.activePassPriceNpr || (launchBetaActive ? 3999 : 5999));
    var stripeEnabled = Boolean(cfg.stripeEnabled);
    var stripePriceUsd = Number(cfg.stripePriceUsd || 49);
    var stripeTopupPriceUsd = Number(cfg.stripeTopupPriceUsd || 9);
    var isTopup = _paywallState.planId === "oet-topup-pack" || _paywallState.reason === "pass_quota_exceeded";
    var isFullMock = _paywallState.reason === "full_mock_requires_pass";
    var guest = isGuestUser();
    var planLabel = isTopup ? "OET Quota Top-Up Pack" : "90-Day OET Nursing Mastery Pass";
    var displayPrice = isTopup ? 499 : activePassPrice;
    var displayUsd = isTopup ? stripeTopupPriceUsd : stripePriceUsd;
    var activeTab = stripeEnabled && _paywallState.checkoutTab === "stripe" ? "stripe" : "nepal";
    var storedAffiliateCode = getStoredAffiliateCode();

    if (kickerEl) {
      kickerEl.textContent =
        activeTab === "stripe"
          ? isTopup
            ? "Quota Top-Up Pack · $" + displayUsd + " USD"
            : "International Card · $" + displayUsd + " USD"
          : isTopup
            ? "Quota Top-Up Pack · NPR 499"
            : launchBetaActive
              ? "Launch Beta NPR " + activePassPrice.toLocaleString("en-US")
              : "Standard NPR " + activePassPrice.toLocaleString("en-US");
    }
    if (titleEl) {
      titleEl.textContent = isTopup
        ? "Add Extra Grading & Roleplay Credits"
        : isFullMock
          ? "Full 2-Roleplay Speaking Mock Requires a Pass"
          : "Unlock Your 90-Day OET Nursing Mastery Pass";
    }
    if (subEl) {
      subEl.textContent = _paywallState.message
        ? _paywallState.message
        : isTopup
          ? "Extend your active 90-day pass quota immediately without changing your expiry date."
          : "Prepare for less than 8% of the AUD 587 (~NPR 52,000) official exam retake fee.";
    }

    // Step 2: SYF-XXXXXX Confirmation + Lazy /assets/fonepay-qr.png + WhatsApp handoff
    var intentObj = (_paywallState.intentResult && (_paywallState.intentResult.entitlement || _paywallState.intentResult)) || null;
    if (intentObj && intentObj.referenceCode) {
      var res = intentObj;
      var refCode = String(res.referenceCode);
      var railName = res.rail || res.paymentRail || _paywallState.paymentRail;
      var waUrl = buildPaywallWhatsAppUrl(res, planLabel, res.amountNpr || displayPrice, railName);
      var affStatus =
        (_paywallState.intentResult && _paywallState.intentResult.affiliateStatus) ||
        (res && res.affiliateStatus) ||
        "";
      var appliedAffCode =
        (res && res.affiliateCode) ||
        (_paywallState.intentResult && _paywallState.intentResult.affiliateCode) ||
        "";
      var step2AffHtml =
        affStatus === "self_referral_blocked"
          ? '<div class="paywall-affiliate-note small muted" id="paywallSelfReferralNote">Referral check: self-referral protection applied — referral commission was not credited on this order, while your pass activation continues normally.</div>'
          : appliedAffCode
            ? '<div class="paywall-affiliate-badge" id="paywallAffiliateBadge"><span class="chip chip-teal">Referral applied: ' + esc(appliedAffCode) + "</span></div>"
            : "";

      body.innerHTML =
        '<div class="stack-sm">' +
          '<div class="paywall-ref-box">' +
            '<div class="small muted" style="font-weight:700;">Your Payment Reference Code</div>' +
            '<div class="paywall-ref-code" id="paywallRefCodeText">' + esc(refCode) + "</div>" +
            '<div class="row" style="gap:8px;flex-wrap:wrap;justify-content:center;">' +
              '<button type="button" class="btn btn-outline btn-sm" id="btnPaywallCopyRef">Copy Code</button>' +
              '<span class="chip chip-teal tabular">NPR ' + esc(String(res.amountNpr || displayPrice)) + " · " + esc(String(railName).toUpperCase()) + "</span>" +
            "</div>" +
            '<div id="paywallQrHost" style="margin-top:6px;"></div>' +
          "</div>" +
          step2AffHtml +
          '<div class="alert alert-blue small" style="margin-bottom:0;">' +
            "<strong>Next step (activates within 10–15 min):</strong> Put <code>" + esc(refCode) + "</code> in your Fonepay / eSewa / Khalti remarks and tap below to send your payment screenshot on WhatsApp." +
          "</div>" +
          '<a class="btn btn-whatsapp btn-full" href="' + esc(waUrl) + '" target="_blank" rel="noopener noreferrer" id="btnPaywallWhatsAppConfirm">Send Screenshot on WhatsApp (+977 970-1338341)</a>' +
          '<button type="button" class="btn btn-ghost btn-sm btn-full" id="btnPaywallBackEdit">&larr; Change payment method</button>' +
        "</div>";

      // Lazily attach /assets/fonepay-qr.png ONLY on confirmation step, with clean onerror fallback
      var qrHost = document.getElementById("paywallQrHost");
      if (qrHost) {
        var qrImg = document.createElement("img");
        qrImg.className = "paywall-qr-img";
        qrImg.alt = "Syfour Fonepay Merchant QR Code";
        qrImg.onerror = function () {
          qrHost.innerHTML =
            '<div class="small muted" style="padding:10px 12px;border-radius:10px;background:#ffffff;border:1px solid #cbd5e1;">' +
              '<strong>Direct QR via WhatsApp:</strong> Tap <em>Send Screenshot on WhatsApp</em> below to receive our verified Fonepay / eSewa merchant QR immediately.' +
            "</div>";
        };
        qrImg.src = "/assets/fonepay-qr.png";
        qrHost.appendChild(qrImg);
      }

      document.getElementById("btnPaywallCopyRef")?.addEventListener("click", function () {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(refCode);
          }
        } catch (_e) {}
        showToast("Copied " + refCode, "ok");
      });
      document.getElementById("btnPaywallBackEdit")?.addEventListener("click", function () {
        _paywallState.intentResult = null;
        _paywallState.error = "";
        renderPaywallBody();
      });
      return;
    }

    // Step 1: Focused Single-Plan Checkout Card
    var guaranteeLine =
      activeTab === "stripe"
        ? '<li><strong>7-Day 100% Money-Back Guarantee</strong></li>'
        : '<li><strong>7-Day 100% eSewa Money-Back Guarantee</strong></li>';
    var highlightsHtml = isTopup
      ? '<li><strong>+20 Strict 6-Criteria Writing Gradings</strong> (Typed + Paper OCR)</li>' +
        '<li><strong>+20 Paper Letter OCR Scans</strong></li>' +
        '<li><strong>+90 AI Patient Voice Roleplay Turns</strong> (+15 roleplays)</li>' +
        '<li><strong>+120 Voice Transcriptions</strong> — added directly to your active pass</li>'
      : '<li><strong>120 Strict 6-Criteria Writing Gradings</strong> (Typed + Paper Photo OCR) &amp; Rewrite Loops</li>' +
        '<li><strong>60 Accent-Tolerant AI Patient Voice Roleplays</strong> (360 Voice Turns)</li>' +
        '<li><strong>2 Real Human OET Tutor Letter Audits</strong> (recommended Week 1–3 &amp; Week 5–7; usable anytime during pass)</li>' +
        '<li><strong>All 4 Subtests:</strong> Listening, Reading, Writing &amp; Speaking calibrated for AU AHPRA, UK NMC, Ireland NMBI, NZ &amp; US VisaScreen</li>' +
        guaranteeLine;

    var fullMockShortcutHtml = isFullMock
      ? '<div class="alert alert-blue" style="margin-bottom:0;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">' +
          '<div class="small"><strong>Want to test Speaking free first?</strong> Try a free 3-minute Quick Roleplay right now.</div>' +
          '<button type="button" class="btn btn-emerald btn-sm" id="btnPaywallTryQuickSpeaking">Try Free 3-Min Quick Roleplay Instead</button>' +
        "</div>"
      : "";

    var guestNudgeHtml = guest
      ? '<div class="alert alert-amber small" style="margin-bottom:0;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">' +
          '<span><strong>Tip:</strong> Sign in first so your 90-Day Pass stays linked to your email across devices.</span>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btnPaywallSignIn">Sign In First</button>' +
        "</div>"
      : "";

    var methodTabsHtml = stripeEnabled
      ? '<div class="paywall-method-tabs" role="tablist" aria-label="Checkout payment region">' +
          '<button type="button" role="tab" class="paywall-method-tab' + (activeTab === "nepal" ? " active" : "") + '" data-paywall-tab="nepal" aria-selected="' + (activeTab === "nepal") + '">Nepal (Fonepay / eSewa / Khalti)</button>' +
          '<button type="button" role="tab" class="paywall-method-tab' + (activeTab === "stripe" ? " active" : "") + '" data-paywall-tab="stripe" aria-selected="' + (activeTab === "stripe") + '">International Card ($' + esc(String(displayUsd)) + ' USD)</button>' +
        "</div>"
      : "";

    var affiliateBadgeHtml = storedAffiliateCode
      ? '<div class="paywall-affiliate-badge" id="paywallAffiliateBadge">' +
          '<span class="chip chip-teal">Referral applied: ' + esc(storedAffiliateCode) + "</span>" +
        "</div>"
      : "";

    var checkoutSectionHtml = "";
    if (activeTab === "stripe") {
      var stripeSummaryLine = isTopup
        ? "$" + displayUsd + " USD — Quota Top-Up Pack"
        : "$" + displayUsd + " USD — 90-Day OET Nursing Mastery Pass";
      checkoutSectionHtml =
        '<div class="paywall-plan-card">' +
          '<div class="row-between" style="flex-wrap:wrap;gap:6px;">' +
            '<strong style="font-size:16px;font-family:var(--font-display);">' + esc(stripeSummaryLine) + "</strong>" +
            '<span class="chip chip-teal">Stripe USD · Instant</span>' +
          "</div>" +
          '<div class="paywall-price-row">' +
            '<span class="paywall-price-main">$' + esc(String(displayUsd)) + " USD</span>" +
            '<span class="small muted">' + (isTopup ? "One-time top-up" : "One-time · 90 days · No auto-renewal") + "</span>" +
          "</div>" +
          '<div class="small muted">India / Philippines / International Visa &amp; Mastercard via Stripe. Activates automatically on completion.</div>' +
          '<ul class="paywall-highlights">' + highlightsHtml + "</ul>" +
        "</div>" +
        affiliateBadgeHtml +
        (_paywallState.error ? '<div class="alert alert-red small" style="margin-bottom:0;">' + esc(_paywallState.error) + "</div>" : "") +
        '<button type="button" class="btn btn-primary btn-full" id="btnStripeCheckout"' + (_paywallState.submitting ? " disabled" : "") + ">" +
          (_paywallState.submitting ? "Opening secure Stripe checkout…" : "Pay $" + displayUsd + " USD with International Card (Stripe)") +
        "</button>";
    } else {
      checkoutSectionHtml =
        '<div class="paywall-plan-card">' +
          '<div class="row-between" style="flex-wrap:wrap;gap:6px;">' +
            '<strong style="font-size:16px;font-family:var(--font-display);">' + esc(planLabel) + "</strong>" +
            '<span class="chip chip-teal">' + (isTopup ? "Instant Add-On" : launchBetaActive ? "Launch Beta NPR " + activePassPrice.toLocaleString("en-US") : "Standard NPR " + activePassPrice.toLocaleString("en-US")) + "</span>" +
          "</div>" +
          '<div class="paywall-price-row">' +
            '<span class="paywall-price-main">NPR ' + esc(displayPrice.toLocaleString("en-US")) + "</span>" +
            (!isTopup && launchBetaActive && activePassPrice < 5999 ? '<span class="paywall-price-strike">NPR 5,999</span>' : "") +
            '<span class="small muted">' + (isTopup ? "One-time top-up" : "One-time · 90 days · No auto-renewal") + "</span>" +
          "</div>" +
          '<ul class="paywall-highlights">' + highlightsHtml + "</ul>" +
          (!isTopup ? '<div class="small muted">Compare with NPR 15,000–30,000 Kathmandu coaching &amp; AUD 587 (~NPR 52,000) official exam fee.</div>' : "") +
        "</div>" +
        affiliateBadgeHtml +
        '<div>' +
          '<div class="field-label" style="margin-bottom:6px;">Choose Nepal Payment Method</div>' +
          '<div class="paywall-rail-grid" role="radiogroup" aria-label="Payment method">' +
            [
              { id: "fonepay", label: "Fonepay QR" },
              { id: "esewa", label: "eSewa" },
              { id: "khalti", label: "Khalti" }
            ].map(function (r) {
              var on = _paywallState.paymentRail === r.id;
              return '<button type="button" class="paywall-rail-btn' + (on ? " selected" : "") + '" data-paywall-rail="' + r.id + '" aria-pressed="' + on + '">' + esc(r.label) + "</button>";
            }).join("") +
          "</div>" +
        "</div>" +
        '<div>' +
          '<label class="field-label" for="paywallContactInput">Your WhatsApp Number (for 10-min activation)</label>' +
          '<input type="tel" id="paywallContactInput" class="input-area input-compact" placeholder="+977 98XXXXXXXX" value="' + esc(_paywallState.contact) + '" />' +
        "</div>" +
        (_paywallState.error ? '<div class="alert alert-red small" style="margin-bottom:0;">' + esc(_paywallState.error) + "</div>" : "") +
        '<button type="button" class="btn btn-primary btn-full" id="btnPaywallCreateIntent"' + (_paywallState.submitting ? " disabled" : "") + ">" +
          (_paywallState.submitting ? "Generating reference code…" : "Get Payment Code & QR (NPR " + displayPrice.toLocaleString("en-US") + ")") +
        "</button>";
    }

    body.innerHTML =
      '<div class="stack-sm">' +
        fullMockShortcutHtml +
        guestNudgeHtml +
        methodTabsHtml +
        checkoutSectionHtml +
      "</div>";

    body.querySelectorAll("[data-paywall-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var nextTab = btn.getAttribute("data-paywall-tab") === "stripe" ? "stripe" : "nepal";
        if (_paywallState.checkoutTab !== nextTab) {
          _paywallState.checkoutTab = nextTab;
          _paywallState.error = "";
          renderPaywallBody();
        }
      });
    });

    body.querySelectorAll("[data-paywall-rail]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        _paywallState.paymentRail = btn.getAttribute("data-paywall-rail") || "fonepay";
        renderPaywallBody();
      });
    });

    var contactInp = document.getElementById("paywallContactInput");
    if (contactInp) {
      contactInp.addEventListener("input", function () {
        _paywallState.contact = contactInp.value;
      });
    }

    document.getElementById("btnPaywallSignIn")?.addEventListener("click", function () {
      closePaywallModal();
      openAuthModal({ tab: "signup", reason: "practice_win" });
    });

    document.getElementById("btnPaywallTryQuickSpeaking")?.addEventListener("click", function () {
      closePaywallModal();
      launchQuickFlowExam("speaking");
    });

    document.getElementById("btnStripeCheckout")?.addEventListener("click", async function () {
      if (_paywallState.submitting) return;
      _paywallState.submitting = true;
      _paywallState.error = "";
      renderPaywallBody();
      try {
        var checkoutBody = {
          planId: isTopup ? "oet-topup-pack" : "oet-mastery-90",
          origin: (global.location && global.location.origin) || ""
        };
        var affCode = getStoredAffiliateCode();
        if (affCode) checkoutBody.affiliateCode = affCode;
        var res = await api("/api/v1/billing/stripe-checkout", {
          method: "POST",
          skipPaywallModal: true,
          body: checkoutBody
        });
        if (res && typeof res.checkoutUrl === "string" && /^https?:\/\//i.test(res.checkoutUrl)) {
          global.location.assign(res.checkoutUrl);
          return;
        }
        throw new Error((res && res.message) || "Stripe checkout URL was not returned. Please retry.");
      } catch (err) {
        _paywallState.submitting = false;
        _paywallState.error = (err && err.message) || "Could not start Stripe checkout. Please retry.";
        renderPaywallBody();
      }
    });

    document.getElementById("btnPaywallCreateIntent")?.addEventListener("click", async function () {
      var contact = String((document.getElementById("paywallContactInput") && document.getElementById("paywallContactInput").value) || _paywallState.contact || "").trim();
      _paywallState.contact = contact;
      if (contact.length < 7) {
        _paywallState.error = "Enter your WhatsApp phone number so we can confirm activation.";
        renderPaywallBody();
        return;
      }
      _paywallState.submitting = true;
      _paywallState.error = "";
      renderPaywallBody();
      try {
        var intentBody = {
          planId: isTopup ? "oet-topup-pack" : "oet-mastery-90",
          rail: _paywallState.paymentRail,
          contact: contact
        };
        var affCode = getStoredAffiliateCode();
        if (affCode) intentBody.affiliateCode = affCode;
        var res = await api("/api/v1/billing/intent", {
          method: "POST",
          skipPaywallModal: true,
          body: intentBody
        });
        _paywallState.submitting = false;
        _paywallState.intentResult = res;
        renderPaywallBody();
      } catch (err) {
        _paywallState.submitting = false;
        _paywallState.error = (err && err.message) || "Could not create payment reference. Please retry.";
        renderPaywallBody();
      }
    });
  }

  function openPaywallModal(opts) {
    bindPaywallModal();
    var modal = document.getElementById("paywallModal");
    if (!modal) return;
    var o = opts && typeof opts === "object" ? opts : {};
    var stu = (state.dashboard && (state.dashboard.student || state.dashboard.profile)) || {};
    var stripeOn = Boolean(state.config && state.config.stripeEnabled);
    _paywallState = {
      reason: o.reason || "free_cap_reached",
      action: o.action || null,
      message: o.message || "",
      planId: o.planId || (o.reason === "pass_quota_exceeded" ? "oet-topup-pack" : "oet-mastery-90"),
      checkoutTab: o.checkoutTab === "stripe" && stripeOn ? "stripe" : "nepal",
      paymentRail: o.paymentRail || "fonepay",
      contact: o.contact || (stu.contact && !/@/.test(stu.contact) ? stu.contact : "") || "",
      intentResult: null,
      submitting: false,
      error: ""
    };
    _paywallReturnFocus = document.activeElement;
    renderPaywallBody();
    modal.classList.remove("hidden");
    api("/api/v1/funnel/event", {
      method: "POST",
      skipPaywallModal: true,
      body: { type: "paywall_opened", meta: { reason: _paywallState.reason, action: _paywallState.action } }
    }).catch(function () {});
  }

  // ---------- Knowledge Guide Drawer & Held-Out Check Modal ----------
  var _guideReturnFocus = null;
  var _heldOutReturnFocus = null;

  function closeKnowledgeDrawer() {
    var wrap = document.getElementById("guideDrawer");
    if (!wrap || wrap.classList.contains("hidden")) return;
    wrap.classList.add("hidden");
    document.body.classList.remove("drawer-open");
    try {
      if (_guideReturnFocus && typeof _guideReturnFocus.focus === "function") _guideReturnFocus.focus();
    } catch (_e) {}
  }

  function openKnowledgeDrawer(topicId) {
    var wrap = document.getElementById("guideDrawer");
    if (!wrap) return;
    _guideReturnFocus = document.activeElement;
    wrap.classList.remove("hidden");
    document.body.classList.add("drawer-open");

    var hp = global.OetHomeProfileUI;
    if (hp && typeof hp.openKnowledgeDrawer === "function") {
      hp.openKnowledgeDrawer(topicId || "mastery", makeViewCtx("guideDrawerBody"));
      return;
    }

    var titleEl = document.getElementById("guideDrawerTitle");
    var bodyEl = document.getElementById("guideDrawerBody");
    if (titleEl) titleEl.textContent = "OET Standards & Study Guide";
    if (bodyEl) {
      bodyEl.innerHTML =
        '<div class="coach-callout"><strong>Learned vs. Held (7d+):</strong> Completing a clinical cycle proves immediate understanding ("Learned"), while passing held-out checks 24h+ and 7d+ later confirms durable retention ("Held").</div>' +
        '<p class="muted small">' + esc(OET_LEGAL_DISCLAIMER) + "</p>";
    }
  }

  function closeHeldOutCheckModal() {
    var modal = document.getElementById("heldOutCheckModal");
    if (!modal || modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    try {
      if (_heldOutReturnFocus && typeof _heldOutReturnFocus.focus === "function") _heldOutReturnFocus.focus();
    } catch (_e) {}
  }

  function openHeldOutCheckModal(checkItem) {
    var modal = document.getElementById("heldOutCheckModal");
    if (!modal) return;
    _heldOutReturnFocus = document.activeElement;
    modal.classList.remove("hidden");

    var hp = global.OetHomeProfileUI;
    if (hp && typeof hp.openHeldOutCheckModal === "function") {
      hp.openHeldOutCheckModal(checkItem, makeViewCtx("heldOutCheckBody"));
      return;
    }

    var bodyEl = document.getElementById("heldOutCheckBody");
    if (bodyEl) {
      bodyEl.innerHTML = '<div class="muted small">Loading held-out retention check…</div>';
    }
  }

  function wireDrawerAndHeldOutModals() {
    var gd = document.getElementById("guideDrawer");
    if (gd) {
      document.getElementById("btnCloseGuideDrawer")?.addEventListener("click", closeKnowledgeDrawer);
      document.getElementById("btnGuideDrawerDone")?.addEventListener("click", closeKnowledgeDrawer);
      gd.addEventListener("click", function (ev) {
        if (ev.target === gd) closeKnowledgeDrawer();
      });
    }
    var hm = document.getElementById("heldOutCheckModal");
    if (hm) {
      document.getElementById("btnCloseHeldOutCheck")?.addEventListener("click", closeHeldOutCheckModal);
      hm.addEventListener("click", function (ev) {
        if (ev.target === hm) closeHeldOutCheckModal();
      });
    }
  }

  // ---------- Bug Report Modal & Crosshair dom_svg Snipper ----------
  var _pendingBugCtx = null;
  var _bugReturnFocus = null;
  var _bugScreenshot = null;
  var _snipCleanup = null;

  function renderBugScreenshotPreview() {
    var emptyEl = document.getElementById("bugScreenshotEmpty");
    var previewEl = document.getElementById("bugScreenshotPreview");
    var imgEl = document.getElementById("bugScreenshotImg");
    var badgeEl = document.getElementById("bugScreenshotMetaBadge");
    if (!emptyEl || !previewEl) return;
    if (!_bugScreenshot) {
      emptyEl.classList.remove("hidden");
      previewEl.classList.add("hidden");
      if (imgEl) imgEl.removeAttribute("src");
      return;
    }
    emptyEl.classList.add("hidden");
    previewEl.classList.remove("hidden");
    if (imgEl) imgEl.src = _bugScreenshot.dataUrl;
    if (badgeEl) {
      var m = _bugScreenshot.meta || {};
      var dims = (m.width || 0) + "×" + (m.height || 0) + "px";
      var boxes = (_bugScreenshot.selectionContext && _bugScreenshot.selectionContext.elements && _bugScreenshot.selectionContext.elements.length) || 0;
      badgeEl.textContent = (m.fullScreen ? "Full screen" : "Selected area") + " · " + dims + (boxes ? " · " + boxes + " elements" : "");
    }
  }

  function renderBugContextPreview() {
    var host = document.getElementById("bugContextSummaryBody");
    if (!host) return;
    var rec = (global.__syfourOetTel && typeof global.__syfourOetTel.buildFlightRecorder === "function" && global.__syfourOetTel.buildFlightRecorder()) || null;
    var viewLabel = (_pendingBugCtx && _pendingBugCtx.examId) ? "exam" : (rec && rec.view) || state.view || "home";
    var studioLabel = (rec && rec.studio) || state.studio || "none";
    var eng = global.OetAudioEngine && typeof global.OetAudioEngine.getState === "function" ? global.OetAudioEngine.getState() : null;
    var audioStatus = eng ? (eng.status || "idle") + (eng.clipId ? " (" + eng.clipId + ")" : "") : "idle";
    var cards = [
      { k: "View / Studio", v: viewLabel + (studioLabel && studioLabel !== "none" ? " · " + studioLabel : "") },
      { k: "Actions Logged", v: ((rec && rec.timeline && rec.timeline.length) || 0) + " steps · " + ((rec && rec.recentApiCalls && rec.recentApiCalls.length) || 0) + " API calls" },
      { k: "Errors / Warnings", v: ((rec && rec.recentErrors && rec.recentErrors.length) || 0) + " captured" },
      { k: "Audio Engine", v: audioStatus },
      { k: "Viewport", v: global.innerWidth + "×" + global.innerHeight + (_bugScreenshot ? " (crop " + _bugScreenshot.meta.width + "×" + _bugScreenshot.meta.height + ")" : "") }
    ];
    host.innerHTML = cards
      .map(function (c) {
        return '<div class="bug-ctx-kv"><strong>' + esc(c.k) + "</strong><span>" + esc(c.v) + "</span></div>";
      })
      .join("");
  }

  function collectSelectionDomContext(rect) {
    var out = [];
    var seen = new Set();
    try {
      var cols = 4;
      var rows = 4;
      for (var r = 0; r <= rows; r += 1) {
        for (var c = 0; c <= cols; c += 1) {
          var px = Math.min(global.innerWidth - 2, Math.max(1, Math.round(rect.x + (rect.width * c) / cols)));
          var py = Math.min(global.innerHeight - 2, Math.max(1, Math.round(rect.y + (rect.height * r) / rows)));
          var stack = document.elementsFromPoint ? document.elementsFromPoint(px, py) : [];
          for (var si = 0; si < stack.length && si < 6; si += 1) {
            var el = stack[si];
            if (!el || seen.has(el)) continue;
            if (el.closest && el.closest("#bugSnipOverlay, #bugReportModal")) continue;
            var tag = (el.tagName || "").toLowerCase();
            if (!tag || tag === "html" || tag === "body") continue;
            var er = el.getBoundingClientRect();
            if (er.width < 8 || er.height < 8) continue;
            if (er.width > global.innerWidth * 0.96 && er.height > global.innerHeight * 0.92) continue;
            var isInteresting =
              Boolean(el.id) ||
              /^(button|a|input|select|textarea|svg|h1|h2|h3|nav|header)$/i.test(tag) ||
              (typeof el.className === "string" && /\b(card|btn|word-popover|modal|mistake|skill|hero|topbar|studio)\b/i.test(el.className));
            if (!isInteresting) continue;
            seen.add(el);
            var cs = global.getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) continue;
            var isSensitive =
              /^(input|textarea|select)$/i.test(tag) ||
              (el.matches && el.matches("[data-clinical-draft], [data-sensitive='true']"));
            var txt = isSensitive ? "" : String(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80);
            out.push({
              tag: tag,
              id: el.id || null,
              cls: typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 4).join(" ") : null,
              aria: (el.getAttribute && el.getAttribute("aria-label")) || null,
              text: txt || null,
              rect: { x: Math.round(er.left), y: Math.round(er.top), w: Math.round(er.width), h: Math.round(er.height) },
              overflowX: el.scrollWidth > el.clientWidth + 2 ? Math.round(el.scrollWidth - el.clientWidth) : 0
            });
            if (out.length >= 10) return { rect: rect, elements: out };
          }
        }
      }
    } catch (_e) {}
    return { rect: rect, elements: out };
  }

  function gatherSameOriginCssText() {
    var chunks = [];
    try {
      var sheets = Array.prototype.slice.call(document.styleSheets || []);
      for (var s = 0; s < sheets.length; s += 1) {
        try {
          var sheet = sheets[s];
          if (sheet.href) {
            var su = new URL(sheet.href, global.location.href);
            if (su.origin !== global.location.origin) continue;
          }
          var rules = sheet.cssRules || [];
          for (var i = 0; i < rules.length; i += 1) {
            var txt = rules[i].cssText || "";
            if (!txt || /@import/i.test(txt)) continue;
            txt = txt.replace(/url\(["']?https?:\/\/[^)"']+["']?\)/gi, "none");
            chunks.push(txt);
          }
        } catch (_e) {}
      }
    } catch (_e) {}
    return chunks.join("\n") + "\n*,*::before,*::after{animation:none!important;transition:none!important;}";
  }

  function cloneVisibleDomForScreenshot() {
    var vw = Math.max(1, global.innerWidth);
    var vh = Math.max(1, global.innerHeight);
    var cloneRoot = document.createElement("div");
    var bodyCs = global.getComputedStyle(document.body);
    var rootBg = bodyCs.background || bodyCs.backgroundColor || "#f4f9fb";
    var safeFont = (bodyCs.fontFamily || "sans-serif").replace(/"/g, "'");
    cloneRoot.style.cssText =
      "position:relative;width:" +
      vw +
      "px;height:" +
      vh +
      "px;overflow:hidden;margin:0;padding:0;background:" +
      rootBg +
      ";color:" +
      (bodyCs.color || "#0f172a") +
      ";font-family:" +
      safeFont +
      ";font-size:" +
      (bodyCs.fontSize || "14.5px") +
      ";line-height:" +
      (bodyCs.lineHeight || "1.55") +
      ";";

    var origBody = document.body.cloneNode(true);

    // Sync live input/textarea/select state BEFORE removing .hidden/modal nodes so indices never drift,
    // while strictly redacting passwords and clinical learner drafts in the cloned DOM only.
    var clinicalDraftIds = {
      "wr-editor": true,
      "sp-scratchpad": true,
      "sp-reply-input": true,
      "pron-input": true,
      "tr-input": true
    };
    var origInputs = document.body.querySelectorAll("input, textarea, select");
    var cloneInputs = origBody.querySelectorAll("input, textarea, select");
    var len = Math.min(origInputs.length, cloneInputs.length);
    for (var i = 0; i < len; i += 1) {
      var src = origInputs[i];
      var dst = cloneInputs[i];
      if (!src || !dst || src.tagName !== dst.tagName) continue;
      var srcId = src.id || "";
      var isNamedClinicalDraft = Boolean(clinicalDraftIds[srcId]);
      var isTaggedClinicalDraft = Boolean(src.hasAttribute && src.hasAttribute("data-clinical-draft"));
      var redactClinical = isNamedClinicalDraft || (isTaggedClinicalDraft && Boolean(src.value));
      if (src.tagName === "INPUT") {
        if (src.type === "password") {
          dst.setAttribute("value", "••••••••");
          dst.value = "••••••••";
        } else if (src.type === "checkbox" || src.type === "radio") {
          if (src.checked) {
            dst.setAttribute("checked", "checked");
            dst.checked = true;
          } else {
            dst.removeAttribute("checked");
            dst.checked = false;
          }
        } else if (redactClinical) {
          dst.setAttribute("value", "[clinical draft redacted]");
          dst.value = "[clinical draft redacted]";
        } else {
          var iv = src.value || "";
          dst.setAttribute("value", iv);
          dst.value = iv;
        }
      } else if (src.tagName === "TEXTAREA") {
        var tv = redactClinical ? "[clinical draft redacted]" : src.value || "";
        dst.textContent = tv;
        dst.value = tv;
      } else if (src.tagName === "SELECT") {
        dst.querySelectorAll("option").forEach(function (op, oi) {
          if (oi === src.selectedIndex) op.setAttribute("selected", "selected");
          else op.removeAttribute("selected");
        });
        dst.selectedIndex = src.selectedIndex;
      }
    }

    origBody
      .querySelectorAll("script, style, link, #bugSnipOverlay, #bugReportModal, #paywallModal, #confirm-modal, #toastHost, .hidden")
      .forEach(function (n) {
        n.remove();
      });
    origBody.querySelectorAll("img[data-clinical-draft]").forEach(function (im) {
      var ph = document.createElement("div");
      ph.style.cssText =
        "display:flex;align-items:center;justify-content:center;min-height:80px;padding:12px;border-radius:10px;border:1px dashed #94a3b8;background:#e2e8f0;color:#475569;font-size:12px;font-weight:700;";
      ph.textContent = "[handwritten letter photo redacted]";
      im.replaceWith(ph);
    });
    origBody.querySelectorAll("img").forEach(function (im) {
      var imgSrc = im.getAttribute("src") || "";
      if (imgSrc && !imgSrc.startsWith("data:")) im.removeAttribute("src");
      im.removeAttribute("srcset");
    });

    var sx = Math.round(global.scrollX || 0);
    var sy = Math.round(global.scrollY || 0);
    var bodyWrap = document.createElement("div");
    bodyWrap.className = document.body.className || "";
    bodyWrap.style.cssText =
      "position:relative;width:" +
      vw +
      "px;min-height:" +
      vh +
      "px;" +
      (sx !== 0 || sy !== 0 ? "transform:translate(" + -sx + "px," + -sy + "px);" : "");
    while (origBody.firstChild) bodyWrap.appendChild(origBody.firstChild);
    if (sy > 0) {
      var sb = bodyWrap.querySelector(".sidebar");
      if (sb) sb.style.transform = "translateY(" + sy + "px)";
    }
    cloneRoot.appendChild(bodyWrap);
    return cloneRoot;
  }

  function drawWireframeFallback(rect, selectionCtx, outW, outH, dpr) {
    var cvs = document.createElement("canvas");
    cvs.width = Math.max(1, Math.round(outW * dpr));
    cvs.height = Math.max(1, Math.round(outH * dpr));
    var c2d = cvs.getContext("2d");
    var sx = cvs.width / Math.max(1, rect.width);
    var sy = cvs.height / Math.max(1, rect.height);
    c2d.fillStyle = "#f4f9fb";
    c2d.fillRect(0, 0, cvs.width, cvs.height);
    var els = (selectionCtx && Array.isArray(selectionCtx.elements) && selectionCtx.elements) || [];
    for (var i = 0; i < els.length; i += 1) {
      var el = els[i];
      var rx = (el.rect.x - rect.x) * sx;
      var ry = (el.rect.y - rect.y) * sy;
      var rw = Math.max(2, el.rect.w * sx);
      var rh = Math.max(2, el.rect.h * sy);
      c2d.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.95)" : "rgba(228,246,243,0.92)";
      c2d.strokeStyle = "#0d736a";
      c2d.lineWidth = 2;
      c2d.fillRect(rx, ry, rw, rh);
      c2d.strokeRect(rx, ry, rw, rh);
      if (el.text) {
        c2d.fillStyle = "#0f172a";
        c2d.font = Math.max(12, Math.round(13 * dpr)) + "px sans-serif";
        c2d.fillText(String(el.text).slice(0, 46), rx + 8, ry + Math.min(rh - 6, 22));
      }
    }
    var dataUrl = cvs.toDataURL("image/jpeg", 0.85);
    return {
      dataUrl: dataUrl,
      base64: dataUrl.replace(/^data:[^;]+;base64,/, ""),
      mimeType: "image/jpeg",
      mode: "wireframe"
    };
  }

  async function captureViewportRegion(rect, fullScreen) {
    var cleanRect = {
      x: Math.max(0, Math.min(global.innerWidth - 20, Math.round(rect.x))),
      y: Math.max(0, Math.min(global.innerHeight - 20, Math.round(rect.y))),
      width: Math.max(20, Math.min(global.innerWidth, Math.round(rect.width))),
      height: Math.max(20, Math.min(global.innerHeight, Math.round(rect.height)))
    };
    var modal = document.getElementById("bugReportModal");
    var snip = document.getElementById("bugSnipOverlay");
    var fab = document.getElementById("btnOpenBugModal");
    var prevFabVis = fab ? fab.style.visibility : "";
    if (snip) snip.classList.add("hidden");
    if (modal) modal.classList.add("hidden");
    if (fab) fab.style.visibility = "hidden";

    var maxSide = 1400;
    var scale = Math.min(1, maxSide / Math.max(cleanRect.width, cleanRect.height));
    var outW = Math.max(20, Math.round(cleanRect.width * scale));
    var outH = Math.max(20, Math.round(cleanRect.height * scale));
    var dpr = Math.min(global.devicePixelRatio || 1, 1.5);

    var selectionContext = { rect: cleanRect, elements: [] };
    try {
      selectionContext = collectSelectionDomContext(cleanRect);
      var vw = Math.max(1, global.innerWidth);
      var vh = Math.max(1, global.innerHeight);
      var cssText = gatherSameOriginCssText();
      var domNode = cloneVisibleDomForScreenshot();
      var xhtml = new XMLSerializer().serializeToString(domNode);
      var safeCss = cssText.replace(/\]\]>/g, "");
      var svgMarkup =
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        vw +
        '" height="' +
        vh +
        '" viewBox="0 0 ' +
        vw +
        " " +
        vh +
        '">' +
        '<foreignObject x="0" y="0" width="100%" height="100%">' +
        '<div xmlns="http://www.w3.org/1999/xhtml"><style><![CDATA[' +
        safeCss +
        "]]></style>" +
        xhtml +
        "</div></foreignObject></svg>";

      // Chromium-safe UTF-8 SVG URI encoding
      var svgDataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgMarkup);
      var img = await new Promise(function (resolve, reject) {
        var im = new Image();
        im.onload = function () {
          resolve(im);
        };
        im.onerror = function (err) {
          reject(err || new Error("svg_image_error"));
        };
        im.src = svgDataUrl;
      });
      var cvs = document.createElement("canvas");
      cvs.width = Math.max(1, Math.round(outW * dpr));
      cvs.height = Math.max(1, Math.round(outH * dpr));
      var c2d = cvs.getContext("2d");
      c2d.fillStyle = "#f4f9fb";
      c2d.fillRect(0, 0, cvs.width, cvs.height);
      c2d.drawImage(img, cleanRect.x, cleanRect.y, cleanRect.width, cleanRect.height, 0, 0, cvs.width, cvs.height);
      var dataUrl = cvs.toDataURL("image/jpeg", 0.84);
      _bugScreenshot = {
        dataUrl: dataUrl,
        base64: dataUrl.replace(/^data:[^;]+;base64,/, ""),
        mimeType: "image/jpeg",
        meta: Object.assign({}, cleanRect, {
          fullScreen: Boolean(fullScreen),
          outWidth: cvs.width,
          outHeight: cvs.height,
          mode: "dom_svg"
        }),
        selectionContext: selectionContext
      };
    } catch (_err) {
      var wf = drawWireframeFallback(cleanRect, selectionContext, outW, outH, dpr);
      _bugScreenshot = {
        dataUrl: wf.dataUrl,
        base64: wf.base64,
        mimeType: wf.mimeType,
        meta: Object.assign({}, cleanRect, {
          fullScreen: Boolean(fullScreen),
          outWidth: outW,
          outHeight: outH,
          mode: wf.mode
        }),
        selectionContext: selectionContext
      };
    } finally {
      if (fab) fab.style.visibility = prevFabVis;
      if (modal) modal.classList.remove("hidden");
      renderBugScreenshotPreview();
      renderBugContextPreview();
    }
  }

  function startBugAreaSelection() {
    var overlay = document.getElementById("bugSnipOverlay");
    var modal = document.getElementById("bugReportModal");
    var box = document.getElementById("bugSnipBox");
    var dimPill = document.getElementById("bugSnipDimPill");
    if (!overlay || !box) return;

    if (typeof _snipCleanup === "function") {
      _snipCleanup();
      _snipCleanup = null;
    }
    if (modal) modal.classList.add("hidden");
    box.classList.add("hidden");
    overlay.classList.remove("hidden");

    var dragging = false;
    var startX = 0;
    var startY = 0;
    var curX = 0;
    var curY = 0;

    function updateBox() {
      var left = Math.min(startX, curX);
      var top = Math.min(startY, curY);
      var w = Math.abs(curX - startX);
      var h = Math.abs(curY - startY);
      box.style.left = Math.round(left) + "px";
      box.style.top = Math.round(top) + "px";
      box.style.width = Math.round(w) + "px";
      box.style.height = Math.round(h) + "px";
      if (dimPill) dimPill.textContent = Math.round(w) + " × " + Math.round(h);
      return { x: left, y: top, width: w, height: h };
    }

    function finishOverlay(restoreModal) {
      if (_snipCleanup) {
        _snipCleanup();
        _snipCleanup = null;
      }
      overlay.classList.add("hidden");
      box.classList.add("hidden");
      if (restoreModal && modal) modal.classList.remove("hidden");
    }

    function onDown(ev) {
      if (ev.target && ev.target.closest && ev.target.closest("#bugSnipBar")) return;
      ev.preventDefault();
      dragging = true;
      startX = curX = ev.clientX;
      startY = curY = ev.clientY;
      box.classList.remove("hidden");
      updateBox();
      try {
        if (overlay.setPointerCapture) overlay.setPointerCapture(ev.pointerId);
      } catch (_e) {}
    }

    function onMove(ev) {
      if (!dragging) return;
      ev.preventDefault();
      curX = Math.max(0, Math.min(global.innerWidth, ev.clientX));
      curY = Math.max(0, Math.min(global.innerHeight, ev.clientY));
      updateBox();
    }

    function onUp(ev) {
      if (!dragging) return;
      dragging = false;
      curX = Math.max(0, Math.min(global.innerWidth, ev.clientX));
      curY = Math.max(0, Math.min(global.innerHeight, ev.clientY));
      var rect = updateBox();
      if (rect.width < 16 || rect.height < 16) {
        overlay.classList.add("hidden");
        var target = document.elementFromPoint(curX, curY);
        if (target && (!target.closest || !target.closest("#bugSnipOverlay, #bugReportModal"))) {
          var er = target.getBoundingClientRect();
          if (er.width >= 20 && er.height >= 20) {
            rect = {
              x: Math.max(0, er.left - 12),
              y: Math.max(0, er.top - 12),
              width: Math.min(global.innerWidth, er.width + 24),
              height: Math.min(global.innerHeight, er.height + 24)
            };
          }
        }
        if (rect.width < 16 || rect.height < 16) {
          rect = {
            x: Math.max(0, curX - 150),
            y: Math.max(0, curY - 90),
            width: Math.min(global.innerWidth, 300),
            height: Math.min(global.innerHeight, 180)
          };
        }
      }
      finishOverlay(false);
      captureViewportRegion(rect, false);
    }

    function onFull(ev) {
      ev.stopPropagation();
      finishOverlay(false);
      captureViewportRegion({ x: 0, y: 0, width: global.innerWidth, height: global.innerHeight }, true);
    }

    function onCancel(ev) {
      if (ev) ev.stopPropagation();
      finishOverlay(true);
    }

    var fullBtn = document.getElementById("btnSnipFullScreen");
    var cancelBtn = document.getElementById("btnSnipCancel");
    overlay.addEventListener("pointerdown", onDown);
    global.addEventListener("pointermove", onMove);
    global.addEventListener("pointerup", onUp);
    fullBtn?.addEventListener("click", onFull);
    cancelBtn?.addEventListener("click", onCancel);

    _snipCleanup = function () {
      overlay.removeEventListener("pointerdown", onDown);
      global.removeEventListener("pointermove", onMove);
      global.removeEventListener("pointerup", onUp);
      fullBtn?.removeEventListener("click", onFull);
      cancelBtn?.removeEventListener("click", onCancel);
    };
  }

  function openBugModal(prefill) {
    var modal = document.getElementById("bugReportModal");
    if (!modal) return;
    _pendingBugCtx = prefill && typeof prefill === "object" ? prefill : null;
    _bugReturnFocus = document.activeElement;
    _bugScreenshot = null;
    renderBugScreenshotPreview();
    renderBugContextPreview();
    var catSel = document.getElementById("bugCategorySel");
    if (catSel && _pendingBugCtx && _pendingBugCtx.category) {
      catSel.value = _pendingBugCtx.category;
    }
    var noteInp = document.getElementById("bugNoteInput");
    var statusEl = document.getElementById("bugReportStatus");
    if (noteInp) noteInp.value = "";
    if (statusEl) {
      statusEl.textContent = "";
      statusEl.className = "modal-status";
    }
    modal.classList.remove("hidden");
    if (noteInp) {
      setTimeout(function () {
        try {
          noteInp.focus();
        } catch (_e) {}
      }, 30);
    }
  }

  function closeBugModal() {
    if (typeof _snipCleanup === "function") {
      _snipCleanup();
      _snipCleanup = null;
    }
    document.getElementById("bugSnipOverlay")?.classList.add("hidden");
    document.getElementById("bugSnipBox")?.classList.add("hidden");
    var modal = document.getElementById("bugReportModal");
    var cb = _pendingBugCtx && typeof _pendingBugCtx.onClose === "function" ? _pendingBugCtx.onClose : null;
    _pendingBugCtx = null;
    _bugScreenshot = null;
    renderBugScreenshotPreview();
    if (modal && !modal.classList.contains("hidden")) modal.classList.add("hidden");
    if (cb) {
      try {
        cb();
      } catch (_e) {}
    }
    try {
      if (_bugReturnFocus && typeof _bugReturnFocus.focus === "function") _bugReturnFocus.focus();
    } catch (_e) {}
    _bugReturnFocus = null;
  }

  function wireBugModal() {
    var modal = document.getElementById("bugReportModal");
    document.getElementById("btnOpenBugModal")?.addEventListener("click", function () {
      openBugModal({ source: "fab" });
    });
    document.getElementById("btnExamBugReport")?.addEventListener("click", function () {
      openBugModal({ source: "exam_runner", examId: state.examId || null });
    });
    document.getElementById("btnCloseBugModal")?.addEventListener("click", closeBugModal);
    document.getElementById("btnCancelBugModal")?.addEventListener("click", closeBugModal);
    document.getElementById("btnSelectBugArea")?.addEventListener("click", startBugAreaSelection);
    document.getElementById("btnRetakeBugArea")?.addEventListener("click", startBugAreaSelection);
    document.getElementById("btnRemoveBugArea")?.addEventListener("click", function () {
      _bugScreenshot = null;
      renderBugScreenshotPreview();
      renderBugContextPreview();
    });
    modal?.addEventListener("click", function (ev) {
      if (ev.target && ev.target.id === "bugReportModal") closeBugModal();
    });

    document.getElementById("btnSubmitBugReport")?.addEventListener("click", async function () {
      var btn = document.getElementById("btnSubmitBugReport");
      var category = (document.getElementById("bugCategorySel") && document.getElementById("bugCategorySel").value) || "other";
      var noteInp = document.getElementById("bugNoteInput");
      var statusEl = document.getElementById("bugReportStatus");
      var note = ((noteInp && noteInp.value) || "").trim();
      if (!note) {
        if (statusEl) {
          statusEl.textContent = "Please share a quick note about what happened.";
          statusEl.className = "modal-status err";
        }
        noteInp?.focus();
        return;
      }
      var eng = global.OetAudioEngine && typeof global.OetAudioEngine.getState === "function" ? global.OetAudioEngine.getState() : null;
      var payload = {
        category: category,
        note: note.slice(0, 2000),
        examId: (_pendingBugCtx && _pendingBugCtx.examId) || state.examId || null,
        itemId: (_pendingBugCtx && _pendingBugCtx.itemId) || null,
        questionType: (_pendingBugCtx && _pendingBugCtx.questionType) || null,
        phase: (_pendingBugCtx && _pendingBugCtx.phase) || null,
        lastToast: _lastToastMsg || null,
        learnerId: LEARNER_ID,
        appStateSnapshot: {
          view: state.view,
          studio: state.studio,
          progressTab: state.progressTab,
          profession: state.profession,
          targetRegulator: state.targetRegulator,
          accent: state.accent,
          isGuest: isGuestUser(),
          entryFlow: (state.entryFlow && state.entryFlow.flow) || null,
          xpTotal: (state.dashboard && state.dashboard.xpTotal) || 0,
          audioStatus: eng ? { status: eng.status, clipId: eng.clipId, rate: eng.rate, loop: eng.loop } : null
        },
        screenshotBase64: (_bugScreenshot && _bugScreenshot.base64) || null,
        screenshotMimeType: (_bugScreenshot && _bugScreenshot.mimeType) || null,
        screenshotMeta: (_bugScreenshot && _bugScreenshot.meta) || null,
        selectionContext: (_bugScreenshot && _bugScreenshot.selectionContext) || null
      };

      await withBusy(btn, "Sending…", async function () {
        if (global.__syfourOetTel && typeof global.__syfourOetTel.reportBug === "function") {
          await Promise.resolve(global.__syfourOetTel.reportBug(payload));
        } else {
          await api("/api/v1/bug-report", { method: "POST", body: payload }).catch(function () {
            telEmit("tester_feedback", payload, true);
          });
        }
      });
      closeBugModal();
      showToast("Thanks! Your report was sent.", "ok");
    });
  }

  // ---------- Hash Router, Unsaved Exam Guard & View Dispatch ----------
  function normalizeStudioSlug(raw) {
    if (!raw || typeof raw !== "string") return null;
    var clean = raw.trim().toLowerCase().replace(/_/g, "-");
    return STUDIO_ALIASES[clean] || clean || null;
  }

  function parseHashInfo(rawHashInput) {
    var raw = String(rawHashInput !== undefined ? rawHashInput : (global.location && global.location.hash) || "");
    if (/access_token=/i.test(raw)) return { view: "home", studio: null, query: {}, examId: null, progressTab: "overview", skip: true };
    var stripped = raw.replace(/^#\/?/, "");
    var qIdx = stripped.indexOf("?");
    var pathPart = qIdx >= 0 ? stripped.slice(0, qIdx) : stripped;
    var queryPart = qIdx >= 0 ? stripped.slice(qIdx + 1) : "";
    var query = {};
    if (queryPart) {
      var sp = new URLSearchParams(queryPart);
      sp.forEach(function (v, k) {
        query[k] = v;
      });
    }
    var parts = pathPart ? pathPart.split("/").filter(Boolean) : [];
    var seg0 = (parts[0] || "home").toLowerCase();
    var seg1 = parts[1] ? decodeURIComponent(parts[1]) : "";

    if (seg0 === "learn") {
      return {
        view: "learn",
        studio: seg1 ? normalizeStudioSlug(seg1) : null,
        query: query,
        examId: null,
        progressTab: state.progressTab
      };
    }
    if (seg0 === "exam" && seg1) {
      return {
        view: "exam",
        studio: null,
        query: query,
        examId: seg1,
        progressTab: state.progressTab
      };
    }
    if (seg0 === "progress") {
      var qTab = query.tab ? String(query.tab).toLowerCase() : "";
      var segTab = seg1 ? seg1.toLowerCase() : "";
      var ptab =
        (qTab && VALID_PROGRESS_TABS.indexOf(qTab) >= 0 && qTab) ||
        (segTab && VALID_PROGRESS_TABS.indexOf(segTab) >= 0 && segTab) ||
        "overview";
      return {
        view: "progress",
        studio: null,
        query: query,
        examId: null,
        progressTab: ptab
      };
    }
    var v = VALID_VIEWS.indexOf(seg0) >= 0 ? seg0 : "home";
    return { view: v, studio: null, query: query, examId: null, progressTab: state.progressTab };
  }

  function buildTargetHash(target) {
    var s = String(target || "").trim();
    if (!s) return "#/home";
    if (s.charAt(0) === "#") return s.charAt(1) === "/" ? s : "#/" + s.slice(1);
    return "#/" + s.replace(/^\/+/, "");
  }

  var WEBVIEW_DISMISS_KEY = "syfour_oet_webview_dismissed";

  function detectInAppWebView(ua) {
    var s = String(ua || "");
    if (!s) return false;
    if (
      /(?:^|[^A-Za-z0-9])(FBAN|FBAV|FB_IAB|FBIOS|FBSS|Instagram|TikTok|BytedanceWebview|musical_ly|WhatsApp|Viber)(?=$|[^A-Za-z0-9])/i.test(s) ||
      /(?:^|[^A-Za-z0-9])Line\//i.test(s)
    ) {
      return true;
    }
    if (/Android/i.test(s) && /;\s*wv\)/i.test(s) && !/HeadlessChrome/i.test(s)) {
      return true;
    }
    return false;
  }

  function syncWebViewBannerOffset() {
    var banner = document.getElementById("webviewMicBanner");
    var body = document.body;
    var inExam = Boolean(body && (body.classList.contains("exam-open") || body.classList.contains("exam-focus-mode")));
    var visible = Boolean(banner && !banner.classList.contains("hidden") && !inExam);
    if (body) body.classList.toggle("has-webview-banner", visible);
    if (visible) {
      var h = banner.offsetHeight || 0;
      document.documentElement.style.setProperty("--webview-banner-h", h + "px");
    } else {
      document.documentElement.style.setProperty("--webview-banner-h", "0px");
    }
  }

  function initWebViewMicBanner() {
    var banner = document.getElementById("webviewMicBanner");
    if (!banner) {
      syncWebViewBannerOffset();
      return;
    }
    var ua = (global.navigator && global.navigator.userAgent) || "";
    var dismissed = false;
    try {
      dismissed = Boolean(global.sessionStorage && global.sessionStorage.getItem(WEBVIEW_DISMISS_KEY) === "1");
    } catch (_e) {
      dismissed = false;
    }
    if (!detectInAppWebView(ua) || dismissed) {
      banner.classList.add("hidden");
      syncWebViewBannerOffset();
      return;
    }

    var isIOS = /iPhone|iPad|iPod/i.test(ua);
    var isAndroid = /Android/i.test(ua);
    var textEl = document.getElementById("webviewMicText");
    if (textEl) {
      if (isIOS) {
        textEl.innerHTML =
          "In-app browser blocks microphone &mdash; tap <strong>&#8943; &rarr; Open in Safari</strong> for Voice Roleplay.";
      } else {
        textEl.innerHTML =
          "Facebook/Instagram browser blocks microphone &mdash; tap <strong>&#8942; &rarr; Open in Chrome</strong> for Voice Roleplay.";
      }
    }

    var openChromeBtn = document.getElementById("btnWebviewOpenChrome");
    if (openChromeBtn) {
      var refreshOpenChromeIntent = function () {
        var loc = global.location || {};
        if (isAndroid && /^https?:$/i.test(String(loc.protocol || ""))) {
          var scheme = String(loc.protocol).replace(":", "");
          var intentUrl =
            "intent://" +
            String(loc.host || "") +
            String(loc.pathname || "") +
            String(loc.search || "") +
            "#Intent;scheme=" +
            scheme +
            ";package=com.android.chrome;S.browser_fallback_url=" +
            encodeURIComponent(String(loc.href || "")) +
            ";end";
          openChromeBtn.href = intentUrl;
          openChromeBtn.classList.remove("hidden");
        } else {
          openChromeBtn.setAttribute("href", "#");
          openChromeBtn.classList.add("hidden");
        }
      };
      refreshOpenChromeIntent();
      if (isAndroid && !openChromeBtn._oetHashBound && typeof global.addEventListener === "function") {
        openChromeBtn._oetHashBound = true;
        openChromeBtn._oetHashHandler = function () {
          if (banner.classList.contains("hidden")) return;
          refreshOpenChromeIntent();
        };
        global.addEventListener("hashchange", openChromeBtn._oetHashHandler);
      }
    }

    var copyBtn = document.getElementById("btnWebviewCopyLink");
    if (copyBtn) {
      var copyViaTextarea = function (text) {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        ta.style.pointerEvents = "none";
        document.body.appendChild(ta);
        var copied = false;
        try {
          ta.focus();
          ta.select();
          if (typeof ta.setSelectionRange === "function") {
            ta.setSelectionRange(0, text.length);
          }
          copied = Boolean(document.execCommand && document.execCommand("copy"));
        } catch (_e) {
          copied = false;
        } finally {
          if (ta.parentNode) ta.parentNode.removeChild(ta);
        }
        return copied;
      };
      copyBtn.onclick = function () {
        var url = String((global.location && global.location.href) || "");
        var notifyCopied = function () {
          showToast("Link copied — paste in Chrome or Safari", "ok");
        };
        var notifyCopyFailed = function () {
          showToast("Couldn't auto-copy — copy the address bar link and open in Chrome or Safari", "info");
        };
        var tryFallback = function () {
          if (copyViaTextarea(url)) notifyCopied();
          else notifyCopyFailed();
        };
        if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === "function") {
          global.navigator.clipboard
            .writeText(url)
            .then(notifyCopied)
            .catch(tryFallback);
        } else {
          tryFallback();
        }
      };
    }

    var dismissBtn = document.getElementById("btnWebviewDismiss");
    if (dismissBtn) {
      dismissBtn.onclick = function () {
        try {
          if (global.sessionStorage) global.sessionStorage.setItem(WEBVIEW_DISMISS_KEY, "1");
        } catch (_e) {}
        if (openChromeBtn && openChromeBtn._oetHashHandler && typeof global.removeEventListener === "function") {
          global.removeEventListener("hashchange", openChromeBtn._oetHashHandler);
          openChromeBtn._oetHashBound = false;
        }
        banner.classList.add("hidden");
        syncWebViewBannerOffset();
      };
    }

    banner.classList.remove("hidden");
    syncWebViewBannerOffset();
    if (typeof global.requestAnimationFrame === "function") {
      global.requestAnimationFrame(syncWebViewBannerOffset);
    }
  }

  function setExamOverlayVisible(active) {
    var ov = document.getElementById("examOverlay");
    if (ov) ov.classList.toggle("hidden", !active);
    document.body.classList.toggle("exam-open", Boolean(active));
    document.body.classList.toggle("exam-focus-mode", Boolean(active));
    syncWebViewBannerOffset();
    if (!active && typeof global.requestAnimationFrame === "function") {
      global.requestAnimationFrame(syncWebViewBannerOffset);
    }
  }

  function makeViewCtx(rootElOrId) {
    var el = typeof rootElOrId === "string" ? document.getElementById(rootElOrId) : rootElOrId;
    return Object.assign(Object.create(ctx), {
      rootEl: el || document.getElementById("main")
    });
  }

  function renderLoadingSkeleton(containerEl, label) {
    if (!containerEl) return;
    containerEl.innerHTML =
      '<div class="skeleton-card" aria-busy="true" aria-label="' +
      esc(label || "Loading") +
      '"><div class="skeleton skeleton-title"></div><div class="skeleton skeleton-line" style="width:82%;"></div><div class="skeleton skeleton-line" style="width:64%;"></div></div>';
  }

  function renderMissingModuleFallback(containerEl, title) {
    if (!containerEl) return;
    containerEl.innerHTML =
      '<div class="card"><h2 class="card-title">' +
      esc(title) +
      '</h2><p class="card-sub">View module is initializing — refresh if this persists.</p></div>';
  }

  function renderCurrentView() {
    var v = state.view;
    var hp = global.OetHomeProfileUI;
    var lrn = global.OetLearnUI;
    var ep = global.OetExamsProgressUI;

    if (v === "exam") {
      setExamOverlayVisible(true);
      if (ep && typeof ep.renderExamRunner === "function") {
        ep.renderExamRunner(state.examId, makeViewCtx("examStageInner"));
      } else {
        renderMissingModuleFallback(document.getElementById("examStageInner"), "Clinical Exam Runner");
      }
      return;
    }

    setExamOverlayVisible(false);

    if (v === "home") {
      var homeEl = document.getElementById("view-home");
      if (hp && typeof hp.renderHome === "function") hp.renderHome(makeViewCtx(homeEl));
      else renderMissingModuleFallback(homeEl, "Study Hub");
    } else if (v === "onboarding") {
      var onbEl = document.getElementById("view-onboarding");
      if (hp && typeof hp.renderOnboarding === "function") hp.renderOnboarding(makeViewCtx(onbEl));
      else renderMissingModuleFallback(onbEl, "Clinical Onboarding");
    } else if (v === "profile") {
      var profEl = document.getElementById("view-profile");
      if (hp && typeof hp.renderProfile === "function") hp.renderProfile(makeViewCtx(profEl));
      else renderMissingModuleFallback(profEl, "Profile & Settings");
    } else if (v === "learn") {
      var learnEl = document.getElementById("view-learn");
      if (!state.learnCatalog) {
        renderLoadingSkeleton(learnEl, "Loading Learn Studio");
        ensureLearnCatalog()
          .then(function () {
            if (state.view === "learn") renderCurrentView();
          })
          .catch(function (err) {
            if (learnEl) {
              learnEl.innerHTML = '<div class="alert alert-red">' + esc((err && err.message) || "Failed to load Learn Studio.") + "</div>";
            }
          });
        return;
      }
      if (state.studio) {
        if (lrn && typeof lrn.renderStudio === "function") lrn.renderStudio(state.studio, makeViewCtx(learnEl));
        else renderMissingModuleFallback(learnEl, "Learn Studio");
      } else {
        if (lrn && typeof lrn.renderLearnHub === "function") lrn.renderLearnHub(makeViewCtx(learnEl));
        else renderMissingModuleFallback(learnEl, "Learn Studio Hub");
      }
    } else if (v === "exams") {
      var examsEl = document.getElementById("view-exams");
      if (!state.examCatalog) {
        renderLoadingSkeleton(examsEl, "Loading Exam Center");
        ensureExamCatalog()
          .then(function () {
            if (state.view === "exams") renderCurrentView();
          })
          .catch(function (err) {
            if (examsEl) {
              examsEl.innerHTML = '<div class="alert alert-red">' + esc((err && err.message) || "Failed to load Exam Center.") + "</div>";
            }
          });
        return;
      }
      if (ep && typeof ep.renderExamCenter === "function") ep.renderExamCenter(makeViewCtx(examsEl));
      else renderMissingModuleFallback(examsEl, "Exam Center");
    } else if (v === "progress") {
      var progEl = document.getElementById("view-progress");
      if (ep && typeof ep.renderProgress === "function") ep.renderProgress(makeViewCtx(progEl));
      else renderMissingModuleFallback(progEl, "Clinical Progress");
    }
  }

  function applyParsedRoute(parsed, opts) {
    var o = opts && typeof opts === "object" ? opts : {};
    if (!parsed || parsed.skip) return;

    var prevView = state.view;
    var prevStudio = state.studio;
    var nextView = parsed.view || "home";
    if (
      (prevView === "learn" && nextView !== "learn") ||
      (prevView === "learn" && nextView === "learn" && prevStudio !== parsed.studio)
    ) {
      try {
        if (global.OetAudioEngine && typeof global.OetAudioEngine.stopAll === "function") global.OetAudioEngine.stopAll();
        else if (global.OetAudioEngine && typeof global.OetAudioEngine.stop === "function") global.OetAudioEngine.stop();
      } catch (_e) {}
    }
    if (prevView === "progress" && nextView !== "progress") {
      try {
        if (global.OetExamsProgressUI && typeof global.OetExamsProgressUI.cancelSprintVoiceWork === "function") {
          global.OetExamsProgressUI.cancelSprintVoiceWork();
        }
      } catch (_e) {}
    }

    state.view = nextView;
    state.studio = nextView === "learn" ? parsed.studio : null;
    state.activeLearnSession = state.studio;
    state.studioQuery = nextView === "learn" ? parsed.query || {} : null;
    state.routeQuery = parsed.query || {};
    if (parsed.query && parsed.query.ref) {
      var hashRef = normalizeAffiliateCode(parsed.query.ref);
      if (hashRef) writeStorage(AFFILIATE_REF_KEY, hashRef);
    }
    state.examId = nextView === "exam" ? parsed.examId : null;
    if (nextView === "progress" && parsed.progressTab) state.progressTab = parsed.progressTab;
    syncUiModeClass();

    var visibleSection = nextView === "exam" ? "exams" : nextView;
    document.querySelectorAll(".view-section").forEach(function (sec) {
      var on = sec.id === "view-" + visibleSection;
      sec.classList.toggle("hidden", !on);
      sec.classList.toggle("active", on);
    });

    var activeSubtest = String((parsed.query && parsed.query.subtest) || "").toLowerCase();
    document.querySelectorAll(".nav-item, .mobile-nav-btn, #btnOpenProfile, #btnMobileProfile").forEach(function (btn) {
      var target = btn.dataset.view || btn.dataset.nav || "";
      var btnSub = btn.dataset.subtest || "";
      var on = false;
      if (btnSub) {
        if (visibleSection === "exams") {
          if (btnSub === "lr") on = activeSubtest === "lr" || activeSubtest === "reading" || activeSubtest === "listening";
          else on = activeSubtest === btnSub;
        }
      } else {
        on = target === visibleSection;
      }
      btn.classList.toggle("active", on);
      if (on) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });

    var titles = {
      home: "Study Hub",
      learn: state.studio ? "Learn Studio" : "Learn Hub",
      exams: "Exam Center",
      exam: "Exam Simulator",
      progress: "Progress",
      profile: "Profile & Settings",
      onboarding: "Clinical Setup"
    };
    document.title = "Syfour Prep — OET AI · " + (titles[nextView] || "Study Hub");

    if (!o.skipRender) renderCurrentView();
    if (prevView !== nextView && nextView !== "exam") {
      try {
        global.scrollTo({ top: 0, behavior: "instant" });
      } catch (_e) {}
    }
  }

  function hasUnsavedActiveExam() {
    var ep = global.OetExamsProgressUI;
    return Boolean(ep && typeof ep.hasUnsavedActiveExam === "function" && ep.hasUnsavedActiveExam());
  }

  var _suppressHashChange = false;
  async function navigate(hashOrView, opts) {
    var o = opts && typeof opts === "object" ? opts : {};
    var nextHash = buildTargetHash(hashOrView);
    if (o.focus) state.profileFocusSection = o.focus;
    if (nextHash === "#/progress" && o.tab && VALID_PROGRESS_TABS.indexOf(o.tab) >= 0) {
      nextHash = "#/progress/" + o.tab;
    }
    if (nextHash === "#/learn" && o.studio) {
      nextHash = "#/learn/" + normalizeStudioSlug(o.studio);
      if (o.node) nextHash += "?node=" + encodeURIComponent(o.node);
    }
    var parsed = parseHashInfo(nextHash);

    if (
      state.view === "exam" &&
      parsed.view !== "exam" &&
      hasUnsavedActiveExam() &&
      !o.forceLeaveExam
    ) {
      var ok = await showConfirm({
        title: "Leave active exam?",
        body: "Your exam timer is active. Save & Pause inside the exam or confirm to exit.",
        confirmText: "Leave Exam",
        cancelText: "Keep Working",
        tone: "amber"
      });
      if (!ok) return false;
      if (global.OetExamsProgressUI && typeof global.OetExamsProgressUI.closeExamOverlay === "function") {
        global.OetExamsProgressUI.closeExamOverlay();
      }
      setExamOverlayVisible(false);
    }

    if (global.location && global.location.hash !== nextHash) {
      try {
        _suppressHashChange = true;
        if (o.replace && global.history && global.history.replaceState) {
          global.history.replaceState(null, "", nextHash);
        } else {
          global.location.hash = nextHash;
        }
      } finally {
        setTimeout(function () {
          _suppressHashChange = false;
        }, 0);
      }
    }
    applyParsedRoute(parsed);
    return true;
  }

  function wireShellNavigation() {
    document.querySelectorAll(".nav-item, .mobile-nav-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!hasUnsavedActiveExam() && global.OetExamsProgressUI && typeof global.OetExamsProgressUI.clearActiveExamReport === "function") {
          global.OetExamsProgressUI.clearActiveExamReport();
        }
        if (btn.dataset.hash) {
          navigate(btn.dataset.hash);
          return;
        }
        var target = btn.dataset.view || btn.dataset.nav || "home";
        navigate("#/" + target);
      });
    });
    document.getElementById("btnOpenProfile")?.addEventListener("click", function () {
      navigate("#/profile");
    });
    document.getElementById("btnMobileProfile")?.addEventListener("click", function () {
      navigate("#/profile");
    });
  }

  function wireKeyboardAndHistoryListeners() {
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        var isVisible = function (id) {
          var el = document.getElementById(id);
          return Boolean(el && !el.classList.contains("hidden"));
        };
        if (isVisible("bugSnipOverlay")) {
          ev.preventDefault();
          document.getElementById("btnSnipCancel")?.click();
          return;
        }
        if (isVisible("bugReportModal")) {
          ev.preventDefault();
          closeBugModal();
          return;
        }
        if (isVisible("paywallModal")) {
          ev.preventDefault();
          closePaywallModal();
          return;
        }
        if (isVisible("heldOutCheckModal")) {
          ev.preventDefault();
          closeHeldOutCheckModal();
          return;
        }
        if (isVisible("authModal")) {
          ev.preventDefault();
          closeAuthModal(true);
          return;
        }
        if (isVisible("guideDrawer")) {
          ev.preventDefault();
          closeKnowledgeDrawer();
        }
      }
    });

    var _hashChangeSeq = 0;
    global.addEventListener("hashchange", async function () {
      if (_suppressHashChange) return;
      var mySeq = ++_hashChangeSeq;
      var parsed = parseHashInfo(global.location.hash);
      if (state.view === "exam" && parsed.view !== "exam" && hasUnsavedActiveExam()) {
        var ok = await showConfirm({
          title: "Leave active exam?",
          body: "Your exam timer is still running. Save & Pause inside the exam or confirm to exit.",
          confirmText: "Leave Exam",
          cancelText: "Keep Working",
          tone: "amber"
        });
        if (mySeq !== _hashChangeSeq) return;
        if (!ok) {
          _suppressHashChange = true;
          try {
            global.history.replaceState(null, "", "#/exam/" + (state.examId || ""));
          } catch (_e) {}
          setTimeout(function () {
            _suppressHashChange = false;
          }, 0);
          return;
        }
        if (global.OetExamsProgressUI && typeof global.OetExamsProgressUI.closeExamOverlay === "function") {
          global.OetExamsProgressUI.closeExamOverlay();
        }
        setExamOverlayVisible(false);
      } else if (parsed.view !== "exam") {
        if (global.OetExamsProgressUI && typeof global.OetExamsProgressUI.closeExamOverlay === "function") {
          global.OetExamsProgressUI.closeExamOverlay();
        }
      }
      applyParsedRoute(parsed);
    });

    global.addEventListener("beforeunload", function (ev) {
      if (hasUnsavedActiveExam()) {
        ev.preventDefault();
        ev.returnValue = "";
      }
    });

    global.addEventListener("resize", syncWebViewBannerOffset);

    if (global.visualViewport) {
      var updateVvh = function () {
        document.documentElement.style.setProperty("--vvh", Math.round(global.visualViewport.height) + "px");
      };
      updateVvh();
      global.visualViewport.addEventListener("resize", updateVvh);
    }
  }

  // ---------- 2-Track ?flow= Entry Parser & Boot Sequence ----------
  function normalizeAccentParam(raw) {
    if (!raw) return null;
    var s = String(raw).trim().toLowerCase();
    if (s === "en-au" || s === "au" || s === "australian" || s === "australia") return "en-AU";
    if (s === "en-gb" || s === "gb" || s === "uk" || s === "british") return "en-GB";
    if (s === "en-us" || s === "us" || s === "ca" || s === "american" || s === "canada") return "en-US";
    return null;
  }

  function parseEntryFlow() {
    var search = (global.location && global.location.search) || "";
    var hash = (global.location && global.location.hash) || "";
    var sp = new URLSearchParams(search.replace(/^\?/, ""));
    var hp = new URLSearchParams("");
    var qIdx = hash.indexOf("?");
    if (qIdx >= 0) hp = new URLSearchParams(hash.slice(qIdx + 1));
    else if (/^#(?:code|error|error_description|access_token)=/i.test(hash)) hp = new URLSearchParams(hash.replace(/^#/, ""));

    function pick(key) {
      var v = sp.get(key);
      if (v != null && String(v).trim() !== "") return String(v).trim();
      var hv = hp.get(key);
      if (hv != null && String(hv).trim() !== "") return String(hv).trim();
      return null;
    }

    var rawFlow = pick("flow");
    var flow = rawFlow ? rawFlow.toLowerCase().replace(/_/g, "-") : null;
    var rawTarget = pick("target") || pick("regulator");
    var rawProf = pick("profession");
    var accent = normalizeAccentParam(pick("accent"));

    var affiliateRef = normalizeAffiliateCode(pick("ref"));
    if (affiliateRef) {
      writeStorage(AFFILIATE_REF_KEY, affiliateRef);
    }
    var rawStripeCheckout = pick("stripe_checkout");
    var stripeCheckout = rawStripeCheckout ? String(rawStripeCheckout).toLowerCase() : null;
    var stripeRef = pick("stripe_ref");

    var utm = {
      source: pick("utm_source"),
      medium: pick("utm_medium"),
      campaign: pick("utm_campaign"),
      content: pick("utm_content")
    };

    var entry = {
      flow: flow,
      preset: (flow && FLOW_PRESETS[flow]) || null,
      target: rawTarget ? rawTarget.toLowerCase() : null,
      profession: rawProf === "nursing" || rawProf === "medicine" ? rawProf : null,
      accent: accent,
      affiliateRef: affiliateRef,
      stripeCheckout: stripeCheckout,
      stripeRef: stripeRef,
      item: pick("item"),
      node: pick("node"),
      utm: utm,
      oauthCode: pick("code"),
      oauthError: pick("error_description") || pick("error") || null
    };

    if (entry.flow) {
      state.entryFlow = entry;
      state.entryMode = "ad";
      state.guestExploreOrigin = entry.preset && entry.preset.track === "feature" ? "flow" : "home";
      try {
        global.sessionStorage.setItem(ENTRY_META_STORAGE_KEY, JSON.stringify(entry));
      } catch (_e) {}
    } else {
      try {
        var restored = JSON.parse(global.sessionStorage.getItem(ENTRY_META_STORAGE_KEY) || "null");
        if (restored && restored.flow) state.entryFlow = restored;
      } catch (_e) {}
    }

    if (entry.accent) {
      state.accent = entry.accent;
      state.preferredAccent = entry.accent;
      writeStorage(ACCENT_KEY, entry.accent);
    }
    return entry;
  }

  async function launchQuickFlowExam(subtest) {
    try {
      var started = await api("/api/v1/exams/start", {
        method: "POST",
        body: { subtest: subtest, mode: "quick" }
      });
      if (started && started.session && started.session.id) {
        await navigate("#/exam/" + started.session.id, { replace: true });
        return true;
      }
    } catch (err) {
      if (err && (err.handledPaywall || err.handledAuthPrompt || err.handledDeviceLimit)) return false;
    }
    await navigate("#/exams", { replace: true });
    return false;
  }

  async function resolveInitialRoute(entry, oauthResult) {
    if (oauthResult && oauthResult.handled && oauthResult.ok) return;

    var rawHash = (global.location && global.location.hash) || "";
    var cleanHash = rawHash.replace(/^#\/?/, "").split("?")[0].trim();
    if (cleanHash && cleanHash !== "home") {
      applyParsedRoute(parseHashInfo(rawHash));
      return;
    }

    if (entry && entry.flow) {
      var preset = entry.preset;
      if (preset && preset.quickExam) {
        await launchQuickFlowExam(preset.quickExam);
        return;
      }
      if (preset && preset.studio) {
        var qs = entry.node ? "?node=" + encodeURIComponent(entry.node) : entry.item ? "?item=" + encodeURIComponent(entry.item) : "";
        await navigate("#/learn/" + preset.studio + qs, { replace: true });
        return;
      }
      if (FLOW_PRESETS[entry.flow] && FLOW_PRESETS[entry.flow].track === "bundle") {
        await navigate("#/home", { replace: true });
        return;
      }
      // Unknown feature slug gracefully maps to matching studio or Learn Hub
      var mappedStudio = normalizeStudioSlug(entry.flow);
      if (["pronunciation", "dictation", "writing-craft", "jargon", "reading-traps", "clinical-cycles"].indexOf(mappedStudio) >= 0) {
        await navigate("#/learn/" + mappedStudio, { replace: true });
        return;
      }
      await navigate("#/home", { replace: true });
      return;
    }

    var d = state.dashboard || {};
    var stu = d.student || d.profile || null;
    var hasHistory =
      (Array.isArray(d.recentAttempts) && d.recentAttempts.length > 0) ||
      (Array.isArray(d.recentDrills) && d.recentDrills.length > 0);
    var onboardingDone = Boolean(stu && (stu.onboardingComplete || stu.onboardingCompletedAt));
    var prompted = readStorage(ONBOARDING_PROMPT_KEY, "") === "1";

    if (!isPhase1Nursing() && !cleanHash && !onboardingDone && !hasHistory && !prompted) {
      writeStorage(ONBOARDING_PROMPT_KEY, "1");
      await navigate("#/onboarding", { replace: true });
      return;
    }

    await navigate(rawHash || "#/home", { replace: true });
  }

  function buildGuestPresetPatch(entry) {
    if (!isGuestUser() || !entry || !(entry.flow || entry.target || entry.profession || entry.accent)) {
      return null;
    }
    var p = entry.preset || {};
    var patch = {};
    if (entry.flow) patch.acquisitionFlow = entry.flow;
    if (entry.utm && Object.values(entry.utm).some(Boolean)) patch.acquisitionUtm = entry.utm;
    if (entry.profession || p.profession) patch.profession = entry.profession || p.profession;
    if (entry.target || p.targetRegulator) patch.targetRegulator = entry.target || p.targetRegulator;
    if (entry.accent || p.preferredAccent) patch.preferredAccent = entry.accent || p.preferredAccent;
    return Object.keys(patch).length > 0 ? patch : null;
  }

  function applyLocalGuestPresetPatch(patch) {
    if (!patch) return;
    if (patch.profession) {
      state.profession = patch.profession;
      writeStorage(PROF_KEY, patch.profession);
    }
    if (patch.targetRegulator) {
      state.targetRegulator = patch.targetRegulator;
      writeStorage(REG_KEY, patch.targetRegulator);
    }
    if (patch.preferredAccent) {
      state.accent = patch.preferredAccent;
      state.preferredAccent = patch.preferredAccent;
      writeStorage(ACCENT_KEY, patch.preferredAccent);
    }
  }

  async function boot() {
    initWebViewMicBanner();
    if (hasV2ModeQueryParam()) {
      state.config.uiMode = "v2_full";
    }
    syncUiModeClass();
    var entry = parseEntryFlow();
    if (entry.stripeCheckout || entry.stripeRef) {
      stripStripeCheckoutParams();
    }
    configureAudioEngine();
    wireShellNavigation();
    bindAuthModal();
    bindPaywallModal();
    wireDrawerAndHeldOutModals();
    wireBugModal();
    wireKeyboardAndHistoryListeners();
    syncShellChrome();

    var rawHash = (global.location && global.location.hash) || "";
    var cleanHash = rawHash.replace(/^#\/?/, "").split("?")[0].trim();
    var firstSeg = cleanHash ? cleanHash.split("/").filter(Boolean)[0].toLowerCase() : "";
    var parsedInitialHash = parseHashInfo(rawHash);
    var hasValidHashRoute =
      !parsedInitialHash.skip &&
      Boolean(firstSeg) &&
      (VALID_VIEWS.indexOf(firstSeg) >= 0 || (firstSeg === "exam" && Boolean(parsedInitialHash.examId)));

    if (hasValidHashRoute) {
      applyParsedRoute(parsedInitialHash, { skipRender: true });
      var skeletonLabels = {
        home: "Loading Study Hub",
        learn: "Loading Learn Studio",
        exams: "Loading Exam Center",
        progress: "Loading Clinical Progress",
        profile: "Loading Profile & Settings",
        onboarding: "Loading Clinical Setup"
      };
      if (parsedInitialHash.view === "exam") {
        setExamOverlayVisible(true);
        renderLoadingSkeleton(document.getElementById("examStageInner"), "Loading Clinical Exam Simulator");
      } else {
        renderLoadingSkeleton(
          document.getElementById("view-" + parsedInitialHash.view),
          skeletonLabels[parsedInitialHash.view] || "Loading Syfour Prep"
        );
      }
    }

    var loadConfig = function () {
      return api("/api/v1/config", { skipLearner: true })
        .then(function (cfg) {
          state.config = Object.assign({}, state.config, cfg || {});
          if (hasV2ModeQueryParam()) state.config.uiMode = "v2_full";
          syncUiModeClass();
          if (cfg && cfg.audioCdnBase) configureAudioEngine(cfg.audioCdnBase);
        })
        .catch(function () {});
    };

    var hasOAuthCallback = Boolean(entry.oauthCode || entry.oauthError || /access_token=/i.test(rawHash));
    var oauthResult = { handled: false };

    if (hasOAuthCallback) {
      await loadConfig();
      oauthResult = await handleOAuthCallback(entry).catch(function () {
        return { handled: false };
      });
      var postAuthPatch = buildGuestPresetPatch(entry);
      try {
        if (postAuthPatch) {
          applyLocalGuestPresetPatch(postAuthPatch);
          await api("/api/v1/profile", { method: "PATCH", body: postAuthPatch }).catch(function () {});
        }
        await refreshDashboard();
      } catch (_err) {
        showToast("Couldn't reach the server right now. Check your connection.", "err");
      }
    } else {
      var guestPresetPatch = buildGuestPresetPatch(entry);
      if (guestPresetPatch) {
        applyLocalGuestPresetPatch(guestPresetPatch);
        await loadConfig();
        try {
          await api("/api/v1/profile", { method: "PATCH", body: guestPresetPatch }).catch(function () {});
          await refreshDashboard();
        } catch (_err) {
          showToast("Couldn't reach the server right now. Check your connection.", "err");
        }
      } else {
        try {
          await Promise.all([loadConfig(), refreshDashboard()]);
        } catch (_err) {
          showToast("Couldn't reach the server right now. Check your connection.", "err");
        }
      }
    }

    await resolveInitialRoute(entry, oauthResult);
    if (entry && entry.stripeCheckout === "success") {
      showToast("Payment received — activating your pass…", "ok");
      var hadPassBefore = Boolean(
        state.dashboard &&
          state.dashboard.access &&
          (state.dashboard.access.isPaid || state.dashboard.access.activePass || state.dashboard.access.hasActivePass)
      );
      refreshDashboard().catch(function () {});
      setTimeout(function () {
        refreshDashboard()
          .then(function (d) {
            var hasPassNow = Boolean(
              d && d.access && (d.access.isPaid || d.access.activePass || d.access.hasActivePass)
            );
            if (!hadPassBefore && hasPassNow) {
              showToast("Your 90-Day OET Nursing Mastery Pass is now active!", "ok");
            }
          })
          .catch(function () {});
      }, 2000);
    } else if (entry && entry.stripeCheckout === "cancel") {
      showToast("International checkout cancelled — you can retry anytime.", "info");
    }
    if (!isPhase1Nursing()) {
      setTimeout(function () {
        ensureLearnCatalog().catch(function () {});
      }, 600);
    }
  }

  // ---------- Unified Host Context Object ----------
  var ctx = {
    rootEl: document.getElementById("view-home"),
    state: state,
    navigate: navigate,
    api: api,
    refreshDashboard: refreshDashboard,
    ensureLearnCatalog: ensureLearnCatalog,
    ensureExamCatalog: ensureExamCatalog,
    updateProfile: updateProfile,
    awardXp: awardXp,
    makeEvidenceId: makeEvidenceId,
    showConfirm: showConfirm,
    showToast: showToast,
    openBugModal: openBugModal,
    promptSaveProgress: promptSaveProgress,
    openAuthModal: openAuthModal,
    openPaywallModal: openPaywallModal,
    closePaywallModal: closePaywallModal,
    isPhase1Nursing: isPhase1Nursing,
    getDeviceId: getOrMintDeviceId,
    getStoredAffiliateCode: getStoredAffiliateCode,
    startGoogleSignIn: startGoogleSignIn,
    sendEmailOtp: sendEmailOtp,
    adoptAuthenticatedSession: adoptAuthenticatedSession,
    verifyEmailOtp: verifyEmailOtp,
    resendEmailOtp: resendEmailOtp,
    signOut: signOut,
    getDefaultAccent: getDefaultAccent,
    openKnowledgeDrawer: openKnowledgeDrawer,
    openHeldOutCheckModal: openHeldOutCheckModal,
    // Convenience shared helpers
    esc: esc,
    icon: icon,
    announce: announce,
    telEmit: telEmit,
    withBusy: withBusy,
    setLearnerId: setLearnerId,
    getAuthConfig: getAuthConfig,
    syncShellChrome: syncShellChrome,
    closeKnowledgeDrawer: closeKnowledgeDrawer,
    closeHeldOutCheckModal: closeHeldOutCheckModal,
    closeAuthModal: closeAuthModal,
    signInWithEmailPassword: signInWithEmailPassword
  };
  Object.defineProperty(ctx, "config", { enumerable: true, get: function () { return state.config; } });
  Object.defineProperty(ctx, "dashboard", { enumerable: true, get: function () { return state.dashboard; } });
  Object.defineProperty(ctx, "learnCatalog", { enumerable: true, get: function () { return state.learnCatalog; } });
  Object.defineProperty(ctx, "examCatalog", { enumerable: true, get: function () { return state.examCatalog; } });
  Object.defineProperty(ctx, "learnerId", { enumerable: true, get: function () { return LEARNER_ID; } });
  Object.defineProperty(ctx, "isGuest", { enumerable: true, get: function () { return isGuestUser(); } });

  global.OetApp = {
    version: APP_VERSION,
    state: state,
    ctx: ctx,
    navigate: navigate,
    refreshDashboard: refreshDashboard,
    ensureLearnCatalog: ensureLearnCatalog,
    ensureExamCatalog: ensureExamCatalog,
    updateProfile: updateProfile,
    awardXp: awardXp,
    makeEvidenceId: makeEvidenceId,
    showConfirm: showConfirm,
    showToast: showToast,
    openBugModal: openBugModal,
    openAuthModal: openAuthModal,
    openPaywallModal: openPaywallModal,
    closePaywallModal: closePaywallModal,
    isPhase1Nursing: isPhase1Nursing,
    getDeviceId: getOrMintDeviceId,
    getStoredAffiliateCode: getStoredAffiliateCode,
    openKnowledgeDrawer: openKnowledgeDrawer,
    openHeldOutCheckModal: openHeldOutCheckModal,
    detectInAppWebView: detectInAppWebView,
    syncWebViewBannerOffset: syncWebViewBannerOffset
  };

  boot();
})(window);
