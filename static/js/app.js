/**
 * MockMint — Frontend JavaScript
 * Handles: Chat UI, Session management, Live scoring,
 *          Performance Analytics Dashboard, Profile Manager,
 *          Stress-level switching, Adaptive Pivot status
 */

"use strict";

// ============================================================
//  State
// ============================================================
const State = {
  sessionId:    null,
  stressLevel:  "standard_technical",
  isThinking:   false,
  turnCount:    0,
  scoreHistory: [],        // [{turn, technical_correctness, communication_clarity, tone, overall, feedback, question}]
  profile:      {},
  trendChart:   null,
  radarChart:   null,
  analyticsRefreshTimer: null,
};

// ============================================================
//  DOM Refs
// ============================================================
const DOM = {
  chatMessages:     () => document.getElementById("chatMessages"),
  userInput:        () => document.getElementById("userInput"),
  sendBtn:          () => document.getElementById("sendBtn"),
  stressSelector:   () => document.getElementById("stressSelector"),
  typingIndicator:  () => document.getElementById("typingIndicator"),
  statusDot:        () => document.getElementById("statusDot"),
  modeLabel:        () => document.getElementById("modeLabel"),
  turnBadge:        () => document.getElementById("turnBadge"),
  welcomeSplash:    () => document.getElementById("welcomeSplash"),
  startInterviewBtn:() => document.getElementById("startInterviewBtn"),
  newSessionBtn:    () => document.getElementById("newSessionBtn"),
  charCount:        () => document.getElementById("charCount"),

  // Live score sidebar
  barTechnical:     () => document.getElementById("bar-technical"),
  barClarity:       () => document.getElementById("bar-clarity"),
  barTone:          () => document.getElementById("bar-tone"),
  valTechnical:     () => document.getElementById("val-technical"),
  valClarity:       () => document.getElementById("val-clarity"),
  valTone:          () => document.getElementById("val-tone"),
  overallNum:       () => document.getElementById("overallNum"),
  feedbackText:     () => document.getElementById("feedbackText"),
  pivotStatus:      () => document.getElementById("pivotStatus"),

  // Analytics
  kpiTechnical:     () => document.getElementById("kpi-technical"),
  kpiClarity:       () => document.getElementById("kpi-clarity"),
  kpiTone:          () => document.getElementById("kpi-tone"),
  kpiOverall:       () => document.getElementById("kpi-overall"),
  ledgerBody:       () => document.getElementById("ledgerBody"),
  refreshAnalyticsBtn: () => document.getElementById("refreshAnalyticsBtn"),

  // Profile
  profileForm:      () => document.getElementById("profileForm"),
  clearProfileBtn:  () => document.getElementById("clearProfileBtn"),
  pfName:           () => document.getElementById("pf-name"),
  pfRole:           () => document.getElementById("pf-role"),
  pfSector:         () => document.getElementById("pf-sector"),
  pfExperience:     () => document.getElementById("pf-experience"),
  pfStack:          () => document.getElementById("pf-stack"),
  pfBio:            () => document.getElementById("pf-bio"),

  toastEl:          () => document.getElementById("toastEl"),
  toastMsg:         () => document.getElementById("toastMsg"),
  toastIcon:        () => document.getElementById("toastIcon"),
};

// ============================================================
//  Stress Level Labels (synced with backend)
// ============================================================
const STRESS_LABELS = {
  friendly_hr:        "Friendly HR Interview",
  standard_technical: "Standard Technical Interview",
  high_stress_panel:  "High-Stress Panel Interview",
};

// ============================================================
//  Initialisation
// ============================================================
document.addEventListener("DOMContentLoaded", () => {
  initTabs();
  initStressSelector();
  initChatInput();
  initProfileForm();
  initCharts();
  loadProfileFromStorage();

  DOM.startInterviewBtn()?.addEventListener("click", startInterview);
  DOM.newSessionBtn()?.addEventListener("click", confirmNewSession);
  DOM.refreshAnalyticsBtn()?.addEventListener("click", () => fetchAndRenderAnalytics());
});

// ============================================================
//  Tab Navigation
// ============================================================
function initTabs() {
  const pills  = document.querySelectorAll(".mm-tab-pill");
  const panels = document.querySelectorAll(".mm-panel");

  pills.forEach(pill => {
    pill.addEventListener("click", () => {
      const target = pill.dataset.tab;
      pills.forEach(p => p.classList.remove("active"));
      panels.forEach(p => p.classList.remove("active"));
      pill.classList.add("active");
      document.getElementById(`panel-${target}`)?.classList.add("active");

      if (target === "analytics") {
        fetchAndRenderAnalytics();
      }
    });
  });
}

