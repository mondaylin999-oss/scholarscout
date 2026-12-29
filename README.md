# ScholarScout

Agentic scholarship and opportunity finder. Built for the HackWithUs India 2026 idea: save a student profile, then run a research agent, an eligibility agent, a ranking agent, and a planner agent over a bundled sample dataset.

## Requirements

- Node.js 22 or newer (uses built-in `node:sqlite`)
- npm

No paid services. No API key is required. The demo does not call an external opportunities API.

## Run

```bash
cd scholarscout
npm install
npm run build
npm start
```

Open [http://127.0.0.1:7109](http://127.0.0.1:7109).

On first start the app creates `data/scholarscout.db`, loads the demo Myanmar undergraduate profile, seeds saved/applied items, and stores one scout run.

## Demo workflow

1. Click **Load demo profile** (or edit the form).
2. Click **Run ScholarScout**.
3. Read the agent trace: search → eligibility check → ranking → timeline.
4. Open a ranked card. Check **Why you match** and **What's missing**.
5. Click **Timeline** for the document checklist and start-by date.
6. **Save** or **Mark applied**, then open **Tracker** for the deadline reminder list.

The dataset in `data/opportunities.json` contains 31 sample opportunities. They are labeled as demo listings.

## Optional LLM

If `GROQ_API_KEY`, `GEMINI_API_KEY`, or `OPENAI_API_KEY` is set, ScholarScout may ask the model to rewrite match explanations. Eligibility, ranking, and the timeline stay rule-based. A failed call falls back to templates.

```bash
export GROQ_API_KEY=your_key_here
npm start
```

Never commit a real key.

## Reset demo data

```bash
npm run seed
```

## Scripts

| Command | What it does |
|---|---|
| `npm install` | Install dependencies |
| `npm run build` | Build the React UI |
| `npm start` | Serve UI + API on port 7109 |
| `npm run seed` | Reset and reload the demo profile and tracker |
| `npm run dev` | API only |
| `npm run dev:client` | Vite dev server on port 5179 |

## Idea PDF

- `idea.pdf` — Round 1 structured idea
- `docs/idea.md` — source for the PDF

## GitHub Pages demo

The docs/ folder is a static copy of this app for GitHub Pages. It runs entirely in the browser. There is no Node or Python server on Pages.

The original server behavior is included in docs/static-api.js, with the seeded demo data. Requests the app would send to /api are handled in the page. Changes that the original app saved on the server are stored in this browser's localStorage, so they stay after a reload on the same browser and are not shared with anyone else. Asset paths are relative, so the demo works from https://mondaylin999-oss.github.io/scholarscout/docs/.

To publish it, set GitHub Pages to deploy from the main branch and the /docs folder. To try it locally, serve this repository folder with any static file server and open /docs/. Opening docs/index.html directly from disk may not load the scripts.

The source app at the repository root is unchanged and still runs with its own local server, as described above.
