# PatchLens

**Context-Aware AI Pull Request Code Review & Vector Indexing Engine** — inspect any live GitHub PR URL or bundled diff with hybrid 128-dim trigram + BM25 codebase retrieval, optional Pinecone integration, dynamic risk scoring, inline fix-patch application, and multi-turn Markdown Q&A inside a fixed-viewport 3-pane IDE.

[![Live Demo](https://img.shields.io/badge/Live%20IDE-patchlens--two.vercel.app-111827?style=for-the-badge&logo=vercel&logoColor=white)](https://patchlens-two.vercel.app)
[![Node Tests](https://img.shields.io/badge/Unit%20Tests-11%2F11%20Passing-059669?style=for-the-badge&logo=node.js&logoColor=white)](#verification--testing)
[![Zero Key Baseline](https://img.shields.io/badge/Vector%20Engine-Hybrid%20Local%20%2B%20Pinecone-4f46e5?style=for-the-badge)](#architecture)

---

## Visual Tour

### 1. Swiss Editorial Hero & Live Diff Scanner
> Minimalist interactive studio landing (`public/hero-studio.jpg`) with mouse-scrubbed optical parallax, `useTypewriter` conversational prompt, one-click PR audit pills, CLI copy action, and an interactive inline SQLi patch demo (`#scanner`).

| Mouse-Scrubbed Studio Hero (`#top`) | Live Diagnostics Spread (`#scanner`) |
| --- | --- |
| ![PatchLens Editorial Hero](docs/screenshots/hero-mainframe.png) | ![PatchLens Diagnostics Spread](docs/screenshots/scanner-mainframe.png) |

| Benchmark Audit Carousel (`#audits`) |
| --- |
| ![PatchLens Benchmark Carousel](docs/screenshots/benchmarks-carousel.png) |

### 2. Linear-Style 3-Part Review Studio (`#workbench`)
> Built for immediate clarity: a slim 52px top bar (`Walkthrough | Diff | All Files`, PR switcher, human-readable Risk pill, and progressive-disclosure Settings), a plain-English **Top Action Card** (`Fix All Critical Issues`, **Copy Fix Prompt** for Cursor/Claude, and collapsible **Rules Used**), and a focused 2-column checklist + **Before / After** remediation pane.

| Plain-English Walkthrough & Before/After Fix (`#workbench`) | Fixed State, Resolved History & Risk Update |
| --- | --- |
| ![Linear Workbench Walkthrough](docs/screenshots/workbench-diff.png) | ![Workbench After Fix](docs/screenshots/workbench-walkthrough.png) |

---

## Core Capabilities

- **Live Public GitHub PR Ingestion (`api/pr.js`)**
  - Serverless endpoint `/api/pr` resolves GitHub PR URLs or `owner/repo#number` shorthands, fetches PR metadata + unified diffs (`patch`) via GitHub REST API v3, and supports optional `X-GitHub-Token` headers.
- **Hybrid Semantic + Lexical Vector Engine (`src/lib/vectorIndex.js`, `api/review.js`)**
  - Computes normalized 128-dimension signed character-trigram + identifier FNV-1a vectors paired with BM25 lexical scoring (`queryVectorIndex`), plus optional live **Pinecone REST index queries** configured in `SettingsModal.jsx`.
- **Dynamic Live Risk Scoring & Thread Resolution (`computeLiveRiskMetrics`)**
  - Clicking **Apply Fix** or **Resolve Thread** immediately decrements the `Risk Score`, `OPEN FINDINGS`, and severity chip counts while moving resolved items into a toggleable `Resolved (N)` group.
- **Multi-Pass Static & Runtime Risk Analyzer (`src/lib/reviewAnalyzer.js`)**
  - Parses git `@@` unified hunks (`src/lib/diffParser.js`) and flags SQL injection (`SEC-SQLI`), hardcoded credentials (`SEC-SECRET`), DOM/XSS sinks (`SEC-XSS`), wildcard CORS (`SEC-CORS`), `N+1` sequential `await`s (`PERF-N1`), listener/interval leaks (`REL-LEAK`), unchecked `fetch().json()` (`REL-FETCH`), empty `catch` blocks (`REL-CATCH`), debug logs, and `@ts-ignore` suppressions.
- **Ask PatchLens (`react-markdown`)**
  - Multi-turn scrollable Q&A chat rendered with `react-markdown`, citing vector context and generating targeted regression unit tests.

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["React + Vite Review IDE"]
    LP["LandingPage.jsx\n(Hero Scrub · Typewriter · Live PR Scanner)"]
    WB["ReviewWorkbench.jsx\n(3-Pane IDE · Collapsible Threads · Chat)"]
    DP["diffParser.js\n(Hunks · Patch Apply · MD Export)"]
    RA["reviewAnalyzer.js & vectorIndex.js\n(128-dim Trigram+BM25 · Live Risk Math)"]
    LP --> WB
    WB --> DP
    WB --> RA
  end

  subgraph Serverless["Vercel Serverless Endpoints"]
    PR["/api/pr\n(GitHub REST v3 PR + Files Fetcher)"]
    REV["/api/review\n(Hybrid Vector + Optional Pinecone RAG)"]
  end

  LP -->|"GET ?url=..."| PR
  WB -->|"GET ?url=..."| PR
  WB -->|"POST PR + Context"| REV
```

---

## Local Development

```bash
git clone https://github.com/RishuV19/patchlens.git
cd patchlens
npm install
npm run dev
```

Open `http://localhost:5173` for the Landing Page or click **Open Review Studio** (`#workbench`). The Vite config mounts both `api/pr.js` and `api/review.js` locally in `dev` and `preview` modes.

---

## Verification & Testing

```bash
npm run lint    # ESLint (0 errors)
npm test        # Node test runner (11/11 passing across engine, vector RAG, Cursor prompt, live metrics & API routes)
npm run build   # Production Vite bundle
```
