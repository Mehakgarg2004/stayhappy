let token = localStorage.getItem("stayhappy_token") || null;
let moodChart = null;

const AFFIRMATIONS = [
  "You don't have to have it all figured out today.",
  "Small steps still move you forward. 🌱",
  "Your feelings are valid, every single one.",
  "Rest is productive too.",
  "Be as kind to yourself as you are to others. 💛",
  "Today, just being here is enough.",
  "Breathe. You've survived every hard day so far.",
];

const MOODS = {
  1: ["😭", "Really rough"], 2: ["😢", "Very low"], 3: ["😞", "Down"], 4: ["😕", "Meh"],
  5: ["😐", "Okay"], 6: ["🙂", "Alright"], 7: ["😊", "Good"], 8: ["😄", "Great"],
  9: ["🤩", "Amazing"], 10: ["🥳", "On top of the world"],
};

// ---------- helpers ----------
function $(id) { return document.getElementById(id); }

function authHeaders() {
  return { "Content-Type": "application/json", "Authorization": "Bearer " + token };
}

async function api(url, options = {}) {
  const res = await fetch(url, { ...options, headers: authHeaders() });
  if (res.status === 401 || res.status === 422) {  // expired / invalid session
    logout("Your session expired — please log in again.");
    throw new Error("unauthorized");
  }
  return res;
}

function setGreeting() {
  const h = new Date().getHours();
  const g = h < 5 ? "Hello, night owl 🌙" : h < 12 ? "Good morning ☀️" : h < 17 ? "Good afternoon 🌤️" : h < 21 ? "Good evening 🌇" : "Hello, night owl 🌙";
  $("greeting").textContent = g;
  $("affirmation").textContent = "“" + AFFIRMATIONS[new Date().getDate() % AFFIRMATIONS.length] + "”";
}

function showApp() {
  $("auth-section").style.display = "none";
  $("app-section").style.display = "grid";
  $("logout-btn").style.display = "inline-block";
  setGreeting();
  updateMoodFace();
  loadJournal();
  loadMoodTrend();
  loadChatHistory();
}

function logout(message) {
  token = null;
  localStorage.removeItem("stayhappy_token");
  $("app-section").style.display = "none";
  $("auth-section").style.display = "grid";
  $("logout-btn").style.display = "none";
  $("auth-status").textContent = "";
  $("auth-message").textContent = typeof message === "string" ? message : "";
}

// ---------- auth ----------
async function authenticate(path, failText) {
  const email = $("email").value.trim();
  const password = $("password").value;
  if (!email || !password) { $("auth-message").textContent = "Please enter your email and password."; return; }
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok) handleAuthSuccess(data);
  else $("auth-message").textContent = data.error || failText;
}
function register() { authenticate("/api/auth/register", "Registration failed"); }
function login() { authenticate("/api/auth/login", "Login failed"); }

function handleAuthSuccess(data) {
  token = data.access_token;
  localStorage.setItem("stayhappy_token", token);
  if (data.user && data.user.email) $("auth-status").textContent = data.user.email.split("@")[0];
  showApp();
}

// ---------- journal ----------
async function submitJournal() {
  const content = $("journal-text").value.trim();
  if (!content) return;
  const res = await api("/api/journal", { method: "POST", body: JSON.stringify({ content }) });
  const data = await res.json();
  if (res.ok) {
    $("journal-text").value = "";
    $("journal-message").textContent = data.crisis_flag
      ? (data.support_message || "We noticed this might be heavy. Please reach out to someone you trust or a helpline. 💛")
      : "Saved ✨ Our check-in reads this as: " + (data.entry.risk_label || "—");
    loadJournal();
  }
}

async function loadJournal() {
  const res = await api("/api/journal");
  const entries = await res.json();
  const list = $("journal-list");
  list.innerHTML = "";
  $("stat-entries").textContent = entries.length;
  if (!entries.length) {
    list.innerHTML = '<div class="empty">Your first entry will bloom here 🌸</div>';
    return;
  }
  entries.forEach((e) => {
    const div = document.createElement("div");
    const label = (e.risk_label || "unknown").toLowerCase();
    div.className = "journal-entry" + (label === "high" ? " crisis" : "");
    const top = document.createElement("div");
    top.className = "row space";
    top.style.marginTop = "0";
    const pill = document.createElement("span");
    pill.className = "pill " + (["low", "moderate", "high"].includes(label) ? label : "unknown");
    pill.textContent = label;
    const when = document.createElement("small");
    when.className = "muted";
    when.textContent = e.created_at ? new Date(e.created_at + "Z").toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";
    top.append(pill, when);
    const p = document.createElement("p");
    p.textContent = e.content;
    div.append(top, p);
    list.appendChild(div);
  });
}

