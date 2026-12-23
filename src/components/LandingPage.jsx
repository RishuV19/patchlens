import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Database,
  ExternalLink,
  GitPullRequest,
  Moon,
  Search,
  ShieldAlert,
  Sparkles,
  Sun,
  Terminal,
  Wrench,
} from 'lucide-react';
import { SAMPLE_PRS } from '../lib/samplePRs';
import { analyzePullRequest } from '../lib/reviewAnalyzer';

const PIPELINE_STAGES = [
  {
    id: '01',
    title: 'Parse Unified Hunks',
    desc: 'Reads GitHub patch @@ headers and tracks exact old/new line numbers.',
    payload: `{
  "file": "src/routes/invoices.ts",
  "hunks": [{ "oldStart": 18, "newStart": 18 }],
  "additions": 14,
  "deletions": 2
}`,
  },
  {
    id: '02',
    title: 'Embed & Index Chunks',
    desc: 'Generates 128-dim trigram + identifier FNV-1a vectors paired with BM25 tokens.',
    payload: `{
  "dimensions": 128,
  "shingling": "char-3gram + camelCase-split",
  "indexedNodes": 9,
  "pineconeCompatible": true
}`,
  },
  {
    id: '03',
    title: 'Retrieve Codebase Memory',
    desc: 'Matches diff hunks against repository conventions & security docs by cosine score.',
    payload: `{
  "topMatch": "src/db/postgresPool.ts",
  "similarity": 0.914,
  "rule": ".patchlens/rules/security-sql.md"
}`,
  },
  {
    id: '04',
    title: 'Emit Patch & Risk Score',
    desc: 'Attaches inline fix patches inside the diff and builds a walkthrough summary.',
    payload: `{
  "ruleId": "SEC-SQLI",
  "severity": "critical",
  "patch": "db.query('SELECT * FROM invoices WHERE customer_id = $1', [customerId])",
  "riskScore": 100
}`,
  },
];