// ============================================================
//  Stress Level Selector
// ============================================================
function initStressSelector() {
  const sel = DOM.stressSelector();
  sel?.addEventListener("change", () => {
    State.stressLevel = sel.value;
    const label = STRESS_LABELS[State.stressLevel] || "Interview";
    DOM.modeLabel().textContent = label;
    showToast(`Mode switched to: ${sel.options[sel.selectedIndex].text}`, "info");
  });
}

// ============================================================
//  Session Management
// ============================================================
async function startInterview() {
  try {
    const resp = await fetch("/api/session/new", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stress_level: State.stressLevel,
        profile: collectProfile(),
      }),
    });
    const data = await resp.json();
    State.sessionId  = data.session_id;
    State.turnCount  = 0;
    State.scoreHistory = [];

    DOM.welcomeSplash()?.remove();
    enableInput(true);

    // Kick off the interview with an opener
    await sendMessage("Hello! I'm ready to start the interview.");
  } catch (err) {
    showToast("Failed to start session. Check console.", "error");
    console.error(err);
  }
}

async function confirmNewSession() {
  if (State.turnCount > 0 &&
      !confirm("Start a new session? Current progress will be lost.")) {
    return;
  }
  try {
    const resp = await fetch("/api/session/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: State.sessionId }),
    });
    const data = await resp.json();
    State.sessionId    = data.session_id;
    State.turnCount    = 0;
    State.scoreHistory = [];

    // Clear chat
    const msgs = DOM.chatMessages();
    msgs.innerHTML = `
      <div class="mm-welcome" id="welcomeSplash">
        <div class="mm-welcome-icon"><i class="bi bi-stars"></i></div>
        <h4>Ready to ace your interview?</h4>
        <p>Choose a stress level from the top bar, fill in your profile (optional), and hit <strong>Start Interview</strong> to begin.</p>
        <button id="startInterviewBtn" class="btn mm-btn-primary mt-3">
          <i class="bi bi-play-circle-fill me-2"></i>Start Interview
        </button>
      </div>`;

    document.getElementById("startInterviewBtn")?.addEventListener("click", startInterview);
    enableInput(false);
    resetSidebarScores();
    DOM.turnBadge().textContent = "Turn 0";
    showToast("Session reset. Ready for a fresh interview!", "success");
  } catch (err) {
    console.error(err);
  }
}

// ============================================================
//  Chat Input Handling
// ============================================================
function initChatInput() {
  const input = DOM.userInput();
  const btn   = DOM.sendBtn();

  input?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!State.isThinking && input.value.trim()) sendUserMessage();
    }
  });

  input?.addEventListener("input", () => {
    autoResizeTextarea(input);
    const len = input.value.length;
    const counter = DOM.charCount();
    counter.textContent = `${len} / 2000`;
    counter.classList.toggle("warn", len > 1800);
  });

  btn?.addEventListener("click", () => {
    if (!State.isThinking && DOM.userInput().value.trim()) sendUserMessage();
  });
}

function autoResizeTextarea(el) {
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight, 120) + "px";
}

function enableInput(state) {
  DOM.userInput().disabled  = !state;
  DOM.sendBtn().disabled    = !state;
  if (state) DOM.userInput().focus();
}

function sendUserMessage() {
  const input   = DOM.userInput();
  const message = input.value.trim();
  if (!message || !State.sessionId) return;
  input.value = "";
  input.style.height = "auto";
  DOM.charCount().textContent = "0 / 2000";
  sendMessage(message);
}

// ============================================================
//  Core Chat → API → Render
// ============================================================
async function sendMessage(message) {
  if (!State.sessionId) return;

  appendBubble("user", message);
  setThinking(true);

  try {
    const resp = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id:   State.sessionId,
        message:      message,
        stress_level: State.stressLevel,
      }),
    });

    if (!resp.ok) {
      const err = await resp.json();
      throw new Error(err.error || "Server error");
    }

    const data = await resp.json();
    State.turnCount = data.turn || State.turnCount + 1;
    DOM.turnBadge().textContent = `Turn ${State.turnCount}`;

    appendBubble("ai", data.reply);

    // Handle evaluation / scoring
    if (data.evaluation) {
      processEvaluation(data.evaluation, State.turnCount);
    }

  } catch (err) {
    appendBubble("ai", `⚠️ Error: ${err.message}. Please check your connection and credentials.`);
    showToast(err.message, "error");
    console.error(err);
  } finally {
    setThinking(false);
  }
}

