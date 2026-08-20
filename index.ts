import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import db from "./db";
import { publicCourse, fullCourse } from "./course-data";

const app = new Hono();

const publicDir = `${import.meta.dir}/public`;
const COOKIE = "sid";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type User = {
  id: number;
  name: string;
  email: string;
  kerberos: string | null;
  year: string | null;
};

function currentUser(c: any): User | null {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const row = db
    .query(
      `SELECT u.id, u.name, u.email, u.kerberos, u.year
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token) as User | null;
  return row || null;
}

function newToken(): string {
  return crypto.randomUUID() + crypto.randomUUID().replace(/-/g, "");
}

const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------------------------------------------------------------------------
// Auth API
// ---------------------------------------------------------------------------

app.post("/api/signup", async (c) => {
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid request." }, 400);
  }

  const name = (body.name || "").trim();
  const email = (body.email || "").trim().toLowerCase();
  const kerberos = (body.kerberos || "").trim();
  const year = (body.year || "").trim();
  const password = body.password || "";

  if (!name) return c.json({ error: "Please enter your name." }, 400);
  if (!emailRe.test(email))
    return c.json({ error: "Please enter a valid email address." }, 400);
  if (password.length < 8)
    return c.json({ error: "Password must be at least 8 characters." }, 400);

  const existing = db.query("SELECT id FROM users WHERE email = ?").get(email);
  if (existing)
    return c.json({ error: "An account with that email already exists." }, 409);

  const hash = await Bun.password.hash(password);
  const info = db
    .query(
      `INSERT INTO users (name, email, kerberos, year, password_hash)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(name, email, kerberos || null, year || null, hash);

  const token = newToken();
  db.query("INSERT INTO sessions (token, user_id) VALUES (?, ?)").run(
    token,
    info.lastInsertRowid
  );
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  return c.json({
    user: { id: info.lastInsertRowid, name, email, kerberos, year },
  });
});

app.post("/api/login", async (c) => {
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid request." }, 400);
  }
  const email = (body.email || "").trim().toLowerCase();
  const password = body.password || "";

  const row = db
    .query("SELECT * FROM users WHERE email = ?")
    .get(email) as any;
  if (!row) return c.json({ error: "Incorrect email or password." }, 401);

  const ok = await Bun.password.verify(password, row.password_hash);
  if (!ok) return c.json({ error: "Incorrect email or password." }, 401);

  const token = newToken();
  db.query("INSERT INTO sessions (token, user_id) VALUES (?, ?)").run(
    token,
    row.id
  );
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  return c.json({
    user: {
      id: row.id,
      name: row.name,
      email: row.email,
      kerberos: row.kerberos,
      year: row.year,
    },
  });
});

app.post("/api/logout", (c) => {
  const token = getCookie(c, COOKIE);
  if (token) db.query("DELETE FROM sessions WHERE token = ?").run(token);
  deleteCookie(c, COOKIE, { path: "/" });
  return c.json({ ok: true });
});

app.get("/api/me", (c) => {
  const user = currentUser(c);
  return c.json({ user });
});

// ---------------------------------------------------------------------------
// Course data API
// ---------------------------------------------------------------------------

app.get("/api/course", (c) => {
  const user = currentUser(c);
  return c.json(user ? fullCourse() : publicCourse());
});

// Enrollment count — a small bit of live, shared state.
app.get("/api/stats", (c) => {
  const row = db.query("SELECT COUNT(*) AS n FROM users").get() as any;
  return c.json({ enrolled: row.n });
});

// ---------------------------------------------------------------------------
// Progress API (auth required)
// ---------------------------------------------------------------------------

app.get("/api/progress", (c) => {
  const user = currentUser(c);
  if (!user) return c.json({ error: "Not authenticated." }, 401);
  const rows = db
    .query(
      "SELECT item_type, item_id, status FROM progress WHERE user_id = ?"
    )
    .all(user.id);
  return c.json({ progress: rows });
});

app.post("/api/progress", async (c) => {
  const user = currentUser(c);
  if (!user) return c.json({ error: "Not authenticated." }, 401);
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid request." }, 400);
  }
  const { item_type, item_id, status } = body;
  const validTypes = ["lecture", "pset", "quiz", "finger"];
  if (!validTypes.includes(item_type) || !item_id)
    return c.json({ error: "Invalid item." }, 400);

  if (!status || status === "none") {
    db.query(
      "DELETE FROM progress WHERE user_id = ? AND item_type = ? AND item_id = ?"
    ).run(user.id, item_type, item_id);
  } else {
    db.query(
      `INSERT INTO progress (user_id, item_type, item_id, status)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, item_type, item_id)
       DO UPDATE SET status = excluded.status, updated_at = datetime('now')`
    ).run(user.id, item_type, item_id, status);
  }
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Static files
// ---------------------------------------------------------------------------

app.get("/", async (c) => {
  return new Response(Bun.file(`${publicDir}/index.html`), {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
});

app.get("/:file{.+\\.(css|js|ico|png|svg|webmanifest)}", async (c) => {
  const file = c.req.param("file");
  const f = Bun.file(`${publicDir}/${file}`);
  if (await f.exists()) return new Response(f);
  return c.notFound();
});

// SPA fallback — any other GET returns the shell so hash routing works.
app.get("*", async (c) => {
  return new Response(Bun.file(`${publicDir}/index.html`), {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
});

export default { port: process.env.PORT || 3000, fetch: app.fetch };
