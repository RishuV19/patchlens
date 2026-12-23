import { useEffect, useMemo, useRef, useState } from 'react';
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
  const [sandboxIdx, setSandboxIdx] = useState(0);

  const prevXRef = useRef(null);
  const scannerInputRef = useRef(null);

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

  const sandboxPr = SAMPLE_PRS[sandboxIdx];
  const sandboxAnalysis = useMemo(
    () => analyzePullRequest(sandboxPr, sandboxPr.repoContext),
    [sandboxPr]
  );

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

      {/* ── Below-Fold Live GitHub Scanner + Interactive Code Fix Demo ──── */}
      <div className="pl-mf-below">
        <section id="scanner" className="pl-mf-section">
          <div className="pl-mf-wrap">
            <div className="pl-mf-sec-kicker">01 — LIVE GITHUB DIFF SCANNER</div>
            <h2 className="pl-mf-sec-title">Paste any public Pull Request URL.</h2>
            <p className="pl-mf-sec-sub">
              PatchLens parses unified hunks via <code>/api/pr</code>, matches repository invariants
              with 128-dim cosine + BM25 retrieval, and emits one-click security patches.
            </p>

            <form className="pl-mf-scanner-form" onSubmit={handleScanSubmit}>
              <input
                ref={scannerInputRef}
                id="pl-hero-pr-url"
                name="heroPrUrl"
                type="text"
                value={prUrlInput}
                onChange={(e) => setPrUrlInput(e.target.value)}
                placeholder="https://github.com/owner/repo/pull/123 or owner/repo#123"
                aria-label="GitHub Pull Request URL"
              />
              <button type="submit" className="pl-mf-scanner-btn" disabled={liveLoading}>
                {liveLoading ? 'Fetching PR...' : 'Review PR →'}
              </button>
            </form>

            {liveError && (
              <p style={{ color: '#be123c', fontSize: 13.5, marginBottom: 16 }}>{liveError}</p>
            )}

            <div className="pl-mf-diff-surface">
              <div className="pl-mf-diff-head">
                <span>src/routes/invoices.ts · PR #418</span>
                <span className={heroFixApplied ? 'pl-mf-badge-good' : 'pl-mf-badge-bad'}>
                  {heroFixApplied ? '✓ Parameterized & Safe' : '1 Critical SQLi'}
                </span>
              </div>

              <div className="pl-mf-diff-lines">
                <div className="pl-mf-line is-hunk">
                  <span>..</span>
                  <span>@@</span>
                  <span>@@ -18,5 +18,6 @@ export async function getInvoiceByCustomer(req, res)</span>
                </div>
                <div className="pl-mf-line">
                  <span>19</span>
                  <span> </span>
                  <span>  const {'{'} customerId {'}'} = req.query;</span>
                </div>
                {heroFixApplied ? (
                  <>
                    <div className="pl-mf-line is-del">
                      <span>22</span>
                      <span>-</span>
                      <span>{'  const rows = await db.query(`SELECT * FROM invoices WHERE customer_id = \'${customerId}\'`);'}</span>
                    </div>
                    <div className="pl-mf-line is-add">
                      <span>22</span>
                      <span>+</span>
                      <span>{"  const rows = await db.query('SELECT * FROM invoices WHERE customer_id = $1', [customerId]);"}</span>
                    </div>
                  </>
                ) : (
                  <div className="pl-mf-line is-add">
                    <span>22</span>
                    <span>+</span>
                    <span>{'  const rows = await db.query(`SELECT * FROM invoices WHERE customer_id = \'${customerId}\'`);'}</span>
                  </div>
                )}
              </div>

              <div className="pl-mf-inline-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <strong style={{ fontSize: 14 }}>
                    {heroFixApplied
                      ? 'Fix applied cleanly inside diff hunk'
                      : 'SQL query builds directly from interpolated request input'}
                  </strong>
                  <span style={{ fontFamily: 'var(--mono)', fontSize: 11.5, color: 'rgba(0,0,0,0.6)' }}>
                    Vector match: src/db/postgresPool.ts (91%)
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 13.5, color: 'rgba(0,0,0,0.68)', lineHeight: 1.55 }}>
                  {heroFixApplied
                    ? 'Bound parameters keep user-controlled strings isolated from SQL query parsing.'
                    : 'Interpolating customerId opens SQL injection. Apply the suggested $1 binding below.'}
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="pl-mf-scanner-btn"
                    style={{ height: 34, padding: '0 16px', fontSize: 12.5 }}
                    onClick={() => setHeroFixApplied((v) => !v)}
                  >
                    {heroFixApplied ? 'Revert Preview Fix' : 'Apply Fix in Preview'}
                  </button>
                  <button
                    type="button"
                    className="pl-mf-pill"
                    style={{ fontSize: 12.5, padding: '5px 15px' }}
                    onClick={() => onOpenSamplePr(SAMPLE_PRS[0])}
                  >
                    Open 3-Pane Studio →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="audits" className="pl-mf-section">
          <div className="pl-mf-wrap">
            <div className="pl-mf-sec-kicker">02 — BUNDLED CODEBASE AUDITS</div>
            <h2 className="pl-mf-sec-title">Compare risk scores across sample pull requests.</h2>

            <div className="pl-mf-audit-tabs">
              {SAMPLE_PRS.map((pr, idx) => (
                <button
                  key={pr.id}
                  type="button"
                  className={`pl-mf-audit-tab${idx === sandboxIdx ? ' is-active' : ''}`}
                  onClick={() => setSandboxIdx(idx)}
                >
                  <strong>{pr.repo.split('/')[1]} #{pr.number}</strong>
                  <span>{pr.title}</span>
                </button>
              ))}
            </div>

            <div className="pl-mf-diff-surface" style={{ padding: 24 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
                <div>
                  <h3 style={{ margin: '0 0 4px', fontSize: 18 }}>{sandboxPr.title}</h3>
                  <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.6)' }}>
                    {sandboxPr.repo} · @{sandboxPr.author}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className={sandboxAnalysis.summary.riskScore >= 65 ? 'pl-mf-badge-bad' : 'pl-mf-badge-good'}>
                    Risk {sandboxAnalysis.summary.riskScore}/100
                  </span>
                  <button
                    type="button"
                    className="pl-mf-scanner-btn"
                    style={{ height: 34, padding: '0 16px', fontSize: 12.5 }}
                    onClick={() => onOpenSamplePr(sandboxPr)}
                  >
                    Open PR #{sandboxPr.number} →
                  </button>
                </div>
              </div>
              <p style={{ margin: 0, fontSize: 14, color: 'rgba(0,0,0,0.72)', lineHeight: 1.6 }}>
                {sandboxAnalysis.summary.overview}
              </p>
            </div>

            <footer className="pl-mf-footer">
              <span style={{ fontSize: 13.5, color: 'rgba(0,0,0,0.65)' }}>
                <strong>PatchLens®</strong> — Context-Aware AI PR Reviewer · 10/10 Engine Unit Tests · Vercel Serverless
              </span>
              <button
                type="button"
                className="pl-mf-scanner-btn"
                onClick={() => onOpenSamplePr(SAMPLE_PRS[0])}
              >
                Launch 3-Pane Review Workbench →
              </button>
            </footer>
          </div>
        </section>
      </div>
    </div>
  );
}
