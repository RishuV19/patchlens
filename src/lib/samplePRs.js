export const SAMPLE_PRS = [
  {
    id: 'pr-auth-hardening',
    number: 418,
    repo: 'acme-cloud/billing-api',
    title: 'feat(auth): add invoice lookup endpoint & session middleware',
    author: 'maya-chen',
    branch: 'feat/invoice-session -> main',
    createdAt: '14 mins ago',
    repoContext: [
      {
        source: 'src/db/postgresPool.ts',
        title: 'PostgreSQL Parameterized Query Wrapper',
        snippet: 'db.query(sqlText, params) enforces prepared statement bindings across all billing tables.',
      },
      {
        source: 'src/middleware/corsConfig.ts',
        title: 'Strict Origin Allowlist Policy',
        snippet: 'Only production domains in ALLOWED_ORIGINS may receive credentialed API responses.',
      },
    ],
    files: [
      {
        filename: 'src/routes/invoices.ts',
        status: 'modified',
        additions: 14,
        deletions: 2,
        patch: `@@ -18,6 +18,18 @@ export async function getInvoiceByCustomer(req, res) {
   const { customerId, includePending } = req.query;
+  const apiSecret = 'sk_live_98a7f61e23c45d67890abcd';
+  console.log('Fetching invoice for customer:', customerId, apiSecret);
+
+  const rows = await db.query(\`SELECT * FROM invoices WHERE customer_id = '\${customerId}'\`);
+  if (!rows.length) {
+    return res.status(404).json({ error: 'Invoice not found' });
+  }
+
+  res.setHeader('Access-Control-Allow-Origin', '*');
+  const lineItems = [];
+  for (const inv of rows) {
+    const detail = await db.query(\`SELECT * FROM invoice_items WHERE invoice_id = \${inv.id}\`);
+    lineItems.push(detail);
+  }
   return res.json({ rows, lineItems, includePending });
 }`,
      },
      {
        filename: 'src/utils/invoiceHtml.tsx',
        status: 'modified',
        additions: 6,
        deletions: 1,
        patch: `@@ -9,7 +9,12 @@ export function InvoiceBanner({ customerNote }) {
-  return <p className="note">{customerNote}</p>;
+  // @ts-ignore allow raw markdown preview
+  return (
+    <div
+      className="note"
+      dangerouslySetInnerHTML={{ __html: customerNote }}
+    />
+  );
 }`,
      },
    ],
  },
  {
    id: 'pr-react-stream',
    number: 509,
    repo: 'acme-cloud/realtime-console',
    title: 'fix(telemetry): stream live metrics & poll health status',
    author: 'liam-patel',
    branch: 'fix/telemetry-poller -> main',
    createdAt: '42 mins ago',
    repoContext: [
      {
        source: 'src/hooks/useAbortableFetch.ts',
        title: 'Shared Hook Abort & Status Guard',
        snippet: 'Always check res.ok before json() and clear timers/controllers inside useEffect cleanup.',
      },
    ],
    files: [
      {
        filename: 'src/hooks/useClusterMetrics.ts',
        status: 'modified',
        additions: 13,
        deletions: 1,
        patch: `@@ -12,6 +12,18 @@ export function useClusterMetrics(clusterId) {
   const [metrics, setMetrics] = useState(null);
   useEffect(() => {
+    const timer = setInterval(async () => {
+      const res = await fetch(\`/api/clusters/\${clusterId}/metrics\`);
+      const payload = await res.json();
+      setMetrics(payload);
+    }, 2500);
+
+    try {
+      localStorage.setItem('lastCluster', clusterId);
+    } catch (err) {}
   }, [clusterId]);
   return metrics;
 }`,
      },
    ],
  },
  {
    id: 'pr-rag-worker',
    number: 612,
    repo: 'acme-cloud/vector-indexer',
    title: 'perf(indexer): chunk repository files cleanly before upsert',
    author: 'nina-kovacs',
    branch: 'perf/chunk-upsert -> main',
    createdAt: '2 hours ago',
    repoContext: [
      {
        source: 'src/vectors/pineconeClient.ts',
        title: 'Batch Vector Upsert Guidelines',
        snippet: 'Upsert batches of up to 100 chunks per HTTP call using deterministic SHA-256 vector IDs.',
      },
    ],
    files: [
      {
        filename: 'src/workers/chunkBatcher.ts',
        status: 'added',
        additions: 16,
        deletions: 0,
        patch: `@@ -0,0 +1,16 @@
+export function createBalancedChunks(text: string, maxChars = 800): string[] {
+  const lines = text.split('\\n');
+  const chunks: string[] = [];
+  let buffer = '';
+  for (const line of lines) {
+    if (buffer.length + line.length > maxChars && buffer.length > 0) {
+      chunks.push(buffer.trim());
+      buffer = '';
+    }
+    buffer += line + '\\n';
+  }
+  if (buffer.trim()) chunks.push(buffer.trim());
+  return chunks;
+}`,
      },
    ],
  },
];
