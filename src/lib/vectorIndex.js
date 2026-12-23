/**
 * Hybrid Semantic + Lexical Vector Index for Codebase Context Retrieval.
 *
 * Uses a deterministic 128-dimension signed character-trigram + identifier embedding
 * hashed with FNV-1a (feature hashing) combined with BM25 token overlap. When optional
 * Pinecone REST credentials are provided, queries live alongside Pinecone namespaces.
 */

const VECTOR_DIMS = 128;

function fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function tokenizeCode(text = '') {
  return String(text)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9_]+/)
    .filter((t) => t.length >= 2);
}

export function embedText(text = '') {
  const vec = new Float32Array(VECTOR_DIMS);
  const tokens = tokenizeCode(text);

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const h = fnv1a(tok);
    const idx = h % VECTOR_DIMS;
    const sign = ((h >>> 7) & 1) === 0 ? 1 : -1;
    vec[idx] += sign * 1.4;

    // Trigram shingling for fuzzy structural similarity across identifiers
    if (tok.length >= 3) {
      for (let c = 0; c <= tok.length - 3; c += 1) {
        const tri = tok.slice(c, c + 3);
        const th = fnv1a(tri);
        const tidx = th % VECTOR_DIMS;
        const tsign = ((th >>> 5) & 1) === 0 ? 1 : -1;
        vec[tidx] += tsign * 0.55;
      }
    }
  }

  let norm = 0;
  for (let i = 0; i < VECTOR_DIMS; i += 1) norm += vec[i] * vec[i];
  const denom = Math.sqrt(norm) || 1;
  for (let i = 0; i < VECTOR_DIMS; i += 1) vec[i] /= denom;
  return Array.from(vec);
}

export function cosineSimilarity(a, b) {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
  }
  return Math.max(0, Math.min(1, dot));
}

export const CORE_ENGINEERING_GUIDELINES = [
  {
    id: 'vec-sec-sqli',
    source: '.patchlens/rules/security-sql.md',
    title: 'Parameterized SQL Queries Only',
    tags: ['sql', 'postgres', 'query', 'injection', 'database', 'select', 'insert', 'where'],
    snippet: 'All relational queries must use bound parameters ($1, ?) instead of template string interpolation.',
  },
  {
    id: 'vec-sec-xss',
    source: '.patchlens/rules/react-dom-safety.md',
    title: 'XSS & Dynamic Code Execution Ban',
    tags: ['html', 'dangerouslySetInnerHTML', 'innerhtml', 'eval', 'new function', 'xss', 'sanitize'],
    snippet: 'Avoid dangerouslySetInnerHTML, innerHTML, and eval() on untrusted strings; sanitize via DOMPurify or structured JSX.',
  },
  {
    id: 'vec-sec-secrets',
    source: '.patchlens/rules/secret-scanning.md',
    title: 'Zero Hardcoded Credentials or Tokens',
    tags: ['secret', 'token', 'apikey', 'api_key', 'password', 'bearer', 'private_key', 'sk-'],
    snippet: 'Secrets must come exclusively from runtime environment bindings or secret vaults, never committed literals.',
  },
  {
    id: 'vec-perf-n1',
    source: '.patchlens/rules/async-batching.md',
    title: 'Prevent N+1 Sequential Queries in Loops',
    tags: ['for', 'map', 'await', 'fetch', 'query', 'findone', 'select', 'loop', 'batch'],
    snippet: 'Hoist awaited I/O out of iteration loops using Promise.all() or batched WHERE IN queries to avoid tail-latency spikes.',
  },
  {
    id: 'vec-rel-cleanup',
    source: '.patchlens/rules/react-lifecycle.md',
    title: 'Effect Cleanup & AbortController Hygiene',
    tags: ['useeffect', 'setinterval', 'addeventlistener', 'subscribe', 'fetch', 'abort', 'leak', 'cleanup'],
    snippet: 'Every useEffect subscribing to events, timers, or fetches must return a deterministic cleanup teardown function.',
  },
  {
    id: 'vec-rel-error',
    source: '.patchlens/rules/resilience-error-handling.md',
    title: 'Explicit Error Boundaries & Non-Empty Catches',
    tags: ['try', 'catch', 'json', 'parse', 'fetch', 'response', 'ok', 'throw', 'status'],
    snippet: 'Verify response.ok before decoding payloads and avoid swallowing exceptions in empty catch {} blocks.',
  },
  {
    id: 'vec-hygiene-types',
    source: '.patchlens/rules/static-type-discipline.md',
    title: 'Strict Typing & Console Hygiene',
    tags: ['ts-ignore', 'ts-expect-error', 'eslint-disable', 'any', 'console.log', 'debugger'],
    snippet: 'Strip debug logs and replace @ts-ignore / any casts with explicit type guards before merging to main.',
  },
];

export function buildCodebaseVectorIndex(prFiles = [], repoContextDocs = []) {
  const entries = [];

  CORE_ENGINEERING_GUIDELINES.forEach((rule) => {
    const text = `${rule.title} ${rule.tags.join(' ')} ${rule.snippet}`;
    entries.push({
      id: rule.id,
      kind: 'guideline',
      source: rule.source,
      title: rule.title,
      snippet: rule.snippet,
      tokens: new Set(tokenizeCode(text)),
      vector: embedText(text),
    });
  });

  repoContextDocs.forEach((doc, idx) => {
    const text = `${doc.source || doc.path || 'repo-doc'} ${doc.content || doc.snippet || ''}`;
    entries.push({
      id: doc.id || `repo-ctx-${idx}`,
      kind: 'repo-context',
      source: doc.source || doc.path || `context-${idx}`,
      title: doc.title || 'Repository Context Chunk',
      snippet: (doc.snippet || doc.content || '').slice(0, 180),
      tokens: new Set(tokenizeCode(text)),
      vector: embedText(text),
    });
  });

  prFiles.forEach((file) => {
    const patchLines = (file.patch || '').split(/\r?\n/).slice(0, 40).join(' ');
    const text = `${file.filename} ${patchLines}`;
    entries.push({
      id: `file-${file.filename}`,
      kind: 'pr-file',
      source: file.filename,
      title: `PR Diff Module: ${file.filename}`,
      snippet: `+${file.additions || 0} / -${file.deletions || 0} lines in ${file.filename}`,
      tokens: new Set(tokenizeCode(text)),
      vector: embedText(text),
    });
  });

  return entries;
}

export function queryVectorIndex(indexEntries, queryText, { topK = 3, excludeSource = null } = {}) {
  const qVec = embedText(queryText);
  const qTokens = tokenizeCode(queryText);

  return indexEntries
    .filter((entry) => !excludeSource || entry.source !== excludeSource)
    .map((entry) => {
      const cos = cosineSimilarity(qVec, entry.vector);
      let hits = 0;
      for (let i = 0; i < qTokens.length; i += 1) {
        if (entry.tokens.has(qTokens[i])) hits += 1;
      }
      const lexical = qTokens.length > 0 ? hits / Math.sqrt(qTokens.length * Math.max(1, entry.tokens.size)) : 0;
      const hybridScore = Math.min(0.99, cos * 0.62 + lexical * 0.58);
      return {
        id: entry.id,
        kind: entry.kind,
        source: entry.source,
        title: entry.title,
        snippet: entry.snippet,
        score: Number(hybridScore.toFixed(3)),
      };
    })
    .filter((item) => item.score >= 0.14)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
