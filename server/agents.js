import { completeJson, llmStatus } from "./llm.js";

function norm(value) {
  return String(value || "").trim().toLowerCase();
}

function listHas(list, value) {
  const items = (list || []).map(norm);
  if (items.includes("any")) return true;
  return items.includes(norm(value));
}

function overlap(needed, have) {
  const haveSet = new Set((have || []).map(norm));
  return (needed || []).filter((item) => haveSet.has(norm(item)));
}

function missing(needed, have) {
  const haveSet = new Set((have || []).map(norm));
  return (needed || []).filter((item) => item && !haveSet.has(norm(item)));
}

export function researchAgent(profile, opportunities) {
  const hits = opportunities.filter((opp) => {
    const countryOk = listHas(opp.countries, profile.country) || listHas(opp.countries, "Any");
    const degreeOk = listHas(opp.degrees, profile.degree) || listHas(opp.degrees, "Any");
    const fieldOk = listHas(opp.fields, profile.field) || listHas(opp.fields, "Any");
    const interestHit = overlap(opp.interests, profile.interests).length > 0;
    const skillHit = overlap(opp.skills, profile.skills).length > 0;
    return countryOk && degreeOk && (fieldOk || interestHit || skillHit);
  });
  return {
    agent: "research",
    hits,
    trace: `Research agent scanned ${opportunities.length} bundled opportunities and kept ${hits.length} candidates for ${profile.field} in ${profile.country}.`,
  };
}

export function eligibilityAgent(profile, candidates) {
  const checked = candidates.map((opp) => {
    const matches = [];
    const gaps = [];

    if (listHas(opp.countries, profile.country) || listHas(opp.countries, "Any")) {
      matches.push(`Open to students in ${profile.country}`);
    } else {
      gaps.push(`Listed countries: ${(opp.countries || []).join(", ")}`);
    }

    if (listHas(opp.degrees, profile.degree)) {
      matches.push(`${profile.degree} students are eligible`);
    } else {
      gaps.push(`Needs degree: ${(opp.degrees || []).join(", ")}`);
    }

    if ((opp.years || []).includes(Number(profile.year))) {
      matches.push(`Year ${profile.year} is in range`);
    } else {
      gaps.push(`Needs year ${(opp.years || []).join(", ")}`);
    }

    if (listHas(opp.fields, profile.field) || listHas(opp.fields, "Any")) {
      matches.push(`Field match: ${profile.field}`);
    } else {
      gaps.push(`Preferred fields: ${(opp.fields || []).join(", ")}`);
    }

    if (Number(profile.gpa) >= Number(opp.minGpa || 0)) {
      if (opp.minGpa) matches.push(`GPA ${profile.gpa} meets the ${opp.minGpa} minimum`);
    } else {
      gaps.push(`GPA ${profile.gpa} is below the ${opp.minGpa} minimum`);
    }

    const skillHits = overlap(opp.skills, profile.skills);
    const skillGaps = missing(opp.skills, profile.skills);
    if (skillHits.length) matches.push(`skills ${skillHits.join(", ")}`);
    if (skillGaps.length) gaps.push(`Missing skills: ${skillGaps.join(", ")}`);

    const interestHits = overlap(opp.interests, profile.interests);
    const interestGaps = missing(opp.interests, profile.interests);
    if (interestHits.length) matches.push(`interests ${interestHits.join(", ")}`);
    if (interestGaps.length && !interestHits.length) {
      gaps.push(`Interests that would help: ${interestGaps.join(", ")}`);
    }

    const hardFail = gaps.some((g) =>
      /Listed countries|Needs degree|Needs year|GPA /.test(g)
    );
    const exactField = listHas(opp.fields, profile.field) && !listHas(opp.fields, "Any");
    const scoreBase =
      (exactField ? 18 : 6) +
      skillHits.length * 8 +
      interestHits.length * 6 -
      skillGaps.length * 4 -
      gaps.length * 3 -
      (hardFail ? 25 : 0);

    return {
      ...opp,
      matches,
      gaps,
      hardFail,
      eligible: !hardFail,
      rawScore: scoreBase,
    };
  });

  const eligibleCount = checked.filter((c) => c.eligible).length;
  return {
    agent: "eligibility",
    checked,
    trace: `Eligibility agent checked ${checked.length} candidates against the profile. ${eligibleCount} clear the hard rules.`,
  };
}