// ============================================================
//  Bubble Rendering
// ============================================================
function appendBubble(role, text) {
  const msgs = DOM.chatMessages();

  const wrap = document.createElement("div");
  wrap.className = `mm-bubble-wrap ${role === "ai" ? "" : "user"}`;

  const avatar = document.createElement("div");
  avatar.className = `mm-bubble-avatar ${role === "ai" ? "ai" : "human"}`;
  avatar.innerHTML = role === "ai"
    ? `<i class="bi bi-robot"></i>`
    : `<i class="bi bi-person-fill"></i>`;

  const bubble = document.createElement("div");
  bubble.className = `mm-bubble ${role === "ai" ? "ai-bubble" : "user-bubble"}`;

  const p = document.createElement("div");
  p.textContent = text;

  const time = document.createElement("span");
  time.className = "mm-bubble-time";
  time.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  bubble.appendChild(p);
  bubble.appendChild(time);
  wrap.appendChild(avatar);
  wrap.appendChild(bubble);
  msgs.appendChild(wrap);

  // Scroll to bottom
  requestAnimationFrame(() => msgs.scrollTop = msgs.scrollHeight);
}

// ============================================================
//  Thinking State
// ============================================================
function setThinking(state) {
  State.isThinking = state;
  DOM.typingIndicator().classList.toggle("d-none", !state);
  DOM.sendBtn().disabled = state;
  DOM.userInput().disabled = state;
  DOM.statusDot().classList.toggle("thinking", state);

  if (state) {
    const msgs = DOM.chatMessages();
    requestAnimationFrame(() => msgs.scrollTop = msgs.scrollHeight);
  }
}

// ============================================================
//  Evaluation & Live Scores
// ============================================================
function processEvaluation(eval_, turn) {
  // Push to history
  State.scoreHistory.push({ turn, ...eval_ });

  // Update sidebar bars & values
  animateBar("bar-technical", "val-technical", eval_.technical_correctness);
  animateBar("bar-clarity",   "val-clarity",   eval_.communication_clarity);
  animateBar("bar-tone",      "val-tone",       eval_.tone);

  // Overall number + colour
  const overallEl = DOM.overallNum();
  overallEl.textContent = eval_.overall;
  overallEl.className = "mm-overall-num " + scoreClass(eval_.overall);

  // Feedback
  DOM.feedbackText().textContent = eval_.feedback || "No specific feedback.";

  // Adaptive Pivot status
  updatePivotStatus(eval_.overall);
}

function animateBar(barId, valId, score) {
  const bar = document.getElementById(barId);
  const val = document.getElementById(valId);
  if (bar) bar.style.width = `${score * 10}%`;
  if (val) {
    val.textContent = score;
    val.className   = "mm-score-val " + scoreClass(score);
  }
}

function scoreClass(score) {
  if (score >= 8) return "score-high";
  if (score >= 5) return "score-mid";
  return "score-low";
}

function scorePillClass(score) {
  if (score >= 8) return "high";
  if (score >= 5) return "mid";
  return "low";
}

function resetSidebarScores() {
  ["technical", "clarity", "tone"].forEach(k => {
    const bar = document.getElementById(`bar-${k}`);
    const val = document.getElementById(`val-${k}`);
    if (bar) bar.style.width = "0%";
    if (val) val.textContent = "–";
  });
  DOM.overallNum().textContent = "–";
  DOM.overallNum().className   = "mm-overall-num";
  DOM.feedbackText().textContent = "Feedback will appear after your first answer.";
  DOM.pivotStatus().innerHTML  = `<span class="mm-pivot-neutral">Monitoring your performance…</span>`;
}

function updatePivotStatus(overallScore) {
  const ps = DOM.pivotStatus();
  if (overallScore < 4) {
    ps.innerHTML = `<span class="mm-pivot-lower">
      <i class="bi bi-arrow-down-circle-fill"></i>
      Score ${overallScore}/10 — Difficulty lowering for next question.
    </span>`;
  } else if (overallScore >= 8) {
    ps.innerHTML = `<span class="mm-pivot-higher">
      <i class="bi bi-arrow-up-circle-fill"></i>
      Score ${overallScore}/10 — Excellent! Ramping up difficulty.
    </span>`;
  } else {
    ps.innerHTML = `<span class="mm-pivot-neutral">
      <i class="bi bi-check-circle"></i>
      Score ${overallScore}/10 — Good — maintaining current level.
    </span>`;
  }
}

