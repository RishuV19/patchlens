import { useEffect, useRef, useState } from 'react';
import { SAMPLE_PRS } from '../lib/samplePRs';
import { analyzePullRequest } from '../lib/reviewAnalyzer';
import '../styles/landingHero.css';

function useTypewriter(text, speed = 38, startDelay = 600) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    setCount(0);
    let intervalId = null;
    const timeoutId = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        setCount((prev) => {
          if (prev >= text.length) {
            window.clearInterval(intervalId);
            return prev;
          }
          return prev + 1;
        });
      }, speed);
    }, startDelay);

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [text, speed, startDelay]);

  return {
    displayed: text.slice(0, count),
    done: count >= text.length,
  };
}

export default function LandingPage({
  onOpenSamplePr,
  onLoadLivePr,
  liveLoading,
  liveError,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [pillsReady, setPillsReady] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [scrubShift, setScrubShift] = useState(0);
  const [scrubProgress, setScrubProgress] = useState(0.5);
  const [navScrolled, setNavScrolled] = useState(false);

  const [prUrlInput, setPrUrlInput] = useState('https://github.com/vercel/next.js/pull/74811');
  const [heroFixApplied, setHeroFixApplied] = useState(false);
  const [stageIdx, setStageIdx] = useState(0);
  const [sandboxIdx, setSandboxIdx] = useState(0);

  const prevXRef = useRef(null);
  const scannerInputRef = useRef(null);

  const DIAG_STAGES = [
    {
      num: '01',
      label: 'Hunk AST',
      detail: 'Parses git @@ coordinates cleanly, isolating added & deleted lines.',
      metric: 'LINES 18–33',
    },
    {
      num: '02',
      label: 'Cosine Index',
      detail: '128-dim trigram + BM25 search retrieves repository conventions.',
      metric: '91% MATCH',
    },
    {
      num: '03',
      label: 'Policy Rules',
      detail: 'Flags SQLi, exposed secrets, XSS sinks, N+1 awaits, and timer leaks.',
      metric: '10 DETECTORS',
    },
    {
      num: '04',
      label: 'Auto-Patch',
      detail: 'Rewrites unsafe additions in-place and re-scores risk live.',
      metric: '$1 BINDING',
    },
  ];

  const { displayed, done } = useTypewriter(
    'Glad you stopped in. Clean code deserves sharp eyes. Ready to audit a pull request?',
    36,
    550
  );

  useEffect(() => {
    const t = window.setTimeout(() => setPillsReady(true), 400);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const onScroll = () => setNavScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Horizontal mouse-scrub control (matches Mainframe sensitivity 0.8 formula)
  useEffect(() => {
    const SENSITIVITY = 0.8;
    const onMove = (e) => {
      if (prevXRef.current === null) {
        prevXRef.current = e.clientX;
        return;
      }
      const delta = e.clientX - prevXRef.current;
      prevXRef.current = e.clientX;
      setScrubProgress((prev) => {
        const next = Math.max(0, Math.min(1, prev + (delta / Math.max(1, window.innerWidth)) * SENSITIVITY));
        setScrubShift((next - 0.5) * 44);
        return next;
      });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  const handleCopyCommand = () => {
    navigator.clipboard.writeText('npx patchlens audit');
    setCopiedCmd(true);
    window.setTimeout(() => setCopiedCmd(false), 1800);
  };

  const scrollToScanner = () => {
    setMenuOpen(false);
    document.getElementById('scanner')?.scrollIntoView({ behavior: 'smooth' });
    window.setTimeout(() => scannerInputRef.current?.focus(), 450);
  };

  const handleScanSubmit = (e) => {
    e.preventDefault();
    if (!prUrlInput.trim()) return;
    onLoadLivePr(prUrlInput.trim());
  };

  return (
    <div className="pl-mf-landing">
      {/* ── Mouse-Scrubbed Editorial Studio Backdrop ────────────────────── */}
      <div className="pl-mf-backdrop" aria-hidden="true">
        <img
          src="/hero-studio.jpg"
          alt=""
          className="pl-mf-backdrop-img"
          style={{
            transform: `translate3d(${scrubShift.toFixed(1)}px, ${(scrubShift * 0.14).toFixed(1)}px, 0) scale(1.06)`,
          }}
        />
        <div className="pl-mf-backdrop-vignette" />
      </div>

      {/* ── Editorial Navbar (z-index: 10) ──────────────────────────────── */}
      <header className={`pl-mf-nav${navScrolled ? ' is-scrolled' : ''}`}>
        <a href="#top" className="pl-mf-logo">
          <span className="pl-mf-logo-word">PatchLens®</span>
          <span className="pl-mf-logo-star" aria-hidden="true">
            ✳︎
          </span>
        </a>

        <nav className="pl-mf-links" aria-label="Primary sections">
          <a href="#scanner">Scanner</a>
          <span className="pl-mf-comma">, </span>
          <a href="#audits">Audits</a>
          <span className="pl-mf-comma">, </span>
          <a
            href="#workbench"
            onClick={(e) => {
              e.preventDefault();
              onOpenSamplePr(SAMPLE_PRS[0]);
            }}
          >
            Studio
          </a>
          <span className="pl-mf-comma">, </span>
          <a href="https://github.com/RishuV19/patchlens" target="_blank" rel="noreferrer">
            GitHub
          </a>
        </nav>

        <button type="button" className="pl-mf-cta-link" onClick={scrollToScanner}>
          Scan a PR
        </button>

        <button
          type="button"
          className={`pl-mf-burger${menuOpen ? ' is-open' : ''}`}
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
        >
          <span />
          <span />
          <span />
        </button>
      </header>

      {/* Mobile Fullscreen Overlay (z-index: 9) */}
      <div className={`pl-mf-mobile-menu${menuOpen ? ' is-open' : ''}`}>
        <a href="#scanner" onClick={() => setMenuOpen(false)}>
          Scanner
        </a>
        <a href="#audits" onClick={() => setMenuOpen(false)}>
          Audits
        </a>
        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            onOpenSamplePr(SAMPLE_PRS[0]);
          }}
        >
          Open Studio
        </button>
        <a href="https://github.com/RishuV19/patchlens" target="_blank" rel="noreferrer">
          GitHub
        </a>
        <button
          type="button"
          style={{ textDecoration: 'underline', textUnderlineOffset: 5 }}
          onClick={scrollToScanner}
        >
          Scan a PR
        </button>
      </div>

      {/* ── Full-Viewport Hero (z-index: 1) ─────────────────────────────── */}
      <section id="top" className="pl-mf-hero">
        <div className="pl-mf-hero-content">
          <p className="pl-mf-blurred-intro" aria-hidden="true">
            Hey there, meet P.A.T.C.H,
            <br />
            PatchLens&apos;s Adaptive Tree &amp; Code Health Agent
          </p>

          <p className="pl-mf-typewriter">
            {displayed}
            {!done && <span className="pl-mf-cursor" aria-hidden="true" />}
          </p>

          <div className={`pl-mf-pills${pillsReady ? ' is-visible' : ''}`}>
            <button
              type="button"
              className="pl-mf-pill"
              onClick={() => onOpenSamplePr(SAMPLE_PRS[0])}
            >
              Audit PR #418 (SQLi &amp; Secrets)
            </button>
            <button type="button" className="pl-mf-pill" onClick={scrollToScanner}>
              Scan a GitHub PR URL
            </button>
            <button
              type="button"
              className="pl-mf-pill"
              onClick={() => onOpenSamplePr(SAMPLE_PRS[1])}
            >
              Inspect React Poller #509
            </button>
            <button
              type="button"
              className="pl-mf-pill"
              onClick={() => onOpenSamplePr(SAMPLE_PRS[0])}
            >
              Open Review Studio
            </button>
            <button type="button" className="pl-mf-pill-outline" onClick={handleCopyCommand}>
              <span>
                {copiedCmd ? (
                  'Copied CLI command!'
                ) : (
                  <>
                    Run: <span style={{ textDecoration: 'underline', textUnderlineOffset: 2 }}>npx patchlens audit</span>
                  </>
                )}
              </span>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <rect x="4" y="4" width="6.5" height="6.5" rx="1.2" stroke="currentColor" strokeWidth="1.2" />
                <path d="M8 4V2.7A1.2 1.2 0 0 0 6.8 1.5H2.7A1.2 1.2 0 0 0 1.5 2.7v4.1A1.2 1.2 0 0 0 2.7 8H4" stroke="currentColor" strokeWidth="1.2" />
              </svg>
            </button>
          </div>
        </div>

        <div className="pl-mf-scrub-hint">
          <span>OPTICAL SCRUB {Math.round(scrubProgress * 100)}% · VECTOR PR REVIEW ENGINE</span>
          <a href="#scanner">Scroll to scan diffs ↓</a>
        </div>
      </section>

      {/* ── Below-Fold Swiss Editorial Diagnostics & Benchmark Carousel ─── */}
      <div className="pl-mf-below">
        <section id="scanner" className="pl-mf-section">
          <div className="pl-mf-wrap pl-mf-diag-grid">
            {/* Left Column: Typography, Live URL Scanner & Pipeline Selector */}
            <div className="pl-mf-diag-left">
              <div className="pl-mf-sec-kicker">01 / DIAGNOSTICS</div>
              <h2 className="pl-mf-sec-title">
                Paste any PR link. Trace every hunk against your repo.
              </h2>
              <p className="pl-mf-sec-sub">
                PatchLens fetches real diffs via <code>/api/pr</code>, retrieves codebase rules via
                hybrid 128-dim vector search, and generates clean inline patches.
              </p>

              <form className="pl-mf-scanner-form" onSubmit={handleScanSubmit}>
                <input
                  ref={scannerInputRef}
                  id="pl-hero-pr-url"
                  name="heroPrUrl"
                  type="text"
                  value={prUrlInput}
                  onChange={(e) => setPrUrlInput(e.target.value)}
                  placeholder="github.com/owner/repo/pull/123 or owner/repo#123"
                  aria-label="GitHub Pull Request URL"
                />
                <button type="submit" className="pl-mf-scanner-btn" disabled={liveLoading}>
                  {liveLoading ? 'Fetching...' : 'Review PR →'}
                </button>
              </form>

              {liveError && (
                <p style={{ color: '#be123c', fontSize: 13.5, margin: '0 0 14px' }}>{liveError}</p>
              )}

              <div className="pl-mf-stage-grid" role="tablist" aria-label="Analysis stages">
                {DIAG_STAGES.map((st, idx) => (
                  <button
                    key={st.num}
                    type="button"
                    role="tab"
                    aria-selected={idx === stageIdx}
                    className={`pl-mf-stage-item${idx === stageIdx ? ' is-active' : ''}`}
                    onClick={() => setStageIdx(idx)}
                  >
                    <div className="pl-mf-stage-top">
                      <span>{st.num}</span>
                      <span>{st.metric}</span>
                    </div>
                    <strong>{st.label}</strong>
                  </button>
                ))}
              </div>

              <div className="pl-mf-stage-caption">
                <span>STAGE {DIAG_STAGES[stageIdx].num}</span>
                <p>{DIAG_STAGES[stageIdx].detail}</p>
              </div>
            </div>

            {/* Right Column: High-Contrast Obsidian Interactive Diff Frame */}
            <div className="pl-mf-obsidian-card" aria-label="Interactive code fix studio preview">
              <div className="pl-mf-obs-head">
                <div className="pl-mf-obs-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <span className="pl-mf-obs-file">src/routes/invoices.ts · PR #418</span>
                <span className={`pl-mf-obs-pill ${heroFixApplied ? 'is-safe' : 'is-bad'}`}>
                  {heroFixApplied ? '✓ Parameterized' : '1 Critical SQLi'}
                </span>
              </div>

              <div className="pl-mf-obs-code">
                <div className="pl-mf-obs-line is-hunk">
                  <span>..</span>
                  <span>@@</span>
                  <span>@@ -18,5 +18,6 @@ getInvoiceByCustomer(req, res)</span>
                </div>
                <div className="pl-mf-obs-line">
                  <span>19</span>
                  <span> </span>
                  <span>  const {'{'} customerId {'}'} = req.query;</span>
                </div>
                {heroFixApplied ? (
                  <>
                    <div className="pl-mf-obs-line is-del">
                      <span>22</span>
                      <span>-</span>
                      <span>{'  const rows = await db.query(`SELECT * FROM invoices WHERE customer_id = \'${customerId}\'`);'}</span>
                    </div>
                    <div className="pl-mf-obs-line is-add">
                      <span>22</span>
                      <span>+</span>
                      <span>{"  const rows = await db.query('SELECT * FROM invoices WHERE customer_id = $1', [customerId]);"}</span>
                    </div>
                  </>
                ) : (
                  <div className="pl-mf-obs-line is-add">
                    <span>22</span>
                    <span>+</span>
                    <span>{'  const rows = await db.query(`SELECT * FROM invoices WHERE customer_id = \'${customerId}\'`);'}</span>
                  </div>
                )}
                <div className="pl-mf-obs-line">
                  <span>23</span>
                  <span> </span>
                  <span>  if (!rows.length) return res.status(404).json({'{'} error: &apos;Missing&apos; {'}'});</span>
                </div>
              </div>

              <div className="pl-mf-obs-thread">
                <div className="pl-mf-obs-thread-top">
                  <strong>
                    {heroFixApplied
                      ? 'Safe prepared parameter applied'
                      : 'SQL injection via interpolated request string'}
                  </strong>
                  <span>src/db/postgresPool.ts · 91% match</span>
                </div>
                <p>
                  {heroFixApplied
                    ? 'Bound parameters ($1) keep query inputs isolated from SQL syntax across all billing tables.'
                    : 'Request query param customerId is interpolated into raw SQL. Apply the bound $1 query patch.'}
                </p>
                <div className="pl-mf-obs-actions">
                  <button
                    type="button"
                    className="pl-mf-obs-btn-primary"
                    onClick={() => setHeroFixApplied((v) => !v)}
                  >
                    {heroFixApplied ? 'Revert Preview Fix' : 'Apply Fix in Preview'}
                  </button>
                  <button
                    type="button"
                    className="pl-mf-obs-btn-ghost"
                    onClick={() => onOpenSamplePr(SAMPLE_PRS[0])}
                  >
                    Open 3-Pane Studio →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Section 02: Slide-Through Benchmark Showcase ───────────────── */}
        <section id="audits" className="pl-mf-section pl-mf-section-alt">
          <div className="pl-mf-wrap">
            <div className="pl-mf-bench-top">
              <div>
                <div className="pl-mf-sec-kicker">02 / BENCHMARKS</div>
                <h2 className="pl-mf-sec-title" style={{ marginBottom: 0 }}>
                  Inspect real PR audits before entering the IDE.
                </h2>
              </div>

              <div className="pl-mf-carousel-nav">
                <button
                  type="button"
                  className="pl-mf-round-btn"
                  onClick={() => setSandboxIdx((i) => (i - 1 + SAMPLE_PRS.length) % SAMPLE_PRS.length)}
                  aria-label="Previous pull request"
                >
                  ←
                </button>
                <span className="pl-mf-carousel-count">
                  0{sandboxIdx + 1} / 0{SAMPLE_PRS.length}
                </span>
                <button
                  type="button"
                  className="pl-mf-round-btn"
                  onClick={() => setSandboxIdx((i) => (i + 1) % SAMPLE_PRS.length)}
                  aria-label="Next pull request"
                >
                  →
                </button>
              </div>
            </div>

            <div className="pl-mf-carousel-viewport">
              <div
                className="pl-mf-carousel-track"
                style={{ transform: `translate3d(-${sandboxIdx * 100}%, 0, 0)` }}
              >
                {SAMPLE_PRS.map((pr) => {
                  const analysis = analyzePullRequest(pr, pr.repoContext);
                  const { riskScore, riskLabel, criticalCount, warningCount, suggestionCount, fileWalkthrough } =
                    analysis.summary;
                  const topFinding = analysis.findings[0];

                  return (
                    <div key={pr.id} className="pl-mf-slide">
                      <div className="pl-mf-slide-left">
                        <div className="pl-mf-slide-num">#{pr.number}</div>
                        <div className="pl-mf-slide-repo">
                          {pr.repo} · @{pr.author}
                        </div>
                        <h3>{pr.title}</h3>

                        <div className="pl-mf-risk-meter">
                          <div className="pl-mf-risk-row">
                            <span>Risk Assessment</span>
                            <strong>
                              {riskScore}/100 ({riskLabel})
                            </strong>
                          </div>
                          <div className="pl-mf-risk-track">
                            <span
                              style={{
                                width: `${Math.max(6, riskScore)}%`,
                                background:
                                  riskScore >= 65
                                    ? '#e11d48'
                                    : riskScore >= 30
                                      ? '#d97706'
                                      : '#059669',
                              }}
                            />
                          </div>
                          <div className="pl-mf-sev-strip">
                            <span>{criticalCount} Must Fix</span>
                            <span>·</span>
                            <span>{warningCount} Warn</span>
                            <span>·</span>
                            <span>{suggestionCount} Hint</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="pl-mf-scanner-btn"
                          style={{ alignSelf: 'flex-start' }}
                          onClick={() => onOpenSamplePr(pr)}
                        >
                          Open #{pr.number} in Studio →
                        </button>
                      </div>

                      <div className="pl-mf-slide-right">
                        <div className="pl-mf-slide-files-head">
                          <span>CHANGED FILES ({fileWalkthrough.length})</span>
                          <span>+{analysis.summary.additions} / -{analysis.summary.deletions}</span>
                        </div>

                        <div className="pl-mf-slide-files">
                          {fileWalkthrough.map((fw) => (
                            <div key={fw.filename} className="pl-mf-slide-file-row">
                              <div>
                                <code>{fw.filename}</code>
                                <p>{fw.summary}</p>
                              </div>
                              <span
                                className={
                                  fw.highestSeverity === 'critical'
                                    ? 'pl-mf-badge-bad'
                                    : fw.highestSeverity === 'warning'
                                      ? 'pl-mf-badge-warn'
                                      : 'pl-mf-badge-good'
                                }
                              >
                                {fw.findingsCount > 0 ? `${fw.findingsCount} flagged` : 'Clean'}
                              </span>
                            </div>
                          ))}
                        </div>

                        {topFinding && (
                          <div className="pl-mf-slide-snippet">
                            <span>
                              Flagged line {topFinding.line} ({topFinding.ruleId}):
                            </span>
                            <code>{topFinding.codeLine.trim()}</code>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pl-mf-bench-tabs" role="tablist" aria-label="Select PR benchmark">
              {SAMPLE_PRS.map((pr, idx) => (
                <button
                  key={pr.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === sandboxIdx}
                  className={`pl-mf-bench-tab${idx === sandboxIdx ? ' is-active' : ''}`}
                  onClick={() => setSandboxIdx(idx)}
                >
                  <span>0{idx + 1}</span>
                  <strong>{pr.repo.split('/')[1]} #{pr.number}</strong>
                </button>
              ))}
            </div>

            <footer className="pl-mf-footer">
              <div>
                <strong style={{ fontSize: 18, display: 'block', marginBottom: 4 }}>
                  Ready when your next pull request opens.
                </strong>
                <span style={{ fontSize: 13.5, color: 'rgba(0,0,0,0.6)' }}>
                  PatchLens® · Live GitHub PR Ingestion · Hybrid Vector RAG · 10/10 Engine Tests
                </span>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <a
                  href="https://github.com/RishuV19/patchlens"
                  target="_blank"
                  rel="noreferrer"
                  className="pl-mf-pill"
                >
                  Inspect GitHub Repo ↗
                </a>
                <button
                  type="button"
                  className="pl-mf-scanner-btn"
                  onClick={() => onOpenSamplePr(SAMPLE_PRS[sandboxIdx] || SAMPLE_PRS[0])}
                >
                  Launch 3-Pane Studio →
                </button>
              </div>
            </footer>
          </div>
        </section>
      </div>
    </div>
  );
}
