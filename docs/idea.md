# ScholarScout — idea brief

**Hackathon:** HackWithUs India 2026 – National Hackathon  
**Organizer:** WeCodeCoders  
**Track:** Agentic AI  
**Round 1 deliverable:** structured idea PDF

## Problem

Students miss scholarships, hackathons, internships, and exchange programmes because the listings are scattered and the eligibility rules are hard to compare with a real profile. Deadlines pass while documents are still being collected.

## Who faces it

Undergraduate students looking for scholarships, competitions, and internships, including students in Myanmar applying to international programmes.

## Proposed solution

ScholarScout builds a student profile (degree, year, field, country, GPA, skills, interests). A research agent filters a bundled opportunities dataset. An eligibility agent checks each opportunity against the profile and explains matches and gaps. A ranking agent orders the list. A planner agent builds an application timeline with deadlines and required documents. The user can mark opportunities as saved or applied and see a deadline reminder list.

## Core features

1. Student profile form.
2. Agent pipeline with a visible trace: search, eligibility check, ranking, timeline.
3. Ranked opportunity cards with "why you match" and "what's missing."
4. Application timeline and document checklist per opportunity.
5. Saved/applied tracker with a deadline reminders list.
6. Bundled sample dataset of about 30 opportunities so the demo needs no external API.

## Agent pipeline

1. **Research** — keep listings that fit country, degree, and field or interests.
2. **Eligibility** — compare year, GPA, skills, and interests; record matches and gaps.
3. **Ranking** — score fit and lift nearer deadlines.
4. **Planner** — for the top eligible items, set a start-by date and a document checklist.

Offline, explanations use templates. If an LLM key is set, the model may rewrite the why/missing sentences. Hard eligibility stays rule-based so the demo stays consistent.

## Stack

- React + TypeScript frontend
- Node.js + Express backend
- JSON dataset plus SQLite for profile, tracker, and scout runs
- Optional LLM for explanations, with template fallback

## Why it fits HackWithUs

The only listed track is Agentic AI. ScholarScout is a multi-step agent workflow with a complete user journey: profile, scout, explain, plan, track. The data is bundled, so a judge can run it without keys or network calls to a scholarship API.

## Round 2 / Round 3 improvements we would promise

1. Calendar export of the application timeline.
2. A document locker checklist that ticks items off per opportunity.
3. Side-by-side compare of two shortlisted listings.

## Demo plan

1. Load the seeded Myanmar computer-science profile.
2. Run the agents and show the trace.
3. Open a high-scoring card and read why it matches and what is missing.
4. Save one listing and show the reminder list.