// ---------- mood ----------
function updateMoodFace() {
  const v = parseInt($("mood-score").value);
  const [face, label] = MOODS[v];
  $("mood-face").textContent = face;
  $("mood-label").textContent = label;
  $("mood-value").textContent = v;
  $("mood-face").classList.add("pop");
  setTimeout(() => $("mood-face").classList.remove("pop"), 150);
}

async function logMood() {
  const score = parseInt($("mood-score").value);
  if (!score || score < 1 || score > 10) return;
  await api("/api/mood", { method: "POST", body: JSON.stringify({ score, tags: [] }) });
  loadMoodTrend();
}

async function loadMoodTrend() {
  const res = await api("/api/mood/trend");
  const data = await res.json();
  const scores = data.scores || [];
  $("stat-mood").textContent = scores.length ? MOODS[scores[scores.length - 1]]?.[0] || scores[scores.length - 1] : "–";

  if (moodChart) moodChart.destroy();
  const ctx = $("moodChart").getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, "rgba(255,122,107,0.35)");
  grad.addColorStop(1, "rgba(142,107,191,0.02)");
  moodChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: data.labels || [],
      datasets: [{
        label: "Mood",
        data: scores,
        borderColor: "#ff7a6b",
        backgroundColor: grad,
        pointBackgroundColor: "#8e6bbf",
        pointRadius: 4,
        borderWidth: 3,
        tension: 0.4,
        fill: true,
      }],
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        y: { min: 1, max: 10, grid: { color: "rgba(45,34,53,0.06)" }, ticks: { stepSize: 3 } },
        x: { grid: { display: false } },
      },
    },
  });
}

// ---------- breathing ----------
let breathing = null;
function toggleBreathing() {
  const circle = $("breathe-circle");
  const text = $("breathe-text");
  if (breathing) {
    clearInterval(breathing); breathing = null;
    circle.classList.remove("inhale"); text.textContent = "Tap to start";
    return;
  }
  let inhale = true;
  const step = () => {
    circle.classList.toggle("inhale", inhale);
    text.textContent = inhale ? "Breathe in…" : "Breathe out…";
    inhale = !inhale;
  };
  step();
  breathing = setInterval(step, 4000);
}

// ---------- chat ----------
async function sendChat() {
  const input = $("chat-input");
  const message = input.value.trim();
  if (!message) return;
  appendChatMessage("user", message);
  input.value = "";
  const typing = appendTyping();
  try {
    const res = await api("/api/chat", { method: "POST", body: JSON.stringify({ message }) });
    const data = await res.json();
    typing.remove();
    appendChatMessage("assistant", data.reply || "I'm here. Could you say that again?");
  } catch (e) {
    typing.remove();
  }
}

async function loadChatHistory() {
  const res = await api("/api/chat/history");
  const messages = await res.json();
  const win = $("chat-window");
  win.innerHTML = "";
  if (!messages.length) {
    win.innerHTML = '<div class="chat-empty" id="chat-empty">Say hi 👋 — I\'m here to listen, any time.</div>';
  }
  messages.forEach((m) => appendChatMessage(m.role, m.content));
}

function appendChatMessage(role, content) {
  const win = $("chat-window");
  const empty = $("chat-empty");
  if (empty) empty.remove();
  const div = document.createElement("div");
  div.className = "chat-msg " + role;
  div.textContent = content;
  win.appendChild(div);
  win.scrollTop = win.scrollHeight;
  return div;
}

function appendTyping() {
  const div = appendChatMessage("assistant", "");
  div.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
  return div;
}

// ---------- start ----------
document.addEventListener("DOMContentLoaded", () => {
  $("breathe-circle").addEventListener("click", toggleBreathing);
  $("password").addEventListener("keydown", (e) => { if (e.key === "Enter") login(); });
  if (token) showApp();
});
