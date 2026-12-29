import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db, nowIso } from "./db.js";
import { runScout } from "./agents.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const demoProfile = JSON.parse(fs.readFileSync(path.join(root, "data", "demo-profile.json"), "utf8"));
const trackerSeed = JSON.parse(fs.readFileSync(path.join(root, "data", "seed-tracker.json"), "utf8"));
const opportunities = JSON.parse(fs.readFileSync(path.join(root, "data", "opportunities.json"), "utf8"));

function profileExists() {
  return Boolean(db.prepare("SELECT id FROM profile WHERE id = 1").get());
}

export function writeProfile(profile) {
  db.prepare(
    `INSERT INTO profile (id, name, degree, year, field, country, gpa, skills_json, interests_json)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       degree = excluded.degree,
       year = excluded.year,
       field = excluded.field,
       country = excluded.country,
       gpa = excluded.gpa,
       skills_json = excluded.skills_json,
       interests_json = excluded.interests_json`
  ).run(
    profile.name,
    profile.degree,
    Number(profile.year),
    profile.field,
    profile.country,
    Number(profile.gpa),
    JSON.stringify(profile.skills || []),
    JSON.stringify(profile.interests || [])
  );
}

export async function seedIfEmpty({ reset = false } = {}) {
  if (reset) {
    db.exec("DELETE FROM runs; DELETE FROM tracker; DELETE FROM profile;");
  }
  if (profileExists()) return { seeded: false };

  writeProfile(demoProfile);
  const insertTrack = db.prepare(
    `INSERT INTO tracker (opportunity_id, status, updated_at) VALUES (?, ?, ?)`
  );
  for (const row of trackerSeed) {
    insertTrack.run(row.opportunityId, row.status, nowIso());
  }

  const scout = await runScout(demoProfile, opportunities);
  db.prepare(`INSERT INTO runs (trace_json, results_json, created_at) VALUES (?, ?, ?)`).run(
    JSON.stringify(scout.trace),
    JSON.stringify({ results: scout.results, timeline: scout.timeline }),
    nowIso()
  );
  return { seeded: true };
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  const reset = process.argv.includes("--reset");
  const result = await seedIfEmpty({ reset });
  console.log(result.seeded ? "Seeded ScholarScout demo profile, tracker, and scout run." : "Database already seeded.");
}
