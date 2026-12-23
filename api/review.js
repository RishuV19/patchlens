import { analyzePullRequest } from '../src/lib/reviewAnalyzer.js';
import { embedText } from '../src/lib/vectorIndex.js';

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) raw = raw.slice(0, 1024 * 1024);
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

async function queryPineconeOptional({ host, apiKey, namespace = 'default', queryText }) {
  if (!host || !apiKey) return { queried: false, matches: [] };
  const cleanHost = host.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const vector = embedText(queryText);

  try {
    const resp = await fetch(`https://${cleanHost}/query`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Api-Key': apiKey,
      },
      body: JSON.stringify({
        namespace,
        vector,
        topK: 4,
        includeMetadata: true,
      }),
    });
    if (!resp.ok) {
      return { queried: true, error: `Pinecone HTTP ${resp.status}`, matches: [] };
    }
    const data = await resp.json();
    const matches = (data.matches || []).map((m) => ({
      id: m.id,
      score: Number((m.score || 0).toFixed(3)),
      source: m.metadata?.path || m.metadata?.source || m.id,
      snippet: m.metadata?.text || m.metadata?.snippet || 'Pinecone repository chunk',
    }));
    return { queried: true, matches };
  } catch (err) {
    return { queried: true, error: err?.message || 'Pinecone query failed', matches: [] };
  }
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed. Use POST.' });
    return;
  }

  const body = await readJsonBody(req);
  const pr = body.pr;
  if (!pr || !Array.isArray(pr.files)) {
    sendJson(res, 400, { error: 'Request JSON must include pr with a files array.' });
    return;
  }

  const pineconeRes = await queryPineconeOptional({
    host: body.pinecone?.host,
    apiKey: body.pinecone?.apiKey,
    namespace: body.pinecone?.namespace || 'default',
    queryText: `${pr.title || ''} ${pr.files.map((f) => f.filename).join(' ')}`,
  });

  const externalDocs = pineconeRes.matches.map((m) => ({
    id: m.id,
    source: m.source,
    title: 'Pinecone Context Match',
    snippet: m.snippet,
  }));

  const analysis = analyzePullRequest(pr, [...(pr.repoContext || []), ...externalDocs]);

  sendJson(res, 200, {
    ok: true,
    engine: pineconeRes.queried ? 'hybrid+pinecone' : 'hybrid-local-vector',
    pinecone: {
      queried: pineconeRes.queried,
      matchesCount: pineconeRes.matches.length,
      error: pineconeRes.error || null,
    },
    summary: analysis.summary,
    findings: analysis.findings,
    vectorTelemetry: analysis.vectorTelemetry,
  });
}
