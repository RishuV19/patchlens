import test from 'node:test';
import assert from 'node:assert/strict';
import prHandler, { parseGitHubPrRef } from '../api/pr.js';
import reviewHandler from '../api/review.js';
import { SAMPLE_PRS } from '../src/lib/samplePRs.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k, v) {
      res.headers[k] = v;
    },
    end(chunk) {
      res.body = chunk || '';
    },
  };
  return res;
}

test('parseGitHubPrRef handles full GitHub URLs and owner/repo#number shorthands', () => {
  assert.deepEqual(parseGitHubPrRef('https://github.com/vercel/next.js/pull/70123'), {
    owner: 'vercel',
    repo: 'next.js',
    pullNumber: 70123,
  });
  assert.deepEqual(parseGitHubPrRef('facebook/react#31200'), {
    owner: 'facebook',
    repo: 'react',
    pullNumber: 31200,
  });
  assert.equal(parseGitHubPrRef('not-a-valid-ref'), null);
});

test('/api/pr validates query parameters and rejects non-GET methods', async () => {
  const badRefRes = createMockRes();
  await prHandler({ method: 'GET', url: '/api/pr?url=invalid' }, badRefRes);
  assert.equal(badRefRes.statusCode, 400);

  const postRes = createMockRes();
  await prHandler({ method: 'POST', url: '/api/pr' }, postRes);
  assert.equal(postRes.statusCode, 405);
});

test('/api/review executes hybrid vector analysis on PR payload and rejects invalid methods', async () => {
  const okRes = createMockRes();
  await reviewHandler({ method: 'POST', body: { pr: SAMPLE_PRS[0] } }, okRes);
  assert.equal(okRes.statusCode, 200);
  const data = JSON.parse(okRes.body);
  assert.equal(data.ok, true);
  assert.equal(data.engine, 'hybrid-local-vector');
  assert.ok(data.findings.length >= 4);

  const getRes = createMockRes();
  await reviewHandler({ method: 'GET' }, getRes);
  assert.equal(getRes.statusCode, 405);
});
