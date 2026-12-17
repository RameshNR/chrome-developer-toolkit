/// <reference types="chrome" />
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { activeTab, getPageAccess } from './lib/chrome';
import { MousePointer2, Workflow, PanelRightOpen, AlertCircle, ExternalLink, FormInput, Network, ChevronRight, ShieldCheck, Globe } from 'lucide-react';
import './ui/styles.css';

type Action = { key: string; icon: React.ReactNode; title: string; hint: string; page: string; pageAction?: 'pick' | 'record' };
const ACTIONS: Action[] = [
  { key: 'pick', icon: <MousePointer2 size={17}/>, title: 'Pick an element', hint: 'Hover and click to inspect it', page: 'Elements', pageAction: 'pick' },
  { key: 'fill', icon: <FormInput size={17}/>, title: 'Fill a form', hint: 'Use a saved test-data profile', page: 'Form & Data Manager' },
  { key: 'record', icon: <Workflow size={17}/>, title: 'Record a workflow', hint: 'Capture clicks and typing to replay', page: 'Workflow Automation', pageAction: 'record' },
  { key: 'network', icon: <Network size={17}/>, title: 'Watch network requests', hint: 'Payloads and responses', page: 'Network & API Tools' },
];

function Popup() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [host, setHost] = useState('');
  const [tabId, setTabId] = useState<number | undefined>();
  const version = (() => { try { return chrome.runtime.getManifest().version; } catch { return ''; } })();

  useEffect(() => { void activeTab().then(t => { setTabId(t?.id); try { const u = new URL(t?.url || ''); setHost(/^https?:$/.test(u.protocol) ? u.host : ''); } catch { setHost(''); } }).catch(() => setHost('')); }, []);

  const open = (a: Action) => {
    setError('');
    setBusy(true);
    // Made directly in the click handler to keep Chrome's user-gesture requirement.
    // Only for this tab: other tabs don't show the panel.
    const optionsPromise = chrome.sidePanel.setOptions({ tabId, path: `index.html?tool=${encodeURIComponent(a.page)}`, enabled: true });
    const panelPromise = tabId !== undefined ? chrome.sidePanel.open({ tabId }) : chrome.sidePanel.open({ windowId: chrome.windows.WINDOW_ID_CURRENT });
    void (async () => {
      try {
        await Promise.all([optionsPromise, panelPromise]);
        if (a.pageAction) {
          const tab = await activeTab();
          const access = await getPageAccess(tab);
          if (!access.ok) { setError(access.message); return; }
          await chrome.tabs.sendMessage(access.tabId, { type: 'DEVTOOLKIT_ACTION', action: a.pageAction });
        }
        window.close();
      } catch (e) {
        setError(String(e instanceof Error ? e.message : e));
      } finally {
        setBusy(false);
      }
    })();
  };

  const openWorkspace = () => {
    void chrome.sidePanel.setOptions({ tabId, path: 'index.html', enabled: true });
    void (tabId !== undefined ? chrome.sidePanel.open({ tabId }) : chrome.sidePanel.open({ windowId: chrome.windows.WINDOW_ID_CURRENT }));
    window.close();
  };

  return (
    <main className="popup popup2">
      <header className="popup2-head">
        <img src="/icons/icon-48.png" width={28} height={28} alt=""/>
        <div className="popup2-title"><b>DevToolkit</b><span>Web developer tools</span></div>
        {version && <span className="popup2-ver">v{version}</span>}
      </header>

      <div className={`popup2-site ${host ? '' : 'off'}`}>
        <Globe size={13}/>{host ? <><span>Working on</span><code title={host}>{host}</code></> : <span>Open a website to use the page tools</span>}
      </div>

      <nav className="popup2-list" aria-label="Quick actions">
        {ACTIONS.map(a => (
          <button key={a.key} className="popup2-item" disabled={busy || (!host && !!a.pageAction)} onClick={() => open(a)}>
            <span className="popup2-ic">{a.icon}</span>
            <span className="popup2-txt"><b>{a.title}</b><small>{a.hint}</small></span>
            <ChevronRight size={15} className="popup2-chev"/>
          </button>
        ))}
      </nav>

      {error && (
        <div className="popup-error" role="alert">
          <div className="popup-error-title"><AlertCircle size={15}/> Can't reach this page</div>
          <p>{error}</p>
          <small>DevToolkit works on regular http:// and https:// websites. Chrome blocks its own pages and other extensions.</small>
          <a href="https://example.com" target="_blank" rel="noreferrer"><ExternalLink size={12}/> Open a test website</a>
        </div>
      )}

      <button className="primary popup2-open" onClick={openWorkspace}><PanelRightOpen size={16}/> Open DevToolkit</button>
      <footer className="popup2-foot"><ShieldCheck size={13}/> Your data stays in this browser</footer>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Popup/>);
