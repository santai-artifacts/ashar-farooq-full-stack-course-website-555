import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import Anthropic from "@anthropic-ai/sdk";
import db from "./db";
import { publicCourse, fullCourse, courseContext } from "./course-data";

const app = new Hono();

const publicDir = `${import.meta.dir}/public`;
const COOKIE = "sid";

// Course help bot — talks to the platform AI broker (credential injected
// server-side; no API key lives in this code).
const ai = new Anthropic({
  baseURL: process.env.SANTAI_AI_BASE_URL,
  apiKey: process.env.SANTAI_AI_TOKEN,
});
const AI_ENABLED = !!(process.env.SANTAI_AI_BASE_URL && process.env.SANTAI_AI_TOKEN);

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
// Tools the AI can call
// ---------------------------------------------------------------------------

// WMO weather-code → plain description (Open-Meteo uses WMO codes).
const WEATHER_CODES: Record<number, string> = {
  0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast",
  45: "fog", 48: "depositing rime fog",
  51: "light drizzle", 53: "moderate drizzle", 55: "dense drizzle",
  56: "light freezing drizzle", 57: "dense freezing drizzle",
  61: "slight rain", 63: "moderate rain", 65: "heavy rain",
  66: "light freezing rain", 67: "heavy freezing rain",
  71: "slight snow", 73: "moderate snow", 75: "heavy snow", 77: "snow grains",
  80: "slight rain showers", 81: "moderate rain showers", 82: "violent rain showers",
  85: "slight snow showers", 86: "heavy snow showers",
  95: "thunderstorm", 96: "thunderstorm with slight hail", 99: "thunderstorm with heavy hail",
};

// Live current weather via Open-Meteo (free, no API key). Returns a compact
// object the model turns into a friendly sentence.
async function getWeather(location: string) {
  const q = (location || "").trim();
  if (!q) return { error: "No location was provided." };
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        q
      )}&count=1&language=en&format=json`
    );
    const geo: any = await geoRes.json();
    const place = geo?.results?.[0];
    if (!place) return { error: `Couldn't find a place called "${q}".` };

    const { latitude, longitude, name, admin1, country_code } = place;
    const wRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m` +
        `&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto`
    );
    const w: any = await wRes.json();
    const cur = w?.current;
    if (!cur) return { error: "Weather data is unavailable right now." };

    return {
      location: [name, admin1, country_code].filter(Boolean).join(", "),
      conditions: WEATHER_CODES[cur.weather_code] ?? `weather code ${cur.weather_code}`,
      temperature_f: cur.temperature_2m,
      feels_like_f: cur.apparent_temperature,
      humidity_pct: cur.relative_humidity_2m,
      wind_mph: cur.wind_speed_10m,
      precipitation_in: cur.precipitation,
    };
  } catch (e) {
    console.error("Weather lookup failed:", e);
    return { error: "The weather service couldn't be reached. Please try again." };
  }
}

const TOOLS = [
  {
    name: "get_weather",
    description:
      "Get the CURRENT real-world weather for a city or place. Use this whenever the user asks about weather, temperature, or conditions anywhere. Returns temperature in °F, feels-like, conditions, humidity, and wind.",
    input_schema: {
      type: "object" as const,
      properties: {
        location: {
          type: "string",
          description:
            "City and optional region/country, e.g. 'Cambridge, MA', 'Tokyo', or 'Paris, France'.",
        },
      },
      required: ["location"],
    },
  },
];

async function runTool(name: string, input: any) {
  if (name === "get_weather") return await getWeather(input?.location);
  return { error: `Unknown tool: ${name}` };
}

// ---------------------------------------------------------------------------
// Course help bot (AI)
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT = `You are the 6.100L Course Assistant — a friendly, concise help bot embedded in the course website for MIT's "Introduction to CS and Programming Using Python."

Your job is to help students with questions ABOUT THIS COURSE: the schedule, lecture topics, readings, problem set and quiz due dates, office hours / how to get help, policies, and general Python programming concepts taught in the course.

Ground every course-specific answer in the COURSE INFORMATION below. If a fact isn't in it (e.g. exact grade weights, a student's own grades, a specific late-day count), say you don't have that detail and point them to the Course Info page, Piazza, or office hours — do not invent specifics.

Academic integrity: you may explain concepts, walk through examples, and help debug a student's own code by pointing at the bug and the idea to fix it. Do NOT write full problem-set solutions for them. Nudge them toward understanding instead.

Style: warm, direct, and brief. Use short paragraphs or bullet points. When a date or deadline is asked, state it plainly. You can use Markdown and fenced code blocks for code.

Tools: you have a get_weather tool that returns live current weather for any place. Use it whenever someone asks about the weather, temperature, or conditions somewhere, then report it in one friendly sentence (e.g. temperature, feels-like, and conditions). This is a bonus feature — your main focus is still helping with the course.

=== COURSE INFORMATION ===
${courseContext()}`;

app.post("/api/chat", async (c) => {
  if (!AI_ENABLED)
    return c.json(
      { error: "The course assistant isn't available right now." },
      503
    );

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid request." }, 400);
  }

  const raw = Array.isArray(body.messages) ? body.messages : [];
  // Sanitize: keep only well-formed user/assistant turns, cap history + length.
  const messages = raw
    .filter(
      (m: any) =>
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim()
    )
    .slice(-12)
    .map((m: any) => ({
      role: m.role as "user" | "assistant",
      content: m.content.slice(0, 4000),
    }));

  if (!messages.length || messages[messages.length - 1].role !== "user")
    return c.json({ error: "Ask a question to get started." }, 400);

  try {
    // Tool-use loop: the model may call get_weather (possibly more than once)
    // before producing its final text answer. We cap the round-trips.
    const convo: any[] = [...messages];
    let reply = "";

    for (let step = 0; step < 4; step++) {
      const msg = await ai.messages.create({
        model: "anthropic-claude-bedrock4.5-haiku",
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        messages: convo,
      });

      if (msg.stop_reason === "tool_use") {
        // Record the assistant's tool request, run each tool, feed results back.
        convo.push({ role: "assistant", content: msg.content });
        const toolResults: any[] = [];
        for (const block of msg.content as any[]) {
          if (block.type === "tool_use") {
            const result = await runTool(block.name, block.input);
            toolResults.push({
              type: "tool_result",
              tool_use_id: block.id,
              content: JSON.stringify(result),
            });
          }
        }
        convo.push({ role: "user", content: toolResults });
        continue; // ask the model again, now with tool results
      }

      reply = (msg.content as any[])
        .map((b) => (b.type === "text" ? b.text : ""))
        .join("")
        .trim();
      break;
    }

    return c.json({
      reply: reply || "Sorry, I couldn't come up with an answer to that.",
    });
  } catch (err) {
    console.error("AI chat error:", err);
    return c.json(
      { error: "The assistant hit an error. Please try again in a moment." },
      502
    );
  }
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

app.get("/:file{.+\\.(css|js|ico|png|svg|webmanifest|pdf)}", async (c) => {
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
