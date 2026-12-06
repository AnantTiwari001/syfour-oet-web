/**
 * Syfour Prep — OET AI Frontend Application Shell (Clinical Studio 2.0)
 * Coordinates 3 clean student spaces: Study Hub, Learn Studio, and Exam Center.
 */
import { createExamCenter } from "./exams.js?v=20261206-studio2c";
import { createLearnStudio, esc } from "./learn.js?v=20261206-studio2c";

const GUEST_KEY = "syfour_oet_guest_id";
const REG_KEY = "syfour_oet_regulator";
const PROF_KEY = "syfour_oet_profession";
const TOKEN_KEY = "syfour_oet_session_token";
const API_BASE = ((window.SYFOUR_OET_CONFIG && window.SYFOUR_OET_CONFIG.apiBase) || "").replace(/\/+$/, "");

/** Lightweight toast notifications (replaces blocking native alert()). */
export function showToast(message, type = "info") {
  const region = document.getElementById("toast-region");
  if (!region) return;
  const el = document.createElement("div");
  el.className = `toast ${type === "error" ? "toast-error" : ""}`;
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}
window.showOetToast = showToast;

/** Accessible Studio 2.0 confirmation dialog for one-way OET phase locks & submits. */
export function showConfirm({ title, body, confirmText = "Continue", cancelText = "Keep Working", tone = "amber" }) {
  return new Promise((resolve) => {
    const modal = document.getElementById("confirm-modal");
    const titleEl = document.getElementById("confirm-title");
    const bodyEl = document.getElementById("confirm-body");
    const okBtn = document.getElementById("confirm-ok-btn");
    const cancelBtn = document.getElementById("confirm-cancel-btn");
    const closeBtn = document.getElementById("confirm-close-btn");
    if (!modal || !okBtn || !cancelBtn) {
      resolve(true);
      return;
    }
    if (titleEl) titleEl.textContent = title;
    if (bodyEl) bodyEl.textContent = body;
    okBtn.textContent = confirmText;
    okBtn.className = `btn ${tone === "primary" ? "btn-primary" : tone === "danger" ? "btn-danger" : "btn-amber"}`;
    okBtn.style.flex = "1";
    cancelBtn.textContent = cancelText;

    const cleanup = (answer) => {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
      okBtn.removeEventListener("click", onOk);
      cancelBtn.removeEventListener("click", onCancel);
      closeBtn?.removeEventListener("click", onCancel);
      modal.removeEventListener("click", onBackdrop);
      document.removeEventListener("keydown", onEsc);
      resolve(answer);
    };
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onBackdrop = (ev) => {
      if (ev.target === modal) cleanup(false);
    };
    const onEsc = (ev) => {
      if (ev.key === "Escape") cleanup(false);
    };

    okBtn.addEventListener("click", onOk);
    cancelBtn.addEventListener("click", onCancel);
    closeBtn?.addEventListener("click", onCancel);
    modal.addEventListener("click", onBackdrop);
    document.addEventListener("keydown", onEsc);

    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    okBtn.focus();
  });
}
window.showOetConfirm = showConfirm;

function getGuestId() {
  let id = localStorage.getItem(GUEST_KEY);
  // Migrate legacy `stu_` guest IDs (backend intentionally blocks unauthenticated `stu_` IDs)
  if (!id || !/^[a-z0-9_-]{4,40}$/i.test(id) || id.startsWith("stu_")) {
    const suffix = id && id.startsWith("stu_") ? id.slice(4) : Math.random().toString(36).slice(2, 10);
    id = `gst_${suffix}`;
    localStorage.setItem(GUEST_KEY, id);
  }
  return id;
}

function getActiveProfession() {
  if (dashboardData?.authenticated && dashboardData?.student?.profession) {
    return dashboardData.student.profession;
  }
  const saved = localStorage.getItem(PROF_KEY);
  if (saved === "nursing" || saved === "medicine") return saved;
  const reg = localStorage.getItem(REG_KEY) || "au_ahpra";
  return reg === "uk_gmc" ? "medicine" : "nursing";
}

