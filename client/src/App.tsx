import { FormEvent, useEffect, useMemo, useState } from "react";

type Profile = {
  name: string;
  degree: string;
  year: number;
  field: string;
  country: string;
  gpa: number;
  skills: string[];
  interests: string[];
};

type Opportunity = {
  id: string;
  title: string;
  type: string;
  org: string;
  summary: string;
  deadline: string;
  award: string;
  documents: string[];
  why?: string;
  missing?: string;
  matches?: string[];
  gaps?: string[];
  score?: number;
  eligible?: boolean;
  daysUntil?: number;
  status?: string | null;
  match?: Opportunity | null;
  plan?: Plan | null;
};

type Plan = {
  opportunityId: string;
  title: string;
  deadline: string;
  daysUntil: number;
  startBy: string;
  documents: string[];
  steps: string[];
};

type Run = {
  trace: { step: number; title: string; detail: string }[];
  results: Opportunity[];
  timeline: Plan[];
};

type Reminder = {
  id: string;
  title: string;
  deadline: string;
  daysUntil: number;
  status: string;
};

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data as T;
}

const emptyProfile: Profile = {
  name: "",
  degree: "Bachelor",
  year: 1,
  field: "",
  country: "",
  gpa: 3,
  skills: [],
  interests: [],
};