export function rankingAgent(checked) {
  const ranked = [...checked]
    .map((item) => {
      const days = daysUntil(item.deadline);
      const urgency = days <= 21 ? 6 : days <= 45 ? 3 : 0;
      const score = Math.max(0, Math.min(99, 48 + item.rawScore + urgency));
      return { ...item, score, daysUntil: days };
    })
    .sort((a, b) => b.score - a.score || a.daysUntil - b.daysUntil);

  return {
    agent: "ranking",
    ranked,
    trace: `Ranking agent ordered ${ranked.length} opportunities by fit, gaps, and deadline urgency.`,
  };
}

function daysUntil(deadline) {
  const end = new Date(`${deadline}T00:00:00Z`).getTime();
  const now = Date.now();
  return Math.ceil((end - now) / (1000 * 60 * 60 * 24));
}

export function plannerAgent(ranked) {
  const timeline = ranked.filter((item) => item.eligible).map((item) => planFor(item));

  return {
    agent: "planner",
    timeline,
    trace: `Planner agent built a timeline for ${timeline.length} eligible opportunities, with document checklists.`,
  };
}

export function planFor(item) {
  const days = item.daysUntil ?? 30;
  const startBy = shiftDate(item.deadline, -Math.min(21, Math.max(7, days - 3)));
  return {
    opportunityId: item.id,
    title: item.title,
    deadline: item.deadline,
    daysUntil: days,
    startBy,
    documents: item.documents || [],
    steps: [
      `Start by ${startBy}`,
      `Collect: ${(item.documents || []).join(", ")}`,
      `Submit before ${item.deadline}`,
    ],
  };
}

function shiftDate(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function templateWhy(item) {
  if (!item.matches.length) return "This listing is a weak fit for the current profile.";
  const bits = item.matches.slice(0, 3).map((text) => text.charAt(0).toLowerCase() + text.slice(1));
  return `You match because ${bits.join("; ")}.`;
}

function templateMissing(item) {
  if (!item.gaps.length) return "No major gaps against the listed rules.";
  return item.gaps.slice(0, 3).join(". ") + ".";
}

export async function explainResults(profile, ranked) {
  const llm = await completeJson(
    "You explain scholarship matches. Return JSON {\"items\": [{\"id\": string, \"why\": string, \"missing\": string}]}. Be concrete and brief. Do not invent eligibility rules.",
    JSON.stringify({
      profile,
      items: ranked.slice(0, 12).map((item) => ({
        id: item.id,
        title: item.title,
        matches: item.matches,
        gaps: item.gaps,
      })),
    })
  );

  const byId = new Map((llm?.items || []).map((item) => [item.id, item]));
  return ranked.map((item) => ({
    ...item,
    why: byId.get(item.id)?.why || templateWhy(item),
    missing: byId.get(item.id)?.missing || templateMissing(item),
  }));
}

export async function runScout(profile, opportunities) {
  const trace = [];
  const research = researchAgent(profile, opportunities);
  trace.push({ step: 1, title: "Search", detail: research.trace });

  const eligibility = eligibilityAgent(profile, research.hits);
  trace.push({ step: 2, title: "Eligibility check", detail: eligibility.trace });

  const ranking = rankingAgent(eligibility.checked);
  trace.push({ step: 3, title: "Ranking", detail: ranking.trace });

  const explained = await explainResults(profile, ranking.ranked);
  const llm = llmStatus();
  trace.push({
    step: 3,
    title: "Ranking",
    detail: llm.enabled
      ? `Explanations used ${llm.provider} when the call succeeded, otherwise templates.`
      : "No LLM key set. Using template explanations.",
  });

  const planner = plannerAgent(explained);
  trace.push({ step: 4, title: "Timeline", detail: planner.trace });

  return {
    trace,
    results: explained,
    timeline: planner.timeline,
    llm,
  };
}
