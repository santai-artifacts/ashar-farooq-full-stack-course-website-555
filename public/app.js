// ---------------------------------------------------------------------------
// 6.100L course portal — client SPA
// ---------------------------------------------------------------------------

const state = {
  user: null,
  course: null,
  progress: {}, // key `${type}:${id}` -> status
  enrolled: 0,
};

const app = document.getElementById("app");
const $ = (sel, el = document) => el.querySelector(sel);

// ---------- utils ----------
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );

function fmtDate(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function fmtShort(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
function initials(name) {
  return name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

// Real titles for the named instructors, for a more authentic staff section.
const STAFF_ROLES = {
  "Prof. Ana Bell": "Senior Lecturer, EECS",
  "Prof. Eric Grimson": "Bernard M. Gordon Professor of Medical Engineering",
  "Prof. John Guttag": "Dugald C. Jackson Professor of EECS",
};
const TA_LIST = ["Ashar Farooq", "Ashhad Alam", "Yilin Li", "Stephen Hong"];
const staffInitials = (name) => initials(name.replace(/^(Prof\.|Dr\.)\s*/i, ""));
const staffRole = (name) => STAFF_ROLES[name] || "Course Instructor";

let toastTimer;
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}

async function api(path, opts = {}) {
  const method = (opts.method || "GET").toUpperCase();
  const canRetry = method === "GET"; // only auto-retry idempotent reads
  const maxTries = canRetry ? 3 : 1;
  let lastErr;
  for (let attempt = 0; attempt < maxTries; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 300 * attempt));
    try {
      const res = await fetch(path, {
        headers: { "Content-Type": "application/json" },
        ...opts,
      });
      // Transient server/proxy errors (e.g. preview cold start) — retry.
      if (res.status >= 500 && canRetry && attempt < maxTries - 1) {
        lastErr = new Error("Server not ready");
        continue;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      return data;
    } catch (e) {
      lastErr = e;
      if (!canRetry || attempt >= maxTries - 1) throw e;
    }
  }
  throw lastErr;
}

const pkey = (type, id) => `${type}:${id}`;
const isDone = (type, id) => !!state.progress[pkey(type, id)];

// ---------- data loading ----------
async function loadAll() {
  const [me, course, stats] = await Promise.all([
    api("/api/me"),
    api("/api/course"),
    api("/api/stats"),
  ]);
  state.user = me.user;
  state.course = course;
  state.enrolled = stats.enrolled;
  if (state.user) await loadProgress();
}

async function loadProgress() {
  try {
    const { progress } = await api("/api/progress");
    state.progress = {};
    for (const p of progress) state.progress[pkey(p.item_type, p.item_id)] = p.status;
  } catch {
    state.progress = {};
  }
}

async function toggleProgress(type, id, status) {
  const key = pkey(type, id);
  const on = !state.progress[key];
  if (on) state.progress[key] = status;
  else delete state.progress[key];
  try {
    await api("/api/progress", {
      method: "POST",
      body: JSON.stringify({ item_type: type, item_id: id, status: on ? status : "none" }),
    });
  } catch (e) {
    toast("Could not save. Try again.");
  }
  return on;
}

// ---------- header ----------
function renderAuthNav() {
  const el = document.getElementById("navAuth");
  if (state.user) {
    el.innerHTML = `
      <a href="#/profile" class="user-chip" title="Your profile">
        <span class="avatar">${esc(initials(state.user.name))}</span>
        <span class="nm">${esc(state.user.name.split(" ")[0])}</span>
      </a>
      <button class="btn btn-ghost btn-sm" id="logoutBtn">Log out</button>`;
    $("#logoutBtn").onclick = async () => {
      await api("/api/logout", { method: "POST" });
      state.user = null;
      state.progress = {};
      await loadAll();
      location.hash = "#/";
      render();
      toast("Logged out.");
    };
  } else {
    el.innerHTML = `
      <a href="#/login" class="btn btn-ghost btn-sm">Log in</a>
      <a href="#/signup" class="btn btn-primary btn-sm">Sign up</a>`;
  }
}

function setActiveNav(route) {
  document.querySelectorAll(".main-nav > a[data-route]").forEach((a) => {
    a.classList.toggle("active", a.dataset.route === route);
  });
}

// ---------- views ----------
function viewDashboard() {
  const c = state.course.course;
  const ann = state.course.announcements;
  const next = upcomingLecture();
  const nextPset = upcomingPset();

  return `
  <div class="view">
    <section class="hero">
      <p class="hero-code">${esc(c.code)} · ${esc(c.term)}</p>
      <h1>${esc(c.name)}</h1>
      <p>${esc(c.tagline || c.description)}</p>
      <div class="hero-meta">
        <span>📍 ${esc(c.meeting)}</span>
        <span>👥 ${state.enrolled} enrolled</span>
        <span>🎓 ${esc(c.units)}</span>
      </div>
      <div class="hero-actions">
        ${
          state.user
            ? `<a href="#/schedule" class="btn btn-white">Go to Schedule</a>
               <a href="#/assignments" class="btn btn-ghost">View Assignments</a>`
            : `<a href="#/signup" class="btn btn-white">Create your account</a>
               <a href="#/schedule" class="btn btn-ghost">Browse the syllabus</a>`
        }
      </div>
    </section>

    <div class="dash">
      <div class="stack">
        <div class="card">
          <div class="card-head"><h3>📣 Announcements</h3></div>
          ${ann
            .map(
              (a) => `
            <div class="announce">
              <div class="meta">${fmtDate(a.date)}</div>
              <h4>${esc(a.title)}</h4>
              <p>${esc(a.body)}</p>
            </div>`
            )
            .join("")}
        </div>

        <div class="card">
          <div class="card-head"><h3>🗓️ Class Structure</h3></div>
          <div class="info-row">
            <div class="ico">🎥</div>
            <div><div class="t">Watch before class</div>
            <div class="d">Short videos + finger exercises are released before each session so lecture time is hands-on.</div></div>
          </div>
          <div class="info-row">
            <div class="ico">🏛️</div>
            <div><div class="t">In person</div>
            <div class="d">${esc(c.meeting)}. Come ready to code alongside the instructors.</div></div>
          </div>
          <div class="info-row">
            <div class="ico">🧑‍🏫</div>
            <div><div class="t">Office hours</div>
            <div class="d">${esc(c.officeHours)}.</div></div>
          </div>
        </div>
      </div>

      <div class="stack">
        <div class="card card-pad">
          <div class="stat-row">
            <div class="stat"><div class="n">${state.course.lectures.length}</div><div class="l">Lectures</div></div>
            <div class="stat"><div class="n">${state.course.psets.length}</div><div class="l">Psets</div></div>
            <div class="stat"><div class="n">${state.course.quizzes.length}</div><div class="l">Quizzes</div></div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>⏭️ Up Next</h3></div>
          ${
            next
              ? `<div class="info-row"><div class="ico">📘</div>
                  <div><div class="t">Lecture ${next.num}: ${esc(next.title)}</div>
                  <div class="d">${fmtDate(next.date)} · ${esc(next.reading)}</div></div></div>`
              : ""
          }
          ${
            nextPset
              ? `<div class="info-row"><div class="ico">📝</div>
                  <div><div class="t">${esc(nextPset.title)}</div>
                  <div class="d">Due ${fmtDate(nextPset.due)}</div></div></div>`
              : ""
          }
          ${!next && !nextPset ? `<div class="empty">You're all caught up! 🎉</div>` : ""}
        </div>

        <div class="card">
          <div class="card-head"><h3>🧑‍🏫 Teaching Staff</h3></div>
          ${c.instructors
            .map(
              (n) => `
            <div class="staff-line">
              <div class="staff-avatar">${esc(staffInitials(n))}</div>
              <div>
                <div style="font-weight:600;font-size:14px">${esc(n)}</div>
                <div style="color:var(--muted);font-size:12.5px">${esc(staffRole(n))}</div>
              </div>
            </div>`
            )
            .join("")}
          <div class="staff-ta-head">Teaching Assistants</div>
          ${TA_LIST.map((n) => `
            <div class="staff-line">
              <div class="staff-avatar staff-avatar-ta">${esc(staffInitials(n))}</div>
              <div>
                <div style="font-weight:600;font-size:14px">${esc(n)}</div>
                <div style="color:var(--muted);font-size:12.5px">Teaching Assistant</div>
              </div>
            </div>`).join("")}
        </div>

        ${
          state.user
            ? progressCard()
            : `<div class="card card-pad" style="text-align:center">
                <div style="font-size:32px">🔓</div>
                <h3 style="margin:8px 0 6px">Unlock course materials</h3>
                <p style="color:var(--muted);font-size:14px;margin:0 0 16px">
                  Sign up to access lecture slides, code, recordings, and track your progress.</p>
                <a href="#/signup" class="btn btn-primary btn-block">Sign up free</a>
              </div>`
        }
      </div>
    </div>
  </div>`;
}

function progressCard() {
  const totals = { lecture: state.course.lectures.length, pset: state.course.psets.length };
  const done = { lecture: 0, pset: 0 };
  for (const k of Object.keys(state.progress)) {
    const [t] = k.split(":");
    if (t in done) done[t]++;
  }
  const pct = Math.round(((done.lecture + done.pset) / (totals.lecture + totals.pset)) * 100) || 0;
  return `
    <div class="card card-pad">
      <h3 style="margin:0 0 4px">Your Progress</h3>
      <div class="progress-bar"><span style="width:${pct}%"></span></div>
      <div style="font-size:13px;color:var(--muted)">${done.lecture}/${totals.lecture} lectures · ${done.pset}/${totals.pset} psets · ${pct}% complete</div>
      <a href="#/profile" class="btn btn-ghost btn-sm btn-block" style="margin-top:14px">View full progress</a>
    </div>`;
}

function upcomingLecture() {
  const today = new Date().toISOString().slice(0, 10);
  return state.course.lectures.find((l) => l.date >= today) || null;
}
function upcomingPset() {
  const today = new Date().toISOString().slice(0, 10);
  return state.course.psets.find((p) => p.due >= today) || null;
}

function viewSchedule() {
  const locked = !state.user;
  const rows = state.course.lectures
    .map((l) => {
      const materials = locked
        ? `<span class="mat-lock" data-lock>🔒 Slides</span>
           <span class="mat-lock" data-lock>🔒 Video</span>`
        : `<a class="mat-link" href="${esc(l.slides)}" target="_blank" rel="noopener">📑 Slides (PDF)</a>${
            l.recording
              ? `<a class="mat-link" href="${esc(l.recording)}" target="_blank" rel="noopener">▶ Video</a>`
              : ""
          }`;
      const check = state.user
        ? `<input type="checkbox" class="chk" data-prog data-type="lecture" data-id="${l.num}" ${
            isDone("lecture", l.num) ? "checked" : ""
          } title="Mark lecture watched" />`
        : "";
      return `
      <tr>
        <td>${check}</td>
        <td><span class="lec-num">L${l.num}</span></td>
        <td>${fmtShort(l.date)}</td>
        <td>
          <div class="lec-title">${esc(l.title)}</div>
          <div class="lec-topics">${l.topics.map(esc).join(" · ")}</div>
        </td>
        <td>${esc(l.reading)}</td>
        <td><div class="mat-links">${materials}</div></td>
      </tr>`;
    })
    .join("");

  return `
  <div class="view">
    <h2 class="section-title">Course Schedule</h2>
    <p class="section-sub">${state.course.lectures.length} lectures · ${esc(state.course.course.term)}${
    state.user ? " · check off lectures as you watch them" : ""
  }</p>
    ${locked ? lockBanner("Log in to open lecture slides, code, and recordings.") : ""}
    <div class="card table-wrap">
      <table class="sched">
        <thead>
          <tr>
            <th></th><th>#</th><th>Date</th><th>Topic</th><th>Reading</th><th>Materials</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p style="font-size:12px;color:var(--muted);margin-top:14px">
      Slides &amp; lecture videos courtesy of
      <a href="https://ocw.mit.edu/" target="_blank" rel="noopener">MIT OpenCourseWare</a>
      (6.0001 &amp; 6.0002, Fall 2016) under CC BY-NC-SA 4.0.
    </p>
  </div>`;
}

let assignTab = "psets";
function viewAssignments() {
  const tabs = [
    ["psets", "Problem Sets"],
    ["quizzes", "Micro Quizzes"],
    ["finger", "Finger Exercises"],
  ];
  return `
  <div class="view">
    <h2 class="section-title">Assignments</h2>
    <p class="section-sub">Problem sets, quizzes, and finger exercises for the term.</p>
    ${!state.user ? lockBanner("Log in to track which assignments you've completed.") : ""}
    <div class="assign-tabs">
      ${tabs
        .map(
          ([k, label]) =>
            `<button data-tab="${k}" class="${assignTab === k ? "active" : ""}">${label}</button>`
        )
        .join("")}
    </div>
    <div class="card" id="assignBody">${assignBody()}</div>
  </div>`;
}

function assignBody() {
  if (assignTab === "psets") {
    return state.course.psets
      .map((p) => {
        const done = isDone("pset", p.id);
        return `
        <div class="pset">
          <div>
            <h4>${esc(p.title)}</h4>
            <p>${esc(p.summary)}</p>
            <div class="dates">
              <span><b>Out:</b> ${fmtShort(p.out)}</span>
              <span><b>Checkpoint:</b> ${fmtShort(p.halfway)}</span>
              <span><b>Due:</b> ${fmtShort(p.due)}, 9:00 PM</span>
              <span><b>Points:</b> ${p.points}</span>
            </div>
          </div>
          <div class="pset-side">
            ${
              done
                ? `<span class="badge badge-good">✓ Submitted</span>`
                : `<span class="badge">Not started</span>`
            }
            ${
              state.user
                ? `<button class="btn ${done ? "btn-ghost" : "btn-primary"} btn-sm" data-prog data-type="pset" data-id="${p.id}" data-status="submitted">
                    ${done ? "Undo" : "Mark submitted"}</button>`
                : ""
            }
          </div>
        </div>`;
      })
      .join("");
  }
  if (assignTab === "quizzes") {
    return state.course.quizzes
      .map((q) => {
        const done = isDone("quiz", q.id);
        return `
        <div class="list-row">
          ${
            state.user
              ? `<input type="checkbox" class="chk" data-prog data-type="quiz" data-id="${q.id}" data-status="done" ${
                  done ? "checked" : ""
                } />`
              : ""
          }
          <div class="grow">
            <div style="font-weight:600">${esc(q.title)}</div>
            <div style="color:var(--muted);font-size:13px">Covers ${esc(q.covers)}</div>
          </div>
          <div class="rt">${fmtShort(q.date)}<br />${q.minutes} min</div>
        </div>`;
      })
      .join("");
  }
  // finger
  return state.course.fingerExercises
    .map((f) => {
      const done = isDone("finger", f.id);
      return `
      <div class="list-row">
        ${
          state.user
            ? `<input type="checkbox" class="chk" data-prog data-type="finger" data-id="${f.id}" data-status="done" ${
                done ? "checked" : ""
              } />`
            : ""
        }
        <div class="grow">
          <div style="font-weight:600">${esc(f.title)}</div>
          <div style="color:var(--muted);font-size:13px">Released ${fmtShort(f.released)}</div>
        </div>
        <div class="rt">Due ${fmtShort(f.due)}</div>
      </div>`;
    })
    .join("");
}

function viewResources() {
  return `
  <div class="view">
    <h2 class="section-title">Resources &amp; Help</h2>
    <p class="section-sub">Everything you need to get set up, get unstuck, and go deeper.</p>
    <div class="res-grid">
      ${state.course.resources
        .map(
          (g) => `
        <div class="res-group">
          <h3>${esc(g.group)}</h3>
          ${g.items
            .map(
              (it) => `
            <div class="res-item">
              <div class="n">${esc(it.name)}</div>
              <div class="d">${esc(it.desc)}</div>
            </div>`
            )
            .join("")}
        </div>`
        )
        .join("")}
    </div>
  </div>`;
}

function viewAbout() {
  const c = state.course.course;
  return `
  <div class="view">
    <h2 class="section-title">About ${esc(c.code)}</h2>
    <p class="section-sub">${esc(c.name)} · ${esc(c.term)}</p>
    <div style="max-width:760px">
      <figure class="about-cover">
        <img src="https://images.unsplash.com/photo-1498243691581-b145c3f54a5a?auto=format&fit=crop&w=1600&q=60"
             alt="Students working through code together in a university computer lab" loading="lazy" />
        <figcaption>Lectures meet in person — ${esc(c.meeting)}.</figcaption>
      </figure>
    </div>
    <div class="grid" style="grid-template-columns:1fr;max-width:760px">
      <div class="card card-pad">
        <h3 style="margin-top:0">Course Description</h3>
        <p style="color:var(--ink-soft)">${esc(c.description)}</p>
        <p style="color:var(--ink-soft)">By the end of the term you'll be writing, testing, and debugging small-to-medium Python programs, reasoning about algorithmic efficiency, and using core data structures to model real problems. No prior experience required.</p>
      </div>
      <div class="card card-pad">
        <h3 style="margin-top:0">Logistics</h3>
        <div class="info-row" style="padding-left:0"><div class="ico">📍</div><div><div class="t">Lectures</div><div class="d">${esc(c.meeting)}</div></div></div>
        <div class="info-row" style="padding-left:0"><div class="ico">🧑‍🏫</div><div><div class="t">Office Hours</div><div class="d">${esc(c.officeHours)}</div></div></div>
        <div class="info-row" style="padding-left:0;border-bottom:0"><div class="ico">🎓</div><div><div class="t">Units</div><div class="d">${esc(c.units)}</div></div></div>
      </div>
      <div class="card card-pad">
        <h3 style="margin-top:0">Teaching Staff</h3>
        <div class="staff-grid">
          ${c.instructors
            .map(
              (n) => `
            <div class="staff-card">
              <div class="staff-avatar">${esc(staffInitials(n))}</div>
              <div>
                <div class="nm">${esc(n)}</div>
                <div class="role">${esc(staffRole(n))}</div>
              </div>
            </div>`
            )
            .join("")}
        </div>
        <p style="color:var(--ink-soft);margin:16px 0 0">Plus a team of TAs and LAs available through office hours and the Help Queue.</p>
      </div>
      <div class="card card-pad">
        <h3 style="margin-top:0">Grading</h3>
        <p style="color:var(--ink-soft);margin-bottom:0">Problem sets, in-class micro quizzes, and finger exercises. Micro Quiz 0 is diagnostic and does not count. Late policy and detailed rubric are posted on the Course Info page.</p>
      </div>
      <div class="card card-pad">
        <h3 style="margin-top:0">Syllabus</h3>
        <p style="color:var(--ink-soft)">The full course syllabus — grading breakdown, collaboration policy, textbook, and schedule.</p>
        <a class="btn btn-primary" href="/materials/syllabus.pdf" target="_blank" rel="noopener">📄 View the Syllabus (PDF)</a>
      </div>
    </div>
  </div>`;
}

function lockBanner(msg) {
  return `
    <div class="lock-banner">
      <div class="ico">🔒</div>
      <div>
        <div class="t">Members-only content</div>
        <div class="d">${esc(msg)}</div>
      </div>
      <a href="#/login" class="btn btn-primary btn-sm">Log in</a>
    </div>`;
}

// ---------- auth views ----------
function viewSignup() {
  if (state.user) { location.hash = "#/profile"; return ""; }
  return `
  <div class="view auth-wrap">
    <div class="card auth-card">
      <h2>Create your account</h2>
      <p class="sub">Join ${esc(state.course.course.code)} to unlock materials and track your progress.</p>
      <div class="form-error" id="formError"></div>
      <form id="signupForm">
        <div class="field">
          <label for="su-name">Full name</label>
          <input id="su-name" name="name" autocomplete="name" required placeholder="Ada Lovelace" />
        </div>
        <div class="field-row">
          <div class="field">
            <label for="su-kerb">Kerberos (optional)</label>
            <input id="su-kerb" name="kerberos" autocomplete="username" placeholder="alovelace" />
          </div>
          <div class="field">
            <label for="su-year">Year</label>
            <select id="su-year" name="year">
              <option value="">Select…</option>
              <option>First-year</option><option>Sophomore</option>
              <option>Junior</option><option>Senior</option>
              <option>Graduate</option><option>Other</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label for="su-email">Email</label>
          <input id="su-email" name="email" type="email" autocomplete="email" required placeholder="you@mit.edu" />
        </div>
        <div class="field">
          <label for="su-pass">Password</label>
          <input id="su-pass" name="password" type="password" autocomplete="new-password" required placeholder="At least 8 characters" />
        </div>
        <button type="submit" class="btn btn-primary btn-block" id="suBtn">Sign up</button>
      </form>
      <div class="auth-alt">Already have an account? <a href="#/login">Log in</a></div>
    </div>
  </div>`;
}

function viewLogin() {
  if (state.user) { location.hash = "#/profile"; return ""; }
  return `
  <div class="view auth-wrap">
    <div class="card auth-card">
      <h2>Welcome back</h2>
      <p class="sub">Log in to ${esc(state.course.course.code)}.</p>
      <div class="form-error" id="formError"></div>
      <form id="loginForm">
        <div class="field">
          <label for="li-email">Email</label>
          <input id="li-email" name="email" type="email" autocomplete="email" required placeholder="you@mit.edu" />
        </div>
        <div class="field">
          <label for="li-pass">Password</label>
          <input id="li-pass" name="password" type="password" autocomplete="current-password" required placeholder="Your password" />
        </div>
        <button type="submit" class="btn btn-primary btn-block" id="liBtn">Log in</button>
      </form>
      <div class="auth-alt">New here? <a href="#/signup">Create an account</a></div>
    </div>
  </div>`;
}

function viewProfile() {
  if (!state.user) { location.hash = "#/login"; return ""; }
  const u = state.user;
  const totals = {
    lecture: state.course.lectures.length,
    pset: state.course.psets.length,
    quiz: state.course.quizzes.length,
    finger: state.course.fingerExercises.length,
  };
  const done = { lecture: 0, pset: 0, quiz: 0, finger: 0 };
  for (const k of Object.keys(state.progress)) {
    const [t] = k.split(":");
    if (t in done) done[t]++;
  }
  const totalItems = Object.values(totals).reduce((a, b) => a + b, 0);
  const doneItems = Object.values(done).reduce((a, b) => a + b, 0);
  const pct = Math.round((doneItems / totalItems) * 100) || 0;

  const stat = (label, d, t) => `
    <div class="stat"><div class="n">${d}/${t}</div><div class="l">${label}</div></div>`;

  return `
  <div class="view">
    <div class="profile-head">
      <div class="big-avatar">${esc(initials(u.name))}</div>
      <div>
        <h2 class="section-title" style="margin:0">${esc(u.name)}</h2>
        <p class="section-sub" style="margin:0">${esc(u.email)}${u.year ? " · " + esc(u.year) : ""}${
    u.kerberos ? " · " + esc(u.kerberos) : ""
  }</p>
      </div>
    </div>

    <div class="card card-pad" style="margin-bottom:22px">
      <div style="display:flex;justify-content:space-between;align-items:baseline">
        <h3 style="margin:0">Overall Progress</h3>
        <span style="font-weight:700;color:var(--good)">${pct}%</span>
      </div>
      <div class="progress-bar" style="height:14px"><span style="width:${pct}%"></span></div>
      <p style="color:var(--muted);font-size:14px;margin:6px 0 0">${doneItems} of ${totalItems} items completed across the course.</p>
    </div>

    <div class="card card-pad">
      <h3 style="margin-top:0">By Category</h3>
      <div class="stat-row" style="flex-wrap:wrap">
        ${stat("Lectures watched", done.lecture, totals.lecture)}
        ${stat("Psets submitted", done.pset, totals.pset)}
        ${stat("Quizzes done", done.quiz, totals.quiz)}
        ${stat("Finger exercises", done.finger, totals.finger)}
      </div>
      <p style="color:var(--muted);font-size:13px;margin:16px 0 0">
        Update your progress from the <a href="#/schedule">Schedule</a> and <a href="#/assignments">Assignments</a> pages.
      </p>
    </div>
  </div>`;
}

// ---------- router ----------
const routes = {
  "/": viewDashboard,
  "/schedule": viewSchedule,
  "/assignments": viewAssignments,
  "/resources": viewResources,
  "/about": viewAbout,
  "/login": viewLogin,
  "/signup": viewSignup,
  "/profile": viewProfile,
};

function currentRoute() {
  const hash = location.hash.replace(/^#/, "") || "/";
  return routes[hash] ? hash : "/";
}

function render() {
  const route = currentRoute();
  renderAuthNav();
  setActiveNav(route);
  app.innerHTML = routes[route]();
  window.scrollTo(0, 0);
  bindViewEvents(route);
  // close mobile nav on navigation
  $("#mainNav").classList.remove("open");
  $("#navToggle").setAttribute("aria-expanded", "false");
}

function bindViewEvents(route) {
  // progress toggles (checkboxes + buttons)
  app.querySelectorAll("[data-prog]").forEach((el) => {
    el.addEventListener(el.tagName === "INPUT" ? "change" : "click", async (e) => {
      if (!state.user) { location.hash = "#/login"; return; }
      const { type, id } = el.dataset;
      const status = el.dataset.status || "watched";
      const on = await toggleProgress(type, id, status);
      // Re-render current view region to reflect state (buttons/badges)
      if (route === "/assignments") {
        $("#assignBody").innerHTML = assignBody();
        bindViewEvents(route);
      } else if (route === "/") {
        render();
      }
      toast(on ? "Marked complete ✓" : "Marked incomplete");
    });
  });

  // locked material clicks
  app.querySelectorAll("[data-lock]").forEach((el) => {
    el.addEventListener("click", () => {
      toast("Log in to access this material.");
      location.hash = "#/login";
    });
  });

  // assignment tabs
  app.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      assignTab = btn.dataset.tab;
      render();
    });
  });

  // signup
  const signupForm = $("#signupForm");
  if (signupForm) {
    signupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = $("#formError");
      err.classList.remove("show");
      const btn = $("#suBtn");
      btn.disabled = true; btn.textContent = "Creating account…";
      const fd = Object.fromEntries(new FormData(signupForm));
      try {
        const { user } = await api("/api/signup", { method: "POST", body: JSON.stringify(fd) });
        state.user = user;
        await loadAll();
        location.hash = "#/profile";
        render();
        toast(`Welcome, ${user.name.split(" ")[0]}! 🎉`);
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.add("show");
        btn.disabled = false; btn.textContent = "Sign up";
      }
    });
  }

  // login
  const loginForm = $("#loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = $("#formError");
      err.classList.remove("show");
      const btn = $("#liBtn");
      btn.disabled = true; btn.textContent = "Logging in…";
      const fd = Object.fromEntries(new FormData(loginForm));
      try {
        const { user } = await api("/api/login", { method: "POST", body: JSON.stringify(fd) });
        state.user = user;
        await loadAll();
        location.hash = "#/";
        render();
        toast(`Welcome back, ${user.name.split(" ")[0]}!`);
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.add("show");
        btn.disabled = false; btn.textContent = "Log in";
      }
    });
  }
}

// mobile nav toggle
document.getElementById("navToggle").addEventListener("click", () => {
  const nav = $("#mainNav");
  const open = nav.classList.toggle("open");
  $("#navToggle").setAttribute("aria-expanded", String(open));
});

window.addEventListener("hashchange", render);

// ---------------------------------------------------------------------------
// Course help bot (floating chat widget)
// ---------------------------------------------------------------------------

const cbHistory = []; // {role, content} kept in memory for this session
let cbBusy = false;

// ---- Memes: self-contained, course-flavored, always render (no external imgs) ----
const MEMES = [
  { top: "It's not a bug", bottom: "It's an undocumented feature", emoji: "🐛", bg: "linear-gradient(135deg,#1f8a4c,#0b5f33)" },
  { top: "When the code works", bottom: "But you have no idea why", emoji: "🧑‍💻", bg: "linear-gradient(135deg,#2b6cb0,#123a63)" },
  { top: "IndentationError: line 1", bottom: "…the code is one line long", emoji: "😩", bg: "linear-gradient(135deg,#b7791f,#6b4708)" },
  { top: "To understand recursion", bottom: "You must first understand recursion", emoji: "🔁", bg: "linear-gradient(135deg,#6d28d9,#3b1580)" },
  { top: "98 little bugs in the code", bottom: "Patch one around… 127 bugs in the code", emoji: "🎶", bg: "linear-gradient(135deg,#a31f34,#5f0f1e)" },
  { top: "Merge sort?", bottom: "I hardly know sort", emoji: "🃏", bg: "linear-gradient(135deg,#0d9488,#064e46)" },
  { top: "Me: I'll just fix one line", bottom: "git diff: 47 files changed", emoji: "🔥", bg: "linear-gradient(135deg,#dc2626,#7f1414)" },
  { top: "Big-O of my study plan", bottom: "O(cramming²)", emoji: "📈", bg: "linear-gradient(135deg,#4f46e5,#25207a)" },
  { top: "It worked on my machine", bottom: "Then we ship your machine", emoji: "🚢", bg: "linear-gradient(135deg,#0369a1,#052f4a)" },
  { top: "print('here')", bottom: "…the only debugger you'll ever need", emoji: "🖨️", bg: "linear-gradient(135deg,#7c2d12,#431407)" },
];
let cbLastMeme = -1;
function randomMeme() {
  let i = Math.floor(Math.random() * MEMES.length);
  if (i === cbLastMeme) i = (i + 1) % MEMES.length; // avoid immediate repeat
  cbLastMeme = i;
  return MEMES[i];
}
function cbMemeCard(m) {
  return `<div class="meme" style="background:${m.bg}">
    <div class="meme-top">${esc(m.top)}</div>
    <div class="meme-art">${m.emoji}</div>
    <div class="meme-bot">${esc(m.bottom)}</div>
  </div>`;
}
function cbShowMeme() {
  const m = randomMeme();
  // kept out of the AI context (see cbSend) — this is just for fun
  cbHistory.push({ role: "assistant", content: `${m.top} — ${m.bottom} 😹`, meme: m });
  cbRender();
}

// Minimal, safe Markdown → HTML for bot replies (everything is escaped first).
function mdToHtml(src) {
  const inline = (t) =>
    esc(t)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(
        /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener">$1</a>'
      );
  return String(src)
    .trim()
    .split(/\n{2,}/)
    .map((block) => {
      const cb = block.match(/^```(\w*)\n?([\s\S]*?)```$/);
      if (cb) return `<pre><code>${esc(cb[2].replace(/\n$/, ""))}</code></pre>`;
      const lines = block.split("\n");
      if (lines.every((l) => /^\s*[-*]\s+/.test(l)))
        return (
          "<ul>" +
          lines
            .map((l) => `<li>${inline(l.replace(/^\s*[-*]\s+/, ""))}</li>`)
            .join("") +
          "</ul>"
        );
      return "<p>" + lines.map(inline).join("<br>") + "</p>";
    })
    .join("");
}

function cbRender() {
  const box = document.getElementById("cbMsgs");
  if (!box) return;
  const greeting = `<div class="cb-msg bot"><div class="cb-bubble">
      <p>Hi! I'm the <strong>6.100L Course Assistant</strong>. Ask me about the schedule, deadlines, office hours, or a Python concept from the course.</p></div></div>
    <div class="cb-chips">
      ${["When is Problem Set 1 due?", "Explain recursion", "☀️ Weather in Cambridge, MA?"]
        .map((q) => `<button class="cb-chip" data-chip="${esc(q)}">${esc(q)}</button>`)
        .join("")}
      <button class="cb-chip cb-chip-meme" data-meme>🎲 Meme me</button>
    </div>`;
  const msgs = cbHistory
    .map((m) => {
      if (m.meme) {
        return `<div class="cb-msg bot"><div class="cb-bubble cb-bubble-meme">${cbMemeCard(
          m.meme
        )}</div></div>`;
      }
      return `<div class="cb-msg ${m.role === "user" ? "user" : "bot"}">
           <div class="cb-bubble">${
             m.role === "user" ? esc(m.content) : mdToHtml(m.content)
           }</div>
         </div>`;
    })
    .join("");
  const typing = cbBusy
    ? `<div class="cb-msg bot"><div class="cb-bubble cb-typing"><span></span><span></span><span></span></div></div>`
    : "";
  box.innerHTML = (cbHistory.length ? "" : greeting) + msgs + typing;
  box.scrollTop = box.scrollHeight;
}

async function cbSend(text) {
  const q = (text || "").trim();
  if (!q || cbBusy) return;
  cbHistory.push({ role: "user", content: q });
  cbBusy = true;
  cbRender();
  try {
    const { reply } = await api("/api/chat", {
      method: "POST",
      body: JSON.stringify({ messages: cbHistory.filter((m) => !m.meme) }),
    });
    cbHistory.push({ role: "assistant", content: reply });
  } catch (ex) {
    cbHistory.push({
      role: "assistant",
      content: `⚠️ ${ex.message || "Something went wrong. Please try again."}`,
    });
  } finally {
    cbBusy = false;
    cbRender();
    document.getElementById("cbInput")?.focus();
  }
}

function initChatbot() {
  const wrap = document.createElement("div");
  wrap.id = "chatbot";
  wrap.innerHTML = `
    <button id="cbFab" class="cb-fab" aria-label="Open course assistant" aria-expanded="false">
      <span class="cb-fab-badge" aria-hidden="true"></span>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-4 3v-3H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z"
          fill="currentColor"/>
      </svg>
      <span>Ask</span>
    </button>
    <div id="cbPanel" class="cb-panel" role="dialog" aria-label="Course Assistant" hidden>
      <div class="cb-head">
        <div class="cb-title"><span class="cb-live"></span> Course Assistant</div>
        <div class="cb-head-actions">
          <button id="cbMeme" class="cb-icon-btn" aria-label="Send me a meme" title="Meme me 😹">😹</button>
          <button id="cbClose" class="cb-close" aria-label="Close assistant">✕</button>
        </div>
      </div>
      <div id="cbMsgs" class="cb-msgs" aria-live="polite"></div>
      <form id="cbForm" class="cb-form">
        <textarea id="cbInput" rows="1" placeholder="Ask about lectures, deadlines, help…"
          autocomplete="off"></textarea>
        <button type="submit" class="cb-send" aria-label="Send">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M4 12l16-8-6 16-3-6-7-2Z" fill="currentColor"/></svg>
        </button>
      </form>
    </div>`;
  document.body.appendChild(wrap);

  const fab = document.getElementById("cbFab");
  const panel = document.getElementById("cbPanel");
  const input = document.getElementById("cbInput");

  const open = () => {
    panel.hidden = false;
    fab.setAttribute("aria-expanded", "true");
    wrap.classList.add("open");
    cbRender();
    setTimeout(() => input.focus(), 50);
  };
  const close = () => {
    panel.hidden = true;
    fab.setAttribute("aria-expanded", "false");
    wrap.classList.remove("open");
  };
  fab.addEventListener("click", () => (panel.hidden ? open() : close()));
  document.getElementById("cbClose").addEventListener("click", close);
  document.getElementById("cbMeme").addEventListener("click", cbShowMeme);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.hidden) close();
  });

  document.getElementById("cbForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = input.value;
    input.value = "";
    input.style.height = "auto";
    cbSend(v);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      document.getElementById("cbForm").requestSubmit();
    }
  });
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 120) + "px";
  });
  document.getElementById("cbMsgs").addEventListener("click", (e) => {
    if (e.target.closest("[data-meme]")) { cbShowMeme(); return; }
    const chip = e.target.closest("[data-chip]");
    if (chip) cbSend(chip.getAttribute("data-chip"));
  });
}

// ---------- boot ----------
async function boot() {
  app.innerHTML = `<div class="empty">Loading course…</div>`;
  const maxTries = 3;
  for (let i = 1; i <= maxTries; i++) {
    try {
      await loadAll();
      render();
      return; // success
    } catch (e) {
      console.error(`Course load failed (attempt ${i}/${maxTries})`, e);
      if (i < maxTries) {
        await new Promise((r) => setTimeout(r, 500 * i)); // backoff, then retry
        app.innerHTML = `<div class="empty">Loading course… (retrying)</div>`;
        continue;
      }
      // Retries exhausted — offer a real recovery action instead of a dead end.
      app.innerHTML = `
        <div class="empty">
          <div style="font-size:32px;margin-bottom:6px">📡</div>
          <p style="font-size:16px;color:var(--ink);font-weight:600;margin:0 0 4px">Couldn't load the course</p>
          <p style="margin:0 0 18px">The preview may still be waking up. Give it a moment and try again.</p>
          <button class="btn btn-primary" id="retryBoot">Try again</button>
        </div>`;
      document.getElementById("retryBoot")?.addEventListener("click", boot);
    }
  }
}

// Start the app once; the chat widget is created a single time so retries
// (via the Try again button) never duplicate it.
(function start() {
  boot();
  initChatbot();
})();
