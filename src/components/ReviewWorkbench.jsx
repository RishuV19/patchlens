import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileCode2,
  GitPullRequest,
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
import { analyzePullRequest, answerPrQuestion } from '../lib/reviewAnalyzer';
import { SAMPLE_PRS } from '../lib/samplePRs';
import SettingsModal from './SettingsModal';

const SEVERITY_LABEL = {
  critical: 'Must Fix',
  warning: 'Warning',
  suggestion: 'Suggestion',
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
  const [rightTab, setRightTab] = useState('issues'); // 'issues' | 'ask'
  const [sevFilter, setSevFilter] = useState('all');
  const [resolvedIds, setResolvedIds] = useState({});
  const [exportOpen, setExportOpen] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [remoteEngine, setRemoteEngine] = useState('Hybrid Local Vectors');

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
        setRemoteEngine(
          data.engine === 'hybrid+pinecone' ? 'Pinecone + Local Vectors' : 'Hybrid Local Vectors'
        );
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
    setTimeout(() => {
      setCopiedMd(false);
      setExportOpen(false);
    }, 1200);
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
    setExportOpen(false);
  };

  const submitQuestion = (override = null) => {
    const text = (override ?? qaInput).trim();
    if (!text) return;
    setQaResult(answerPrQuestion(text, pr, analysis));
    setRightTab('ask');
  };

  const riskTone =
    analysis.summary.riskScore >= 65
      ? 'bad'
      : analysis.summary.riskScore >= 30
        ? 'warn'
        : 'good';

  return (
    <div id="workbench" className="pl-studio">
      {/* ── Uncluttered IDE Top Bar ────────────────────────────────────── */}
      <header className="pl-studio-header">
        <div className="pl-studio-hleft">
          <button type="button" className="pl-btn-ghost sm" onClick={onExitToLanding}>
            <ArrowLeft size={14} /> Home
          </button>

          <select
            id="pl-pr-switcher"
            name="prSwitcher"
            aria-label="Switch Pull Request"
            className="pl-studio-select"
            value={SAMPLE_PRS.some((s) => s.id === pr.id) ? pr.id : 'custom'}
            onChange={(e) => {
              const found = SAMPLE_PRS.find((s) => s.id === e.target.value);
              if (found) {
                onSetPr(found);
                setSelectedFile(found.files[0]?.filename || '');
                setPrUrlDraft('');
              }
            }}
          >
            {!SAMPLE_PRS.some((s) => s.id === pr.id) && (
              <option value="custom">
                {pr.repo} #{pr.number}
              </option>
            )}
            {SAMPLE_PRS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.repo.split('/')[1]} #{s.number} — {s.title.slice(0, 28)}...
              </option>
            ))}
          </select>
        </div>

        <form
          className="pl-studio-search"
          onSubmit={(e) => {
            e.preventDefault();
            if (prUrlDraft.trim()) onLoadLivePr(prUrlDraft.trim());
          }}
        >
          <Search size={13} style={{ color: 'var(--text-mute)', flexShrink: 0 }} />
          <input
            id="pl-workbench-url"
            name="workbenchPrUrl"
            type="text"
            value={prUrlDraft}
            onChange={(e) => setPrUrlDraft(e.target.value)}
            placeholder="Load any GitHub PR URL or owner/repo#123..."
          />
          <button type="submit" className="pl-btn sm" disabled={liveLoading} style={{ height: 26 }}>
            {liveLoading ? 'Loading...' : 'Load PR'}
          </button>
        </form>

        <div className="pl-studio-hright">
          <span className={`pl-status-pill ${riskTone}`}>
            Risk {analysis.summary.riskScore}/100
          </span>

          <button
            type="button"
            className="pl-btn-ghost sm"
            onClick={handleRunServerReview}
            title="Sync with /api/review vector index"
          >
            <RefreshCw size={13} /> Re-Scan
          </button>

          <div className="pl-export-wrap">
            <button
              type="button"
              className="pl-btn sm"
              onClick={() => setExportOpen((o) => !o)}
            >
              Export Review <ChevronDown size={13} />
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
            <Settings size={15} />
          </button>
          <button
            type="button"
            className="pl-icon-btn"
            onClick={onToggleTheme}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      {/* ── Spacious 3-Column IDE Workspace ────────────────────────────── */}
      <div className="pl-studio-body">
        {/* Left Sidebar: Changed Files & Context Matches */}
        <aside className="pl-left-col" aria-label="Changed Files and Context">
          <div>
            <div className="pl-col-label">
              <span>Changed Files</span>
              <span>{pr.files?.length || 0}</span>
            </div>
            <div style={{ display: 'grid', gap: 4 }}>
              {(pr.files || []).map((file) => {
                const fw = analysis.summary.fileWalkthrough.find(
                  (x) => x.filename === file.filename
                );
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
                      {fw?.findingsCount > 0 && (
                        <span className={`pl-status-pill ${fw.highestSeverity === 'critical' ? 'bad' : fw.highestSeverity === 'warning' ? 'warn' : 'accent'}`} style={{ padding: '1px 7px', fontSize: 11 }}>
                          {fw.findingsCount}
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
              <span>Matched Repo Context</span>
              <span>{analysis.vectorTelemetry[0]?.matches?.length || 0}</span>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {(analysis.vectorTelemetry[0]?.matches || []).map((m) => (
                <div key={m.id} className="pl-ctx-card">
                  <div className="pl-ctx-row">
                    <span className="pl-ctx-path" title={m.source}>
                      {m.source}
                    </span>
                    <span className="pl-ctx-score">{Math.round(m.score * 100)}%</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.45 }}>
                    {m.snippet}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Center Pane: Diff Viewer or Summary Walkthrough */}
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
                Code Diff
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={centerTab === 'walkthrough'}
                className={centerTab === 'walkthrough' ? 'is-active' : ''}
                onClick={() => setCenterTab('walkthrough')}
              >
                PR Summary
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: 'var(--text-dim)' }}>
              <GitPullRequest size={13} />
              <span>{pr.repo} #{pr.number}</span>
              <span>·</span>
              <span>{remoteEngine}</span>
            </div>
          </div>

          <div className="pl-center-scroll">
            {liveError && <div className="pl-error-banner">{liveError}</div>}

            {centerTab === 'walkthrough' ? (
              <div className="pl-diff-card" style={{ padding: 24, display: 'grid', gap: 18 }}>
                <div>
                  <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>{pr.title}</h2>
                  <p style={{ margin: 0, color: 'var(--text-dim)', lineHeight: 1.65 }}>
                    {analysis.summary.overview}
                  </p>
                </div>

                <table className="pl-table">
                  <thead>
                    <tr>
                      <th>File</th>
                      <th>Language</th>
                      <th>Diff Size</th>
                      <th>Audit Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.summary.fileWalkthrough.map((fw) => (
                      <tr key={fw.filename}>
                        <td style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}>{fw.filename}</td>
                        <td>{fw.language}</td>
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
            ) : (
              activeFile && (
                <div className="pl-diff-card">
                  <div className="pl-diff-card-head">
                    <span>{activeFile.filename}</span>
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
                            const tone =
                              isResolved
                                ? 'good'
                                : f.severity === 'critical'
                                  ? 'bad'
                                  : f.severity === 'warning'
                                    ? 'warn'
                                    : 'accent';

                            return (
                              <div key={f.id} className="pl-comment-card">
                                <div className="pl-comment-head">
                                  <span className="pl-comment-title">
                                    <span className={`pl-status-pill ${tone}`}>
                                      {isResolved ? <Check size={12} /> : <ShieldAlert size={12} />}
                                      {isResolved ? 'Resolved' : SEVERITY_LABEL[f.severity]}
                                    </span>
                                    <span>{f.title}</span>
                                  </span>
                                  {f.contextMatches?.[0] && (
                                    <span className="pl-chip" style={{ cursor: 'default' }}>
                                      {f.contextMatches[0].source} ({Math.round(f.contextMatches[0].score * 100)}%)
                                    </span>
                                  )}
                                </div>

                                <p className="pl-comment-body">{f.message}</p>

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
                                    <Check size={13} /> {isResolved ? 'Reopen' : 'Mark Resolved'}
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

        {/* Right Drawer: Cleanly Tabbed between Issues List & Ask AI */}
        <aside className="pl-right-col" aria-label="Issues and AI Assistant">
          <div className="pl-right-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === 'issues'}
              className={rightTab === 'issues' ? 'is-active' : ''}
              onClick={() => setRightTab('issues')}
            >
              Issues ({analysis.findings.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === 'ask'}
              className={rightTab === 'ask' ? 'is-active' : ''}
              onClick={() => setRightTab('ask')}
            >
              <MessageSquare size={12} style={{ marginRight: 5, verticalAlign: '-1px' }} />
              Ask PatchLens
            </button>
          </div>

          <div className="pl-right-scroll">
            {rightTab === 'issues' ? (
              <>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[
                    ['all', `All (${analysis.findings.length})`],
                    ['critical', `Must Fix (${analysis.summary.criticalCount})`],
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

                {filteredFindings.length === 0 ? (
                  <div className="pl-ctx-card" style={{ borderColor: 'var(--good)', color: 'var(--good)' }}>
                    Everything looks clean — no active issues in this filter.
                  </div>
                ) : (
                  filteredFindings.map((f) => {
                    const isResolved = Boolean(resolvedIds[f.id]);
                    const tone = isResolved
                      ? 'good'
                      : f.severity === 'critical'
                        ? 'bad'
                        : f.severity === 'warning'
                          ? 'warn'
                          : 'accent';

                    return (
                      <button
                        key={f.id}
                        type="button"
                        className="pl-issue-item"
                        onClick={() => {
                          setSelectedFile(f.filename);
                          setCenterTab('diff');
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className={`pl-status-pill ${tone}`} style={{ padding: '2px 8px', fontSize: 11 }}>
                            {isResolved ? 'Resolved' : SEVERITY_LABEL[f.severity]}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--text-mute)' }}>{f.category}</span>
                        </div>
                        <strong>{f.title}</strong>
                        <small>
                          {f.filename}:{f.line}
                        </small>
                      </button>
                    );
                  })
                )}
              </>
            ) : (
              <div className="pl-qa-panel">
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-dim)', lineHeight: 1.55 }}>
                  Ask a question about this PR or generate regression tests grounded in your
                  indexed repository rules.
                </p>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="pl-chip"
                    onClick={() => submitQuestion('Summarize the main security risks')}
                  >
                    Security summary
                  </button>
                  <button
                    type="button"
                    className="pl-chip"
                    onClick={() => submitQuestion('Generate unit test for this PR')}
                  >
                    <Sparkles size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                    Generate Unit Test
                  </button>
                </div>

                {qaResult && <div className="pl-qa-reply">{qaResult.answer}</div>}

                <form
                  className="pl-qa-form"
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
                    placeholder="Ask about bugs, fixes, or tests..."
                  />
                  <button type="submit" className="pl-btn sm" style={{ height: 38 }} aria-label="Send question">
                    <Send size={14} />
                  </button>
                </form>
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
