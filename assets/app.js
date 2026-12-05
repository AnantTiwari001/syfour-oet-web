/**
 * Syfour Prep — OET AI Frontend Application Shell
 * Coordinates 3 clean student spaces: Study Hub, Learn Studio, and Exam Center.
 */
import { createExamCenter } from "./exams.js";
import { createLearnStudio, esc } from "./learn.js";

const GUEST_KEY = "syfour_oet_guest_id";
const REG_KEY = "syfour_oet_regulator";
const TOKEN_KEY = "syfour_oet_session_token";
const API_BASE = ((window.SYFOUR_OET_CONFIG && window.SYFOUR_OET_CONFIG.apiBase) || "").replace(/\/+$/, "");

function getGuestId() {
  let id = localStorage.getItem(GUEST_KEY);
  if (!id || !/^[a-z0-9_-]{4,40}$/i.test(id)) {
    id = `stu_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(GUEST_KEY, id);
  }
  return id;
}

async function api(url, opts = {}) {
  const guestId = getGuestId();
  const isPost = opts.method && opts.method !== "GET";
  const headers = { ...(opts.headers ?? {}) };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token && !headers["Authorization"]) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  let body = opts.body;
  if (isPost && body && typeof body === "object") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify({ learner: guestId, ...body });
  }
  const sep = url.includes("?") ? "&" : "?";
  const relUrl = !isPost ? `${url}${sep}learner=${encodeURIComponent(guestId)}` : url;
  const finalUrl = /^https?:\/\//i.test(relUrl) ? relUrl : `${API_BASE}${relUrl}`;
  const res = await fetch(finalUrl, {
    method: opts.method ?? "GET",
    headers,
    body,
    credentials: API_BASE ? "omit" : "same-origin"
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data;
}

let dashboardData = null;
let authMode = "register"; // register | login | profile

const learnStudio = createLearnStudio({
  api,
  onDataChanged: () => refreshDashboard()
});

const examCenter = createExamCenter({
  api,
  onDataChanged: async () => {
    await refreshDashboard();
    await learnStudio.refresh();
  },
  onOpenMistakeClinic: () => {
    switchSpace("learn");
    learnStudio.setTrainer("mistakes");
  }
});

function switchSpace(space) {
  document.querySelectorAll(".space-tab").forEach((b) => b.classList.toggle("active", b.dataset.space === space));
  document.querySelectorAll(".space-panel").forEach((p) => p.classList.toggle("active", p.id === `space-${space}`));
}

function trainerForNode(node) {
  if (node.startsWith("writing-")) return "writing-craft";
  if (node.startsWith("speaking-")) return "pronunciation";
  if (node.startsWith("reading-")) return "reading-traps";
  if (node.startsWith("listening-")) return "dictation";
  return "lessons";
}

function subtestForNode(node) {
  if (node.startsWith("writing-")) return "writing";
  if (node.startsWith("speaking-")) return "speaking";
  if (node.startsWith("reading-")) return "reading";
  if (node.startsWith("listening-")) return "listening";
  return "reading";
}

async function refreshDashboard() {
  const regSelect = document.getElementById("hub-regulator-select");
  const savedReg = localStorage.getItem(REG_KEY) || "au_ahpra";
  const regQuery = dashboardData?.authenticated ? "" : `&regulator=${encodeURIComponent(regSelect?.value || savedReg)}`;
  dashboardData = await api(`/api/v1/dashboard?t=${Date.now()}${regQuery}`);
  renderStudyHub();
}

function renderStudyHub() {
  if (!dashboardData) return;
  const { authenticated, student, studyPlan, recentAttempts, openMistakesCount, recentMistakes, recentDrills, inProgressExams } = dashboardData;

  const resumeCard = document.getElementById("hub-resume-card");
  const resumeList = document.getElementById("hub-resume-list");
  const resumeCount = document.getElementById("hub-resume-count");
  if (resumeCard && resumeList) {
    const saved = inProgressExams ?? [];
    resumeCard.classList.toggle("hidden", saved.length === 0);
    if (resumeCount) resumeCount.textContent = `${saved.length} saved`;
    resumeList.innerHTML = saved
      .slice(0, 3)
      .map((ex) => `
        <div class="card-soft row-between" style="margin-bottom:6px;">
          <div>
            <span class="pill ${ex.mode === "full" ? "red" : ""}">${esc(ex.mode.toUpperCase())} ${esc(ex.subtest.toUpperCase())}</span>
            <strong class="small" style="margin-left:6px;">Phase: ${esc(ex.currentPhase.replace(/_/g, " "))}</strong>
          </div>
          <button class="btn btn-primary btn-sm" data-resume-exam="${esc(ex.id)}">Resume Exam &rarr;</button>
        </div>
      `)
      .join("");
    resumeList.querySelectorAll("[data-resume-exam]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchSpace("exams");
        examCenter.resumeExam(btn.dataset.resumeExam);
      });
    });
  }

  const authBtn = document.getElementById("btn-auth-open");
  const regPill = document.getElementById("header-regulator-pill");
  const regSelect = document.getElementById("hub-regulator-select");
  const greeting = document.getElementById("hub-greeting");

  if (authenticated && student) {
    authBtn.textContent = `${student.name.split(" ")[0]} · Profile`;
    greeting.textContent = `Welcome back, ${student.name.split(" ")[0]}!`;
    if (regSelect) regSelect.value = student.targetRegulator;
  } else {
    authBtn.textContent = "Sign In / Setup";
    greeting.textContent = "Welcome to Syfour Prep — OET AI";
    if (regSelect) regSelect.value = studyPlan.regulator.id;
  }

  const dailyMinutes = student?.dailyMinutes ?? 30;
  const readyPct = Math.round(((studyPlan.readySubtests ?? 0) / 4) * 100);
  const daysUntil = studyPlan.daysUntilExam;
  const reviewsCount = studyPlan.dayPlan?.reviews?.length ?? 0;
  const freshCount = studyPlan.dayPlan?.fresh?.length ?? 0;

  regPill.textContent = studyPlan.regulator.label.split("(")[0].trim();
  document.getElementById("hub-regulator-note").textContent = studyPlan.regulator.note;
  document.getElementById("hub-readiness-pct").textContent = `${readyPct}% Ready (${studyPlan.readySubtests}/4)`;
  document.getElementById("hub-daily-budget").textContent = `${dailyMinutes} min/day${daysUntil !== null && daysUntil !== undefined ? ` · ${daysUntil}d to exam` : ""}`;
  document.getElementById("hub-plan-summary").textContent =
    reviewsCount > 0 || freshCount > 0
      ? `Today's ${dailyMinutes}-min plan: ${reviewsCount} spaced review(s) + ${freshCount} fresh skill(s) prioritized for ${studyPlan.regulator.label}.`
      : `Pick any skill below to begin your personalized ${studyPlan.regulator.label} study queue.`;

  // 4-Subtest Regulator Scorecards
  const subtestOrder = ["listening", "reading", "writing", "speaking"];
  const cardsEl = document.getElementById("hub-scorecards");
  cardsEl.innerHTML = subtestOrder
    .map((key) => studyPlan.readiness?.[key])
    .filter(Boolean)
    .map((s) => {
      const score = s.latestScore;
      const pct = score !== null ? Math.min(100, Math.round((score / 500) * 100)) : 0;
      const targetPct = Math.min(100, Math.max(0, Math.round((s.targetScore / 500) * 100)));
      const statusText = score === null ? "Not tested yet" : s.passed ? "Target Met!" : `${s.gapToTarget} pts to ${s.targetScore}`;
      return `
        <div class="subtest-card">
          <div class="row-between">
            <strong style="text-transform:capitalize;">${esc(s.subtest)}</strong>
            <span class="pill ${s.passed ? "green" : score !== null ? "amber" : "neutral"}">Target ${s.targetScore}</span>
          </div>
          <div class="subtest-score">${score !== null ? score : "—"}<span class="muted small" style="font-weight:600;"> / 500</span></div>
          <div class="progress-track" title="Scale 0–500 · Target ${s.targetScore}">
            <div class="progress-fill ${s.passed ? "pass" : score !== null ? "warn" : ""}" style="width:${pct}%"></div>
            <div class="target-marker" style="left:${targetPct}%" title="Regulator pass mark: ${s.targetScore}/500"></div>
          </div>
          <div class="row-between">
            <span class="muted small tabular">${esc(statusText)}</span>
            <button class="btn btn-outline btn-sm" data-quick-subtest="${esc(s.subtest)}">Quick Mock</button>
          </div>
        </div>
      `;
    })
    .join("");

  cardsEl.querySelectorAll("[data-quick-subtest]").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchSpace("exams");
      examCenter.setMode("quick");
      examCenter.launchExam(btn.dataset.quickSubtest, "quick");
    });
  });

  // Today's Study Queue (from root/ allocateDay + offerSlate)
  const skillsById = new Map((studyPlan.nextPractice?.skills ?? []).map((sk) => [sk.id, sk]));
  const queueItems = [
    ...(studyPlan.dayPlan?.reviews ?? []).map((node) => ({
      node,
      kind: "review",
      minutes: 6,
      title: skillsById.get(node)?.title ?? node.replace(/-/g, " "),
      reason: "Due for spaced recall so you retain this clinical skill before exam day."
    })),
    ...(studyPlan.dayPlan?.fresh ?? []).map((node) => ({
      node,
      kind: "fresh",
      minutes: 10,
      title: skillsById.get(node)?.title ?? node.replace(/-/g, " "),
      reason: "Recommended next pillar on your OET knowledge graph."
    }))
  ];
  if (!queueItems.length && studyPlan.nextPractice?.skills?.length) {
    for (const sk of studyPlan.nextPractice.skills.slice(0, 3)) {
      queueItems.push({
        node: sk.id,
        kind: "fresh",
        minutes: 10,
        title: sk.title,
        reason: sk.status === "not_started" ? "Start with a quick diagnostic or focused Learn Studio trainer." : `Current mastery ${Math.round((sk.mastery ?? 0) * 100)}% — keep pushing toward Grade B.`
      });
    }
  }

  const queueEl = document.getElementById("hub-queue-list");
  if (!queueItems.length) {
    queueEl.innerHTML = `<div class="muted small">Complete a quick diagnostic or drill to unlock personalized spaced reviews.</div>`;
  } else {
    queueEl.innerHTML = queueItems
      .slice(0, 4)
      .map((item) => `
        <div class="queue-item">
          <div class="row-between" style="margin-bottom:5px;">
            <strong class="small">${esc(item.title)}</strong>
            <span class="pill ${item.kind === "review" ? "amber" : "blue"}">${esc(item.kind)} · ${item.minutes}m</span>
          </div>
          <div class="muted small" style="margin-bottom:8px;">${esc(item.reason)}</div>
          <div class="row">
            <button class="btn btn-primary btn-sm" data-queue-learn="${esc(item.node)}">Practice in Learn Studio</button>
            <button class="btn btn-outline btn-sm" data-queue-exam="${esc(item.node)}">Quick Test</button>
          </div>
        </div>
      `)
      .join("");
    queueEl.querySelectorAll("[data-queue-learn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchSpace("learn");
        learnStudio.setTrainer(trainerForNode(btn.dataset.queueLearn));
      });
    });
    queueEl.querySelectorAll("[data-queue-exam]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchSpace("exams");
        examCenter.setMode("quick");
        examCenter.launchExam(subtestForNode(btn.dataset.queueExam), "quick");
      });
    });
  }

  // Mistake Clinic Preview
  const badge = document.getElementById("hub-mistakes-badge");
  badge.textContent = `${openMistakesCount} open`;
  badge.className = `pill ${openMistakesCount > 0 ? "amber" : "green"}`;
  const mPrev = document.getElementById("hub-mistakes-preview");
  if (!recentMistakes.length) {
    mPrev.innerHTML = `<div class="card-soft small muted">No open mistakes yet. As you take mocks and Learn Studio drills, every error will be captured here for quick spaced repair.</div>`;
  } else {
    mPrev.innerHTML = recentMistakes
      .slice(0, 3)
      .map((m) => `
        <div class="card-soft" style="margin-bottom:6px; border-left:3px solid var(--amber);">
          <div class="small"><strong>[${esc(m.subtest.toUpperCase())}]</strong> ${esc(m.prompt)}</div>
          <div class="muted small">Fix: ${esc(m.correction)}</div>
        </div>
      `)
      .join("");
  }

  // Recent Attempts & Drills
  const attCount = document.getElementById("hub-attempt-count");
  attCount.textContent = `${recentAttempts.length} exam(s) · ${recentDrills.length} skill drill(s)`;
  const attEl = document.getElementById("hub-attempts-list");
  if (!recentAttempts.length && !recentDrills.length) {
    attEl.innerHTML = `<div class="muted small">No graded attempts yet. Start with a 2-minute skill drill in Learn Studio or a Quick Exam Sprint in Exam Center!</div>`;
  } else {
    const rows = [
      ...recentAttempts.slice(0, 6).map((a) => `
        <div class="card-soft row-between" style="margin-bottom:6px;">
          <div>
            <span class="pill ${a.passed ? "green" : "amber"}">${esc(a.subtest.toUpperCase())} · Band ${esc(a.band)}</span>
            <strong class="small" style="margin-left:6px;">${a.scaledScore}/500</strong>
            <span class="muted small">(${a.rawTotal}/${a.fullMarks} · ${esc(a.mode)})</span>
          </div>
          <span class="muted small">${new Date(a.createdAt).toLocaleDateString()}</span>
        </div>
      `),
      ...recentDrills.slice(0, 4).map((d) => `
        <div class="card-soft row-between" style="margin-bottom:6px;">
          <div>
            <span class="pill blue">DRILL · ${esc(d.module.replace(/_/g, " "))}</span>
            <strong class="small" style="margin-left:6px;">${d.scorePct}%</strong>
          </div>
          <span class="muted small">${d.passed ? "Passed" : "Reviewing"}</span>
        </div>
      `)
    ];
    attEl.innerHTML = rows.join("");
  }
}

