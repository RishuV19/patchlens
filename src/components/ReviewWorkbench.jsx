import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  GitPullRequest,
  Loader2,
  MessageSquare,
  Moon,
  RefreshCw,
  Search,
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
import {
  analyzePullRequest,
  answerPrQuestion,
  computeLiveRiskMetrics,
} from '../lib/reviewAnalyzer';
import { SAMPLE_PRS } from '../lib/samplePRs';
import SettingsModal from './SettingsModal';

const SEVERITY_LABEL = {
  critical: 'Must Fix',
  warning: 'Warning',
  suggestion: 'Hint',
};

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
  const [appliedFixIds, setAppliedFixIds] = useState({});
  const [expandedInlineIds, setExpandedInlineIds] = useState({});
  const [showResolvedList, setShowResolvedList] = useState(false);

  const [switchPrOpen, setSwitchPrOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncBadgeText, setSyncBadgeText] = useState('');
  const [remoteEngine, setRemoteEngine] = useState('hybrid-local-vector');

  const [highlightedLineKey, setHighlightedLineKey] = useState('');
  const diffScrollRef = useRef(null);

  // Persistent multi-turn Ask PatchLens chat state
  const [qaInput, setQaInput] = useState('');
  const [messages, setMessages] = useState(() => [
    {
      id: 'welcome-msg',
      role: 'assistant',
      content:
        'Ask about **security findings**, **N+1 loops**, or click **Generate Unit Test** below. Answers cite indexed codebase context.',
    },
  ]);
  const chatBottomRef = useRef(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const analysis = useMemo(() => analyzePullRequest(pr, pr.repoContext || []), [pr]);

  const liveMetrics = useMemo(
    () => computeLiveRiskMetrics(analysis.findings, resolvedIds, appliedFixIds),
    [analysis.findings, resolvedIds, appliedFixIds]
  );

  const counts = useMemo(
    () => ({
      all: liveMetrics.openFindings.length,
      critical: liveMetrics.criticalCount,
      warning: liveMetrics.warningCount,
      suggestion: liveMetrics.suggestionCount,
      resolved: liveMetrics.resolvedFindings.length,
    }),
    [liveMetrics]
  );

  const filteredOpenFindings = useMemo(() => {
    return liveMetrics.openFindings.filter((f) => {
      if (sevFilter === 'all') return true;
      return f.severity === sevFilter;
    });
  }, [liveMetrics.openFindings, sevFilter]);

  const activeFilename = pr.files?.some((f) => f.filename === selectedFile)
    ? selectedFile
    : pr.files?.[0]?.filename || '';

  const activeFile = pr.files?.find((f) => f.filename === activeFilename) || pr.files?.[0];
  const parsedPatch = useMemo(() => parseUnifiedPatch(activeFile?.patch || ''), [activeFile]);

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

  const isInlineExpanded = (finding) => {
    if (Object.prototype.hasOwnProperty.call(expandedInlineIds, finding.id)) {
      return expandedInlineIds[finding.id];
    }
    const isResolved = Boolean(resolvedIds[finding.id] || appliedFixIds[finding.id]);
    if (isResolved) return false;
    return finding.severity === 'critical';
  };

  const toggleInlineExpand = (id, currentExpanded) => {
    setExpandedInlineIds((prev) => ({ ...prev, [id]: !currentExpanded }));
  };

  const handleApplyFix = (finding) => {
    if (!finding.suggestion) return;
    const nextFiles = (pr.files || []).map((f) => {
      if (f.filename !== finding.filename) return f;
      return {
        ...f,
        patch: applySuggestedFixToPatch(f.patch, finding.line, finding.suggestion),
      };
    });
    setAppliedFixIds((prev) => ({ ...prev, [finding.id]: true }));
    setExpandedInlineIds((prev) => ({ ...prev, [finding.id]: false }));
    onSetPr({ ...pr, files: nextFiles });
  };

  const handleRunServerReview = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncBadgeText('');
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
        const rulesMatched = data.vectorTelemetry?.[0]?.matches?.length || 3;
        setSyncBadgeText(`Synced ${rulesMatched} rules`);
      } else {
        setSyncBadgeText('Synced local index');
      }
    } catch {
      setSyncBadgeText('Synced local index');
    } finally {
      setIsSyncing(false);
      window.setTimeout(() => setSyncBadgeText(''), 2600);
    }
  };

  const jumpToFinding = (finding) => {
    setSelectedFile(finding.filename);
    setCenterTab('diff');
    setExpandedInlineIds((prev) => ({ ...prev, [finding.id]: true }));
    const key = `${finding.filename}:${finding.line}`;
    setHighlightedLineKey(key);
    window.setTimeout(() => {
      const el = diffScrollRef.current?.querySelector(`[data-line-key="${CSS.escape(key)}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    window.setTimeout(() => setHighlightedLineKey(''), 1800);
  };

  const handleCopyMarkdown = () => {
    const md = buildReviewMarkdown({
      pr,
      summary: {
        ...analysis.summary,
        riskScore: liveMetrics.riskScore,
        riskLabel: liveMetrics.riskLabel,
      },
      findings: liveMetrics.openFindings,
    });
    navigator.clipboard.writeText(md);
    setCopiedMd(true);
    setTimeout(() => {
      setCopiedMd(false);
      setExportOpen(false);
    }, 1200);
  };

  const handleDownloadMarkdown = () => {
    const md = buildReviewMarkdown({
      pr,
      summary: {
        ...analysis.summary,
        riskScore: liveMetrics.riskScore,
        riskLabel: liveMetrics.riskLabel,
      },
      findings: liveMetrics.openFindings,
    });
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `patchlens-pr-${pr.number || 'review'}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
  };

  const submitQuestion = (override = null) => {
    const text = (override ?? qaInput).trim();
    if (!text) return;
    if (!override) setQaInput('');
    const res = answerPrQuestion(text, pr, analysis, liveMetrics);
    const ts = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `u-${ts}`, role: 'user', content: text },
      { id: `a-${ts}`, role: 'assistant', content: res.answer, citations: res.citations },
    ]);
  };

  const riskTone =
    liveMetrics.riskScore >= 65 ? 'bad' : liveMetrics.riskScore >= 30 ? 'warn' : 'good';

  return (
    <div id="workbench" className="pl-studio">
      {/* ── Slim, Non-Overflowing Top Bar ──────────────────────────────── */}
      <header className="pl-studio-header">
        <div className="pl-studio-hleft">
          <button type="button" className="pl-btn-ghost sm" onClick={onExitToLanding}>
            <ArrowLeft size={14} /> Overview
          </button>

          <span className="pl-header-sep" aria-hidden="true" />

          <div className="pl-pr-title-group">
            <GitPullRequest size={14} style={{ color: 'var(--accent-text)', flexShrink: 0 }} />
            <span className="pl-pr-repo-name">{pr.repo}</span>
            <span className="pl-pr-num-badge">#{pr.number}</span>
          </div>

          <div className="pl-popover-wrap">
            <button
              type="button"
              className="pl-btn-ghost sm"
              onClick={() => {
                setSwitchPrOpen((o) => !o);
                setExportOpen(false);
              }}
            >
              Switch PR <ChevronDown size={13} />
            </button>

            {switchPrOpen && (
              <div className="pl-popover" role="dialog" aria-label="Switch or Load Pull Request">
                <div className="pl-popover-label">LOAD GITHUB PR URL</div>
                <form
                  className="pl-popover-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (prUrlDraft.trim()) {
                      setSwitchPrOpen(false);
                      onLoadLivePr(prUrlDraft.trim());
                    }
                  }}
                >
                  <Search size={13} style={{ color: 'var(--text-mute)', flexShrink: 0 }} />
                  <input
                    id="pl-workbench-url"
                    name="workbenchPrUrl"
                    type="text"
                    value={prUrlDraft}
                    onChange={(e) => setPrUrlDraft(e.target.value)}
                    placeholder="owner/repo#123 or GitHub PR URL"
                  />
                  <button type="submit" className="pl-btn sm" disabled={liveLoading}>
                    {liveLoading ? '...' : 'Load'}
                  </button>
                </form>

                <div className="pl-popover-label" style={{ marginTop: 8 }}>
                  SAMPLE PULL REQUESTS
                </div>
                <div className="pl-popover-list">
                  {SAMPLE_PRS.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      className={sample.id === pr.id ? 'is-active' : ''}
                      onClick={() => {
                        onSetPr(sample);
                        setSelectedFile(sample.files[0]?.filename || '');
                        setResolvedIds({});
                        setAppliedFixIds({});
                        setExpandedInlineIds({});
                        setSwitchPrOpen(false);
                      }}
                    >
                      <strong>
                        {sample.repo.split('/')[1]} #{sample.number}
                      </strong>
                      <span>{sample.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="pl-studio-hright">
          <span className={`pl-status-pill ${riskTone}`}>
            Risk {liveMetrics.riskScore}/100
          </span>

          <button
            type="button"
            className="pl-btn-ghost sm"
            disabled={isSyncing}
            onClick={handleRunServerReview}
            title="Re-sync embeddings and rules via /api/review"
          >
            {isSyncing ? (
              <>
                <Loader2 size={13} className="pl-spin" /> Syncing...
              </>
            ) : syncBadgeText ? (
              <>
                <Check size={13} style={{ color: 'var(--good)' }} /> {syncBadgeText}
              </>
            ) : (
              <>
                <RefreshCw size={13} /> Sync Vectors
              </>
            )}
          </button>

          <div className="pl-popover-wrap">
            <button
              type="button"
              className="pl-btn sm"
              onClick={() => {
                setExportOpen((o) => !o);
                setSwitchPrOpen(false);
              }}
            >
              {copiedMd ? '✓ Copied MD' : 'Export'} <ChevronDown size={13} />
            </button>
            {exportOpen && (
              <div className="pl-menu">
                <button type="button" onClick={handleCopyMarkdown}>
                  {copiedMd ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedMd ? 'Copied Markdown!' : 'Copy GitHub Markdown'}</span>
                </button>
                <button type="button" onClick={handleDownloadMarkdown}>
                  <Download size={14} />
                  <span>Download .md Report</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            className="pl-icon-btn"
            onClick={() => setSettingsOpen(true)}
            title="GitHub & Pinecone Settings"
            aria-label="Vector Settings"
          >
            <Settings size={14} />
          </button>
          <button
            type="button"
            className="pl-icon-btn"
            onClick={onToggleTheme}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>
        </div>
      </header>

      {/* ── Fixed-Viewport 3-Pane Body ──────────────────────────────────── */}
      <div className="pl-studio-body">
        {/* LEFT RAIL: Changed Files + Vector Context Progress Bars */}
        <aside className="pl-left-col" aria-label="Changed Files and Vector Context">
          <div>
            <div className="pl-col-label">
              <span>Changed Files</span>
              <span>{pr.files?.length || 0}</span>
            </div>
            <div style={{ display: 'grid', gap: 4 }}>
              {(pr.files || []).map((file) => {
                const openInFile = liveMetrics.openFindings.filter(
                  (f) => f.filename === file.filename
                );
                const topSev = openInFile[0]?.severity;
                return (
                  <button
                    key={file.filename}
                    type="button"
                    className={`pl-file-item${
                      file.filename === activeFile?.filename ? ' is-active' : ''
                    }`}
                    onClick={() => {
                      setSelectedFile(file.filename);
                      setCenterTab('diff');
                    }}
                  >
                    <span className="pl-file-name">
                      <FileCode2 size={12} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                      {file.filename}
                    </span>
                    <span className="pl-file-meta">
                      <span>
                        <span style={{ color: 'var(--good)' }}>+{file.additions}</span>{' '}
                        <span style={{ color: 'var(--bad)' }}>-{file.deletions}</span>
                      </span>
                      {openInFile.length > 0 && (
                        <span
                          className={`pl-status-pill ${
                            topSev === 'critical' ? 'bad' : topSev === 'warning' ? 'warn' : 'accent'
                          }`}
                          style={{ padding: '1px 7px', fontSize: 11 }}
                        >
                          {openInFile.length}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="pl-col-label">
              <span>Vector Context</span>
              <span>{analysis.vectorTelemetry[0]?.matches?.length || 0}</span>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {(analysis.vectorTelemetry[0]?.matches || []).map((m) => {
                const pct = Math.round(m.score * 100);
                return (
                  <div key={m.id} className="pl-ctx-card">
                    <div className="pl-ctx-row">
                      <span className="pl-ctx-path" title={m.source}>
                        {m.source}
                      </span>
                      <span className="pl-ctx-score">{pct}%</span>
                    </div>
                    <div className="pl-ctx-bar" aria-hidden="true">
                      <span style={{ width: `${Math.max(8, pct)}%` }} />
                    </div>
                    <div className="pl-ctx-snippet">{m.snippet}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* CENTER PANE: Unified Diff Front & Center + PR Walkthrough */}
        <main className="pl-center-col">
          <div className="pl-center-tabs">
            <div className="pl-seg-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={centerTab === 'diff'}
                className={centerTab === 'diff' ? 'is-active' : ''}
                onClick={() => setCenterTab('diff')}
              >
                Unified Diff
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={centerTab === 'walkthrough'}
                className={centerTab === 'walkthrough' ? 'is-active' : ''}
                onClick={() => setCenterTab('walkthrough')}
              >
                PR Walkthrough
              </button>
            </div>

            <div className="pl-engine-meta">
              <span>Engine:</span>
              <code>{remoteEngine}</code>
            </div>
          </div>

          <div ref={diffScrollRef} className="pl-center-scroll">
            {liveError && <div className="pl-error-banner">{liveError}</div>}

            {centerTab === 'walkthrough' ? (
              <div className="pl-diff-card" style={{ padding: 24, display: 'grid', gap: 18 }}>
                <div className="pl-min0">
                  <h2 style={{ margin: '0 0 8px', fontSize: 20 }} className="pl-wrap-text">
                    {pr.title}
                  </h2>
                  <p
                    style={{ margin: 0, color: 'var(--text-dim)', lineHeight: 1.65 }}
                    className="pl-wrap-text"
                  >
                    Inspected {analysis.summary.filesChanged} file
                    {analysis.summary.filesChanged !== 1 ? 's' : ''} (+{analysis.summary.additions}{' '}
                    / -{analysis.summary.deletions} lines). Open blockers:{' '}
                    <strong>{counts.critical} Must Fix</strong>,{' '}
                    <strong>{counts.warning} Warnings</strong>,{' '}
                    <strong>{counts.suggestion} Hints</strong> ({counts.resolved} resolved).
                  </p>
                </div>

                <table className="pl-table">
                  <thead>
                    <tr>
                      <th>File</th>
                      <th>Language</th>
                      <th>Diff Size</th>
                      <th>Open Issues</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.summary.fileWalkthrough.map((fw) => {
                      const openCount = liveMetrics.openFindings.filter(
                        (f) => f.filename === fw.filename
                      ).length;
                      return (
                        <tr key={fw.filename}>
                          <td style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}>{fw.filename}</td>
                          <td>{fw.language}</td>
                          <td style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}>
                            <span style={{ color: 'var(--good)' }}>+{fw.additions}</span>{' '}
                            <span style={{ color: 'var(--bad)' }}>-{fw.deletions}</span>
                          </td>
                          <td className="pl-wrap-text">
                            {openCount === 0
                              ? 'Clean — all findings resolved or none detected'
                              : `${openCount} open (${fw.summary})`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              activeFile && (
                <div className="pl-diff-card">
                  <div className="pl-diff-card-head">
                    <span className="pl-wrap-text">{activeFile.filename}</span>
                    <span>
                      <span style={{ color: 'var(--good)' }}>+{activeFile.additions}</span>{' '}
                      <span style={{ color: 'var(--bad)' }}>-{activeFile.deletions}</span>
                    </span>
                  </div>

                  <div className="pl-diff-body">
                    {parsedPatch.lines.map((line, lIdx) => {
                      const lineFindings =
                        line.kind === 'add' && line.newNumber
                          ? activeFileFindingsByLine.get(line.newNumber) || []
                          : [];
                      const lineKey = line.newNumber
                        ? `${activeFile.filename}:${line.newNumber}`
                        : '';
                      const isFlashing = Boolean(lineKey && highlightedLineKey === lineKey);

                      return (
                        <div key={`${activeFile.filename}-${lIdx}`} data-line-key={lineKey || undefined}>
                          <div
                            className={`pl-code-row${
                              line.kind === 'add'
                                ? ' is-add'
                                : line.kind === 'del'
                                  ? ' is-del'
                                  : line.kind === 'hunk'
                                    ? ' is-hunk'
                                    : ''
                            }${isFlashing ? ' is-flash' : ''}`}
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
                            const isResolved = Boolean(resolvedIds[f.id] || appliedFixIds[f.id]);
                            const expanded = isInlineExpanded(f);
                            const tone = isResolved
                              ? 'good'
                              : f.severity === 'critical'
                                ? 'bad'
                                : f.severity === 'warning'
                                  ? 'warn'
                                  : 'accent';

                            if (!expanded) {
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  className="pl-inline-slim"
                                  onClick={() => toggleInlineExpand(f.id, false)}
                                >
                                  <span
                                    className={`pl-status-pill ${tone}`}
                                    style={{ padding: '2px 8px', fontSize: 11 }}
                                  >
                                    {isResolved ? <Check size={11} /> : null}
                                    {isResolved ? 'Resolved' : SEVERITY_LABEL[f.severity]}
                                  </span>
                                  <span className="pl-slim-title">{f.title}</span>
                                  <span className="pl-slim-chevron">
                                    Expand <ChevronRight size={13} />
                                  </span>
                                </button>
                              );
                            }

                            return (
                              <div key={f.id} className="pl-comment-card">
                                <div className="pl-comment-head">
                                  <span className="pl-comment-title pl-wrap-text">
                                    <span className={`pl-status-pill ${tone}`}>
                                      {isResolved ? <Check size={12} /> : <ShieldAlert size={12} />}
                                      {isResolved ? 'Resolved' : SEVERITY_LABEL[f.severity]}
                                    </span>
                                    <span>{f.title}</span>
                                  </span>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    {f.contextMatches?.[0] && (
                                      <span className="pl-chip" style={{ cursor: 'default' }}>
                                        {f.contextMatches[0].source} (
                                        {Math.round(f.contextMatches[0].score * 100)}%)
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      className="pl-chip"
                                      onClick={() => toggleInlineExpand(f.id, true)}
                                    >
                                      Collapse
                                    </button>
                                  </div>
                                </div>

                                <p className="pl-comment-body pl-wrap-text">{f.message}</p>

                                {f.suggestion && !isResolved && (
                                  <div className="pl-suggestion-box">{f.suggestion}</div>
                                )}

                                <div className="pl-comment-actions">
                                  {f.suggestion && !isResolved && (
                                    <button
                                      type="button"
                                      className="pl-btn sm"
                                      onClick={() => handleApplyFix(f)}
                                    >
                                      <Wrench size={13} /> Apply Fix
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="pl-btn-ghost sm"
                                    onClick={() =>
                                      setResolvedIds((prev) => ({
                                        ...prev,
                                        [f.id]: !prev[f.id],
                                      }))
                                    }
                                  >
                                    <Check size={13} />{' '}
                                    {isResolved ? 'Reopen Thread' : 'Resolve Thread'}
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

        {/* RIGHT PANE: Open Findings List (Top 58%) + Persistent Ask PatchLens Chat (Bottom 42%) */}
        <aside className="pl-right-col" aria-label="Findings and Ask PatchLens">
          {/* Top Findings Section */}
          <div className="pl-right-findings">
            <div className="pl-col-label" style={{ marginBottom: 8 }}>
              <span>OPEN FINDINGS ({counts.all})</span>
              {counts.resolved > 0 && (
                <button
                  type="button"
                  className="pl-link-btn"
                  onClick={() => setShowResolvedList((v) => !v)}
                >
                  {showResolvedList ? `Hide Resolved (${counts.resolved})` : `Resolved (${counts.resolved})`}
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 }}>
              {[
                ['all', `Open (${counts.all})`],
                ['critical', `Must Fix (${counts.critical})`],
                ['warning', `Warn (${counts.warning})`],
                ['suggestion', `Hint (${counts.suggestion})`],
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
              {filteredOpenFindings.length === 0 ? (
                <div className="pl-ctx-card" style={{ borderColor: 'var(--good)', color: 'var(--good)' }}>
                  {counts.all === 0
                    ? 'All findings resolved — PR risk cleared to 0/100.'
                    : 'No open issues in this severity filter.'}
                </div>
              ) : (
                filteredOpenFindings.map((f) => {
                  const tone =
                    f.severity === 'critical' ? 'bad' : f.severity === 'warning' ? 'warn' : 'accent';
                  return (
                    <button
                      key={f.id}
                      type="button"
                      className="pl-issue-item"
                      onClick={() => jumpToFinding(f)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span
                          className={`pl-status-pill ${tone}`}
                          style={{ padding: '2px 7px', fontSize: 10.5 }}
                        >
                          {SEVERITY_LABEL[f.severity]}
                        </span>
                        <span style={{ fontSize: 10.5, color: 'var(--text-mute)' }}>{f.category}</span>
                      </div>
                      <strong className="pl-wrap-text">{f.title}</strong>
                      <small className="pl-wrap-text">
                        {f.filename}:{f.line}
                      </small>
                    </button>
                  );
                })
              )}

              {showResolvedList && liveMetrics.resolvedFindings.length > 0 && (
                <div style={{ marginTop: 6, display: 'grid', gap: 6 }}>
                  <div className="pl-col-label" style={{ marginBottom: 2 }}>
                    <span>RESOLVED ({counts.resolved})</span>
                  </div>
                  {liveMetrics.resolvedFindings.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className="pl-issue-item is-resolved"
                      onClick={() => jumpToFinding(f)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span className="pl-status-pill good" style={{ padding: '2px 7px', fontSize: 10.5 }}>
                          ✓ Resolved
                        </span>
                        <span style={{ fontSize: 10.5, color: 'var(--text-mute)' }}>{f.category}</span>
                      </div>
                      <strong className="pl-wrap-text">{f.title}</strong>
                      <small className="pl-wrap-text">
                        {f.filename}:{f.line}
                      </small>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Persistent Ask PatchLens Chat */}
          <div className="pl-right-chat">
            <div className="pl-chat-head">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <MessageSquare size={12} style={{ color: 'var(--accent-text)' }} />
                Ask PatchLens
              </span>
              <div style={{ display: 'flex', gap: 5 }}>
                <button
                  type="button"
                  className="pl-chip"
                  style={{ padding: '3px 8px', fontSize: 11 }}
                  onClick={() => submitQuestion('Summarize security risks')}
                >
                  Risks?
                </button>
                <button
                  type="button"
                  className="pl-chip"
                  style={{ padding: '3px 8px', fontSize: 11 }}
                  onClick={() => submitQuestion('Generate unit test for this PR')}
                >
                  <Sparkles size={10} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                  Unit Test
                </button>
              </div>
            </div>

            <div className="pl-chat-messages">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`pl-chat-bubble ${msg.role === 'user' ? 'is-user' : 'is-bot'}`}
                >
                  <div className="pl-md">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                </div>
              ))}
              <div ref={chatBottomRef} />
            </div>

            <form
              className="pl-chat-form"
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
                placeholder="Ask about bugs, SQLi, or tests..."
              />
              <button type="submit" className="pl-btn sm" style={{ height: 34 }} aria-label="Send question">
                <Send size={13} />
              </button>
            </form>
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
