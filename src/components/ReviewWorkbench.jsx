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
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  applySuggestedFixToPatch,
  buildCursorFixPrompt,
  buildReviewMarkdown,
  extractCodeWindow,
  parseUnifiedPatch,
} from '../lib/diffParser';
import {
  analyzePullRequest,
  answerPrQuestion,
  buildPlainVerdict,
  computeLiveRiskMetrics,
} from '../lib/reviewAnalyzer';
import { SAMPLE_PRS } from '../lib/samplePRs';
import SettingsModal from './SettingsModal';
import '../styles/workbenchLinear.css';

export default function ReviewWorkbench({
  pr,
  onSetPr,
  onLoadLivePr,
  liveLoading,
  liveError,
  config,
  onSaveConfig,
  onExitToLanding,
}) {
  const [viewMode, setViewMode] = useState('walkthrough'); // 'walkthrough' | 'diff' | 'files'
  const [prUrlDraft, setPrUrlDraft] = useState(pr.htmlUrl || '');
  const [selectedFindingId, setSelectedFindingId] = useState(null);
  const [selectedDiffFile, setSelectedDiffFile] = useState(() => pr.files?.[0]?.filename || '');
  const [showFullDiffForFix, setShowFullDiffForFix] = useState(false);

  const [resolvedIds, setResolvedIds] = useState({});
  const [appliedFixIds, setAppliedFixIds] = useState({});
  const [appliedHistory, setAppliedHistory] = useState([]);
  const [showResolvedGroup, setShowResolvedGroup] = useState(false);
  const [showRulesUsed, setShowRulesUsed] = useState(false);
  const [showDemoTip, setShowDemoTip] = useState(true);
  const [showAskDrawer, setShowAskDrawer] = useState(false);

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [credsModalOpen, setCredsModalOpen] = useState(false);

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncEngine, setSyncEngine] = useState('hybrid-local-vector');
  const [toastMsg, setToastMsg] = useState('');

  const [qaInput, setQaInput] = useState('');
  const [messages, setMessages] = useState([]);
  const chatBottomRef = useRef(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const showToast = (msg) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 2400);
  };

  const analysis = useMemo(() => analyzePullRequest(pr, pr.repoContext || []), [pr]);

  const liveMetrics = useMemo(
    () => computeLiveRiskMetrics(analysis.findings, resolvedIds, appliedFixIds),
    [analysis.findings, resolvedIds, appliedFixIds]
  );

  const verdict = useMemo(() => buildPlainVerdict(liveMetrics), [liveMetrics]);

  const criticalOpen = useMemo(
    () => liveMetrics.openFindings.filter((f) => f.severity === 'critical'),
    [liveMetrics.openFindings]
  );
  const warnOpen = useMemo(
    () => liveMetrics.openFindings.filter((f) => f.severity === 'warning'),
    [liveMetrics.openFindings]
  );
  const hintOpen = useMemo(
    () => liveMetrics.openFindings.filter((f) => f.severity === 'suggestion'),
    [liveMetrics.openFindings]
  );

  const activeFinding = useMemo(() => {
    if (selectedFindingId) {
      const exact = analysis.findings.find((f) => f.id === selectedFindingId);
      if (exact) return exact;
    }
    return liveMetrics.openFindings[0] || analysis.findings[0] || null;
  }, [selectedFindingId, analysis.findings, liveMetrics.openFindings]);

  const uniqueRulesUsed = useMemo(() => {
    const seen = new Map();
    analysis.vectorTelemetry.forEach((vt) => {
      (vt.matches || []).forEach((m) => {
        if (m.kind !== 'pr-file' && !seen.has(m.source)) {
          seen.set(m.source, m);
        }
      });
    });
    return Array.from(seen.values());
  }, [analysis.vectorTelemetry]);

  const resolvedList = useMemo(() => {
    const seenIds = new Set();
    const list = [];
    [...liveMetrics.resolvedFindings, ...appliedHistory].forEach((item) => {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        list.push(item);
      }
    });
    return list;
  }, [liveMetrics.resolvedFindings, appliedHistory]);

  const isSamplePr = SAMPLE_PRS.some((s) => s.id === pr.id);

  const handleApplyFix = (finding) => {
    if (!finding || typeof finding.suggestion !== 'string') return;
    const nextFiles = (pr.files || []).map((f) => {
      if (f.filename !== finding.filename) return f;
      return {
        ...f,
        patch: applySuggestedFixToPatch(f.patch, finding.line, finding.suggestion || '// Removed unsafe line'),
      };
    });
    setAppliedFixIds((prev) => ({ ...prev, [finding.id]: true }));
    setAppliedHistory((prev) => (prev.some((x) => x.id === finding.id) ? prev : [...prev, finding]));
    onSetPr({ ...pr, files: nextFiles });
    showToast(`Applied fix to ${finding.filename}:${finding.line}`);
  };

  const handleFixAllCritical = () => {
    if (criticalOpen.length === 0) return;
    let nextFiles = [...(pr.files || [])];
    const nextApplied = { ...appliedFixIds };

    criticalOpen.forEach((finding) => {
      nextFiles = nextFiles.map((f) => {
        if (f.filename !== finding.filename) return f;
        return {
          ...f,
          patch: applySuggestedFixToPatch(
            f.patch,
            finding.line,
            finding.suggestion || '// Replaced unsafe code'
          ),
        };
      });
      nextApplied[finding.id] = true;
    });

    setAppliedFixIds(nextApplied);
    setAppliedHistory((prev) => {
      const ids = new Set(prev.map((x) => x.id));
      return [...prev, ...criticalOpen.filter((f) => !ids.has(f.id))];
    });
    onSetPr({ ...pr, files: nextFiles });
    showToast(`Fixed ${criticalOpen.length} critical issue${criticalOpen.length > 1 ? 's' : ''}`);
  };

  const handleCopyFixPrompt = () => {
    const prompt = buildCursorFixPrompt({ pr, openFindings: liveMetrics.openFindings });
    navigator.clipboard.writeText(prompt);
    showToast('Copied fix prompt for Cursor, VS Code & Claude');
  };

  const handleCopySnippet = (finding) => {
    if (!finding?.suggestion) return;
    navigator.clipboard.writeText(finding.suggestion);
    showToast('Copied safe code snippet');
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
    setExportOpen(false);
    showToast('Copied GitHub PR review Markdown');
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

  const handleSyncVectors = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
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
        setSyncEngine(data.engine || 'hybrid-local-vector');
        showToast(`Synced ${uniqueRulesUsed.length} repository rules`);
      } else {
        showToast('Synced local repository rules');
      }
    } catch {
      showToast('Synced local repository rules');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAsk = (override = null) => {
    const q = (override ?? qaInput).trim();
    if (!q) return;
    if (!override) setQaInput('');
    const res = answerPrQuestion(q, pr, analysis, liveMetrics);
    const ts = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `u-${ts}`, role: 'user', content: q },
      { id: `a-${ts}`, role: 'assistant', content: res.answer },
    ]);
  };

  const activeFileObj = activeFinding
    ? pr.files?.find((f) => f.filename === activeFinding.filename)
    : pr.files?.[0];

  const focusedWindow = useMemo(() => {
    if (!activeFileObj || !activeFinding) return [];
    return extractCodeWindow(activeFileObj.patch, activeFinding.line, 3);
  }, [activeFileObj, activeFinding]);

  const fullFileParsed = useMemo(
    () => parseUnifiedPatch(activeFileObj?.patch || ''),
    [activeFileObj]
  );

  const isFindingResolved = Boolean(
    activeFinding && (resolvedIds[activeFinding.id] || appliedFixIds[activeFinding.id])
  );

  const diffTabFile =
    pr.files?.find((f) => f.filename === selectedDiffFile) || pr.files?.[0] || null;
  const diffTabParsed = useMemo(
    () => parseUnifiedPatch(diffTabFile?.patch || ''),
    [diffTabFile]
  );

  return (
    <div id="workbench" className="pl-wb">
      {/* ── 1. Slim Top Navigation Bar (~52px) ────────────────────────── */}
      <header className="pl-wb-nav">
        <div className="pl-wb-nav-left">
          <button type="button" className="pl-wb-back" onClick={onExitToLanding}>
            <ArrowLeft size={14} /> Overview
          </button>

          <span className="pl-wb-sep" aria-hidden="true" />

          <span className="pl-wb-brand">
            <GitPullRequest size={15} />
            <span>PatchLens</span>
          </span>

          {/* PR Switcher Dropdown + GitHub URL Loader */}
          <div className="pl-wb-pop-wrap">
            <button
              type="button"
              className="pl-wb-switcher-btn"
              onClick={() => {
                setSwitcherOpen((o) => !o);
                setSettingsMenuOpen(false);
                setExportOpen(false);
              }}
            >
              <span>
                {pr.repo} #{pr.number}
              </span>
              <ChevronDown size={13} />
            </button>

            {switcherOpen && (
              <div className="pl-wb-popover left" role="dialog" aria-label="Switch Pull Request">
                <div className="pl-wb-pop-label">Load any GitHub PR</div>
                <form
                  className="pl-wb-pop-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (prUrlDraft.trim()) {
                      setSwitcherOpen(false);
                      onLoadLivePr(prUrlDraft.trim());
                    }
                  }}
                >
                  <Search size={13} style={{ color: 'var(--wb-mute2)', flexShrink: 0 }} />
                  <input
                    id="pl-workbench-url"
                    name="workbenchPrUrl"
                    type="text"
                    value={prUrlDraft}
                    onChange={(e) => setPrUrlDraft(e.target.value)}
                    placeholder="owner/repo#123 or GitHub PR URL"
                  />
                  <button type="submit" className="pl-wb-btn-primary sm" disabled={liveLoading}>
                    {liveLoading ? '...' : 'Load'}
                  </button>
                </form>

                <div className="pl-wb-pop-label" style={{ marginTop: 4 }}>
                  Sample Pull Requests
                </div>
                <div className="pl-wb-pop-list">
                  {SAMPLE_PRS.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      className={sample.id === pr.id ? 'is-active' : ''}
                      onClick={() => {
                        onSetPr(sample);
                        setSelectedFindingId(null);
                        setSelectedDiffFile(sample.files[0]?.filename || '');
                        setResolvedIds({});
                        setAppliedFixIds({});
                        setAppliedHistory([]);
                        setShowFullDiffForFix(false);
                        setSwitcherOpen(false);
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

        {/* Center Minimal View Toggle (Defaults to Walkthrough) */}
        <div className="pl-wb-seg" role="tablist" aria-label="Workbench view">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'walkthrough'}
            className={viewMode === 'walkthrough' ? 'is-active' : ''}
            onClick={() => setViewMode('walkthrough')}
          >
            Walkthrough
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'diff'}
            className={viewMode === 'diff' ? 'is-active' : ''}
            onClick={() => setViewMode('diff')}
          >
            Diff
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'files'}
            className={viewMode === 'files' ? 'is-active' : ''}
            onClick={() => setViewMode('files')}
          >
            All Files
          </button>
        </div>

        {/* Right: Human-Readable Risk Pill, Settings Popover, Export */}
        <div className="pl-wb-nav-right">
          <span className={`pl-wb-pill ${verdict.pillTone}`}>{verdict.pillText}</span>

          <div className="pl-wb-pop-wrap">
            <button
              type="button"
              className="pl-wb-icon-btn"
              onClick={() => {
                setSettingsMenuOpen((o) => !o);
                setSwitcherOpen(false);
                setExportOpen(false);
              }}
              title="Settings & Engine Sync"
              aria-label="Workspace Settings"
            >
              <Settings size={14} />
            </button>

            {settingsMenuOpen && (
              <div className="pl-wb-popover" role="dialog" aria-label="Workspace Settings Menu">
                <div className="pl-wb-pop-label">Workspace Settings</div>
                <div style={{ fontSize: 12, color: 'var(--wb-muted)' }}>
                  Active engine: <code style={{ color: 'var(--wb-text)' }}>{syncEngine}</code>
                </div>
                <button
                  type="button"
                  className="pl-wb-btn-sec sm"
                  disabled={isSyncing}
                  onClick={handleSyncVectors}
                >
                  {isSyncing ? <Loader2 size={13} /> : <RefreshCw size={13} />}
                  <span>{isSyncing ? 'Syncing Rules...' : 'Sync Vectors & Rules'}</span>
                </button>
                <button
                  type="button"
                  className="pl-wb-menu-item"
                  onClick={() => {
                    setSettingsMenuOpen(false);
                    setCredsModalOpen(true);
                  }}
                >
                  <Settings size={13} />
                  <span>GitHub &amp; Pinecone Keys...</span>
                </button>
              </div>
            )}
          </div>

          <div className="pl-wb-pop-wrap">
            <button
              type="button"
              className="pl-wb-btn-sec sm"
              onClick={() => {
                setExportOpen((o) => !o);
                setSwitcherOpen(false);
                setSettingsMenuOpen(false);
              }}
            >
              Export <ChevronDown size={13} />
            </button>

            {exportOpen && (
              <div className="pl-wb-popover" style={{ width: 230 }}>
                <button type="button" className="pl-wb-menu-item" onClick={handleCopyFixPrompt}>
                  <Sparkles size={13} />
                  <span>Copy Fix Prompt</span>
                </button>
                <button type="button" className="pl-wb-menu-item" onClick={handleCopyMarkdown}>
                  <Copy size={13} />
                  <span>Copy GitHub Markdown</span>
                </button>
                <button type="button" className="pl-wb-menu-item" onClick={handleDownloadMarkdown}>
                  <Download size={13} />
                  <span>Download .md Report</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ── Main Workspace Body ────────────────────────────────────────── */}
      <main className="pl-wb-main">
        <div className="pl-wb-shell">
          {liveError && (
            <div className="pl-wb-tip" style={{ borderColor: 'rgba(239,68,68,0.35)', color: '#ef4444' }}>
              <span>{liveError}</span>
            </div>
          )}

          {viewMode === 'walkthrough' && (
            <>
              {isSamplePr && showDemoTip && (
                <div className="pl-wb-tip">
                  <span>
                    Tip: Click <strong>Apply Fix</strong> on the leaked API key or SQL injection
                    below to watch your Risk status update live.
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDemoTip(false)}
                    aria-label="Dismiss tip"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {/* ── 2. Top Action Card (Plain-English Verdict + CTAs) ──── */}
              <section className="pl-wb-verdict-card" aria-label="Pull Request Verdict">
                <div className="pl-wb-verdict-row">
                  <div className="pl-wb-verdict-copy">
                    <h1>{verdict.headline}</h1>
                    <p>{verdict.breakdown}</p>
                  </div>

                  <div className="pl-wb-verdict-actions">
                    <button
                      type="button"
                      className="pl-wb-btn-sec sm"
                      onClick={() => setShowRulesUsed((v) => !v)}
                    >
                      <span>Rules Used ({uniqueRulesUsed.length})</span>
                      {showRulesUsed ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </button>

                    <button
                      type="button"
                      className="pl-wb-btn-sec"
                      onClick={handleCopyFixPrompt}
                    >
                      <Copy size={14} /> Copy Fix Prompt
                    </button>

                    {criticalOpen.length > 0 ? (
                      <button
                        type="button"
                        className="pl-wb-btn-primary"
                        onClick={handleFixAllCritical}
                      >
                        <Wrench size={14} /> Fix All Critical Issues
                      </button>
                    ) : liveMetrics.openFindings.length > 0 ? (
                      <button
                        type="button"
                        className="pl-wb-btn-primary"
                        onClick={() => setSelectedFindingId(liveMetrics.openFindings[0].id)}
                      >
                        Walk Me Through Fixes
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="pl-wb-btn-primary"
                        onClick={handleCopyMarkdown}
                      >
                        <Check size={14} /> Copy Summary
                      </button>
                    )}
                  </div>
                </div>

                {showRulesUsed && (
                  <div className="pl-wb-rules-drawer">
                    {uniqueRulesUsed.map((rule) => (
                      <div key={rule.id} className="pl-wb-rule-item">
                        <code>{rule.source}</code>
                        <span>{rule.snippet}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* ── 3. Two-Column Split Below Action Card ──────────────── */}
              <div className="pl-wb-split">
                {/* Left Sidebar (~300px Checklist grouped by Must Fix / Warn / Hint) */}
                <aside className="pl-wb-checklist" aria-label="Checklist of findings">
                  <div className="pl-wb-checklist-scroll">
                    {[
                      ['Must Fix', criticalOpen, 'critical'],
                      ['Warn', warnOpen, 'warning'],
                      ['Hint', hintOpen, 'neutral'],
                    ].map(([groupTitle, items, tone]) =>
                      items.length > 0 ? (
                        <div key={groupTitle} className="pl-wb-group">
                          <div className="pl-wb-group-head">
                            <span>{groupTitle}</span>
                            <span className={`pl-wb-pill ${tone}`} style={{ height: 20, fontSize: 11 }}>
                              {items.length}
                            </span>
                          </div>
                          {items.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              className={`pl-wb-check-item${
                                activeFinding?.id === item.id ? ' is-selected' : ''
                              }`}
                              onClick={() => {
                                setSelectedFindingId(item.id);
                                setShowFullDiffForFix(false);
                              }}
                            >
                              <strong>{item.title}</strong>
                              <span>
                                {item.filename.split('/').pop()}:{item.line}
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : null
                    )}

                    {liveMetrics.openFindings.length === 0 && (
                      <div style={{ padding: '12px 6px', fontSize: 13, color: 'var(--wb-safe)' }}>
                        All checks passed — ready to merge.
                      </div>
                    )}

                    {resolvedList.length > 0 && (
                      <div className="pl-wb-group" style={{ marginTop: 12 }}>
                        <button
                          type="button"
                          className="pl-wb-group-head"
                          style={{ width: '100%', border: 0, background: 'transparent', cursor: 'pointer' }}
                          onClick={() => setShowResolvedGroup((v) => !v)}
                        >
                          <span>Resolved ({resolvedList.length})</span>
                          {showResolvedGroup ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                        </button>
                        {showResolvedGroup &&
                          resolvedList.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              className={`pl-wb-check-item${
                                activeFinding?.id === item.id ? ' is-selected' : ''
                              }`}
                              style={{ opacity: 0.68 }}
                              onClick={() => {
                                setSelectedFindingId(item.id);
                                setShowFullDiffForFix(false);
                              }}
                            >
                              <strong>✓ {item.title}</strong>
                              <span>
                                {item.filename.split('/').pop()}:{item.line}
                              </span>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                </aside>

                {/* Main Focus Pane: Focused 5-10 Lines Before / After + Apply Fix */}
                <section className="pl-wb-focus-pane" aria-label="Focused Issue Remediation">
                  {!activeFinding ? (
                    <div
                      style={{
                        flex: 1,
                        display: 'grid',
                        placeItems: 'center',
                        padding: 32,
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ maxWidth: 400, display: 'grid', gap: 10, justifyItems: 'center' }}>
                        <ShieldCheck size={34} style={{ color: 'var(--wb-safe)' }} />
                        <h2 style={{ margin: 0, fontSize: 18 }}>This PR looks clean</h2>
                        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--wb-muted)' }}>
                          Zero security, performance, or hygiene blockers were detected across{' '}
                          {pr.files?.length || 0} changed file(s).
                        </p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="pl-wb-focus-head">
                        <div className="pl-wb-focus-title">
                          <span
                            className={`pl-wb-pill ${
                              isFindingResolved
                                ? 'safe'
                                : activeFinding.severity === 'critical'
                                  ? 'critical'
                                  : activeFinding.severity === 'warning'
                                    ? 'warning'
                                    : 'neutral'
                            }`}
                          >
                            {isFindingResolved
                              ? 'Resolved'
                              : activeFinding.severity === 'critical'
                                ? 'Must Fix'
                                : activeFinding.severity === 'warning'
                                  ? 'Warning'
                                  : 'Hint'}
                          </span>
                          <h2>{activeFinding.title}</h2>
                          <span className="pl-wb-focus-loc">
                            {activeFinding.filename}:{activeFinding.line}
                          </span>
                        </div>

                        <button
                          type="button"
                          className="pl-wb-btn-sec sm"
                          onClick={() => setShowFullDiffForFix((v) => !v)}
                        >
                          {showFullDiffForFix ? 'Show Focused Lines' : 'View Full File Diff'}
                        </button>
                      </div>

                      <div className="pl-wb-focus-scroll">
                        <p className="pl-wb-why">{activeFinding.message}</p>

                        {showFullDiffForFix ? (
                          <div className="pl-wb-code-panel" style={{ marginBottom: 16 }}>
                            <div className="pl-wb-code-panel-head">
                              <span>Full Diff — {activeFinding.filename}</span>
                            </div>
                            <div className="pl-wb-code-lines">
                              {fullFileParsed.lines.map((line, idx) => (
                                <div
                                  key={idx}
                                  className={`pl-wb-code-line${
                                    line.kind === 'add'
                                      ? ' is-add'
                                      : line.kind === 'del'
                                        ? ' is-del'
                                        : line.kind === 'hunk'
                                          ? ' is-hunk'
                                          : ''
                                  }`}
                                >
                                  <span className="pl-wb-code-ln">
                                    {line.newNumber ?? line.oldNumber ?? '..'}
                                  </span>
                                  <span>
                                    {line.kind === 'add'
                                      ? '+'
                                      : line.kind === 'del'
                                        ? '-'
                                        : line.kind === 'hunk'
                                          ? '@@'
                                          : ' '}
                                  </span>
                                  <span className="pl-wb-code-txt">{line.content}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="pl-wb-compare">
                            {/* BEFORE (Focused 5-7 lines) */}
                            <div className="pl-wb-code-panel">
                              <div className="pl-wb-code-panel-head before">
                                <span>Before (Current PR Code)</span>
                              </div>
                              <div className="pl-wb-code-lines">
                                {focusedWindow.map((line, idx) => {
                                  const isFlagged = line.newNumber === activeFinding.line;
                                  return (
                                    <div
                                      key={idx}
                                      className={`pl-wb-code-line${
                                        isFlagged ? ' is-target-bad' : ''
                                      }`}
                                    >
                                      <span className="pl-wb-code-ln">
                                        {line.newNumber ?? line.oldNumber ?? ''}
                                      </span>
                                      <span>{isFlagged ? '-' : ' '}</span>
                                      <span className="pl-wb-code-txt">{line.content}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* AFTER (Recommended Fix Replacement) */}
                            <div className="pl-wb-code-panel">
                              <div className="pl-wb-code-panel-head after">
                                <span>After (Recommended Fix)</span>
                              </div>
                              <div className="pl-wb-code-lines">
                                {focusedWindow.map((line, idx) => {
                                  const isFlagged = line.newNumber === activeFinding.line;
                                  const text = isFlagged
                                    ? activeFinding.suggestion || '// Remove or replace unsafe call'
                                    : line.content;
                                  return (
                                    <div
                                      key={idx}
                                      className={`pl-wb-code-line${
                                        isFlagged ? ' is-target-good' : ''
                                      }`}
                                    >
                                      <span className="pl-wb-code-ln">
                                        {line.newNumber ?? line.oldNumber ?? ''}
                                      </span>
                                      <span>{isFlagged ? '+' : ' '}</span>
                                      <span className="pl-wb-code-txt">{text}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="pl-wb-focus-actions">
                          {typeof activeFinding.suggestion === 'string' && !isFindingResolved && (
                            <button
                              type="button"
                              className="pl-wb-btn-primary"
                              onClick={() => handleApplyFix(activeFinding)}
                            >
                              <Wrench size={14} /> Apply Fix
                            </button>
                          )}

                          {activeFinding.suggestion && (
                            <button
                              type="button"
                              className="pl-wb-btn-sec"
                              onClick={() => handleCopySnippet(activeFinding)}
                            >
                              <Copy size={13} /> Copy Snippet
                            </button>
                          )}

                          <button
                            type="button"
                            className="pl-wb-btn-sec"
                            onClick={() =>
                              setResolvedIds((prev) => ({
                                ...prev,
                                [activeFinding.id]: !prev[activeFinding.id],
                              }))
                            }
                          >
                            <Check size={13} /> {isFindingResolved ? 'Reopen Issue' : 'Mark Resolved'}
                          </button>

                          <button
                            type="button"
                            className="pl-wb-btn-sec"
                            onClick={() => setShowAskDrawer((v) => !v)}
                          >
                            <Sparkles size={13} /> {showAskDrawer ? 'Hide Assistant' : 'Ask / Generate Test'}
                          </button>
                        </div>

                        {showAskDrawer && (
                          <div className="pl-wb-ask-box">
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="pl-wb-btn-sec sm"
                                onClick={() => handleAsk(`Explain why ${activeFinding.title} is risky`)}
                              >
                                Why is this risky?
                              </button>
                              <button
                                type="button"
                                className="pl-wb-btn-sec sm"
                                onClick={() => handleAsk(`Generate unit test for ${activeFinding.filename}`)}
                              >
                                Generate Unit Test
                              </button>
                            </div>

                            {messages.length > 0 && (
                              <div className="pl-wb-chat-list">
                                {messages.map((m) => (
                                  <div key={m.id} className={`pl-wb-chat-msg ${m.role}`}>
                                    <ReactMarkdown>{m.content}</ReactMarkdown>
                                  </div>
                                ))}
                                <div ref={chatBottomRef} />
                              </div>
                            )}

                            <form
                              className="pl-wb-pop-form"
                              onSubmit={(e) => {
                                e.preventDefault();
                                handleAsk();
                              }}
                            >
                              <input
                                id="pl-qa-input"
                                name="prQuestion"
                                type="text"
                                value={qaInput}
                                onChange={(e) => setQaInput(e.target.value)}
                                placeholder="Ask about this issue or test cases..."
                              />
                              <button type="submit" className="pl-wb-btn-primary sm" aria-label="Send">
                                <Send size={13} />
                              </button>
                            </form>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </section>
              </div>
            </>
          )}

          {/* ── Diff Tab ───────────────────────────────────────────────── */}
          {viewMode === 'diff' && (
            <div className="pl-wb-split" style={{ gridTemplateColumns: '250px minmax(0, 1fr)' }}>
              <aside className="pl-wb-checklist">
                <div className="pl-wb-checklist-scroll">
                  <div className="pl-wb-group-head">
                    <span>Changed Files</span>
                    <span>{pr.files?.length || 0}</span>
                  </div>
                  {(pr.files || []).map((f) => (
                    <button
                      key={f.filename}
                      type="button"
                      className={`pl-wb-check-item${
                        f.filename === diffTabFile?.filename ? ' is-selected' : ''
                      }`}
                      onClick={() => setSelectedDiffFile(f.filename)}
                    >
                      <strong>{f.filename}</strong>
                      <span>
                        +{f.additions} / -{f.deletions}
                      </span>
                    </button>
                  ))}
                </div>
              </aside>

              <section className="pl-wb-focus-pane">
                <div className="pl-wb-focus-head">
                  <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 13 }}>
                    {diffTabFile?.filename}
                  </span>
                  <button
                    type="button"
                    className="pl-wb-btn-sec sm"
                    onClick={() => setViewMode('walkthrough')}
                  >
                    Back to Walkthrough
                  </button>
                </div>
                <div className="pl-wb-focus-scroll">
                  <div className="pl-wb-code-panel">
                    <div className="pl-wb-code-lines">
                      {diffTabParsed.lines.map((line, idx) => (
                        <div
                          key={idx}
                          className={`pl-wb-code-line${
                            line.kind === 'add'
                              ? ' is-add'
                              : line.kind === 'del'
                                ? ' is-del'
                                : line.kind === 'hunk'
                                  ? ' is-hunk'
                                  : ''
                          }`}
                        >
                          <span className="pl-wb-code-ln">
                            {line.newNumber ?? line.oldNumber ?? '..'}
                          </span>
                          <span>
                            {line.kind === 'add'
                              ? '+'
                              : line.kind === 'del'
                                ? '-'
                                : line.kind === 'hunk'
                                  ? '@@'
                                  : ' '}
                          </span>
                          <span className="pl-wb-code-txt">{line.content}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* ── All Files Tab ──────────────────────────────────────────── */}
          {viewMode === 'files' && (
            <div className="pl-wb-verdict-card" style={{ padding: 0, overflow: 'hidden' }}>
              <table className="pl-wb-files-table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Language</th>
                    <th>Changes</th>
                    <th>Open Issues</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {analysis.summary.fileWalkthrough.map((fw) => {
                    const openInFile = liveMetrics.openFindings.filter(
                      (f) => f.filename === fw.filename
                    );
                    return (
                      <tr key={fw.filename}>
                        <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12.5 }}>
                          <FileCode2 size={13} style={{ marginRight: 7, verticalAlign: '-2px' }} />
                          {fw.filename}
                        </td>
                        <td style={{ color: 'var(--wb-muted)' }}>{fw.language}</td>
                        <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>
                          <span style={{ color: 'var(--wb-safe)' }}>+{fw.additions}</span>{' '}
                          <span style={{ color: 'var(--wb-crit)' }}>-{fw.deletions}</span>
                        </td>
                        <td>
                          {openInFile.length > 0 ? (
                            <span
                              className={`pl-wb-pill ${
                                openInFile.some((i) => i.severity === 'critical')
                                  ? 'critical'
                                  : 'warning'
                              }`}
                            >
                              {openInFile.length} open
                            </span>
                          ) : (
                            <span className="pl-wb-pill safe">Clean</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="pl-wb-btn-sec sm"
                            onClick={() => {
                              setSelectedDiffFile(fw.filename);
                              setViewMode('diff');
                            }}
                          >
                            View Diff
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {toastMsg && (
        <div className="pl-wb-toast" role="status" aria-live="polite">
          ✓ {toastMsg}
        </div>
      )}

      <SettingsModal
        open={credsModalOpen}
        config={config}
        onSave={onSaveConfig}
        onClose={() => setCredsModalOpen(false)}
      />
    </div>
  );
}