// ---------------------------------------------------------------------------
// Auth & Onboarding Modal
// ---------------------------------------------------------------------------
function openAuthModal() {
  const modal = document.getElementById("auth-modal");
  const isAuthed = Boolean(dashboardData?.authenticated && dashboardData?.student);
  authMode = isAuthed ? "profile" : "register";
  syncAuthModalUi();
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
}

function closeAuthModal() {
  const modal = document.getElementById("auth-modal");
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
}

function syncAuthModalUi() {
  const isAuthed = Boolean(dashboardData?.authenticated && dashboardData?.student);
  const s = dashboardData?.student;
  document.getElementById("auth-alert").innerHTML = "";
  document.getElementById("auth-mode-tabs").classList.toggle("hidden", isAuthed);
  document.getElementById("auth-logout-btn").classList.toggle("hidden", !isAuthed);
  document.getElementById("register-only-fields").classList.toggle("hidden", authMode === "login");
  document.getElementById("auth-contact-wrap").classList.toggle("hidden", isAuthed);
  document.getElementById("auth-password-wrap").classList.toggle("hidden", isAuthed);
  document.getElementById("auth-contact").required = !isAuthed;
  document.getElementById("auth-password").required = !isAuthed;

  document.getElementById("tab-register").className = `btn btn-sm ${authMode === "register" ? "btn-primary" : "btn-outline"}`;
  document.getElementById("tab-login").className = `btn btn-sm ${authMode === "login" ? "btn-primary" : "btn-outline"}`;

  if (isAuthed && s) {
    document.getElementById("auth-modal-title").textContent = "Edit Student Profile";
    document.getElementById("auth-submit-btn").textContent = "Save Profile";
    document.getElementById("auth-name").value = s.name;
    document.getElementById("auth-profession").value = s.profession;
    document.getElementById("auth-regulator").value = s.targetRegulator;
    document.getElementById("auth-exam-date").value = s.examDate || "";
    document.getElementById("auth-minutes").value = String(s.dailyMinutes);
  } else if (authMode === "login") {
    document.getElementById("auth-modal-title").textContent = "Sign In to Syfour Prep";
    document.getElementById("auth-submit-btn").textContent = "Sign In";
  } else {
    document.getElementById("auth-modal-title").textContent = "Create Your OET Study Profile";
    document.getElementById("auth-submit-btn").textContent = "Create Student Profile";
  }
}

