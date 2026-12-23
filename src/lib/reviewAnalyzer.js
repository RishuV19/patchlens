import { detectLanguage, parseUnifiedPatch } from './diffParser.js';
import { buildCodebaseVectorIndex, queryVectorIndex } from './vectorIndex.js';

const RULES = [
  {
    id: 'SEC-SQLI',
    category: 'Security',
    severity: 'critical',
    title: 'Potential SQL Injection via String Interpolation',
    test: (line) =>
      /\b(query|execute|raw)\s*\(\s*`[^`]*\$\{[^}]+\}[^`]*`/i.test(line) ||
      /(SELECT|INSERT|UPDATE|DELETE)\s+.+\$\{/i.test(line),
    message:
      'User-supplied values appear interpolated directly into an SQL statement. Use parameterized placeholders instead of template literals.',
    buildSuggestion: (line) =>
      line.replace(/`([^`]+)`/, (_, sql) => {
        let idx = 0;
        const params = [];
        const safeSql = sql.replace(/(['"]?)\$\{([^}]+)\}\1/g, (_m, _q, expr) => {
          idx += 1;
          params.push(expr.trim());
          return `$${idx}`;
        });
        return `'${safeSql}', [${params.join(', ')}]`;
      }),
  },
  {
    id: 'SEC-SECRET',
    category: 'Security',
    severity: 'critical',
    title: 'Hardcoded Secret or API Credential Detected',
    test: (line) =>
      /(api[_-]?key|secret|token|password|private[_-]?key)\s*[:=]\s*['"`][A-Za-z0-9_\-/.]{10,}['"`]/i.test(line) &&
      !/process\.env|import\.meta\.env|placeholder|example|dummy/i.test(line),
    message:
      'Credential literal looks committed directly in source code. Load secrets from environment variables and rotate any leaked key.',
    buildSuggestion: (line) =>
      line.replace(/(['"`])[A-Za-z0-9_\-/.]{10,}\1/, 'process.env.SECRET_KEY'),
  },
  {
    id: 'SEC-XSS',
    category: 'Security',
    severity: 'critical',
    title: 'Unsafe DOM / Code Evaluation Sink',
    test: (line) => /dangerouslySetInnerHTML|\.innerHTML\s*=|\beval\s*\(|new\s+Function\s*\(/.test(line),
    message:
      'Direct HTML injection or dynamic evaluation opens Cross-Site Scripting (XSS) vectors when inputs are not strictly sanitized.',
    buildSuggestion: (line) =>
      line.includes('dangerouslySetInnerHTML')
        ? line.replace(/dangerouslySetInnerHTML=\{\{\s*__html:\s*([^}]+)\s*\}\}/, 'children={sanitizeHtml($1)}')
        : `// Use safe structured rendering instead of: ${line.trim()}`,
  },
  {
    id: 'SEC-CORS',
    category: 'Security',
    severity: 'warning',
    title: 'Wildcard CORS Header With Credentialed Context',
    test: (line) => /Access-Control-Allow-Origin['"`]?\s*[,:]\s*['"`]\*['"`]/i.test(line),
    message:
      'Wildcard CORS (`*`) permits any origin to read responses. Restrict allowed origins via an explicit allowlist.',
    buildSuggestion: (line) =>
      line.replace(/['"`]\*['"`]/, 'process.env.ALLOWED_ORIGIN || "https://app.example.com"'),
  },
  {
    id: 'PERF-N1',
    category: 'Performance',
    severity: 'warning',
    title: 'Sequential Await Inside Iteration (N+1 Latency Risk)',
    test: (line, ctx) =>
      /\bawait\b/.test(line) &&
      /(fetch|query|find|select|axios|get)/i.test(line) &&
      /(for\s*\(|\.map\s*\(|while\s*\()/i.test(ctx.prevWindow),
    message:
      'Executing awaited network or DB calls sequentially inside a loop causes linear latency growth. Batch inputs or fan out with Promise.all().',
    buildSuggestion: () => '// Batch queries or map promises -> await Promise.all(items.map((item) => fetchItem(item)))',
  },
  {
    id: 'REL-LEAK',
    category: 'Reliability',
    severity: 'warning',
    title: 'Timer or Listener Registered Without Visible Cleanup',
    test: (line, ctx) =>
      /(setInterval|addEventListener)\s*\(/.test(line) &&
      !/clearInterval|removeEventListener|return\s*\(\)\s*=>/i.test(ctx.nextWindow),
    message:
      'Subscriptions or intervals started without a matching teardown hook leak memory and duplicate handlers across re-renders.',
    buildSuggestion: () => '// Ensure return () => clearInterval(timerId) / removeEventListener(...) inside cleanup',
  },
  {
    id: 'REL-FETCH',
    category: 'Reliability',
    severity: 'warning',
    title: 'Unchecked Fetch Response Before Decoding Body',
    test: (line, ctx) =>
      /\.json\(\)/.test(line) && !/\.ok\b|status\s*>=|throw\s+new\s+Error/i.test(ctx.prevWindow),
    message:
      'Calling `.json()` before checking `response.ok` crashes or returns unexpected error payloads on 4xx/5xx HTTP statuses.',
    buildSuggestion: (line) => `if (!res.ok) throw new Error(\`HTTP \${res.status}\`);\n${line}`,
  },
  {
    id: 'REL-CATCH',
    category: 'Reliability',
    severity: 'suggestion',
    title: 'Silent Empty Catch Block',
    test: (line) => /catch\s*(\([^)]*\))?\s*\{\s*\}/.test(line),
    message:
      'Swallowing errors silently hides production failures. At minimum log contextual telemetry or rethrow domain errors.',
    buildSuggestion: (line) =>
      line.replace(/\{\s*\}/, '{ console.error("Unhandled operation failure:", err); }'),
  },
  {
    id: 'QUAL-LOG',
    category: 'Hygiene',
    severity: 'suggestion',
    title: 'Debug Logging Left in Diff',
    test: (line) => /\b(console\.log|console\.debug|debugger)\b/.test(line),
    message:
      'Debug logging can leak sensitive payloads and clutter production logs. Remove or switch to structured logger levels.',
    buildSuggestion: () => '',
  },
  {
    id: 'QUAL-SUPPRESS',
    category: 'Type Safety',
    severity: 'suggestion',
    title: 'Static Check Suppression (`@ts-ignore` / `eslint-disable`)',
    test: (line) => /@ts-ignore|@ts-nocheck|eslint-disable/.test(line),
    message:
      'Blanket rule suppressions mask type drift. Narrow the underlying union type or use `@ts-expect-error` with rationale.',
    buildSuggestion: (line) => line.replace('@ts-ignore', '@ts-expect-error -- verified type boundary'),
  },
];

export function analyzePullRequest(pr, repoContextDocs = []) {
  const files = Array.isArray(pr?.files) ? pr.files : [];
  const vectorIndex = buildCodebaseVectorIndex(files, repoContextDocs);
  const findings = [];
  const fileWalkthrough = [];

  let totalAdditions = 0;
  let totalDeletions = 0;

  files.forEach((file) => {
    const parsed = parseUnifiedPatch(file.patch || '');
    const lang = detectLanguage(file.filename);
    const additions = file.additions ?? parsed.additions;
    const deletions = file.deletions ?? parsed.deletions;
    totalAdditions += additions;
    totalDeletions += deletions;

    const addedEntries = parsed.lines.filter((l) => l.kind === 'add');
    const fileFindings = [];

    addedEntries.forEach((entry, idx) => {
      const prevWindow = addedEntries
        .slice(Math.max(0, idx - 4), idx)
        .map((x) => x.content)
        .join('\n');
      const nextWindow = addedEntries
        .slice(idx, Math.min(addedEntries.length, idx + 8))
        .map((x) => x.content)
        .join('\n');

      for (let r = 0; r < RULES.length; r += 1) {
        const rule = RULES[r];
        if (rule.test(entry.content, { prevWindow, nextWindow, lang, filename: file.filename })) {
          const contextMatches = queryVectorIndex(
            vectorIndex,
            `${file.filename} ${rule.title} ${entry.content}`,
            { topK: 3, excludeSource: file.filename }
          );

          const finding = {
            id: `${file.filename}:${entry.newNumber}:${rule.id}`,
            ruleId: rule.id,
            category: rule.category,
            severity: rule.severity,
            title: rule.title,
            message: rule.message,
            filename: file.filename,
            line: entry.newNumber || 1,
            codeLine: entry.content,
            suggestion: rule.buildSuggestion(entry.content),
            contextMatches,
            resolved: false,
            applied: false,
          };
          findings.push(finding);
          fileFindings.push(finding);
          break; // 1 highest-signal rule per line avoids noisy overlap
        }
      }
    });

    const topFinding = fileFindings[0];
    fileWalkthrough.push({
      filename: file.filename,
      language: lang,
      status: file.status || 'modified',
      additions,
      deletions,
      findingsCount: fileFindings.length,
      highestSeverity: topFinding?.severity || 'clean',
      summary: topFinding
        ? `${fileFindings.length} issue${fileFindings.length > 1 ? 's' : ''} (${topFinding.title})`
        : 'Clean diff — no regressions detected',
    });
  });

  const criticalCount = findings.filter((f) => f.severity === 'critical').length;
  const warningCount = findings.filter((f) => f.severity === 'warning').length;
  const suggestionCount = findings.filter((f) => f.severity === 'suggestion').length;

  const rawRisk = criticalCount * 28 + warningCount * 12 + suggestionCount * 4 + Math.min(18, files.length * 3);
  const riskScore = Math.min(100, Math.max(files.length > 0 ? 6 : 0, rawRisk));
  const riskLabel =
    riskScore >= 65 ? 'High Risk' : riskScore >= 30 ? 'Moderate Risk' : 'Low Risk';

  const overview = files.length === 0
    ? 'No file patches loaded yet.'
    : `Inspected ${files.length} changed file${files.length > 1 ? 's' : ''} (+${totalAdditions} / -${totalDeletions} lines) across ${[...new Set(fileWalkthrough.map((f) => f.language))].join(', ')}. Detected ${criticalCount} critical security/safety blockers, ${warningCount} runtime reliability warnings, and ${suggestionCount} code hygiene improvements.`;

  const vectorTelemetry = files.map((file) => ({
    filename: file.filename,
    matches: queryVectorIndex(vectorIndex, `${file.filename} ${file.patch || ''}`, {
      topK: 3,
      excludeSource: file.filename,
    }),
  }));

  return {
    findings,
    vectorIndex,
    vectorTelemetry,
    summary: {
      riskScore,
      riskLabel,
      filesChanged: files.length,
      additions: totalAdditions,
      deletions: totalDeletions,
      criticalCount,
      warningCount,
      suggestionCount,
      overview,
      fileWalkthrough,
    },
  };
}

const SEVERITY_WEIGHT = {
  critical: 25,
  warning: 10,
  suggestion: 4,
};

/**
 * Computes live open findings, resolved findings, severity counts, and 0-100
 * risk score excluding any threads marked resolved or fixed with Apply Fix.
 */
export function computeLiveRiskMetrics(findings = [], resolvedIds = {}, appliedFixIds = {}) {
  const openFindings = [];
  const resolvedFindings = [];

  for (let i = 0; i < findings.length; i += 1) {
    const f = findings[i];
    if (resolvedIds[f.id] || appliedFixIds[f.id] || f.resolved || f.applied) {
      resolvedFindings.push(f);
    } else {
      openFindings.push(f);
    }
  }

  const criticalCount = openFindings.filter((f) => f.severity === 'critical').length;
  const warningCount = openFindings.filter((f) => f.severity === 'warning').length;
  const suggestionCount = openFindings.filter((f) => f.severity === 'suggestion').length;

  const rawRisk = openFindings.reduce(
    (sum, f) => sum + (SEVERITY_WEIGHT[f.severity] || 4),
    0
  );
  const riskScore = Math.min(100, rawRisk);
  const riskLabel =
    riskScore >= 65 ? 'High Risk' : riskScore >= 25 ? 'Needs Review' : 'Ready to Merge';

  return {
    openFindings,
    resolvedFindings,
    criticalCount,
    warningCount,
    suggestionCount,
    riskScore,
    riskLabel,
  };
}

/**
 * Builds plain-English headline, 1-line summary breakdown, and concise status pill
 * label from live open findings for non-expert clarity.
 */
export function buildPlainVerdict(metrics) {
  const { openFindings = [], criticalCount = 0, warningCount = 0, riskScore = 0 } = metrics || {};

  if (openFindings.length === 0) {
    return {
      pillText: 'Ready to Merge',
      pillTone: 'safe',
      headline: 'Ready to merge — no open issues remaining',
      breakdown: 'All detected security, reliability, and hygiene checks are resolved.',
    };
  }

  const labelMap = {
    'SEC-SQLI': ['SQL Injection', 'SQL Injections'],
    'SEC-SECRET': ['leaked API key', 'leaked API keys'],
    'SEC-XSS': ['unsafe DOM sink', 'unsafe DOM sinks'],
    'SEC-CORS': ['wildcard CORS header', 'wildcard CORS headers'],
    'PERF-N1': ['sequential loop query', 'sequential loop queries'],
    'REL-LEAK': ['uncleaned timer/listener', 'uncleaned timers/listeners'],
    'REL-FETCH': ['unchecked fetch response', 'unchecked fetch responses'],
    'REL-CATCH': ['silent empty catch', 'silent empty catches'],
    'QUAL-LOG': ['debug console log', 'debug console logs'],
    'QUAL-SUPPRESS': ['lint/TS suppression', 'lint/TS suppressions'],
  };

  const countsByRule = new Map();
  openFindings.forEach((f) => {
    countsByRule.set(f.ruleId, (countsByRule.get(f.ruleId) || 0) + 1);
  });

  const parts = [];
  countsByRule.forEach((cnt, ruleId) => {
    const pair = labelMap[ruleId];
    if (pair) {
      parts.push(`${cnt} ${cnt === 1 ? pair[0] : pair[1]}`);
    } else {
      parts.push(`${cnt} issue${cnt > 1 ? 's' : ''}`);
    }
  });

  const breakdown = parts.slice(0, 4).join(', ');

  if (criticalCount > 0 || riskScore >= 65) {
    return {
      pillText: `High Risk · ${criticalCount} Must Fix`,
      pillTone: 'critical',
      headline: `Risky to merge — ${criticalCount} security ${criticalCount === 1 ? 'issue' : 'issues'} found`,
      breakdown,
    };
  }

  return {
    pillText: `Needs Review · ${openFindings.length} Open`,
    pillTone: warningCount > 0 ? 'warning' : 'neutral',
    headline: `Review recommended — ${openFindings.length} ${openFindings.length === 1 ? 'item' : 'items'} to check`,
    breakdown,
  };
}

export function answerPrQuestion(question, pr, analysis, metricsOverride = null) {
  const q = (question || '').trim();
  if (!q) return { answer: 'Ask anything about security risks, line diffs, or test cases for this PR.', citations: [] };

  const activeFindings = metricsOverride?.openFindings || analysis.findings || [];
  const activeRiskScore = metricsOverride?.riskScore ?? analysis.summary.riskScore;
  const activeRiskLabel = metricsOverride?.riskLabel ?? analysis.summary.riskLabel;
  const activeCritical = metricsOverride?.criticalCount ?? analysis.summary.criticalCount;

  const citations = queryVectorIndex(analysis.vectorIndex || [], q, { topK: 4 });
  const relatedFindings = activeFindings.filter(
    (f) =>
      f.title.toLowerCase().includes(q.toLowerCase()) ||
      f.filename.toLowerCase().includes(q.toLowerCase()) ||
      f.category.toLowerCase().includes(q.toLowerCase()) ||
      q.toLowerCase().split(/\s+/).some((w) => w.length > 3 && `${f.message} ${f.codeLine}`.toLowerCase().includes(w))
  );

  if (/\b(test|unit|vitest|jest)\b/i.test(q)) {
    const firstCritical = activeFindings[0] || analysis.findings?.[0];
    const targetFile = firstCritical?.filename || pr.files?.[0]?.filename || 'module.js';
    return {
      answer: `Generated targeted regression test outline for \`${targetFile}\` covering boundary validation and error guards:\n\n\`\`\`js\ntest('${targetFile} rejects malformed input and enforces safety guard', async () => {\n  await assert.rejects(() => handler({ id: "1' OR '1'='1" }), /Invalid|HTTP/);\n});\n\`\`\``,
      citations,
    };
  }

  if (relatedFindings.length > 0) {
    const top = relatedFindings[0];
    return {
      answer: `Found **${relatedFindings.length} open finding(s)** — primary concern in \`${top.filename}:${top.line}\` (**${top.title}**): ${top.message}${top.suggestion ? `\n\nRecommended fix:\n\`\`\`js\n${top.suggestion.split('\n')[0]}\n\`\`\`` : ''}`,
      citations,
    };
  }

  return {
    answer: `Across **${analysis.summary.filesChanged} changed files** (+${analysis.summary.additions}/-${analysis.summary.deletions}), PatchLens rates open risk at **${activeRiskScore}/100 (${activeRiskLabel})**. ${activeCritical > 0 && activeFindings[0] ? `Focus immediately on \`${activeFindings[0].filename}:${activeFindings[0].line}\` (${activeFindings[0].title}).` : 'No critical open blockers remain.'}`,
    citations,
  };
}
