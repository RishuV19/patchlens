import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySuggestedFixToPatch,
  buildCursorFixPrompt,
  buildReviewMarkdown,
  detectLanguage,
  extractCodeWindow,
  parseUnifiedPatch,
} from '../src/lib/diffParser.js';
import { SAMPLE_PRS } from '../src/lib/samplePRs.js';
import { analyzePullRequest } from '../src/lib/reviewAnalyzer.js';

test('parseUnifiedPatch accurately parses hunks, line numbers, and additions/deletions', () => {
  const patch = `@@ -10,4 +10,5 @@ function auth() {
 const ok = true;
-const secret = 'old';
+const secret = process.env.SECRET;
+console.log(secret);
 return ok;`;

  const parsed = parseUnifiedPatch(patch);
  assert.equal(parsed.hunks.length, 1);
  assert.equal(parsed.additions, 2);
  assert.equal(parsed.deletions, 1);
  const adds = parsed.lines.filter((l) => l.kind === 'add');
  assert.equal(adds[0].newNumber, 11);
  assert.equal(adds[1].newNumber, 12);
  assert.equal(detectLanguage('src/auth/verify.ts'), 'typescript');
});

test('applySuggestedFixToPatch replaces targeted added line cleanly inside hunk', () => {
  const patch = `@@ -1,3 +1,4 @@
 const a = 1;
+const res = await db.query(\`SELECT * FROM users WHERE id = '\${id}'\`);
 return res;`;

  const updated = applySuggestedFixToPatch(
    patch,
    2,
    "const res = await db.query('SELECT * FROM users WHERE id = $1', [id]);"
  );
  assert.ok(updated.includes("-const res = await db.query(`SELECT * FROM users WHERE id = '${id}'`);"));
  assert.ok(updated.includes("+const res = await db.query('SELECT * FROM users WHERE id = $1', [id]);"));
});

test('buildReviewMarkdown generates GitHub-compatible walkthrough table and suggestion fences', () => {
  const pr = SAMPLE_PRS[0];
  const analysis = analyzePullRequest(pr, pr.repoContext);
  const md = buildReviewMarkdown({ pr, summary: analysis.summary, findings: analysis.findings });

  assert.ok(md.includes('## PatchLens PR Review'));
  assert.ok(md.includes('| File | Additions / Deletions | Top Finding |'));
  assert.ok(md.includes('```suggestion'));
  assert.ok(md.includes('src/routes/invoices.ts'));
});

test('extractCodeWindow and buildCursorFixPrompt isolate contextual lines and format Cursor-ready prompt', () => {
  const pr = SAMPLE_PRS[0];
  const analysis = analyzePullRequest(pr, pr.repoContext);
  const win = extractCodeWindow(pr.files[0].patch, 22, 2);
  assert.ok(win.length >= 3 && win.length <= 5);
  assert.ok(win.some((l) => l.newNumber === 22));

  const prompt = buildCursorFixPrompt({ pr, openFindings: analysis.findings });
  assert.ok(prompt.includes('src/routes/invoices.ts:22'));
  assert.ok(prompt.includes("Why it's risky:"));
  assert.ok(prompt.includes('Replace with:'));
});
