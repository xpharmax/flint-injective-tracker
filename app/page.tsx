'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  Check,
  Clock3,
  Copy,
  ExternalLink,
  LayoutDashboard,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  WalletCards,
} from 'lucide-react';

type WalletStatus = {
  address: string;
  initialized: boolean;
  lastCheckedAt: string | null;
  seenTransactions: number;
};

type MonitorStatus = {
  ok: boolean;
  telegramConnected: boolean;
  intervalSeconds: number;
  wallets: WalletStatus[];
};

function Logo() {
  return <div className="brand-mark" aria-hidden="true"><span /><span /><span /></div>;
}

function shortAddress(address: string) {
  return `${address.slice(0, 10)}…${address.slice(-7)}`;
}

function relativeTime(value: string | null) {
  if (!value) return 'Waiting for first cloud check';
  const timestamp = timestampMs(value);
  if (!Number.isFinite(timestamp)) return 'Recently';
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (seconds < 90) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  return `${Math.floor(seconds / 3600)}h ago`;
}

function timestampMs(value: string) {
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  return new Date(normalized).getTime();
}

export default function Home() {
  const [monitor, setMonitor] = useState<MonitorStatus | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [copied, setCopied] = useState<string | null>(null);
  const [telegramStatus, setTelegramStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const refresh = useCallback(async () => {
    setStatus((current) => current === 'ready' ? 'ready' : 'loading');
    try {
      const response = await fetch('/api/monitor/status', { cache: 'no-store' });
      if (!response.ok) throw new Error('status unavailable');
      setMonitor((await response.json()) as MonitorStatus);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function copyAddress(address: string) {
    await navigator.clipboard?.writeText(address);
    setCopied(address);
    window.setTimeout(() => setCopied(null), 1400);
  }

  async function testTelegram() {
    setTelegramStatus('sending');
    try {
      const response = await fetch('/api/telegram/test', {
        method: 'POST',
        headers: { 'x-flint-test': '1' },
      });
      setTelegramStatus(response.ok ? 'sent' : 'error');
    } catch {
      setTelegramStatus('error');
    }
  }

  const activeWallets = monitor?.wallets.filter((wallet) => wallet.initialized).length ?? 0;
  const latestCheck = monitor?.wallets.map((wallet) => wallet.lastCheckedAt).filter((value): value is string => Boolean(value)).sort().at(-1) ?? null;
  const isFresh = Boolean(latestCheck && Date.now() - timestampMs(latestCheck) <= (monitor?.intervalSeconds ?? 60) * 3_000);
  const monitorLabel = status === 'loading' ? 'Checking cloud' : status === 'error' || !isFresh ? 'Needs attention' : 'Cloud active';

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="wordmark" href="#top" aria-label="Flint home"><Logo /><span>flint</span></a>
        <nav aria-label="Primary navigation">
          <a className="nav-link active" href="#overview"><LayoutDashboard size={18} />Overview</a>
          <a className="nav-link" href="#wallets"><WalletCards size={18} />Wallets</a>
          <a className="nav-link" href="#alerts"><Bell size={18} />Alerts</a>
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-card"><ShieldCheck size={18} /><div><strong>Read-only by design</strong><span>No keys. No signing.</span></div></div>
          <a className="nav-link" href="#alerts"><Settings size={18} />Settings</a>
        </div>
      </aside>

      <section className="workspace" id="top">
        <header className="topbar">
          <div><p className="eyebrow">Injective mainnet</p><h1>Wallet alert monitor</h1></div>
          <div className="top-actions">
            <button className="icon-button" onClick={() => void refresh()} aria-label="Refresh status"><RefreshCw size={17} /></button>
            <span className={`live-pill ${status === 'error' || (status === 'ready' && !isFresh) ? 'offline' : ''}`}><i />{monitorLabel}</span>
          </div>
        </header>

        <div className="content" id="overview">
          <section className="intro-row">
            <div><p className="eyebrow">24/7 transaction alerts</p><h2>Both wallets. One quiet, reliable watch.</h2><p>Flint checks Injective every minute and sends new transaction alerts directly to your Telegram.</p></div>
            <a href="https://explorer.injective.network/" target="_blank" rel="noreferrer">Open explorer <ExternalLink size={14} /></a>
          </section>

          {status === 'error' && <div className="error-banner">Live status could not be loaded. The background monitor will retry automatically.</div>}

          <section className="summary-grid" aria-label="Monitor summary">
            <article className="summary-card"><div className="stat-icon purple"><Activity size={20} /></div><div><span>Monitor status</span><strong>{status === 'loading' ? 'Checking…' : status === 'error' || !isFresh ? 'Check needed' : 'Running'}</strong><small>Hosted continuously in the cloud</small></div></article>
            <article className="summary-card"><div className="stat-icon violet"><WalletCards size={20} /></div><div><span>Monitored wallets</span><strong>{monitor ? monitor.wallets.length : '—'}</strong><small>{activeWallets} initialized and protected</small></div></article>
            <article className="summary-card"><div className="stat-icon blue"><Clock3 size={20} /></div><div><span>Last successful scan</span><strong>{relativeTime(latestCheck)}</strong><small>Automatic checks every {monitor?.intervalSeconds ?? 60} seconds</small></div></article>
          </section>

          <section className="panel wallet-panel" id="wallets">
            <div className="panel-title"><div><p className="eyebrow">Configured watchlist</p><h2>Injective wallets</h2></div><span>{monitor?.wallets.length ?? 0} active</span></div>
            <div className="wallet-list">
              {monitor?.wallets.map((wallet, index) => (
                <article className="wallet-row" key={wallet.address}>
                  <div className="wallet-index">{String(index + 1).padStart(2, '0')}</div>
                  <div className="wallet-details"><strong>{shortAddress(wallet.address)}</strong><span>{wallet.address}</span></div>
                  <div className="wallet-health"><i className={wallet.initialized ? 'ready' : ''} /><div><strong>{wallet.initialized ? 'Monitoring' : 'Initializing'}</strong><span>Checked {relativeTime(wallet.lastCheckedAt)}</span></div></div>
                  <div className="wallet-actions">
                    <button onClick={() => void copyAddress(wallet.address)} aria-label={`Copy ${wallet.address}`}>{copied === wallet.address ? <Check size={15} /> : <Copy size={15} />}</button>
                    <a href={`https://explorer.injective.network/account/${wallet.address}`} target="_blank" rel="noreferrer" aria-label={`View ${wallet.address} on Injective Explorer`}><ExternalLink size={15} /></a>
                  </div>
                </article>
              ))}
              {status === 'loading' && <div className="loading-state"><span /><p>Reading live monitor status…</p></div>}
            </div>
          </section>

          <section className="telegram-panel" id="alerts">
            <div className="telegram-icon"><Send size={21} /></div>
            <div><p className="eyebrow">Alert delivery</p><h2>Telegram {monitor?.telegramConnected ? 'connected' : 'not connected'}</h2><span>Only newly observed transactions trigger a message. Existing history is used as the baseline.</span></div>
            <div className="alert-tags"><span>Incoming</span><span>Outgoing</span><span>Explorer link</span></div>
            <button onClick={() => void testTelegram()} disabled={telegramStatus === 'sending' || !monitor?.telegramConnected}>{telegramStatus === 'sending' ? 'Sending…' : telegramStatus === 'sent' ? 'Test sent ✓' : telegramStatus === 'error' ? 'Try again' : 'Send test alert'}</button>
          </section>
        </div>
      </section>
    </main>
  );
}
