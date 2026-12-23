/**
 * Parses unified git diff patches (GitHub PR `file.patch` format) into structured
 * hunks and numbered lines for inline annotation, risk analysis, and patch mutation.
 */
export function detectLanguage(filename = '') {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.jsx') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.go')) return 'go';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) return 'yaml';
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.css') || lower.endsWith('.scss')) return 'css';
  return 'plaintext';
}

export function parseUnifiedPatch(patch = '') {
  if (!patch || typeof patch !== 'string') {
    return { hunks: [], lines: [], additions: 0, deletions: 0 };
  }

  const rawLines = patch.split(/\r?\n/);
  const hunks = [];
  const flatLines = [];
  let currentHunk = null;
  let oldLine = 0;
  let newLine = 0;
  let additions = 0;
  let deletions = 0;

  const hunkHeaderRe = /^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@(.*)$/;

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    const match = line.match(hunkHeaderRe);
    if (match) {
      oldLine = Number(match[1]);
      newLine = Number(match[3]);
      currentHunk = {
        header: line,
        oldStart: oldLine,
        oldCount: Number(match[2] ?? 1),
        newStart: newLine,
        newCount: Number(match[4] ?? 1),
        context: (match[5] || '').trim(),
        lines: [],
      };
      hunks.push(currentHunk);
      flatLines.push({
        kind: 'hunk',
        content: line,
        oldNumber: null,
        newNumber: null,
      });
      continue;
    }

    if (!currentHunk) {
      // Handle patches missing an explicit @@ header gracefully
      currentHunk = {
        header: '@@ -1,1 +1,1 @@',
        oldStart: 1,
        oldCount: 1,
        newStart: 1,
        newCount: 1,
        context: '',
        lines: [],
      };
      oldLine = 1;
      newLine = 1;
      hunks.push(currentHunk);
    }

    if (line.startsWith('+')) {
      additions += 1;
      const entry = {
        kind: 'add',
        content: line.slice(1),
        oldNumber: null,
        newNumber: newLine,
      };
      newLine += 1;
      currentHunk.lines.push(entry);
      flatLines.push(entry);
    } else if (line.startsWith('-')) {
      deletions += 1;
      const entry = {
        kind: 'del',
        content: line.slice(1),
        oldNumber: oldLine,
        newNumber: null,
      };
      oldLine += 1;
      currentHunk.lines.push(entry);
      flatLines.push(entry);
    } else if (line.startsWith('\\')) {
      // "\ No newline at end of file" metadata line
      continue;
    } else {
      const text = line.startsWith(' ') ? line.slice(1) : line;
      const entry = {
        kind: 'context',
        content: text,
        oldNumber: oldLine,
        newNumber: newLine,
      };
      oldLine += 1;
      newLine += 1;
      currentHunk.lines.push(entry);
      flatLines.push(entry);
    }
  }

  return { hunks, lines: flatLines, additions, deletions };
}

/**
 * Applies a single-line or multi-line suggested replacement to a file's unified patch
 * when a developer clicks "Apply Fix" in the interactive diff workbench.
 */
export function applySuggestedFixToPatch(patch, targetNewLine, replacementCode) {
  if (!patch || !replacementCode) return patch;
  const rawLines = patch.split(/\r?\n/);
  let currentNew = 0;
  let inHunk = false;
  const hunkHeaderRe = /^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@/;
  const nextLines = [];
  let replaced = false;

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    const m = line.match(hunkHeaderRe);
    if (m) {
      inHunk = true;
      currentNew = Number(m[3]);
      nextLines.push(line);
      continue;
    }
    if (!inHunk) {
      nextLines.push(line);
      continue;
    }

    if (line.startsWith('+')) {
      if (!replaced && currentNew === targetNewLine) {
        replaced = true;
        // Convert old unsafe added line into deleted line and emit fixed replacement line(s)
        nextLines.push(`-${line.slice(1)}`);
        const fixLines = replacementCode.split(/\r?\n/);
        for (let k = 0; k < fixLines.length; k += 1) {
          nextLines.push(`+${fixLines[k]}`);
        }
      } else {
        nextLines.push(line);
      }
      currentNew += 1;
    } else if (line.startsWith('-')) {
      nextLines.push(line);
    } else if (!line.startsWith('\\')) {
      currentNew += 1;
      nextLines.push(line);
    } else {
      nextLines.push(line);
    }
  }

  return nextLines.join('\n');
}

