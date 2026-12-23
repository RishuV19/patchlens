import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCodebaseVectorIndex,
  cosineSimilarity,
  embedText,
  queryVectorIndex,
} from '../src/lib/vectorIndex.js';
import {
  analyzePullRequest,
  answerPrQuestion,
  buildPlainVerdict,
  computeLiveRiskMetrics,
} from '../src/lib/reviewAnalyzer.js';
import { SAMPLE_PRS } from '../src/lib/samplePRs.js';

test('embedText produces normalized vectors with high similarity for related security concepts', () => {
  const vSql1 = embedText('SELECT * FROM invoices WHERE customer_id parameterized db.query');
  const vSql2 = embedText('Parameterized SQL queries db.query prepared statement bindings');
  const vCss = embedText('margin padding flexbox color border-radius');

  const norm = Math.sqrt(vSql1.reduce((acc, n) => acc + n * n, 0));
  assert.ok(Math.abs(norm - 1) < 0.01);
  assert.ok(cosineSimilarity(vSql1, vSql2) > cosineSimilarity(vSql1, vCss));
});

test('queryVectorIndex retrieves relevant repo context and guidelines for PR hunks', () => {
  const pr = SAMPLE_PRS[0];
  const idx = buildCodebaseVectorIndex(pr.files, pr.repoContext);
  const matches = queryVectorIndex(idx, 'SELECT * FROM invoices WHERE customer_id', { topK: 3 });

  assert.ok(matches.length >= 2);
  assert.ok(matches[0].score > 0.2);
});

test('analyzePullRequest detects critical security risks, N+1 loops, and computes risk score', () => {
  const authPr = SAMPLE_PRS[0];
  const authAnalysis = analyzePullRequest(authPr, authPr.repoContext);
  assert.ok(authAnalysis.summary.criticalCount >= 3);
  assert.ok(authAnalysis.summary.riskScore >= 70);
  const sqli = authAnalysis.findings.find((f) => f.ruleId === 'SEC-SQLI');
  assert.ok(sqli);
  assert.ok(sqli.suggestion.includes("customer_id = $1', [customerId]"));
  assert.ok(authAnalysis.findings.some((f) => f.ruleId === 'SEC-SECRET'));
  assert.ok(authAnalysis.findings.some((f) => f.ruleId === 'SEC-XSS'));

  const cleanPr = SAMPLE_PRS[2];
  const cleanAnalysis = analyzePullRequest(cleanPr, cleanPr.repoContext);
  assert.equal(cleanAnalysis.findings.length, 0);
  assert.equal(cleanAnalysis.summary.riskLabel, 'Low Risk');

  const qa = answerPrQuestion('write unit test for this pr', authPr, authAnalysis);
  assert.ok(qa.answer.includes('test('));
});

test('computeLiveRiskMetrics decrements open counts and riskScore as threads are resolved or fixed', () => {
  const authPr = SAMPLE_PRS[0];
  const authAnalysis = analyzePullRequest(authPr, authPr.repoContext);
  const initial = computeLiveRiskMetrics(authAnalysis.findings, {}, {});
  assert.equal(initial.openFindings.length, authAnalysis.findings.length);
  assert.equal(initial.resolvedFindings.length, 0);

  const firstId = authAnalysis.findings[0].id;
  const afterResolve = computeLiveRiskMetrics(authAnalysis.findings, { [firstId]: true }, {});
  assert.equal(afterResolve.openFindings.length, authAnalysis.findings.length - 1);
  assert.equal(afterResolve.resolvedFindings.length, 1);
  assert.ok(afterResolve.riskScore <= initial.riskScore);

  const allResolvedMap = Object.fromEntries(authAnalysis.findings.map((f) => [f.id, true]));
  const allCleared = computeLiveRiskMetrics(authAnalysis.findings, allResolvedMap, {});
  assert.equal(allCleared.openFindings.length, 0);
  assert.equal(allCleared.riskScore, 0);
  assert.equal(allCleared.riskLabel, 'Ready to Merge');

  const highVerdict = buildPlainVerdict(initial);
  assert.ok(highVerdict.pillText.includes('High Risk'));
  assert.ok(highVerdict.breakdown.includes('SQL Injection'));

  const clearVerdict = buildPlainVerdict(allCleared);
  assert.equal(clearVerdict.pillText, 'Ready to Merge');
});
