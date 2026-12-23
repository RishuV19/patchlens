/**
 * Parses common GitHub PR URL or shorthand formats:
 * - https://github.com/owner/repo/pull/123
 * - github.com/owner/repo/pull/123
 * - owner/repo#123
 */
export function parseGitHubPrRef(input = '') {
  const raw = String(input || '').trim();
  if (!raw) return null;

  const urlMatch = raw.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/pull\/(\d+)/i);
  if (urlMatch) {
    return { owner: urlMatch[1], repo: urlMatch[2], pullNumber: Number(urlMatch[3]) };
  }

  const shortMatch = raw.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)$/);
  if (shortMatch) {
    return { owner: shortMatch[1], repo: shortMatch[2], pullNumber: Number(shortMatch[3]) };
  }

  return null;
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-GitHub-Token');
  res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method Not Allowed. Use GET.' });
    return;
  }

  const urlObj = new URL(req.url || '/', 'http://localhost');
  const prInput = urlObj.searchParams.get('url') || '';
  const parsed = parseGitHubPrRef(prInput);

  if (!parsed) {
    sendJson(res, 400, {
      error: 'Invalid GitHub PR reference. Expected https://github.com/owner/repo/pull/123 or owner/repo#123.',
    });
    return;
  }

  const token =
    req.headers?.['x-github-token'] ||
    (typeof process !== 'undefined' ? process.env.GITHUB_TOKEN : '') ||
    '';

  const headers = {
    Accept: 'application/vnd.github.v3+json',
    'User-Agent': 'PatchLens-AI-Code-Reviewer/1.0',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const base = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/pulls/${parsed.pullNumber}`;

  try {
    const [prResp, filesResp] = await Promise.all([
      fetch(base, { headers }),
      fetch(`${base}/files?per_page=30`, { headers }),
    ]);

    if (!prResp.ok) {
      const detail = await prResp.text().catch(() => '');
      sendJson(res, prResp.status, {
        error: `GitHub API returned ${prResp.status} while loading PR #${parsed.pullNumber}.`,
        detail: detail.slice(0, 220),
      });
      return;
    }

    const prData = await prResp.json();
    const rawFiles = filesResp.ok ? await filesResp.json() : [];

    const normalizedFiles = (Array.isArray(rawFiles) ? rawFiles : [])
      .filter((f) => typeof f.patch === 'string' && f.patch.length > 0)
      .slice(0, 25)
      .map((f) => ({
        filename: f.filename,
        status: f.status || 'modified',
        additions: Number(f.additions || 0),
        deletions: Number(f.deletions || 0),
        patch: f.patch,
      }));

    sendJson(res, 200, {
      id: `gh-${parsed.owner}-${parsed.repo}-${parsed.pullNumber}`,
      number: prData.number || parsed.pullNumber,
      repo: `${parsed.owner}/${parsed.repo}`,
      title: prData.title || `Pull Request #${parsed.pullNumber}`,
      author: prData.user?.login || 'github-contributor',
      branch: `${prData.head?.ref || 'feature'} -> ${prData.base?.ref || 'main'}`,
      createdAt: prData.updated_at || prData.created_at || new Date().toISOString(),
      htmlUrl: prData.html_url || `https://github.com/${parsed.owner}/${parsed.repo}/pull/${parsed.pullNumber}`,
      files: normalizedFiles,
    });
  } catch (err) {
    sendJson(res, 502, {
      error: 'Failed to reach GitHub API.',
      detail: err?.message || 'Unknown upstream error',
    });
  }
}
