# PatchLens

**Context-Aware AI Pull Request Code Review & Vector Indexing Engine** — inspect any live GitHub PR URL or bundled diff with hybrid 128-dim trigram + BM25 codebase retrieval, optional Pinecone integration, inline fix-patch application, automated walkthrough tables, and dual **Obsidian Slate** / **Paper Light** IDE themes.

[![Live Demo](https://img.shields.io/badge/Live%20IDE-patchlens--two.vercel.app-10b981?style=for-the-badge&logo=vercel&logoColor=white)](https://patchlens-two.vercel.app)
[![Node Tests](https://img.shields.io/badge/Unit%20Tests-9%2F9%20Passing-38bdf8?style=for-the-badge&logo=node.js&logoColor=white)](#verification--testing)
[![Zero Key Baseline](https://img.shields.io/badge/Vector%20Engine-Hybrid%20Local%20%2B%20Pinecone-f43f5e?style=for-the-badge)](#architecture)

---

## Visual Tour

### 1. Split PR Scanner Hero & Dual Theme System
> Paste any public GitHub Pull Request (`https://github.com/owner/repo/pull/123` or `owner/repo#123`) directly in the hero, toggle live suggested fix diffs inline, and switch effortlessly between **Obsidian Slate (Dark)** and **Technical Paper (Light)**.

| Obsidian Slate (Default) | Technical Paper (Light Toggle) |
| --- | --- |
| ![PatchLens Hero Dark](docs/screenshots/hero-dark.png) | ![PatchLens Hero Light](docs/screenshots/hero-light.png) |

### 2. Full 3-Pane Code Review IDE (`#workbench`)
> Context-matched findings appear inline beneath added lines inside the unified diff viewer, showing matched repository rule similarity %, one-click **Apply Fix** patch rewriting, a **PR Walkthrough & Summary** table, and an interactive **Ask PatchLens** Q&A + unit-test generator drawer.

| Unified Diff & Inline Fix Threads | Automated PR Walkthrough & Summary |
| --- | --- |
| ![Workbench Diff View](docs/screenshots/workbench-diff.png) | ![Workbench Walkthrough](docs/screenshots/workbench-walkthrough.png) |

---

## Core Capabilities

- **Live Public GitHub PR Ingestion (`api/pr.js`)**
  - Serverless endpoint `/api/pr` resolves GitHub URLs or `owner/repo#number` shorthands, fetches PR metadata + unified diffs (`patch`) via GitHub REST API v3, and supports optional `X-GitHub-Token` headers for higher rate limits or private repos.
- **Hybrid Semantic + Lexical Vector Engine (`src/lib/vectorIndex.js`, `api/review.js`)**
  - Generates normalized 128-dimension signed character-trigram + identifier FNV-1a vectors paired with BM25 lexical scoring (`queryVectorIndex`) across security guidelines, repository context chunks, and sibling PR modules.
  - Supports optional live **Pinecone Index REST Queries** (`/api/review` `POST`) from the workbench settings modal.
- **Multi-Pass Static & Runtime Risk Analyzer (`src/lib/reviewAnalyzer.js`)**
  - Parses git `@@` unified hunks (`src/lib/diffParser.js`), flags SQL injection (`SEC-SQLI`), hardcoded credentials (`SEC-SECRET`), DOM/XSS sinks (`SEC-XSS`), wildcard CORS (`SEC-CORS`), `N+1` awaited queries in loops (`PERF-N1`), listener/interval leaks (`REL-LEAK`), unchecked `fetch` JSON decoding (`REL-FETCH`), silent empty `catch` blocks (`REL-CATCH`), debug logging, and `@ts-ignore` suppressions.
- **One-Click Inline Patching & Markdown Export (`applySuggestedFixToPatch`, `buildReviewMarkdown`)**
  - Applying any inline fix mutates the active file's unified patch, re-computes risk score & findings live, and exports formatted GitHub PR comments containing `suggestion` code fences and walkthrough tables.
- **Ask PatchLens & Regression Test Outline (`answerPrQuestion`)**
  - Query retrieved vector citations and emit targeted unit-test outlines directly inside the IDE right drawer.

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["React + Vite Review IDE"]
    LP["LandingPage.jsx\n(Live Scanner · Pipeline · Sandbox)"]
    WB["ReviewWorkbench.jsx\n(Unified Diff · Walkthrough · Q&A)"]
    DP["diffParser.js\n(Hunks · Patch Apply · MD Export)"]
    RA["reviewAnalyzer.js & vectorIndex.js\n(128-dim Trigram+BM25 · Rules)"]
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

## Project Structure

```text
patchlens/
├── api/
│   ├── pr.js                    # GitHub Pull Request & unified patch fetcher
│   └── review.js                # Hybrid vector analyzer + optional Pinecone query handler
├── docs/
│   └── screenshots/             # Verified live Chrome screenshots (dark & light)
├── public/
│   └── favicon.svg
├── src/
│   ├── components/
│   │   ├── LandingPage.jsx      # Hero scanner, inline fix demo, 4-stage pipeline, audit sandbox
│   │   ├── ReviewWorkbench.jsx  # 3-pane Code Review IDE, vector sidebar, diff threads, Q&A
│   │   └── SettingsModal.jsx    # Optional GitHub Token & Pinecone index configuration
│   ├── lib/
│   │   ├── diffParser.js        # Unified patch parser, inline patch applier, Markdown builder
│   │   ├── reviewAnalyzer.js    # Security/perf/reliability analyzer & PR Q&A generator
│   │   ├── samplePRs.js         # Built-in realistic multi-file PR fixtures
│   │   └── vectorIndex.js       # 128-dim feature-hashed embedding & cosine/BM25 retrieval
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
├── tests/
│   ├── api.test.js
│   ├── diffParser.test.js
│   └── vectorAndAnalyzer.test.js
├── vercel.json
└── vite.config.js               # Mounts /api/pr and /api/review in dev & preview
```

---

## Local Development

```bash
git clone https://github.com/RishuV19/patchlens.git
cd patchlens
npm install
npm run dev
```

Open `http://localhost:5173` for the Landing Page or click **Open Workbench** (`#workbench`). The Vite config mounts both `api/pr.js` and `api/review.js` locally in `dev` and `preview` modes.

---

## Verification & Testing

```bash
npm run lint    # ESLint (0 errors)
npm test        # Node test runner (9/9 passing: diffParser, vectorIndex, analyzer, & API routes)
npm run build   # Production Vite bundle
```
