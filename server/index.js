import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db, nowIso, parseJson } from "./db.js";
import { llmStatus } from "./llm.js";
import { planFor, runScout } from "./agents.js";
import { seedIfEmpty, writeProfile } from "./seed.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT || 7109);
const opportunities = JSON.parse(fs.readFileSync(path.join(root, "data", "opportunities.json"), "utf8"));

const app = express();
app.use(express.json({ limit: "1mb" }));

function readProfile() {
  const row = db.prepare("SELECT * FROM profile WHERE id = 1").get();
  if (!row) return null;
  return {
    name: row.name,
    degree: row.degree,
    year: row.year,
    field: row.field,
    country: row.country,
    gpa: row.gpa,
    skills: parseJson(row.skills_json, []),
    interests: parseJson(row.interests_json, []),
  };
}

function trackerMap() {
  const rows = db.prepare("SELECT opportunity_id, status, updated_at FROM tracker").all();
  return Object.fromEntries(rows.map((row) => [row.opportunity_id, row]));
}

function lastRun() {
  const row = db.prepare("SELECT * FROM runs ORDER BY id DESC LIMIT 1").get();
  if (!row) return null;
  const payload = parseJson(row.results_json, { results: [], timeline: [] });
  const track = trackerMap();
  return {
    id: row.id,
    trace: parseJson(row.trace_json, []),
    results: (payload.results || []).map((item) => ({
      ...item,
      status: track[item.id]?.status || null,
    })),
    timeline: payload.timeline || [],
    createdAt: row.created_at,
  };
}

function splitList(value) {
  if (Array.isArray(value)) return value.map((s) => String(s).trim()).filter(Boolean);
  return String(value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    app: "ScholarScout",
    llm: llmStatus(),
    opportunityCount: opportunities.length,
  });
});

app.get("/api/profile", (_req, res) => {
  res.json(readProfile());
});

app.put("/api/profile", (req, res) => {
  const body = req.body || {};
  const profile = {
    name: String(body.name || "Student").trim(),
    degree: String(body.degree || "Bachelor").trim(),
    year: Number(body.year || 1),
    field: String(body.field || "").trim(),
    country: String(body.country || "").trim(),
    gpa: Number(body.gpa || 0),
    skills: splitList(body.skills),
    interests: splitList(body.interests),
  };
  if (!profile.field || !profile.country) {
    return res.status(400).json({ error: "Field and country are required." });
  }
  writeProfile(profile);
  res.json(profile);
});

app.post("/api/profile/demo", (_req, res) => {
  const demo = JSON.parse(fs.readFileSync(path.join(root, "data", "demo-profile.json"), "utf8"));
  writeProfile(demo);
  res.json(demo);
});

app.get("/api/opportunities", (_req, res) => {
  const track = trackerMap();
  res.json(
    opportunities.map((opp) => ({
      ...opp,
      status: track[opp.id]?.status || null,
    }))
  );
});

app.get("/api/opportunities/:id", (req, res) => {
  const opp = opportunities.find((item) => item.id === req.params.id);
  if (!opp) return res.status(404).json({ error: "Opportunity not found." });
  const run = lastRun();
  const match = run?.results?.find((item) => item.id === opp.id) || null;
  const plan =
    run?.timeline?.find((item) => item.opportunityId === opp.id) ||
    (match ? planFor(match) : planFor({ ...opp, daysUntil: 30 }));
  const track = trackerMap()[opp.id] || null;
  res.json({ ...opp, match, plan, status: track?.status || null });
});

app.post("/api/scout", async (_req, res) => {
  const profile = readProfile();
  if (!profile) return res.status(400).json({ error: "Save a profile first." });
  try {
    const scout = await runScout(profile, opportunities);
    db.prepare(`INSERT INTO runs (trace_json, results_json, created_at) VALUES (?, ?, ?)`).run(
      JSON.stringify(scout.trace),
      JSON.stringify({ results: scout.results, timeline: scout.timeline }),
      nowIso()
    );
    res.json({ ...lastRun(), llm: scout.llm, profile });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || "Scout failed." });
  }
});

app.get("/api/last-run", (_req, res) => {
  res.json(lastRun());
});

app.post("/api/opportunities/:id/status", (req, res) => {
  const opp = opportunities.find((item) => item.id === req.params.id);
  if (!opp) return res.status(404).json({ error: "Opportunity not found." });
  const status = String(req.body?.status || "").trim();
  if (!["saved", "applied", "clear"].includes(status)) {
    return res.status(400).json({ error: "Status must be saved, applied, or clear." });
  }
  if (status === "clear") {
    db.prepare("DELETE FROM tracker WHERE opportunity_id = ?").run(opp.id);
  } else {
    db.prepare(
      `INSERT INTO tracker (opportunity_id, status, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(opportunity_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`
    ).run(opp.id, status, nowIso());
  }
  res.json({ id: opp.id, status: status === "clear" ? null : status });
});

app.get("/api/tracker", (_req, res) => {
  const track = trackerMap();
  const items = opportunities
    .filter((opp) => track[opp.id])
    .map((opp) => ({
      ...opp,
      status: track[opp.id].status,
      updatedAt: track[opp.id].updated_at,
    }))
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  res.json(items);
});

app.get("/api/reminders", (_req, res) => {
  const track = trackerMap();
  const today = new Date();
  const items = opportunities
    .filter((opp) => track[opp.id] && track[opp.id].status !== "applied")
    .map((opp) => {
      const days = Math.ceil(
        (new Date(`${opp.deadline}T00:00:00Z`).getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      );
      return {
        id: opp.id,
        title: opp.title,
        deadline: opp.deadline,
        daysUntil: days,
        status: track[opp.id].status,
        documents: opp.documents,
      };
    })
    .sort((a, b) => a.daysUntil - b.daysUntil);
  res.json(items);
});

const dist = path.join(root, "client", "dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(path.join(dist, "index.html"));
  });
}

app.listen(PORT, "127.0.0.1", async () => {
  console.log(`ScholarScout running at http://127.0.0.1:${PORT}`);
  console.log(`Agent mode: ${llmStatus().provider}`);
  try {
    const seeded = await seedIfEmpty();
    if (seeded.seeded) console.log("Seeded demo profile, tracker, and scout run.");
  } catch (err) {
    console.error("Seed failed:", err);
  }
});
