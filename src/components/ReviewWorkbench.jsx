import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Database,
  Download,
  FileCode2,
  GitPullRequest,
  MessageSquare,
  Moon,
  RefreshCw,
  Send,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  Wrench,
} from 'lucide-react';
import {
  applySuggestedFixToPatch,
  buildReviewMarkdown,
  parseUnifiedPatch,
} from '../lib/diffParser';
import { analyzePullRequest, answerPrQuestion } from '../lib/reviewAnalyzer';
import { SAMPLE_PRS } from '../lib/samplePRs';
import SettingsModal from './SettingsModal';

export default function ReviewWorkbench({
  pr,
  onSetPr,
  onLoadLivePr,
  liveLoading,
  liveError,
  theme,
  onToggleTheme,
  config,
  onSaveConfig,
  onExitToLanding,
}) {
  const [prUrlDraft, setPrUrlDraft] = useState(pr.htmlUrl || '');
  const [selectedFile, setSelectedFile] = useState(() => pr.files?.[0]?.filename || '');
  const [centerTab, setCenterTab] = useState('diff'); // 'diff' | 'walkthrough'
  const [sevFilter, setSevFilter] = useState('all');
  const [resolvedIds, setResolvedIds] = useState({});
  const [copiedMd, setCopiedMd] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [remoteEngine, setRemoteEngine] = useState('hybrid-local-vector');

  const [qaInput, setQaInput] = useState('');
  const [qaResult, setQaResult] = useState(null);

  const analysis = useMemo(
    () => analyzePullRequest(pr, pr.repoContext || []),
    [pr]
  );

  const activeFilename =
    pr.files?.some((f) => f.filename === selectedFile)
      ? selectedFile
      : pr.files?.[0]?.filename || '';

  const activeFile = pr.files?.find((f) => f.filename === activeFilename) || pr.files?.[0];
  const parsedPatch = useMemo(
    () => parseUnifiedPatch(activeFile?.patch || ''),
    [activeFile]
  );

  const filteredFindings = useMemo(() => {
    return analysis.findings.filter((f) => {
      if (sevFilter === 'all') return true;
      return f.severity === sevFilter;
    });
  }, [analysis.findings, sevFilter]);

  const activeFileFindingsByLine = useMemo(() => {
    const map = new Map();
    analysis.findings
      .filter((f) => f.filename === activeFile?.filename)
      .forEach((f) => {
        const list = map.get(f.line) || [];
        list.push(f);
        map.set(f.line, list);
      });
    return map;
  }, [analysis.findings, activeFile]);

  const handleApplyFix = (finding) => {
    if (!finding.suggestion) return;
    const nextFiles = (pr.files || []).map((f) => {
      if (f.filename !== finding.filename) return f;
      return {
        ...f,
        patch: applySuggestedFixToPatch(f.patch, finding.line, finding.suggestion),
      };
    });
    setResolvedIds((prev) => ({ ...prev, [finding.id]: true }));
    onSetPr({ ...pr, files: nextFiles });
  };

  const handleRunServerReview = async () => {
    try {
      const resp = await fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pr,
          pinecone: config.pineconeKey
            ? {
                host: config.pineconeHost,
                apiKey: config.pineconeKey,
                namespace: config.pineconeNs || 'default',
              }
            : undefined,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        setRemoteEngine(data.engine || 'hybrid-local-vector');
      }
    } catch {
      // client analyzer continues seamlessly
    }
  };

  const handleCopyMarkdown = () => {
    const md = buildReviewMarkdown({
      pr,
      summary: analysis.summary,
      findings: analysis.findings,
    });
    navigator.clipboard.writeText(md);
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1600);
  };

  const handleDownloadMarkdown = () => {
    const md = buildReviewMarkdown({
      pr,
      summary: analysis.summary,
      findings: analysis.findings,
    });
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `patchlens-pr-${pr.number || 'review'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const submitQuestion = (override = null) => {
    const text = (override ?? qaInput).trim();
    if (!text) return;
    setQaResult(answerPrQuestion(text, pr, analysis));
  };

  const riskClass =
    analysis.summary.riskScore >= 65
      ? 'high'
      : analysis.summary.riskScore >= 30
        ? 'mod'
        : 'low';

  return (
    <div id="workbench" className="pl-ide">
      {/* ── Top IDE Bar ──────────────────────────────────────────────────── */}
      <header className="pl-ide-header">
        <div className="pl-ide-left">
          <button type="button" className="pl-btn-outline sm" onClick={onExitToLanding}>
            <ArrowLeft size={13} /> Overview
          </button>
          <span className="pl-brand" style={{ fontSize: 14 }}>
            <GitPullRequest size={15} style={{ color: 'var(--cyan)' }} />
            <span>{pr.repo}</span>
            <span className="pl-tag-pill">#{pr.number}</span>
          </span>
        </div>

        <div className="pl-ide-center">
          <form
            className="pl-ide-fetch-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (prUrlDraft.trim()) onLoadLivePr(prUrlDraft.trim());
            }}
          >
            <input
              id="pl-workbench-url"
              name="workbenchPrUrl"
              type="text"
              value={prUrlDraft}
              onChange={(e) => setPrUrlDraft(e.target.value)}
              placeholder="Load GitHub PR URL or owner/repo#123"
            />
            <button type="submit" className="pl-btn-primary sm" disabled={liveLoading}>
              {liveLoading ? 'Loading...' : 'Fetch PR'}
            </button>
          </form>
        </div>

        <div className="pl-ide-right">
          <span className={`pl-risk-pill ${riskClass}`}>
            Risk {analysis.summary.riskScore}/100
          </span>
          <button
            type="button"
            className="pl-btn-outline sm"
            onClick={handleRunServerReview}
            title="Re-run /api/review vector analysis"
          >
            <RefreshCw size={12} /> Sync Vectors
          </button>
          <button type="button" className="pl-btn-outline sm" onClick={handleCopyMarkdown}>
            {copiedMd ? <Check size={12} /> : <Copy size={12} />}
            <span>{copiedMd ? 'Copied MD' : 'Copy PR MD'}</span>
          </button>
          <button type="button" className="pl-btn-outline sm" onClick={handleDownloadMarkdown}>
            <Download size={12} /> .md
          </button>
          <button
            type="button"
            className="pl-icon-btn"
            onClick={() => setSettingsOpen(true)}
            title="Pinecone & GitHub Settings"
            aria-label="Vector Settings"
          >
            <Settings size={14} />
          </button>
          <button
            type="button"
            className="pl-icon-btn"
            onClick={onToggleTheme}
            title="Toggle Dark / Light theme"
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>
        </div>
      </header>

      {/* ── Main 3-Pane Code Review IDE ─────────────────────────────────── */}
      <div className="pl-ide-body">
        {/* Left Sidebar: Changed Files + Sample Presets + Vector Matches */}
        <aside className="pl-ide-left-pane" aria-label="Changed Files and Vector Context">
          <div className="pl-pane-box">
            <div className="pl-pane-label">CHANGED FILES ({pr.files?.length || 0})</div>
            <div style={{ display: 'grid', gap: 4 }}>
              {(pr.files || []).map((file) => {
                const fw = analysis.summary.fileWalkthrough.find((x) => x.filename === file.filename);
                return (
                  <button
                    key={file.filename}
                    type="button"
                    className={`pl-file-btn${file.filename === activeFile?.filename ? ' is-active' : ''}`}
                    onClick={() => {
                      setSelectedFile(file.filename);
                      setCenterTab('diff');
                    }}
                  >
                    <span className="pl-file-name">
                      <FileCode2 size={11} style={{ marginRight: 5, verticalAlign: '-1px' }} />
                      {file.filename}
                    </span>
                    <span className="pl-file-stats">
                      <span>
                        <span className="pl-add-stat">+{file.additions}</span>{' '}
                        <span className="pl-del-stat">-{file.deletions}</span>
                      </span>
                      {fw?.findingsCount > 0 && (
                        <span className={`pl-sev-badge ${fw.highestSeverity}`}>
                          {fw.findingsCount}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pl-pane-box">
            <div className="pl-pane-label">VECTOR CONTEXT INDEX</div>
            <div style={{ display: 'grid', gap: 7 }}>
              {(analysis.vectorTelemetry[0]?.matches || []).map((m) => (
                <div
                  key={m.id}
                  style={{
                    padding: 8,
                    borderRadius: 7,
                    border: '1px solid var(--border)',
                    background: 'var(--bg-0)',
                    fontSize: 11,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontFamily: 'var(--mono)', color: 'var(--cyan)' }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.source}</span>
                    <strong>{Math.round(m.score * 100)}%</strong>
                  </div>
                  <div style={{ color: 'var(--text-dim)', marginTop: 4, lineHeight: 1.4 }}>{m.snippet}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="pl-pane-box" style={{ borderBottom: 0 }}>
            <div className="pl-pane-label">SWITCH SAMPLE PR</div>
            <div style={{ display: 'grid', gap: 5 }}>
              {SAMPLE_PRS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  className={`pl-file-btn${sample.id === pr.id ? ' is-active' : ''}`}
                  onClick={() => {
                    onSetPr(sample);
                    setSelectedFile(sample.files[0]?.filename || '');
                    setPrUrlDraft('');
                  }}
                >
                  <strong style={{ fontSize: 11.5 }}>#{sample.number} {sample.repo.split('/')[1]}</strong>
                  <span style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>{sample.title}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Center Pane: Interactive Unified Diff + Walkthrough Tab */}
        <main className="pl-ide-main">
          <div className="pl-main-tabs">
            <div className="pl-tab-group">
              <button
                type="button"
                className={`pl-tab-btn${centerTab === 'diff' ? ' is-active' : ''}`}
                onClick={() => setCenterTab('diff')}
              >
                Unified Diff ({activeFile?.filename || 'none'})
              </button>
              <button
                type="button"
                className={`pl-tab-btn${centerTab === 'walkthrough' ? ' is-active' : ''}`}
                onClick={() => setCenterTab('walkthrough')}
              >
                PR Walkthrough &amp; Summary
              </button>
            </div>
            <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--text-dim)' }}>
              Engine: <strong style={{ color: 'var(--mint)' }}>{remoteEngine}</strong>
            </div>
          </div>

          <div className="pl-diff-scroll">
            {liveError && <div className="pl-toast">{liveError}</div>}

            {centerTab === 'walkthrough' ? (
              <div className="pl-file-card" style={{ padding: 18, display: 'grid', gap: 14 }}>
                <div>
                  <span className="pl-kicker" style={{ marginBottom: 6 }}>
                    AUTOMATED PR WALKTHROUGH
                  </span>
                  <h2 style={{ margin: '0 0 8px', fontSize: 19 }}>{pr.title}</h2>
                  <p style={{ margin: 0, color: 'var(--text-dim)', lineHeight: 1.6 }}>
                    {analysis.summary.overview}
                  </p>
                </div>

                <table className="pl-walk-table">
                  <thead>
                    <tr>
                      <th>File</th>
                      <th>Language</th>
                      <th>Changes</th>
                      <th>Assessment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.summary.fileWalkthrough.map((fw) => (
                      <tr key={fw.filename}>
                        <td style={{ fontFamily: 'var(--mono)' }}>{fw.filename}</td>
                        <td>{fw.language}</td>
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
            ) : (
              activeFile && (
                <div className="pl-file-card">
                  <div className="pl-file-card-head">
                    <span>{activeFile.filename}</span>
                    <span>
                      <span className="pl-add-stat">+{activeFile.additions}</span>{' '}
                      <span className="pl-del-stat">-{activeFile.deletions}</span>
                    </span>
                  </div>

                  <div className="pl-diff-demo-code">
                    {parsedPatch.lines.map((line, lIdx) => {
                      const lineFindings =
                        line.kind === 'add' && line.newNumber
                          ? activeFileFindingsByLine.get(line.newNumber) || []
                          : [];

                      return (
                        <div key={`${activeFile.filename}-${lIdx}`}>
                          <div
                            className={`pl-code-row${
                              line.kind === 'add'
                                ? ' is-add'
                                : line.kind === 'del'
                                  ? ' is-del'
                                  : line.kind === 'hunk'
                                    ? ' is-hunk'
                                    : ''
                            }`}
                          >
                            <span className="pl-code-ln">
                              {line.newNumber ?? line.oldNumber ?? '..'}
                            </span>
                            <span className="pl-code-sign">
                              {line.kind === 'add'
                                ? '+'
                                : line.kind === 'del'
                                  ? '-'
                                  : line.kind === 'hunk'
                                    ? '@@'
                                    : ' '}
                            </span>
                            <span className="pl-code-text">{line.content}</span>
                          </div>

                          {lineFindings.map((f) => {
                            const isResolved = Boolean(resolvedIds[f.id]);
                            return (
                              <div
                                key={f.id}
                                className={`pl-inline-thread is-${f.severity}${isResolved ? ' is-applied' : ''}`}
                              >
                                <div className="pl-thread-head">
                                  <span className={`pl-sev-badge ${isResolved ? 'resolved' : f.severity}`}>
                                    {isResolved ? <Check size={11} /> : <ShieldAlert size={11} />}
                                    {f.severity} · {f.title}
                                  </span>
                                  {f.contextMatches?.[0] && (
                                    <span className="pl-ctx-pill">
                                      <Database size={10} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                                      {f.contextMatches[0].source} ({Math.round(f.contextMatches[0].score * 100)}%)
                                    </span>
                                  )}
                                </div>

                                <p className="pl-thread-msg">{f.message}</p>

                                {f.suggestion && !isResolved && (
                                  <div className="pl-fix-box">+ {f.suggestion}</div>
                                )}

                                <div className="pl-thread-actions">
                                  {f.suggestion && !isResolved && (
                                    <button
                                      type="button"
                                      className="pl-btn-primary sm"
                                      onClick={() => handleApplyFix(f)}
                                    >
                                      <Wrench size={12} /> Apply Fix
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="pl-btn-outline sm"
                                    onClick={() =>
                                      setResolvedIds((prev) => ({
                                        ...prev,
                                        [f.id]: !prev[f.id],
                                      }))
                                    }
                                  >
                                    <Check size={12} /> {isResolved ? 'Reopen Thread' : 'Resolve Thread'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </div>
        </main>

        {/* Right Drawer: Finding Filters & PR Context Q&A */}
        <aside className="pl-ide-right-pane" aria-label="Findings and PR Assistant">
          <div>
            <div className="pl-pane-label">FINDINGS ({filteredFindings.length})</div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 }}>
              {[
                ['all', `All (${analysis.findings.length})`],
                ['critical', `Critical (${analysis.summary.criticalCount})`],
                ['warning', `Warn (${analysis.summary.warningCount})`],
                ['suggestion', `Hint (${analysis.summary.suggestionCount})`],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`pl-chip${sevFilter === key ? ' is-active' : ''}`}
                  onClick={() => setSevFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div style={{ display: 'grid', gap: 7 }}>
              {filteredFindings.length === 0 ? (
                <div style={{ padding: 12, borderRadius: 8, background: 'var(--mint-soft)', color: 'var(--mint)', fontSize: 12 }}>
                  Zero matching findings — diff passes active vector rules.
                </div>
              ) : (
                filteredFindings.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className="pl-finding-card"
                    onClick={() => {
                      setSelectedFile(f.filename);
                      setCenterTab('diff');
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className={`pl-sev-badge ${resolvedIds[f.id] ? 'resolved' : f.severity}`}>
                        {resolvedIds[f.id] ? 'resolved' : f.severity}
                      </span>
                      <span>{f.ruleId}</span>
                    </div>
                    <strong>{f.title}</strong>
                    <span>{f.filename}:{f.line}</span>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="pl-qa-box">
            <div className="pl-pane-label" style={{ marginBottom: 2 }}>
              <MessageSquare size={11} style={{ marginRight: 5, verticalAlign: '-1px' }} />
              ASK PATCHLENS ABOUT THIS PR
            </div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="pl-chip"
                onClick={() => submitQuestion('Summarize the security risks')}
              >
                Security risks?
              </button>
              <button
                type="button"
                className="pl-chip"
                onClick={() => submitQuestion('Write unit test for this PR')}
              >
                <Sparkles size={10} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                Generate Unit Test
              </button>
            </div>

            <form
              style={{ display: 'flex', gap: 6 }}
              onSubmit={(e) => {
                e.preventDefault();
                submitQuestion();
              }}
            >
              <input
                id="pl-qa-input"
                name="prQuestion"
                type="text"
                value={qaInput}
                onChange={(e) => setQaInput(e.target.value)}
                placeholder="Ask about SQLi, N+1, tests..."
                style={{
                  flex: 1,
                  height: 32,
                  padding: '0 9px',
                  borderRadius: 7,
                  border: '1px solid var(--border)',
                  background: 'var(--bg-0)',
                  fontSize: 12,
                }}
              />
              <button type="submit" className="pl-btn-primary sm" aria-label="Ask PatchLens">
                <Send size={12} />
              </button>
            </form>

            {qaResult && (
              <div className="pl-qa-answer">
                {qaResult.answer}
              </div>
            )}
          </div>
        </aside>
      </div>

      <SettingsModal
        open={settingsOpen}
        config={config}
        onSave={onSaveConfig}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