function setGuestProfession(prof) {
  if (prof === "nursing" || prof === "medicine") {
    localStorage.setItem(PROF_KEY, prof);
  }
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

function humanizePhase(phase) {
  const map = {
    part_a: "Part A",
    part_bc: "Parts B & C",
    part_a1: "Part A · Extract 1",
    part_a2: "Part A · Extract 2",
    part_b: "Part B",
    part_c: "Part C",
    reading_lock: "Reading Time",
    writing_active: "Writing Letter",
    rp1_prep: "Roleplay 1 · Prep",
    rp1_live: "Roleplay 1 · Live",
    rp2_prep: "Roleplay 2 · Prep",
    rp2_live: "Roleplay 2 · Live"
  };
  return map[phase] ?? String(phase ?? "").replace(/_/g, " ");
}

let dashboardData = null;
let authMode = "register"; // register | login | profile

const learnStudio = createLearnStudio({
  api,
  onDataChanged: () => refreshDashboard()
});

function openLearnSkill(nodeOrSpec) {
  switchSpace("learn");
  if (typeof learnStudio.openSkill === "function") {
    learnStudio.openSkill(nodeOrSpec);
  } else {
    learnStudio.setTrainer(trainerForNode(String(nodeOrSpec ?? "")));
  }
}

const examCenter = createExamCenter({
  api,
  getProfession: getActiveProfession,
  onDataChanged: async () => {
    await refreshDashboard();
    await learnStudio.refresh();
  },
  onOpenMistakeClinic: () => {
    switchSpace("learn");
    learnStudio.setTrainer("mistakes");
  },
  onDrillSkill: (nodeOrSpec) => openLearnSkill(nodeOrSpec)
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

function initialsOf(name) {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "RN";
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "")).toUpperCase();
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

  // Resume In-Progress Exams (flattened hairline rows + humanized phase names)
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
        <div class="list-row">
          <div>
            <span class="pill ${ex.mode === "full" ? "slate" : ""}">${esc(ex.mode === "full" ? "Full Mock" : "Quick Sprint")} · ${esc(ex.subtest.toUpperCase())}</span>
            <strong class="small" style="margin-left:8px;">${esc(humanizePhase(ex.currentPhase))}</strong>
          </div>
          <button class="btn btn-primary btn-sm" data-resume-exam="${esc(ex.id)}">Resume &rarr;</button>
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
  const regText = document.getElementById("header-regulator-text");
  const regSelect = document.getElementById("hub-regulator-select");
  const greeting = document.getElementById("hub-greeting");

  if (authenticated && student) {
    const first = student.name.split(" ")[0];
    authBtn.innerHTML = `<span class="avatar-dot">${esc(initialsOf(student.name))}</span><span>${esc(first)}</span>`;
    greeting.textContent = `Welcome back, ${first}`;
    if (regSelect) regSelect.value = student.targetRegulator;
  } else {
    authBtn.textContent = "Sign In";
    greeting.textContent = "Welcome to Syfour Prep";
    if (regSelect) regSelect.value = studyPlan.regulator.id;
  }

  const dailyMinutes = student?.dailyMinutes ?? 30;
  const readyPct = Math.round(((studyPlan.readySubtests ?? 0) / 4) * 100);
  const daysUntil = studyPlan.daysUntilExam;
  const reviewsCount = studyPlan.dayPlan?.reviews?.length ?? 0;
  const freshCount = studyPlan.dayPlan?.fresh?.length ?? 0;

  // Update Hero SVG Circular Readiness Ring
  const circumference = 2 * Math.PI * 26;
  const ringArc = document.getElementById("hub-ring-arc");
  const ringPct = document.getElementById("hub-ring-pct");
  const heroMeta = document.getElementById("hub-hero-meta");
  if (ringArc) ringArc.style.strokeDashoffset = String(circumference * (1 - readyPct / 100));
  if (ringPct) ringPct.textContent = `${readyPct}%`;
  if (heroMeta) {
    heroMeta.textContent =
      daysUntil !== null && daysUntil !== undefined
        ? `${dailyMinutes} min/day · ${daysUntil} days to exam`
        : `${dailyMinutes} min/day goal`;
  }

  if (regText) regText.textContent = studyPlan.regulator.label.split("(")[0].trim();
  document.getElementById("hub-regulator-note").textContent = studyPlan.regulator.note;
  document.getElementById("hub-readiness-pct").textContent = `${readyPct}% Ready (${studyPlan.readySubtests}/4)`;
  document.getElementById("hub-daily-budget").textContent = `${dailyMinutes} min/day${daysUntil !== null && daysUntil !== undefined ? ` · ${daysUntil}d left` : ""}`;

  const totalTasks = reviewsCount + freshCount;
  document.getElementById("hub-plan-summary").textContent =
    totalTasks > 0
      ? `Your ${dailyMinutes}-minute focus for ${studyPlan.regulator.label.split("(")[0].trim()}: ${reviewsCount > 0 ? `${reviewsCount} spaced review${reviewsCount > 1 ? "s" : ""} and ` : ""}${freshCount} core skill${freshCount !== 1 ? "s" : ""}.`
      : `Pick a clinical skill below to start building toward ${studyPlan.regulator.label.split("(")[0].trim()}.`;

  // 4-Subtest Regulator Scorecards (direct on canvas, clear 0..Target..500 axis)
  const subtestOrder = ["listening", "reading", "writing", "speaking"];
  const cardsEl = document.getElementById("hub-scorecards");
  cardsEl.innerHTML = subtestOrder
    .map((key) => studyPlan.readiness?.[key])
    .filter(Boolean)
    .map((s) => {
      const score = s.latestScore;
      const pct = score !== null ? Math.min(100, Math.round((score / 500) * 100)) : 0;
      const targetPct = Math.min(100, Math.max(0, Math.round((s.targetScore / 500) * 100)));
      const statusText = score === null ? "No mock yet" : s.passed ? "Target met" : `${s.gapToTarget} pts to target`;
      return `
        <div class="subtest-card">
          <div class="row-between">
            <strong style="text-transform:capitalize; font-family:var(--font-display); font-size:15px;">${esc(s.subtest)}</strong>
            <span class="pill ${s.passed ? "green" : score !== null ? "amber" : "neutral"}">Pass ${s.targetScore}</span>
          </div>
          <div class="subtest-score">
            ${score !== null ? `${score}<span class="muted small" style="font-weight:600;"> / 500</span>` : `<span class="untested-label">Untested</span>`}
          </div>
          <div>
            <div class="progress-track" title="Scale 0–500 · Pass mark ${s.targetScore}">
              <div class="progress-fill ${s.passed ? "pass" : score !== null ? "warn" : ""}" style="width:${pct}%"></div>
              <div class="target-marker" style="left:${targetPct}%" title="Regulator pass mark: ${s.targetScore}/500"></div>
            </div>
            <div class="scale-axis">
              <span>0</span>
              <span>Target ${s.targetScore}</span>
              <span>500</span>
            </div>
          </div>
          <div class="row-between" style="margin-top:2px;">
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

  // Today's Study Queue (flattened hairline rows, humanized copy)
  const skillsById = new Map((studyPlan.nextPractice?.skills ?? []).map((sk) => [sk.id, sk]));
  const queueItems = [
    ...(studyPlan.dayPlan?.reviews ?? []).map((node) => ({
      node,
      kind: "review",
      minutes: 6,
      title: skillsById.get(node)?.title ?? node.replace(/-/g, " "),
      reason: "Due for quick recall to lock in accuracy before test day."
    })),
    ...(studyPlan.dayPlan?.fresh ?? []).map((node) => ({
      node,
      kind: "focus",
      minutes: 10,
      title: skillsById.get(node)?.title ?? node.replace(/-/g, " "),
      reason: "High-impact clinical skill for your target regulator score."
    }))
  ];
  if (!queueItems.length && studyPlan.nextPractice?.skills?.length) {
    for (const sk of studyPlan.nextPractice.skills.slice(0, 3)) {
      queueItems.push({
        node: sk.id,
        kind: "focus",
        minutes: 10,
        title: sk.title,
        reason: sk.status === "not_started" ? "Start with a 5-minute Learn Studio drill or quick sprint." : `Mastery ${Math.round((sk.mastery ?? 0) * 100)}% — one focused rep closer to Grade B.`
      });
    }
  }

  const queueEl = document.getElementById("hub-queue-list");
  if (!queueItems.length) {
    queueEl.innerHTML = `<div class="muted small">Complete a short Learn Studio drill or Quick Sprint to unlock daily spaced reviews.</div>`;
  } else {
    queueEl.innerHTML = queueItems
      .slice(0, 4)
      .map((item) => `
        <div class="list-row-col">
          <div class="row-between">
            <strong style="font-size:14px;">${esc(item.title)}</strong>
            <span class="meta-eyebrow tabular">${esc(item.kind)} · ${item.minutes}m</span>
          </div>
          <div class="muted small">${esc(item.reason)}</div>
          <div class="row" style="margin-top:2px;">
            <button class="btn btn-primary btn-sm" data-queue-learn="${esc(item.node)}">Practice Skill</button>
            <button class="btn btn-outline btn-sm" data-queue-exam="${esc(item.node)}">Quick Test</button>
          </div>
        </div>
      `)
      .join("");
    queueEl.querySelectorAll("[data-queue-learn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openLearnSkill(btn.dataset.queueLearn);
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

  // 7-Day Streak, Today's Goal Ring & Score-Climb SVG Readiness Trend Chart
  renderProgressAndTrend(dashboardData.activity, dashboardData.scoreHistory ?? [], studyPlan);
  if (typeof examCenter.syncProfession === "function") {
    examCenter.syncProfession(getActiveProfession());
  }

  // Mistake Clinic Preview (clean hairline rows, hide redundant CTA when 0 open)
  const badge = document.getElementById("hub-mistakes-badge");
  badge.textContent = `${openMistakesCount} open`;
  badge.className = `pill ${openMistakesCount > 0 ? "amber" : "green"}`;
  const mPrev = document.getElementById("hub-mistakes-preview");
  const openClinicBtn = document.getElementById("hub-open-clinic");
  if (!recentMistakes.length) {
    mPrev.innerHTML = `<div class="muted small" style="padding:8px 0;">Clean slate — no open mistakes yet. Any missed exam answer, safety omission, or jargon slip will appear here automatically.</div>`;
    if (openClinicBtn) openClinicBtn.textContent = "Browse Learn Studio";
  } else {
    if (openClinicBtn) openClinicBtn.textContent = `Repair ${openMistakesCount} Open Mistake${openMistakesCount > 1 ? "s" : ""}`;
    mPrev.innerHTML = recentMistakes
      .slice(0, 3)
      .map((m) => `
        <div class="list-row-col">
          <div class="small"><span class="meta-eyebrow" style="color:var(--amber); margin-right:6px;">${esc(m.subtest)}</span><strong>${esc(m.prompt)}</strong></div>
          <div class="muted small">Fix: ${esc(m.correction)}</div>
        </div>
      `)
      .join("");
  }

  // Recent Attempts & Drills (flattened hairline list)
  const attCount = document.getElementById("hub-attempt-count");
  attCount.textContent = `${recentAttempts.length} exam${recentAttempts.length === 1 ? "" : "s"} · ${recentDrills.length} drill${recentDrills.length === 1 ? "" : "s"}`;
  const attEl = document.getElementById("hub-attempts-list");
  if (!recentAttempts.length && !recentDrills.length) {
    attEl.innerHTML = `<div class="muted small">No graded attempts yet. Start a 2-minute drill in Learn Studio or a Quick Sprint in Exam Center.</div>`;
  } else {
    const rows = [
      ...recentAttempts.slice(0, 6).map((a) => `
        <div class="list-row">
          <div class="row" style="gap:8px;">
            <span class="pill ${a.passed ? "green" : "amber"}">${esc(a.subtest.toUpperCase())} · ${esc(a.band)}</span>
            <strong class="tabular">${a.scaledScore}/500</strong>
            <span class="muted small tabular">(${a.rawTotal}/${a.fullMarks} · ${esc(a.mode)})</span>
          </div>
          <span class="muted small tabular">${new Date(a.createdAt).toLocaleDateString()}</span>
        </div>
      `),
      ...recentDrills.slice(0, 4).map((d) => `
        <div class="list-row">
          <div class="row" style="gap:8px;">
            <span class="pill blue">${esc(d.module.replace(/_/g, " "))}</span>
            <strong class="tabular">${d.scorePct}%</strong>
          </div>
          <span class="muted small">${d.passed ? "Passed" : "Reviewing"}</span>
        </div>
      `)
    ];
    attEl.innerHTML = rows.join("");
  }
}

function renderProgressAndTrend(activity, scoreHistory, studyPlan) {
  const streakBadge = document.getElementById("hub-streak-badge");
  const goalArc = document.getElementById("hub-goal-ring-arc");
  const goalPctEl = document.getElementById("hub-goal-ring-pct");
  const titleEl = document.getElementById("hub-streak-title");
  const subEl = document.getElementById("hub-streak-sub");
  const stripEl = document.getElementById("hub-streak-strip");
  const chartEl = document.getElementById("hub-trend-chart");

  const act = activity ?? {
    currentStreakDays: 0,
    bestStreakDays: 0,
    todayMinutes: 0,
    dailyGoalMinutes: studyPlan?.dailyMinutes ?? 30,
    goalPct: 0,
    activeDaysLast7: 0,
    last7Days: []
  };

  if (streakBadge) {
    streakBadge.textContent = `${act.currentStreakDays}-day streak`;
    streakBadge.className = `pill ${act.currentStreakDays >= 3 ? "green" : act.currentStreakDays >= 1 ? "blue" : "neutral"}`;
  }
  if (goalArc) {
    const circ = 138.23; // 2 * PI * 22
    goalArc.setAttribute("stroke-dashoffset", String((circ * (1 - Math.min(100, act.goalPct) / 100)).toFixed(2)));
  }
  if (goalPctEl) goalPctEl.textContent = `${act.todayMinutes}m`;
  if (titleEl) titleEl.textContent = `${act.todayMinutes} / ${act.dailyGoalMinutes} min today`;
  if (subEl) {
    subEl.textContent =
      act.currentStreakDays > 0
        ? `Best streak: ${act.bestStreakDays}d · Active ${act.activeDaysLast7}/7 days this week`
        : "Complete any drill or mock today to ignite your streak.";
  }
  if (stripEl) {
    const days = act.last7Days?.length
      ? act.last7Days
      : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => ({ label, minutes: 0, active: false }));
    stripEl.innerHTML = days
      .map(
        (d) => `
          <div class="streak-day ${d.active ? "active" : ""}" title="${esc(d.date ?? d.label)}: ${d.minutes} min">
            <span>${esc(d.label)}</span>
            <span class="streak-dot"></span>
            <span class="tabular" style="font-size:10px;">${d.minutes > 0 ? `${d.minutes}m` : "—"}</span>
          </div>
        `
      )
      .join("");
  }

  if (!chartEl) return;
  const pts = Array.isArray(scoreHistory) ? scoreHistory.slice(-24) : [];
  if (!pts.length) {
    chartEl.innerHTML = `<div class="muted small" style="padding:26px 0; text-align:center;">Complete your first Quick Sprint or Full Mock to plot your 0–500 score climb.</div>`;
    return;
  }

  const W = 520;
  const H = 152;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const xFor = (i, total) => (total <= 1 ? padL + plotW / 2 : padL + (i / (total - 1)) * plotW);
  const yFor = (score) => padT + plotH * (1 - Math.max(0, Math.min(500, score)) / 500);

  const colors = { reading: "#0d736a", listening: "#2563eb", writing: "#d97706", speaking: "#7c3aed" };
  const targetMin = studyPlan?.regulator?.minScores
    ? Math.max(studyPlan.regulator.minScores.reading ?? 350, studyPlan.regulator.minScores.listening ?? 350)
    : 350;
  const targetY = yFor(targetMin);

  const gridLines = [100, 250, 350, 500]
    .map((val) => {
      const y = yFor(val).toFixed(1);
      return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e4eae8" stroke-width="1" />
              <text x="${padL - 6}" y="${Number(y) + 3.5}" text-anchor="end" font-size="10" fill="#6b7b8e">${val}</text>`;
    })
    .join("");

  // Overall chronological polyline + per-subtest dots
  const overallPath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${xFor(i, pts.length).toFixed(1)},${yFor(p.scaledScore).toFixed(1)}`)
    .join(" ");

  const perSubPaths = ["reading", "listening", "writing", "speaking"]
    .map((sub) => {
      const subPts = pts
        .map((p, i) => ({ ...p, idx: i }))
        .filter((p) => p.subtest === sub);
      if (subPts.length < 2) return "";
      const d = subPts
        .map((p, k) => `${k === 0 ? "M" : "L"}${xFor(p.idx, pts.length).toFixed(1)},${yFor(p.scaledScore).toFixed(1)}`)
        .join(" ");
      return `<path d="${d}" fill="none" stroke="${colors[sub]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.88" />`;
    })
    .join("");

  const dots = pts
    .map((p, i) => {
      const cx = xFor(i, pts.length).toFixed(1);
      const cy = yFor(p.scaledScore).toFixed(1);
      const c = colors[p.subtest] ?? "#0d736a";
      const dateStr = new Date(p.createdAt).toLocaleDateString();
      return `<circle cx="${cx}" cy="${cy}" r="4" fill="${c}" stroke="#fff" stroke-width="1.5"><title>${esc(p.subtest.toUpperCase())}: ${p.scaledScore}/500 (${esc(p.band)}) · ${esc(dateStr)}</title></circle>`;
    })
    .join("");

  const firstDate = new Date(pts[0].createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const lastDate = new Date(pts[pts.length - 1].createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" });

  chartEl.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="OET 0 to 500 score progression chart">
      ${gridLines}
      <line x1="${padL}" y1="${targetY.toFixed(1)}" x2="${W - padR}" y2="${targetY.toFixed(1)}" stroke="#0f172a" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.65" />
      <text x="${W - padR}" y="${(targetY - 4).toFixed(1)}" text-anchor="end" font-size="9.5" font-weight="700" fill="#0f172a">Target ${targetMin}</text>
      ${pts.length > 1 ? `<path d="${overallPath}" fill="none" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="2 3" opacity="0.65" />` : ""}
      ${perSubPaths}
      ${dots}
      <text x="${padL}" y="${H - 5}" font-size="10" fill="#6b7b8e">${esc(firstDate)}</text>
      <text x="${W - padR}" y="${H - 5}" text-anchor="end" font-size="10" fill="#6b7b8e">${esc(lastDate)} (${pts.length} attempt${pts.length === 1 ? "" : "s"})</text>
    </svg>
  `;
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

function syncMinutePresets(val) {
  document.querySelectorAll("[data-min-preset]").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.minPreset) === Number(val));
  });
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

  document.getElementById("tab-register").classList.toggle("active", authMode === "register");
  document.getElementById("tab-login").classList.toggle("active", authMode === "login");

  if (isAuthed && s) {
    document.getElementById("auth-modal-title").textContent = "Edit Student Profile";
    document.getElementById("auth-submit-btn").textContent = "Save Profile";
    document.getElementById("auth-name").value = s.name;
    document.getElementById("auth-profession").value = s.profession;
    document.getElementById("auth-regulator").value = s.targetRegulator;
    document.getElementById("auth-exam-date").value = s.examDate || "";
    document.getElementById("auth-minutes").value = String(s.dailyMinutes);
    syncMinutePresets(s.dailyMinutes);
  } else if (authMode === "login") {
    document.getElementById("auth-modal-title").textContent = "Sign In to Syfour Prep";
    document.getElementById("auth-submit-btn").textContent = "Sign In";
  } else {
    document.getElementById("auth-modal-title").textContent = "Create Your OET Study Profile";
    document.getElementById("auth-submit-btn").textContent = "Create Student Profile";
    syncMinutePresets(document.getElementById("auth-minutes").value || 30);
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

  // Interactive Header Regulator Pill -> opens Profile & Target Regulator modal directly from any tab
  document.getElementById("header-regulator-pill")?.addEventListener("click", () => {
    openAuthModal();
  });

  // Hub Quick CTAs
  document.getElementById("hub-cta-learn")?.addEventListener("click", () => switchSpace("learn"));
  document.getElementById("hub-cta-exam")?.addEventListener("click", () => switchSpace("exams"));
  document.getElementById("hub-cta-profile")?.addEventListener("click", openAuthModal);
  document.getElementById("hub-open-clinic")?.addEventListener("click", () => {
    switchSpace("learn");
    learnStudio.setTrainer((dashboardData?.openMistakesCount ?? 0) > 0 ? "mistakes" : "pronunciation");
  });

  document.getElementById("hub-regulator-select")?.addEventListener("change", async (e) => {
    const val = e.target.value;
    localStorage.setItem(REG_KEY, val);
    if (!dashboardData?.authenticated) {
      setGuestProfession(val === "uk_gmc" ? "medicine" : "nursing");
    } else {
      await api("/api/v1/profile", { method: "PATCH", body: { targetRegulator: val } });
    }
    await refreshDashboard();
    showToast("Target regulator updated");
  });

  // Daily study goal preset chips
  document.querySelectorAll("[data-min-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = Number(btn.dataset.minPreset);
      const inp = document.getElementById("auth-minutes");
      if (inp) inp.value = String(val);
      syncMinutePresets(val);
    });
  });
  document.getElementById("auth-minutes")?.addEventListener("input", (e) => syncMinutePresets(e.target.value));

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
    showToast("Signed out");
  });

  document.getElementById("auth-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById("auth-alert");
    const submitBtn = document.getElementById("auth-submit-btn");
    const prevLabel = submitBtn.textContent;
    alertEl.innerHTML = "";
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="spinner"></span><span>Saving…</span>`;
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
      showToast(authMode === "login" ? "Signed in" : "Profile saved");
    } catch (err) {
      alertEl.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = prevLabel;
    }
  });

  // Load all 3 spaces in parallel
  await Promise.all([refreshDashboard(), learnStudio.init(), examCenter.init()]);
}

boot().catch((err) => {
  console.error("Failed to boot Syfour Prep OET AI:", err);
  const errBox = document.getElementById("hub-boot-error");
  if (errBox) {
    errBox.innerHTML = `
      <div class="alert alert-red row-between">
        <span>Could not load your study workspace (${esc(err.message || "network error")}).</span>
        <button class="btn btn-outline btn-sm" id="hub-retry-boot">Retry</button>
      </div>
    `;
    document.getElementById("hub-retry-boot")?.addEventListener("click", () => {
      errBox.innerHTML = "";
      boot();
    });
  }
});
