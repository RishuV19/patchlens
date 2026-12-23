import { useState } from 'react';
import { Database, KeyRound, X } from 'lucide-react';

export default function SettingsModal({ open, config, onSave, onClose }) {
  const [githubToken, setGithubToken] = useState(config.githubToken || '');
  const [pineconeHost, setPineconeHost] = useState(config.pineconeHost || '');
  const [pineconeKey, setPineconeKey] = useState(config.pineconeKey || '');
  const [pineconeNs, setPineconeNs] = useState(config.pineconeNs || 'default');

  if (!open) return null;

  return (
    <div className="pl-modal-backdrop" role="dialog" aria-modal="true" aria-label="Integrations Settings">
      <div className="pl-modal">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 15 }}>
            <Database size={16} style={{ color: 'var(--cyan)' }} /> Vector &amp; GitHub Connections
          </strong>
          <button type="button" className="pl-icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={14} />
          </button>
        </div>

        <p style={{ margin: 0, color: 'var(--text-dim)', lineHeight: 1.5 }}>
          PatchLens runs its hybrid 128-dim vector engine locally with zero keys. Add optional
          Pinecone or GitHub credentials below for private repos or live Pinecone index queries.
        </p>

        <label>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <KeyRound size={12} /> GitHub Personal Access Token (optional, higher rate limits)
          </span>
          <input
            id="pl-gh-token"
            name="githubToken"
            type="password"
            placeholder="ghp_..."
            value={githubToken}
            onChange={(e) => setGithubToken(e.target.value)}
          />
        </label>

        <label>
          <span>Pinecone Index Host (optional)</span>
          <input
            id="pl-pc-host"
            name="pineconeHost"
            type="text"
            placeholder="my-repo-index-abc123.svc.aped-1234.pinecone.io"
            value={pineconeHost}
            onChange={(e) => setPineconeHost(e.target.value)}
          />
        </label>

        <label>
          <span>Pinecone API Key (optional)</span>
          <input
            id="pl-pc-key"
            name="pineconeKey"
            type="password"
            placeholder="pcsk_..."
            value={pineconeKey}
            onChange={(e) => setPineconeKey(e.target.value)}
          />
        </label>

        <label>
          <span>Pinecone Namespace</span>
          <input
            id="pl-pc-ns"
            name="pineconeNs"
            type="text"
            value={pineconeNs}
            onChange={(e) => setPineconeNs(e.target.value)}
          />
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="pl-btn-outline sm" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="pl-btn-primary sm"
            onClick={() => {
              onSave({ githubToken, pineconeHost, pineconeKey, pineconeNs });
              onClose();
            }}
          >
            Save Configuration
          </button>
        </div>
      </div>
    </div>
  );
}