async function boot() {
  // Primary 3-Space Navigation
  document.querySelectorAll(".space-tab").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (btn.dataset.space !== "exams") await examCenter.pauseAndExit();
      switchSpace(btn.dataset.space);
    });
  });

  // Hub Quick CTAs
  document.getElementById("hub-cta-learn")?.addEventListener("click", () => switchSpace("learn"));
  document.getElementById("hub-cta-exam")?.addEventListener("click", () => switchSpace("exams"));
  document.getElementById("hub-cta-profile")?.addEventListener("click", openAuthModal);
  document.getElementById("hub-open-clinic")?.addEventListener("click", () => {
    switchSpace("learn");
    learnStudio.setTrainer("mistakes");
  });

  document.getElementById("hub-regulator-select")?.addEventListener("change", async (e) => {
    const val = e.target.value;
    localStorage.setItem(REG_KEY, val);
    if (dashboardData?.authenticated) {
      await api("/api/v1/profile", { method: "PATCH", body: { targetRegulator: val } });
    }
    await refreshDashboard();
  });

  // Auth Modal Listeners
  document.getElementById("btn-auth-open")?.addEventListener("click", openAuthModal);
  document.getElementById("btn-auth-close")?.addEventListener("click", closeAuthModal);
  document.getElementById("auth-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "auth-modal") closeAuthModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.getElementById("auth-modal")?.classList.contains("open")) {
      closeAuthModal();
    }
  });
  document.getElementById("tab-register")?.addEventListener("click", () => {
    authMode = "register";
    syncAuthModalUi();
  });
  document.getElementById("tab-login")?.addEventListener("click", () => {
    authMode = "login";
    syncAuthModalUi();
  });
  document.getElementById("auth-logout-btn")?.addEventListener("click", async () => {
    try {
      await api("/api/v1/auth/logout", { method: "POST", body: {} });
    } finally {
      localStorage.removeItem(TOKEN_KEY);
    }
    closeAuthModal();
    await refreshDashboard();
    await learnStudio.refresh();
  });

  document.getElementById("auth-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById("auth-alert");
    alertEl.innerHTML = "";
    try {
      if (authMode === "profile") {
        await api("/api/v1/profile", {
          method: "PATCH",
          body: {
            name: document.getElementById("auth-name").value.trim(),
            profession: document.getElementById("auth-profession").value,
            targetRegulator: document.getElementById("auth-regulator").value,
            examDate: document.getElementById("auth-exam-date").value || null,
            dailyMinutes: Number(document.getElementById("auth-minutes").value || 30)
          }
        });
      } else if (authMode === "login") {
        const res = await api("/api/v1/auth/login", {
          method: "POST",
          body: {
            contact: document.getElementById("auth-contact").value.trim(),
            password: document.getElementById("auth-password").value
          }
        });
        if (res.token) localStorage.setItem(TOKEN_KEY, res.token);
      } else {
        const res = await api("/api/v1/auth/register", {
          method: "POST",
          body: {
            name: document.getElementById("auth-name").value.trim(),
            contact: document.getElementById("auth-contact").value.trim(),
            password: document.getElementById("auth-password").value,
            profession: document.getElementById("auth-profession").value,
            targetRegulator: document.getElementById("auth-regulator").value,
            examDate: document.getElementById("auth-exam-date").value || null,
            dailyMinutes: Number(document.getElementById("auth-minutes").value || 30)
          }
        });
        if (res.token) localStorage.setItem(TOKEN_KEY, res.token);
      }
      closeAuthModal();
      await refreshDashboard();
      await learnStudio.refresh();
    } catch (err) {
      alertEl.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
    }
  });

  // Load all 3 spaces in parallel
  await Promise.all([refreshDashboard(), learnStudio.init(), examCenter.init()]);
}

boot().catch((err) => {
  console.error("Failed to boot Syfour Prep OET AI:", err);
});
