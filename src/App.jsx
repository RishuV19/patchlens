import { useEffect, useState } from 'react';
import LandingPage from './components/LandingPage';
import ReviewWorkbench from './components/ReviewWorkbench';
import { SAMPLE_PRS } from './lib/samplePRs';

export default function App() {
  const [view, setView] = useState(() => (window.location.hash === '#workbench' ? 'workbench' : 'landing'));
  const [theme, setTheme] = useState(() => localStorage.getItem('pl_theme') || 'dark');
  const [activePr, setActivePr] = useState(() => SAMPLE_PRS[0]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [config, setConfig] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('pl_config') || '{}');
    } catch {
      return {};
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('pl_theme', theme);
  }, [theme]);

  useEffect(() => {
    const onHash = () => setView(window.location.hash === '#workbench' ? 'workbench' : 'landing');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const enterWorkbench = (pr) => {
    if (pr) setActivePr(pr);
    window.location.hash = '#workbench';
    setView('workbench');
    setLiveError('');
  };

  const exitToLanding = () => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setView('landing');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleLoadLivePr = async (rawRef) => {
    setLiveLoading(true);
    setLiveError('');
    try {
      const headers = {};
      if (config.githubToken) headers['X-GitHub-Token'] = config.githubToken;
      const resp = await fetch(`/api/pr?url=${encodeURIComponent(rawRef)}`, { headers });
      const data = await resp.json();
      if (!resp.ok) {
        setLiveError(data.error || `Failed to load GitHub PR (${resp.status}).`);
        return;
      }
      if (!data.files?.length) {
        setLiveError('PR loaded, but GitHub returned zero text file patches (binary-only or oversized PR).');
        return;
      }
      enterWorkbench(data);
    } catch (err) {
      setLiveError(err?.message || 'Network error reaching /api/pr.');
    } finally {
      setLiveLoading(false);
    }
  };

  const handleSaveConfig = (next) => {
    setConfig(next);
    localStorage.setItem('pl_config', JSON.stringify(next));
  };

  if (view === 'landing') {
    return (
      <LandingPage
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenSamplePr={(pr) => enterWorkbench(pr)}
        onLoadLivePr={handleLoadLivePr}
        liveLoading={liveLoading}
        liveError={liveError}
      />
    );
  }

  return (
    <ReviewWorkbench
      pr={activePr}
      onSetPr={setActivePr}
      onLoadLivePr={handleLoadLivePr}
      liveLoading={liveLoading}
      liveError={liveError}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      config={config}
      onSaveConfig={handleSaveConfig}
      onExitToLanding={exitToLanding}
    />
  );
}