export default function LandingPage({
  theme,
  onToggleTheme,
  onOpenSamplePr,
  onLoadLivePr,
  liveLoading,
  liveError,
}) {
  const [prUrlInput, setPrUrlInput] = useState('https://github.com/vercel/next.js/pull/74811');
  const [heroFixApplied, setHeroFixApplied] = useState(false);
  const [activeStage, setActiveStage] = useState(0);
  const [sandboxPrIdx, setSandboxPrIdx] = useState(0);

  const sandboxPr = SAMPLE_PRS[sandboxPrIdx];
  const sandboxAnalysis = useMemo(
    () => analyzePullRequest(sandboxPr, sandboxPr.repoContext),
    [sandboxPr]
  );

  const handleScanSubmit = (e) => {
    e.preventDefault();
    if (!prUrlInput.trim()) return;
    onLoadLivePr(prUrlInput.trim());
  };

  return (
    <div className="pl-landing">
      {/* ── Sticky IDE Navbar ───────────────────────────────────────────── */}
      <header className="pl-nav">
        <div className="pl-container pl-nav-inner">
          <a href="#top" className="pl-brand">
            <span className="pl-brand-mark" aria-hidden="true">
              <GitPullRequest size={15} style={{ color: 'var(--cyan)' }} />
            </span>
            <span>PatchLens</span>
            <span className="pl-tag-pill">VECTOR PR ENGINE</span>
          </a>

          <nav className="pl-nav-links" aria-label="Sections">
            <a href="#pipeline">RAG Pipeline</a>
            <a href="#sandbox">Live PR Audit</a>
            <a href="#workbench" onClick={(e) => { e.preventDefault(); onOpenSamplePr(SAMPLE_PRS[0]); }}>
              Review IDE
            </a>
          </nav>

          <div className="pl-nav-actions">
            <button
              type="button"
              className="pl-icon-btn"
              onClick={onToggleTheme}
              title={`Switch to ${theme === 'dark' ? 'Paper Light' : 'Obsidian Dark'} mode`}
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <a
              href="https://github.com/RishuV19/patchlens"
              target="_blank"
              rel="noreferrer"
              className="pl-btn-outline sm"
            >
              GitHub <ExternalLink size={12} />
            </a>
            <button
              type="button"
              className="pl-btn-primary sm"
              onClick={() => onOpenSamplePr(SAMPLE_PRS[0])}
            >
              Open Workbench <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </header>

      {/* ── Hero: Live GitHub Scanner + Interactive Diff Patch Demo ─────── */}
      <section id="top" className="pl-hero">
        <div className="pl-container pl-hero-grid">
          <div className="pl-hero-copy">
            <div className="pl-kicker">
              <Database size={13} /> CONTEXT-AWARE CODE REVIEW &amp; VECTOR INDEXING
            </div>

            <h1>
              Review every pull request <em>with codebase memory.</em>
            </h1>

            <p className="pl-lead">
              Paste any public GitHub PR URL or inspect bundled production diffs. PatchLens parses
              unified hunks, retrieves matching repository invariants via hybrid vector search, and
              writes one-click inline security &amp; performance patches.
            </p>

            <form className="pl-pr-scanner" onSubmit={handleScanSubmit}>
              <div className="pl-pr-input-row">
                <div className="pl-pr-input-wrap">
                  <Search size={14} style={{ color: 'var(--text-dim)', flexShrink: 0 }} />
                  <input
                    id="pl-hero-pr-url"
                    name="heroPrUrl"
                    type="text"
                    value={prUrlInput}
                    onChange={(e) => setPrUrlInput(e.target.value)}
                    placeholder="https://github.com/owner/repo/pull/123 or owner/repo#123"
                    aria-label="GitHub Pull Request URL"
                  />
                </div>
                <button type="submit" className="pl-btn-primary" disabled={liveLoading}>
                  {liveLoading ? 'Fetching PR...' : 'Scan GitHub PR'} <ArrowRight size={14} />
                </button>
              </div>

              {liveError && <div className="pl-toast">{liveError}</div>}

              <div className="pl-pr-presets">
                <span>Try bundled PRs:</span>
                {SAMPLE_PRS.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    className="pl-chip"
                    onClick={() => onOpenSamplePr(pr)}
                  >
                    #{pr.number} {pr.repo.split('/')[1]}
                  </button>
                ))}
              </div>
            </form>

            <div className="pl-hero-metrics">
              <span><strong>9/9</strong> Engine Tests</span>
              <span><strong>Pinecone + Local</strong> Vector Retrieval</span>
              <span><strong>One-Click</strong> Suggested Fix Diffs</span>
            </div>
          </div>

          {/* Interactive Code Review Thread Card right in Hero */}
          <div className="pl-diff-demo" aria-label="Interactive inline code review demo">
            <div className="pl-diff-demo-bar">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Terminal size={13} style={{ color: 'var(--cyan)' }} />
                src/routes/invoices.ts · PR #418
              </span>
              <span className={`pl-sev-badge ${heroFixApplied ? 'resolved' : 'critical'}`}>
                {heroFixApplied ? 'FIXED · SECURE' : 'CRITICAL · SEC-SQLI'}
              </span>
            </div>

            <div className="pl-diff-demo-code">
              <div className="pl-code-row is-hunk">
                <span className="pl-code-ln">..</span>
                <span className="pl-code-sign">@@</span>
                <span className="pl-code-text">@@ -18,5 +18,6 @@ getInvoiceByCustomer(req, res)</span>
              </div>
              <div className="pl-code-row">
                <span className="pl-code-ln">19</span>
                <span className="pl-code-sign"> </span>
                <span className="pl-code-text">  const {'{'} customerId {'}'} = req.query;</span>
              </div>
              {heroFixApplied ? (
                <>
                  <div className="pl-code-row is-del">
                    <span className="pl-code-ln">22</span>
                    <span className="pl-code-sign">-</span>
                    <span className="pl-code-text">{'  const rows = await db.query(`SELECT * FROM invoices WHERE customer_id = \'${customerId}\'`);'}</span>
                  </div>
                  <div className="pl-code-row is-add">
                    <span className="pl-code-ln">22</span>
                    <span className="pl-code-sign">+</span>
                    <span className="pl-code-text">{"  const rows = await db.query('SELECT * FROM invoices WHERE customer_id = $1', [customerId]);"}</span>
                  </div>
                </>
              ) : (
                <div className="pl-code-row is-add">
                  <span className="pl-code-ln">22</span>
                  <span className="pl-code-sign">+</span>
                  <span className="pl-code-text">{'  const rows = await db.query(`SELECT * FROM invoices WHERE customer_id = \'${customerId}\'`);'}</span>
                </div>
              )}
              <div className="pl-code-row">
                <span className="pl-code-ln">23</span>
                <span className="pl-code-sign"> </span>
                <span className="pl-code-text">  if (!rows.length) return res.status(404).json({'{'} error: &apos;Missing&apos; {'}'});</span>
              </div>
            </div>

            <div className={`pl-inline-thread ${heroFixApplied ? 'is-applied' : ''}`}>
              <div className="pl-thread-head">
                <span className={`pl-sev-badge ${heroFixApplied ? 'resolved' : 'critical'}`}>
                  {heroFixApplied ? <Check size={11} /> : <ShieldAlert size={11} />}
                  {heroFixApplied ? 'Patch Applied' : 'SQL Injection Risk'}
                </span>
                <span className="pl-ctx-pill">Vector Match: src/db/postgresPool.ts (91%)</span>
              </div>
              <p className="pl-thread-msg">
                {heroFixApplied
                  ? 'Converted interpolated query into a bound PostgreSQL parameter ($1), matching repository database wrapper invariants.'
                  : 'Request query parameter customerId is interpolated into raw SQL. Bind parameters with $1 placeholders.'}
              </p>
              {!heroFixApplied && (
                <div className="pl-fix-box">
                  {"+ const rows = await db.query('SELECT * FROM invoices WHERE customer_id = $1', [customerId]);"}
                </div>
              )}
              <div className="pl-thread-actions">
                <button
                  type="button"
                  className={heroFixApplied ? 'pl-btn-outline sm' : 'pl-btn-primary sm'}
                  onClick={() => setHeroFixApplied((v) => !v)}
                >
                  <Wrench size={12} /> {heroFixApplied ? 'Revert Demo Patch' : 'Apply Fix in Preview'}
                </button>
                <button
                  type="button"
                  className="pl-btn-outline sm"
                  onClick={() => onOpenSamplePr(SAMPLE_PRS[0])}
                >
                  Inspect All 6 Findings <ArrowRight size={12} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Interactive 4-Stage RAG Pipeline Telemetry ──────────────────── */}
      <section id="pipeline" className="pl-section alt">
        <div className="pl-container">
          <div className="pl-sec-head">
            <div>
              <span className="pl-kicker">01 — RETRIEVAL-AUGMENTED REVIEW PIPELINE</span>
              <h2>Inspect how diffs match codebase vectors in four stages.</h2>
            </div>
          </div>

          <div className="pl-pipeline-steps">
            {PIPELINE_STAGES.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                className={`pl-pipe-step${idx === activeStage ? ' is-active' : ''}`}
                onClick={() => setActiveStage(idx)}
              >
                <span className="pl-pipe-num">STAGE {st.id}</span>
                <strong>{st.title}</strong>
                <span>{st.desc}</span>
              </button>
            ))}
          </div>

          <div className="pl-pipe-telemetry">
            <pre>{PIPELINE_STAGES[activeStage].payload}</pre>
            <button
              type="button"
              className="pl-btn-outline sm"
              onClick={() => onOpenSamplePr(SAMPLE_PRS[0])}
            >
              Run in Full IDE <ArrowRight size={12} />
            </button>
          </div>
        </div>
      </section>

      {/* ── Live PR Audit Sandbox ───────────────────────────────────────── */}
      <section id="sandbox" className="pl-section">
        <div className="pl-container">
          <div className="pl-sec-head">
            <div>
              <span className="pl-kicker">02 — LIVE TRIAGE BENCHMARK</span>
              <h2>Switch repositories to compare real risk scoring &amp; walkthroughs.</h2>
            </div>
            <button
              type="button"
              className="pl-btn-primary"
              onClick={() => onOpenSamplePr(sandboxPr)}
            >
              <Sparkles size={14} /> Open PR #{sandboxPr.number} in Workbench
            </button>
          </div>

          <div className="pl-sandbox-grid">
            <div className="pl-sandbox-list">
              {SAMPLE_PRS.map((pr, idx) => (
                <button
                  key={pr.id}
                  type="button"
                  className={`pl-pr-card${idx === sandboxPrIdx ? ' is-active' : ''}`}
                  onClick={() => setSandboxPrIdx(idx)}
                >
                  <div className="pl-pr-card-top">
                    <span>{pr.repo}</span>
                    <span>#{pr.number}</span>
                  </div>
                  <strong>{pr.title}</strong>
                  <span style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
                    by @{pr.author} · {pr.files.length} file{pr.files.length > 1 ? 's' : ''}
                  </span>
                </button>
              ))}
            </div>

            <div className="pl-sandbox-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--cyan)' }}>
                    {sandboxPr.repo} · {sandboxPr.branch}
                  </div>
                  <h3 style={{ margin: '4px 0 0', fontSize: 18 }}>{sandboxPr.title}</h3>
                </div>
                <span
                  className={`pl-risk-pill ${
                    sandboxAnalysis.summary.riskScore >= 65
                      ? 'high'
                      : sandboxAnalysis.summary.riskScore >= 30
                        ? 'mod'
                        : 'low'
                  }`}
                >
                  Risk {sandboxAnalysis.summary.riskScore}/100 ({sandboxAnalysis.summary.riskLabel})
                </span>
              </div>

              <p style={{ margin: 0, color: 'var(--text-dim)', lineHeight: 1.55 }}>
                {sandboxAnalysis.summary.overview}
              </p>

              <table className="pl-walk-table">
                <thead>
                  <tr>
                    <th>Changed File</th>
                    <th>Diff</th>
                    <th>Automated Audit</th>
                  </tr>
                </thead>
                <tbody>
                  {sandboxAnalysis.summary.fileWalkthrough.map((fw) => (
                    <tr key={fw.filename}>
                      <td style={{ fontFamily: 'var(--mono)' }}>{fw.filename}</td>
                      <td style={{ fontFamily: 'var(--mono)' }}>
                        <span className="pl-add-stat">+{fw.additions}</span>{' '}
                        <span className="pl-del-stat">-{fw.deletions}</span>
                      </td>
                      <td>{fw.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <footer className="pl-footer">
        <div className="pl-container pl-footer-inner">
          <div style={{ color: 'var(--text-dim)', fontSize: 12.5 }}>
            <strong style={{ color: 'var(--text)' }}>PatchLens</strong> — Built with React 19, Vite,
            serverless `/api/pr` + `/api/review` vector RAG, and 9 Node unit tests.
          </div>
          <button
            type="button"
            className="pl-btn-primary"
            onClick={() => onOpenSamplePr(SAMPLE_PRS[0])}
          >
            Launch Review Workbench <ArrowRight size={14} />
          </button>
        </div>
      </footer>
    </div>
  );
}
