// PulseDB — browser dashboard (vanilla JS, no build step)
// Talks to the Flask REST API over HTTP; the API talks to PostgreSQL.
const API = document.querySelector('meta[name="api-base"]').content || "/api";

let sessionLog = [];
let libraryCache = [];

// ─── helpers ──────────────────────────────────────────────────────────
function $(id) { return document.getElementById(id); }

async function apiGet(path) {
  const res = await fetch(API + path);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function apiPost(path, body) {
  const res = await fetch(API + path, {
    method: "POST", headers: {"Content-Type": "application/json"},
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(await errorMessage(res));
  return res.json();
}

async function apiPut(path, body) {
  const res = await fetch(API + path, {
    method: "PUT", headers: {"Content-Type": "application/json"},
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(await errorMessage(res));
  return res.json();
}

async function apiDelete(path) {
  const res = await fetch(API + path, { method: "DELETE" });
  if (!res.ok) throw new Error(await errorMessage(res));
  return res.json();
}

async function errorMessage(res) {
  try {
    const data = await res.json();
    return data.error || `HTTP ${res.status}`;
  } catch (e) {
    return `HTTP ${res.status}`;
  }
}

function setStatus(el, ok, msg) {
  el.innerHTML = `<span class="status-dot ${ok ? 'green' : 'red'}"></span>${msg}`;
}

function setLoading(el) {
  el.innerHTML = `<span class="spinner"></span>Loading...`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

// ─── DATABASE STATUS ─────────────────────────────────────────────────
async function checkHealth() {
  const dot = $("db-status").querySelector(".status-dot");
  const text = $("db-status-text");
  try {
    const data = await apiGet("/health");
    dot.className = "status-dot green";
    text.textContent = `${data.database} ${data.version} · connected`;
  } catch (e) {
    dot.className = "status-dot red";
    text.textContent = "PostgreSQL unreachable";
  }
}

// ─── RENDER LIBRARY ──────────────────────────────────────────────────
function renderLibrary() {
  const query = $("lib-search").value.trim().toLowerCase();
  const songs = query
    ? libraryCache.filter(s =>
        [s.title, s.artist, s.genre].some(v => String(v).toLowerCase().includes(query)))
    : libraryCache;

  $("library-tbody").innerHTML = songs.map((s, i) =>
    `<tr><td>${i + 1}</td><td>${escapeHtml(s.title)}</td><td>${escapeHtml(s.artist)}</td><td>${escapeHtml(s.genre)}</td></tr>`
  ).join("");

  setStatus($("lib-status"), true, `${songs.length} songs loaded`);
}

async function loadLibrary() {
  const status = $("lib-status");
  setLoading(status);
  try {
    libraryCache = await apiGet("/songs");
    renderLibrary();
  } catch (e) {
    $("library-tbody").innerHTML = `<tr><td colspan="4" style="color:#dc2626;text-align:center;padding:20px">Failed to load library — ${escapeHtml(e.message)}</td></tr>`;
    setStatus(status, false, "API unreachable");
  }
}

// ─── RENDER TRENDING ─────────────────────────────────────────────────
async function loadTrending() {
  const status = $("trend-status");
  setLoading(status);
  try {
    const [trending, fans] = await Promise.all([apiGet("/trending"), apiGet("/fans")]);
    const rankClass = i => i === 0 ? "rank-1" : i === 1 ? "rank-2" : i === 2 ? "rank-3" : "";
    $("trending-list").innerHTML = trending.map((s, i) =>
      `<li>
        <span class="rank-num ${rankClass(i)}">${i + 1}</span>
        <div class="rank-info">
          <div class="rank-title">${escapeHtml(s.title)}</div>
          <div class="rank-meta">${escapeHtml(s.artist)} · ${escapeHtml(s.genre)}</div>
        </div>
        <span class="rank-count">${s.streams} streams</span>
      </li>`
    ).join("");
    $("fans-list").innerHTML = fans.length
      ? fans.map((f, i) =>
          `<li>
            <span class="rank-num ${rankClass(i)}">${i + 1}</span>
            <div class="rank-info">
              <div class="rank-title">${escapeHtml(f.username)}</div>
              <div class="rank-meta">${escapeHtml(f.email)} · ${escapeHtml(f.country)} · ${escapeHtml(f.plan)}</div>
            </div>
            <span class="rank-count">${f.streams} streams</span>
          </li>`
        ).join("")
      : '<li style="color:#999;font-size:0.8rem">No users with 3+ streams yet.</li>';
    setStatus(status, true, "Live data from PostgreSQL");
  } catch (e) {
    $("trending-list").innerHTML = $("fans-list").innerHTML = `<li style="color:#dc2626;font-size:0.8rem">Failed to load — ${escapeHtml(e.message)}</li>`;
    setStatus(status, false, "API unreachable");
  }
}

// ─── LOAD FORM DROPDOWNS ─────────────────────────────────────────────
async function loadFormData() {
  const status = $("sim-status");
  setLoading(status);
  try {
    const [users, songs] = await Promise.all([apiGet("/users"), apiGet("/songs/list")]);
    $("sim-user").innerHTML = users.map(u => `<option value="${u.id}">${escapeHtml(u.name)} — ${escapeHtml(u.email)}</option>`).join("");
    $("sim-song").innerHTML = songs.map(s => `<option value="${s.id}">${escapeHtml(s.title)} — ${escapeHtml(s.artist)}</option>`).join("");
    setStatus(status, true, "Form ready");
    $("sim-btn").disabled = false;
  } catch (e) {
    $("sim-user").innerHTML = $("sim-song").innerHTML = "<option>— unavailable —</option>";
    setStatus(status, false, "API unreachable — form disabled");
    $("sim-btn").disabled = true;
  }
}

// ─── HANDLE STREAM SUBMISSION ────────────────────────────────────────
async function handleStream() {
  const btn = $("sim-btn");
  const toast = $("sim-toast");
  btn.disabled = true;
  toast.className = "toast";
  try {
    const data = await apiPost("/stream", {
      userId: parseInt($("sim-user").value),
      songId: parseInt($("sim-song").value),
      deviceType: $("sim-device").value
    });
    const userName = $("sim-user").selectedOptions[0].text.split(" — ")[0];
    const songTitle = $("sim-song").selectedOptions[0].text.split(" — ")[0];
    const device = $("sim-device").value;
    sessionLog.push({user: userName, song: songTitle, device, ts: new Date().toLocaleString()});
    renderActivityLog();
    toast.textContent = `Stream #${data.streamId} recorded: ${userName} played "${songTitle}" on ${device}.`;
    toast.className = "toast show";
    loadTrending();
  } catch (e) {
    const msg = e.message.includes("Failed to fetch")
      ? "Cannot reach the API. Make sure the Flask server is running on port 5000."
      : e.message;
    toast.textContent = `Error: ${msg}`;
    toast.className = "toast show error";
  }
  btn.disabled = false;
  setTimeout(() => toast.className = "toast", 3500);
}

function renderActivityLog() {
  const log = $("activity-log");
  if (!sessionLog.length) {
    log.innerHTML = '<li style="color:#999;font-size:0.8rem">No streams recorded this session.</li>';
    return;
  }
  log.innerHTML = sessionLog.slice().reverse().map(e =>
    `<li><span class="rank-info"><span class="rank-title">${escapeHtml(e.user)}</span><span class="rank-meta">${escapeHtml(e.song)} · ${escapeHtml(e.device)} · ${escapeHtml(e.ts)}</span></span></li>`
  ).join("");
}

// ─── MANAGE USERS ────────────────────────────────────────────────────
let editingUserId = null;

async function loadUsers() {
  const status = $("users-status");
  setLoading(status);
  try {
    const users = await apiGet("/users");
    $("users-tbody").innerHTML = users.map(u =>
      `<tr>
        <td>${u.id}</td>
        <td>${escapeHtml(u.name)}</td>
        <td>${escapeHtml(u.email)}</td>
        <td>${escapeHtml(u.country)}</td>
        <td>${escapeHtml(u.plan)}</td>
        <td>
          <button class="btn" style="padding:4px 12px;font-size:0.78rem" onclick="editUser(${u.id},'${escapeHtml(u.name)}','${escapeHtml(u.email)}','${escapeHtml(u.country)}','${escapeHtml(u.plan)}')">Edit</button>
          <button class="btn" style="padding:4px 12px;font-size:0.78rem;background:#dc2626" onclick="deleteUser(${u.id})">Del</button>
        </td>
      </tr>`
    ).join("");
    setStatus(status, true, `${users.length} users`);
  } catch (e) {
    $("users-tbody").innerHTML = `<tr><td colspan="6" style="color:#dc2626;text-align:center">Failed to load</td></tr>`;
    setStatus(status, false, "API unreachable");
  }
}

function editUser(id, name, email, country, plan) {
  editingUserId = id;
  $("user-form-title").textContent = "Edit User";
  $("user-username").value = name;
  $("user-email").value = email;
  $("user-country").value = country;
  $("user-plan").value = plan;
  $("user-save-btn").textContent = "Update User";
  $("user-cancel-btn").style.display = "inline-block";
}

function cancelEditUser() {
  editingUserId = null;
  $("user-form-title").textContent = "Add User";
  $("user-username").value = "";
  $("user-email").value = "";
  $("user-country").value = "";
  $("user-plan").value = "Free";
  $("user-save-btn").textContent = "Add User";
  $("user-cancel-btn").style.display = "none";
}

async function saveUser() {
  const toast = $("user-toast");
  toast.className = "toast";
  const body = {
    username: $("user-username").value.trim(),
    email: $("user-email").value.trim(),
    country: $("user-country").value.trim(),
    plan: $("user-plan").value
  };
  if (!body.username || !body.email || !body.country) {
    toast.textContent = "Username, Email, and Country are required.";
    toast.className = "toast show error";
    return;
  }
  try {
    if (editingUserId) {
      await apiPut(`/users/${editingUserId}`, body);
      toast.textContent = `User "${body.username}" updated.`;
    } else {
      await apiPost("/users", body);
      toast.textContent = `User "${body.username}" added.`;
    }
    toast.className = "toast show";
    cancelEditUser();
    loadUsers();
    loadFormData();
  } catch (e) {
    toast.textContent = `Error: ${e.message}`;
    toast.className = "toast show error";
  }
  setTimeout(() => toast.className = "toast", 3000);
}

async function deleteUser(id) {
  if (!confirm("Delete this user and all their streams/playlists?")) return;
  try {
    await apiDelete(`/users/${id}`);
    loadUsers();
    loadFormData();
    loadTrending();
  } catch (e) {
    alert("Delete failed: " + e.message);
  }
}

// ─── MANAGE ARTISTS ──────────────────────────────────────────────────
let editingArtistId = null;

async function loadArtists() {
  const status = $("artists-status");
  setLoading(status);
  try {
    const artists = await apiGet("/artists");
    $("artists-tbody").innerHTML = artists.map(a =>
      `<tr>
        <td>${a.id}</td>
        <td>${escapeHtml(a.name)}</td>
        <td>${escapeHtml(a.genre)}</td>
        <td>${escapeHtml(a.country)}</td>
        <td>${a.listeners.toLocaleString()}</td>
        <td>
          <button class="btn" style="padding:4px 12px;font-size:0.78rem" onclick="editArtist(${a.id},'${escapeHtml(a.name)}','${escapeHtml(a.genre)}','${escapeHtml(a.country)}',${a.listeners})">Edit</button>
          <button class="btn" style="padding:4px 12px;font-size:0.78rem;background:#dc2626" onclick="deleteArtist(${a.id})">Del</button>
        </td>
      </tr>`
    ).join("");
    setStatus(status, true, `${artists.length} artists`);
  } catch (e) {
    $("artists-tbody").innerHTML = `<tr><td colspan="6" style="color:#dc2626;text-align:center">Failed to load</td></tr>`;
    setStatus(status, false, "API unreachable");
  }
}

function editArtist(id, name, genre, country, listeners) {
  editingArtistId = id;
  $("artist-form-title").textContent = "Edit Artist";
  $("artist-name").value = name;
  $("artist-genre").value = genre;
  $("artist-country").value = country;
  $("artist-listeners").value = listeners;
  $("artist-save-btn").textContent = "Update Artist";
  $("artist-cancel-btn").style.display = "inline-block";
}

function cancelEditArtist() {
  editingArtistId = null;
  $("artist-form-title").textContent = "Add Artist";
  $("artist-name").value = "";
  $("artist-genre").value = "";
  $("artist-country").value = "";
  $("artist-listeners").value = "0";
  $("artist-save-btn").textContent = "Add Artist";
  $("artist-cancel-btn").style.display = "none";
}

async function saveArtist() {
  const toast = $("artist-toast");
  toast.className = "toast";
  const body = {
    name: $("artist-name").value.trim(),
    genre: $("artist-genre").value.trim(),
    country: $("artist-country").value.trim(),
    listeners: parseInt($("artist-listeners").value) || 0
  };
  if (!body.name || !body.genre || !body.country) {
    toast.textContent = "Name, Genre, and Country are required.";
    toast.className = "toast show error";
    return;
  }
  try {
    if (editingArtistId) {
      await apiPut(`/artists/${editingArtistId}`, body);
      toast.textContent = `Artist "${body.name}" updated.`;
    } else {
      await apiPost("/artists", body);
      toast.textContent = `Artist "${body.name}" added.`;
    }
    toast.className = "toast show";
    cancelEditArtist();
    loadArtists();
  } catch (e) {
    toast.textContent = `Error: ${e.message}`;
    toast.className = "toast show error";
  }
  setTimeout(() => toast.className = "toast", 3000);
}

async function deleteArtist(id) {
  if (!confirm("Delete this artist and all their songs/streams?")) return;
  try {
    await apiDelete(`/artists/${id}`);
    loadArtists();
  } catch (e) {
    alert("Delete failed: " + e.message);
  }
}

// ─── TAB SWITCHING ──────────────────────────────────────────────────
function activateTab(name) {
  const button = document.querySelector(`#tabs button[data-panel="${name}"]`);
  if (!button) return;
  document.querySelectorAll("#tabs button").forEach(b => b.classList.remove("active"));
  button.classList.add("active");
  document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
  $("panel-" + name).classList.add("active");
  if (name === "users") loadUsers();
  if (name === "artists") loadArtists();
}

$("tabs").addEventListener("click", e => {
  if (e.target.tagName !== "BUTTON") return;
  activateTab(e.target.dataset.panel);
  if (location.hash !== "#" + e.target.dataset.panel) {
    history.replaceState(null, "", "#" + e.target.dataset.panel);
  }
});

window.addEventListener("hashchange", () => {
  activateTab(location.hash.replace("#", "") || "browse");
});

$("lib-search").addEventListener("input", renderLibrary);

// ─── INIT ────────────────────────────────────────────────────────────
$("sim-btn").addEventListener("click", handleStream);
$("user-save-btn").addEventListener("click", saveUser);
$("artist-save-btn").addEventListener("click", saveArtist);
activateTab(location.hash.replace("#", "") || "browse");
checkHealth();
loadLibrary();
loadTrending();
loadFormData();
renderActivityLog();
loadUsers();