export function buildReviewMarkdown({ pr, summary, findings }) {
  const lines = [
    `## PatchLens PR Review — ${pr.title}`,
    ``,
    `**Repository:** \`${pr.repo || 'workspace/repo'}\` | **Risk Score:** \`${summary.riskScore}/100 (${summary.riskLabel})\` | **Files:** ${summary.filesChanged} (+${summary.additions} / -${summary.deletions})`,
    ``,
    `### Walkthrough Summary`,
    summary.overview,
    ``,
    `| File | Additions / Deletions | Top Finding |`,
    `| --- | --- | --- |`,
    ...summary.fileWalkthrough.map(
      (f) => `| \`${f.filename}\` | +${f.additions} / -${f.deletions} | ${f.summary} |`
    ),
    ``,
    `### Inline Findings (${findings.length})`,
    ``,
  ];

  findings.forEach((item, idx) => {
    lines.push(
      `${idx + 1}. **[${item.severity.toUpperCase()}] ${item.title}** — \`${item.filename}:${item.line}\``
    );
    lines.push(`   - ${item.message}`);
    if (item.contextMatches?.[0]) {
      lines.push(
        `   - *Vector Context (${Math.round(item.contextMatches[0].score * 100)}% match):* \`${item.contextMatches[0].source}\` — ${item.contextMatches[0].snippet}`
      );
    }
    if (item.suggestion) {
      lines.push('   ```suggestion');
      lines.push(`   ${item.suggestion}`);
      lines.push('   ```');
    }
  });

  return lines.join('\n');
}

/**
 * Extracts a focused 5-10 line context window around `targetNewLine` for the
 * Linear-style Before / After fix view without showing the entire raw file diff.
 */
export function extractCodeWindow(patch = '', targetNewLine = 1, radius = 3) {
  const { lines } = parseUnifiedPatch(patch);
  const codeLines = lines.filter((l) => l.kind !== 'hunk');
  if (codeLines.length === 0) return [];

  let targetIdx = codeLines.findIndex((l) => l.newNumber === targetNewLine);
  if (targetIdx < 0) targetIdx = 0;

  const start = Math.max(0, targetIdx - radius);
  const end = Math.min(codeLines.length, targetIdx + radius + 1);
  return codeLines.slice(start, end);
}

/**
 * Generates a ready-to-paste fix prompt for Cursor, VS Code Copilot, or Claude
 * listing exact file paths, lines, risks, and recommended replacements.
 */
export function buildCursorFixPrompt({ pr, openFindings = [] }) {
  if (!openFindings.length) {
    return `Review complete for ${pr?.repo || 'repository'} #${pr?.number || ''}: no open issues remain.`;
  }

  const lines = [
    `Fix the following ${openFindings.length} open issue(s) found in ${pr?.repo || 'this PR'} (#${pr?.number || ''}: "${pr?.title || ''}"):`,
    ``,
  ];

  openFindings.forEach((f, idx) => {
    lines.push(`${idx + 1}. [${f.severity.toUpperCase()}] ${f.title} (${f.filename}:${f.line})`);
    lines.push(`   Why it's risky: ${f.message}`);
    if (f.codeLine) {
      lines.push(`   Current code: \`${f.codeLine.trim()}\``);
    }
    if (f.suggestion) {
      lines.push(`   Replace with:\n\`\`\`\n${f.suggestion}\n\`\`\``);
    }
    lines.push('');
  });

  lines.push('Keep existing behavior and tests passing. Explain each change concisely.');
  return lines.join('\n');
}