export default function App() {
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [skillsText, setSkillsText] = useState("");
  const [interestsText, setInterestsText] = useState("");
  const [run, setRun] = useState<Run | null>(null);
  const [selected, setSelected] = useState<Opportunity | null>(null);
  const [tracker, setTracker] = useState<Opportunity[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [view, setView] = useState<"scout" | "tracker">("scout");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [provider, setProvider] = useState("rule-based");
  const [count, setCount] = useState(0);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    boot();
  }, []);

  async function boot() {
    const health = await api<{ llm: { provider: string }; opportunityCount: number }>("/api/health");
    setProvider(health.llm.provider);
    setCount(health.opportunityCount);
    const saved = await api<Profile | null>("/api/profile");
    if (saved) applyProfile(saved);
    const last = await api<Run | null>("/api/last-run");
    if (last) setRun(last);
    await refreshSide();
  }

  function applyProfile(next: Profile) {
    setProfile(next);
    setSkillsText((next.skills || []).join(", "));
    setInterestsText((next.interests || []).join(", "));
  }

  async function refreshSide() {
    const [t, r] = await Promise.all([
      api<Opportunity[]>("/api/tracker"),
      api<Reminder[]>("/api/reminders"),
    ]);
    setTracker(t);
    setReminders(r);
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const saved = await api<Profile>("/api/profile", {
        method: "PUT",
        body: JSON.stringify({ ...profile, skills: skillsText, interests: interestsText }),
      });
      applyProfile(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile");
    } finally {
      setBusy(false);
    }
  }

  async function loadDemo() {
    const demo = await api<Profile>("/api/profile/demo", { method: "POST" });
    applyProfile(demo);
  }

  async function runScout() {
    setBusy(true);
    setError("");
    try {
      await api("/api/profile", {
        method: "PUT",
        body: JSON.stringify({ ...profile, skills: skillsText, interests: interestsText }),
      });
      const result = await api<Run>("/api/scout", { method: "POST" });
      setRun(result);
      setSelected(null);
      setView("scout");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scout failed");
    } finally {
      setBusy(false);
    }
  }

  async function openOpp(id: string) {
    const detail = await api<Opportunity>(`/api/opportunities/${id}`);
    setSelected(detail);
    requestAnimationFrame(() => {
      document.getElementById("opportunity-detail")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function setStatus(id: string, status: string) {
    await api(`/api/opportunities/${id}/status`, {
      method: "POST",
      body: JSON.stringify({ status }),
    });
    await refreshSide();
    if (selected?.id === id) await openOpp(id);
    if (run) {
      setRun({
        ...run,
        results: run.results.map((item) => (item.id === id ? { ...item, status: status === "clear" ? null : status } : item)),
      });
    }
  }

  const visible = useMemo(() => {
    const rows = run?.results || [];
    if (filter === "eligible") return rows.filter((r) => r.eligible);
    if (filter === "all") return rows;
    return rows.filter((r) => r.type === filter);
  }, [run, filter]);

  const eligibleCount = run?.results.filter((item) => item.eligible).length ?? 0;

  return (
    <div className="shell">
      <div className="topbar">
        <div className="brand">
          <div className="mark" aria-hidden="true">S</div>
          <div className="brand-copy">
            <strong>ScholarScout</strong>
            <span>HackWithUs India 2026 · Agentic AI</span>
          </div>
        </div>
        <div className="topbar-side">
          <span className="pill">{provider === "rule-based" ? "Offline template explanations" : `LLM: ${provider}`}</span>
          <nav>
            <button className={view === "scout" ? "active" : ""} onClick={() => setView("scout")}>Scout</button>
            <button className={view === "tracker" ? "active" : ""} onClick={() => { setView("tracker"); refreshSide(); }}>Tracker</button>
          </nav>
        </div>
      </div>

      <header className="hero">
        <div className="hero-copy">
          <p className="eyebrow">HackWithUs India 2026 · Agentic AI</p>
          <h1>ScholarScout</h1>
          <p className="lede">
            Build a student profile, then watch research, eligibility, ranking, and planning agents work through a bundled dataset of {count} sample opportunities.
          </p>
        </div>
        <aside className="hero-panel">
          <div>
            <h2>Scout snapshot</h2>
            <p className="hint hero-note">
              Ranked matches, document checklists, and deadline reminders stay in this browser demo.
            </p>
          </div>
          <div className="stat-row">
            <div className="stat">
              <b>{count || "—"}</b>
              <span>Sample listings</span>
            </div>
            <div className="stat">
              <b>{run ? eligibleCount : "—"}</b>
              <span>Eligible now</span>
            </div>
          </div>
        </aside>
      </header>

      <p className="notice">Demo dataset only. These sample listings are for the offline prototype, not a live scholarship feed.</p>
      {error && <div className="banner">{error}</div>}

      {view === "scout" && (
        <div className="layout">
          <form className="card profile-card" onSubmit={saveProfile}>
            <div className="card-head">
              <h2>Student profile</h2>
              <button type="button" className="ghost" onClick={loadDemo}>Load demo profile</button>
            </div>
            <div className="field-grid">
              <label className="span-2">Name<input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></label>
              <label>Degree
                <select value={profile.degree} onChange={(e) => setProfile({ ...profile, degree: e.target.value })}>
                  <option>Bachelor</option>
                  <option>Master</option>
                  <option>Diploma</option>
                </select>
              </label>
              <label>Year<input type="number" min={1} max={6} value={profile.year} onChange={(e) => setProfile({ ...profile, year: Number(e.target.value) })} /></label>
              <label>Field<input value={profile.field} onChange={(e) => setProfile({ ...profile, field: e.target.value })} placeholder="Computer Science" /></label>
              <label>Country<input value={profile.country} onChange={(e) => setProfile({ ...profile, country: e.target.value })} placeholder="Myanmar" /></label>
              <label className="span-2">GPA<input type="number" step="0.01" min={0} max={4} value={profile.gpa} onChange={(e) => setProfile({ ...profile, gpa: Number(e.target.value) })} /></label>
              <label className="span-2">Skills<input value={skillsText} onChange={(e) => setSkillsText(e.target.value)} placeholder="programming, python, teaching" /></label>
              <label className="span-2">Interests<input value={interestsText} onChange={(e) => setInterestsText(e.target.value)} placeholder="technology, education, hackathons" /></label>
            </div>
            <div className="row">
              <button className="ghost" type="submit" disabled={busy}>Save profile</button>
              <button className="primary" type="button" onClick={runScout} disabled={busy}>
                {busy ? "Agents running…" : "Run ScholarScout"}
              </button>
            </div>
          </form>

          <section className="stack">
            {run && (
              <div className="card">
                <h2>Agent trace</h2>
                <ol className="trace">
                  {run.trace.map((step, i) => (
                    <li key={i}>
                      <span className="step-num">{i + 1}</span>
                      <div><b>{step.title}.</b> {step.detail}</div>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="card">
              <div className="card-head">
                <h2>Ranked opportunities</h2>
                <select className="filter-select" value={filter} onChange={(e) => setFilter(e.target.value)}>
                  <option value="all">All types</option>
                  <option value="eligible">Eligible only</option>
                  <option value="scholarship">Scholarships</option>
                  <option value="internship">Internships</option>
                  <option value="hackathon">Hackathons</option>
                  <option value="exchange">Exchanges</option>
                  <option value="fellowship">Fellowships</option>
                  <option value="competition">Competitions</option>
                </select>
              </div>
              {!run && <p className="hint empty-state">Save a profile and run the agents. A seeded demo run is loaded on first start.</p>}
              <div className="cards">
                {visible.map((item) => (
                  <article key={item.id} className={`opp ${item.eligible ? "ok" : "gap"}`}>
                    <header>
                      <span className="type-chip">{item.type}</span>
                      <span className="score-chip">{item.score ?? "—"}</span>
                    </header>
                    <h3>{item.title}</h3>
                    {item.status && <span className="status-chip">{item.status}</span>}
                    <p>{item.summary}</p>
                    <p className="match-box"><b>Why you match:</b> {item.why}</p>
                    <p className="gap-box"><b>What's missing:</b> {item.missing}</p>
                    <p className="meta-line">Deadline {item.deadline} · {item.award}</p>
                    <div className="row">
                      <button className="ghost" onClick={() => openOpp(item.id)}>Timeline</button>
                      <button className="ghost" onClick={() => setStatus(item.id, "saved")}>
                        {item.status === "saved" ? "Saved" : "Save"}
                      </button>
                      <button className="ghost" onClick={() => setStatus(item.id, "applied")}>
                        {item.status === "applied" ? "Applied" : "Mark applied"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {selected && (
              <div className="card detail-card" id="opportunity-detail">
                <h2>{selected.title}</h2>
                <p>{selected.summary}</p>
                <p><b>Documents:</b></p>
                <div className="docs">
                  {(selected.documents || []).map((doc) => <span key={doc}>{doc}</span>)}
                </div>
                {selected.plan ? (
                  <ol>
                    {selected.plan.steps.map((step) => <li key={step}>{step}</li>)}
                  </ol>
                ) : (
                  <p className="hint">Run the scout to generate a timeline for this listing.</p>
                )}
                <p className="hint">Status: {selected.status || "not tracked"}</p>
              </div>
            )}

            {run?.timeline && (
              <div className="card">
                <h2>Application timeline</h2>
                <div className="timeline">
                  {run.timeline.map((item) => (
                    <button key={item.opportunityId} onClick={() => openOpp(item.opportunityId)}>
                      <div>
                        <strong>{item.title}</strong>
                        <span>Start {item.startBy} · due {item.deadline} · {item.daysUntil} days</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {view === "tracker" && (
        <div className="layout tracker-layout">
          <section className="card">
            <h2>Saved and applied</h2>
            {tracker.length === 0 && <p className="hint empty-state">Nothing tracked yet.</p>}
            <div className="timeline">
              {tracker.map((item) => (
                <div key={item.id} className="track-row">
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.status} · due {item.deadline}</span>
                  </div>
                  <button className="ghost" onClick={() => setStatus(item.id, "clear")}>Clear</button>
                </div>
              ))}
            </div>
          </section>
          <section className="card">
            <h2>Deadline reminders</h2>
            <p className="hint">Saved items that are not yet marked applied, soonest first.</p>
            <div className="timeline">
              {reminders.map((item) => (
                <div key={item.id} className="track-row">
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.daysUntil} days · {item.deadline}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
