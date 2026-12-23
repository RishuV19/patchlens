import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Code2,
  ExternalLink,
  GitPullRequest,
  Layers,
  Moon,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Wrench,
} from 'lucide-react';
import { SAMPLE_PRS } from '../lib/samplePRs';
import { analyzePullRequest } from '../lib/reviewAnalyzer';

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
  const [showContextDetail, setShowContextDetail] = useState(false);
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
      {/* ── Clean Minimal Navigation ───────────────────────────────────── */}
      <header className="pl-nav">
        <div className="pl-container pl-nav-inner">
          <a href="#top" className="pl-brand">
            <span className="pl-brand-icon" aria-hidden="true">
              <GitPullRequest size={16} />
            </span>
            <span>PatchLens</span>
          </a>

          <nav className="pl-nav-links" aria-label="Primary navigation">
            <a href="#how-it-works">How it works</a>
            <a href="#sandbox">Sample Audits</a>
            <a
              href="#workbench"
              onClick={(e) => {
                e.preventDefault();
                onOpenSamplePr(SAMPLE_PRS[0]);
              }}
            >
              Review Studio
            </a>
          </nav>

          <div className="pl-nav-actions">
            <button
              type="button"
              className="pl-icon-btn"
              onClick={onToggleTheme}
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <a
              href="https://github.com/RishuV19/patchlens"
              target="_blank"
              rel="noreferrer"
              className="pl-btn-ghost sm"
            >
              GitHub <ExternalLink size={12} />
            </a>
            <button
              type="button"
              className="pl-btn sm"
              onClick={() => onOpenSamplePr(SAMPLE_PRS[0])}
            >
              Open Studio <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </header>

      {/* ── Centered Friendly Hero + Interactive Preview Below ──────────── */}
      <section id="top" className="pl-hero">
        <div className="pl-container">
          <div className="pl-hero-header">
            <div className="pl-pill-note">
              <span className="pl-pill-dot" />
              <span>Works live on any public GitHub PR</span>
            </div>

            <h1>Catch pull request bugs before you hit merge.</h1>

            <p>
              Paste a GitHub PR link below. PatchLens checks changed lines against your repository
              rules, explains issues in plain English, and lets you apply clean fixes in one click.
            </p>

            <form className="pl-search-card" onSubmit={handleScanSubmit}>
              <div className="pl-search-bar">
                <Search size={16} style={{ color: 'var(--text-mute)', flexShrink: 0 }} />
                <input
                  id="pl-hero-pr-url"
                  name="heroPrUrl"
                  type="text"
                  value={prUrlInput}
                  onChange={(e) => setPrUrlInput(e.target.value)}
                  placeholder="Paste GitHub PR URL (e.g. https://github.com/owner/repo/pull/123)"
                  aria-label="GitHub Pull Request URL"
                />
                <button type="submit" className="pl-btn" disabled={liveLoading}>
                  {liveLoading ? 'Loading PR...' : 'Review PR'} <ArrowRight size={14} />
                </button>
              </div>

              {liveError && <div className="pl-error-banner">{liveError}</div>}

              <div className="pl-sample-pills">
                <span>Or explore a sample PR:</span>
                {SAMPLE_PRS.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    className="pl-chip"
                    onClick={() => onOpenSamplePr(pr)}
                  >
                    {pr.repo.split('/')[1]} #{pr.number}
                  </button>
                ))}
              </div>
            </form>
          </div>

          {/* Spacious Single-Card Interactive Inline Patch Preview */}
          <div className="pl-preview-window" aria-label="Interactive inline fix preview">
            <div className="pl-window-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="pl-window-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <span className="pl-window-file">src/routes/invoices.ts · PR #418</span>
              </div>
              <span className={`pl-status-pill ${heroFixApplied ? 'good' : 'bad'}`}>
                {heroFixApplied ? <Check size={12} /> : null}
                {heroFixApplied ? 'Fixed & Safe' : '1 Critical Issue Found'}
              </span>
            </div>

            <div className="pl-diff-body">
              <div className="pl-code-row is-hunk">
                <span className="pl-code-ln">..</span>
                <span className="pl-code-sign">@@</span>
                <span className="pl-code-text">@@ -18,5 +18,6 @@ export async function getInvoiceByCustomer(req, res)</span>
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
                <span className="pl-code-text">  if (!rows.length) return res.status(404).json({'{'} error: &apos;Invoice not found&apos; {'}'});</span>
              </div>
            </div>

            <div className="pl-comment-card">
              <div className="pl-comment-head">
                <span className="pl-comment-title">
                  <span className={`pl-status-pill ${heroFixApplied ? 'good' : 'bad'}`}>
                    {heroFixApplied ? 'Applied' : 'Security'}
                  </span>
                  {heroFixApplied
                    ? 'Parameterized SQL query applied cleanly'
                    : 'SQL query builds directly from user input'}
                </span>
                <button
                  type="button"
                  className="pl-chip"
                  onClick={() => setShowContextDetail((v) => !v)}
                >
                  Context: postgresPool.ts (91% match)
                </button>
              </div>

              <p className="pl-comment-body">
                {heroFixApplied
                  ? 'Passing customerId as a bound parameter ($1) keeps user input isolated from SQL syntax.'
                  : 'Interpolating customerId inside a template string allows SQL injection. Switch to bound parameters to match your postgresPool.ts wrapper.'}
              </p>

              {showContextDetail && (
                <div style={{ fontSize: 12.5, color: 'var(--text-dim)', padding: '8px 12px', borderRadius: 8, background: 'var(--bg-2)' }}>
                  Matched repository rule <strong>.patchlens/rules/security-sql.md</strong> and wrapper{' '}
                  <strong>src/db/postgresPool.ts</strong> via hybrid 128-dim vector similarity.
                </div>
              )}

              {!heroFixApplied && (
                <div className="pl-suggestion-box">
                  {"  const rows = await db.query('SELECT * FROM invoices WHERE customer_id = $1', [customerId]);"}
                </div>
              )}

              <div className="pl-comment-actions">
                <button
                  type="button"
                  className={heroFixApplied ? 'pl-btn-ghost sm' : 'pl-btn sm'}
                  onClick={() => setHeroFixApplied((v) => !v)}
                >
                  <Wrench size={13} /> {heroFixApplied ? 'Undo Preview Fix' : 'Apply Fix in Preview'}
                </button>
                <button
                  type="button"
                  className="pl-btn-ghost sm"
                  onClick={() => onOpenSamplePr(SAMPLE_PRS[0])}
                >
                  Open full PR in Studio <ArrowRight size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Friendly 3-Step Overview ───────────────────────────────────── */}
      <section id="how-it-works" className="pl-section tinted">
        <div className="pl-container">
          <div className="pl-section-head">
            <h2>Built to read like a thoughtful teammate</h2>
            <p>
              No noisy walls of warnings. Every suggestion explains what broke, why it matters for
              your codebase, and how to fix it cleanly.
            </p>
          </div>

          <div className="pl-steps-grid">
            <div className="pl-step-card">
              <div className="pl-step-icon">
                <Code2 size={18} />
              </div>
              <h3>1. Reads real Git diffs</h3>
              <p>
                Loads any public GitHub Pull Request via <code>/api/pr</code> and parses exact added
                and removed lines across every modified file.
              </p>
            </div>

            <div className="pl-step-card">
              <div className="pl-step-icon">
                <Layers size={18} />
              </div>
              <h3>2. Matches repo context</h3>
              <p>
                Indexes codebase rules and optional Pinecone vectors so every review comment cites
                your own wrappers, hooks, and style conventions.
              </p>
            </div>

            <div className="pl-step-card">
              <div className="pl-step-icon">
                <ShieldCheck size={18} />
              </div>
              <h3>3. Apply &amp; export reviews</h3>
              <p>
                Test suggested patches inline, ask follow-up questions to generate unit tests, and
                export polished Markdown ready for GitHub PR comments.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Friendly Audit Explorer ────────────────────────────────────── */}
      <section id="sandbox" className="pl-section">
        <div className="pl-container">
          <div className="pl-section-head">
            <h2>See what PatchLens catches across real scenarios</h2>
            <p>
              Switch between three realistic pull requests to preview automated summaries before
              jumping into the diff editor.
            </p>
          </div>

          <div className="pl-explorer-tabs">
            {SAMPLE_PRS.map((pr, idx) => (
              <button
                key={pr.id}
                type="button"
                className={`pl-explorer-tab${idx === sandboxPrIdx ? ' is-active' : ''}`}
                onClick={() => setSandboxPrIdx(idx)}
              >
                <strong>{pr.repo.split('/')[1]} #{pr.number}</strong>
                <span>{pr.title}</span>
              </button>
            ))}
          </div>

          <div className="pl-explorer-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h3 style={{ margin: '0 0 4px', fontSize: 18 }}>{sandboxPr.title}</h3>
                <span style={{ fontSize: 13, color: 'var(--text-dim)' }}>
                  {sandboxPr.repo} · Opened by @{sandboxPr.author}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span
                  className={`pl-status-pill ${
                    sandboxAnalysis.summary.riskScore >= 65
                      ? 'bad'
                      : sandboxAnalysis.summary.riskScore >= 30
                        ? 'warn'
                        : 'good'
                  }`}
                >
                  Risk Score: {sandboxAnalysis.summary.riskScore}/100
                </span>
                <button
                  type="button"
                  className="pl-btn sm"
                  onClick={() => onOpenSamplePr(sandboxPr)}
                >
                  <Sparkles size={13} /> Open in Studio
                </button>
              </div>
            </div>

            <p style={{ margin: 0, color: 'var(--text-dim)', lineHeight: 1.6 }}>
              {sandboxAnalysis.summary.overview}
            </p>

            <table className="pl-table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Changes</th>
                  <th>Summary</th>
                </tr>
              </thead>
              <tbody>
                {sandboxAnalysis.summary.fileWalkthrough.map((fw) => (
                  <tr key={fw.filename}>
                    <td style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}>{fw.filename}</td>
                    <td style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}>
                      <span style={{ color: 'var(--good)' }}>+{fw.additions}</span>{' '}
                      <span style={{ color: 'var(--bad)' }}>-{fw.deletions}</span>
                    </td>
                    <td>{fw.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <footer className="pl-footer">
        <div className="pl-container pl-footer-inner">
          <span style={{ color: 'var(--text-dim)', fontSize: 13 }}>
            <strong style={{ color: 'var(--text)' }}>PatchLens</strong> — Context-Aware AI PR
            Reviewer · Built with React, Vite &amp; Serverless Vector RAG.
          </span>
          <button
            type="button"
            className="pl-btn"
            onClick={() => onOpenSamplePr(SAMPLE_PRS[0])}
          >
            Open Review Studio <ArrowRight size={14} />
          </button>
        </div>
      </footer>
    </div>
  );
}