// ============================================================
//  Analytics Panel
// ============================================================
async function fetchAndRenderAnalytics() {
  if (!State.sessionId) {
    renderEmptyAnalytics();
    return;
  }

  try {
    const resp = await fetch(`/api/analytics/${State.sessionId}`);
    const data = await resp.json();
    renderKPIs(data.averages);
    renderLedger(data.scores);
    renderCharts(data.scores);
  } catch (err) {
    console.error("Analytics fetch error:", err);
  }
}

function renderEmptyAnalytics() {
  ["kpi-technical", "kpi-clarity", "kpi-tone", "kpi-overall"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = "–";
  });
  DOM.ledgerBody().innerHTML = `
    <tr><td colspan="7" class="text-center mm-empty-state">
      <i class="bi bi-hourglass-split"></i> Start an interview to see analytics.
    </td></tr>`;
}

function renderKPIs(averages) {
  if (!averages || !averages.overall) { renderEmptyAnalytics(); return; }

  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  set("kpi-technical", averages.technical_correctness ?? "–");
  set("kpi-clarity",   averages.communication_clarity  ?? "–");
  set("kpi-tone",      averages.tone                   ?? "–");
  set("kpi-overall",   averages.overall                ?? "–");
}

function renderLedger(scores) {
  const tbody = DOM.ledgerBody();
  if (!scores || scores.length === 0) {
    tbody.innerHTML = `
      <tr><td colspan="7" class="text-center mm-empty-state">
        <i class="bi bi-hourglass-split"></i> No data yet — complete a few turns to see your performance ledger.
      </td></tr>`;
    return;
  }

  tbody.innerHTML = scores.map(s => `
    <tr>
      <td><code>${s.turn}</code></td>
      <td class="text-truncate" style="max-width:180px;" title="${escapeHtml(s.question || '')}">${escapeHtml((s.question || "–").substring(0, 60))}…</td>
      <td><span class="mm-score-pill ${scorePillClass(s.technical_correctness)}">${s.technical_correctness}/10</span></td>
      <td><span class="mm-score-pill ${scorePillClass(s.communication_clarity)}">${s.communication_clarity}/10</span></td>
      <td><span class="mm-score-pill ${scorePillClass(s.tone)}">${s.tone}/10</span></td>
      <td><span class="mm-score-pill ${scorePillClass(s.overall)}">${s.overall}/10</span></td>
      <td class="text-truncate" style="max-width:200px;" title="${escapeHtml(s.feedback || '')}">${escapeHtml((s.feedback || "–").substring(0, 70))}…</td>
    </tr>
  `).join("");
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ============================================================
//  Chart.js — Trend + Radar
// ============================================================
function initCharts() {
  Chart.defaults.color            = "#8b97b0";
  Chart.defaults.borderColor      = "rgba(59,130,212,0.10)";
  Chart.defaults.font.family      = "'Inter', sans-serif";
  Chart.defaults.font.size        = 11;
  Chart.defaults.plugins.legend.labels.boxWidth = 10;

  // Trend Line Chart
  const trendCtx = document.getElementById("trendChart")?.getContext("2d");
  if (trendCtx) {
    State.trendChart = new Chart(trendCtx, {
      type: "line",
      data: {
        labels: [],
        datasets: [
          buildLineDataset("Technical",  "#3b82d4", []),
          buildLineDataset("Clarity",    "#7c5cd8", []),
          buildLineDataset("Tone",       "#10b981", []),
          buildLineDataset("Overall",    "#f59e0b", [], true),
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        scales: {
          y: {
            min: 0, max: 10,
            grid: { color: "rgba(59,130,212,0.08)" },
            ticks: { stepSize: 2 },
          },
          x: {
            grid: { display: false },
          },
        },
        plugins: {
          legend: {
            position: "top",
            labels: { padding: 16 },
          },
        },
        elements: {
          line:  { tension: 0.35 },
          point: { radius: 4, hoverRadius: 6 },
        },
      },
    });
  }

  // Radar Chart
  const radarCtx = document.getElementById("radarChart")?.getContext("2d");
  if (radarCtx) {
    State.radarChart = new Chart(radarCtx, {
      type: "radar",
      data: {
        labels: ["Technical", "Clarity", "Tone"],
        datasets: [{
          label: "Average Scores",
          data: [0, 0, 0],
          backgroundColor: "rgba(59,130,212,0.15)",
          borderColor:     "#3b82d4",
          borderWidth: 2,
          pointBackgroundColor: "#3b82d4",
          pointRadius: 4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          r: {
            min: 0, max: 10,
            ticks: { stepSize: 2, backdropColor: "transparent" },
            grid:  { color: "rgba(59,130,212,0.1)" },
            angleLines: { color: "rgba(59,130,212,0.1)" },
            pointLabels: { color: "#8b97b0", font: { size: 12 } },
          },
        },
        plugins: { legend: { display: false } },
      },
    });
  }
}

function buildLineDataset(label, color, data, dashed = false) {
  return {
    label,
    data,
    borderColor:     color,
    backgroundColor: hexToRgba(color, 0.08),
    fill: false,
    borderDash:  dashed ? [4, 4] : [],
    borderWidth: dashed ? 1.5 : 2,
  };
}

function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function renderCharts(scores) {
  if (!scores || scores.length === 0) return;

  const labels = scores.map(s => `T${s.turn}`);
  const tech   = scores.map(s => s.technical_correctness);
  const clar   = scores.map(s => s.communication_clarity);
  const tone   = scores.map(s => s.tone);
  const overall= scores.map(s => s.overall);

  // Trend chart
  if (State.trendChart) {
    State.trendChart.data.labels             = labels;
    State.trendChart.data.datasets[0].data  = tech;
    State.trendChart.data.datasets[1].data  = clar;
    State.trendChart.data.datasets[2].data  = tone;
    State.trendChart.data.datasets[3].data  = overall;
    State.trendChart.update("active");
  }

  // Radar chart — averages
  if (State.radarChart && scores.length > 0) {
    const avg = (arr) => arr.length ? parseFloat((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : 0;
    State.radarChart.data.datasets[0].data = [avg(tech), avg(clar), avg(tone)];
    State.radarChart.update("active");
  }
}

// ============================================================
//  Profile Manager
// ============================================================
function initProfileForm() {
  DOM.profileForm()?.addEventListener("submit", (e) => {
    e.preventDefault();
    saveProfile();
  });
  DOM.clearProfileBtn()?.addEventListener("click", clearProfile);
}

function collectProfile() {
  const chips = Array.from(document.querySelectorAll("#topicChips input:checked"))
                     .map(c => c.value);
  return {
    name:       DOM.pfName()?.value       || "",
    role:       DOM.pfRole()?.value       || "",
    sector:     DOM.pfSector()?.value     || "",
    experience: DOM.pfExperience()?.value || "",
    stack:      DOM.pfStack()?.value      || "",
    bio:        DOM.pfBio()?.value        || "",
    topics:     chips,
  };
}

function saveProfile() {
  State.profile = collectProfile();
  localStorage.setItem("mockmint_profile", JSON.stringify(State.profile));
  showToast("Profile saved successfully!", "success");
}

function loadProfileFromStorage() {
  const raw = localStorage.getItem("mockmint_profile");
  if (!raw) return;
  try {
    const p = JSON.parse(raw);
    State.profile = p;
    if (DOM.pfName())       DOM.pfName().value       = p.name       || "";
    if (DOM.pfRole())       DOM.pfRole().value       = p.role       || "";
    if (DOM.pfSector())     DOM.pfSector().value     = p.sector     || "";
    if (DOM.pfExperience()) DOM.pfExperience().value = p.experience || "";
    if (DOM.pfStack())      DOM.pfStack().value      = p.stack      || "";
    if (DOM.pfBio())        DOM.pfBio().value        = p.bio        || "";

    if (p.topics) {
      document.querySelectorAll("#topicChips input").forEach(cb => {
        cb.checked = p.topics.includes(cb.value);
      });
    }
  } catch (_) { /* ignore corrupt storage */ }
}

function clearProfile() {
  State.profile = {};
  localStorage.removeItem("mockmint_profile");
  DOM.profileForm()?.reset();
  document.querySelectorAll("#topicChips input").forEach(cb => cb.checked = false);
  showToast("Profile cleared.", "info");
}

// ============================================================
//  Toast Notifications
// ============================================================
let _toastTimer = null;

function showToast(message, type = "info") {
  const el   = DOM.toastEl();
  const msg  = DOM.toastMsg();
  const icon = DOM.toastIcon();

  msg.textContent = message;
  icon.className  = `bi mm-toast-icon ${type === "success" ? "bi-check-circle success" : type === "error" ? "bi-x-circle error" : "bi-info-circle info"}`;

  el.classList.add("show");

  if (_toastTimer) clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
}

// ============================================================
//  Utility: auto-refresh analytics when on that tab
// ============================================================
document.addEventListener("visibilitychange", () => {
  if (!document.hidden &&
      document.querySelector(".mm-panel#panel-analytics.active")) {
    fetchAndRenderAnalytics();
  }
});
