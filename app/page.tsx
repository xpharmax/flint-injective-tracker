'use client';

import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowDownLeft, ArrowUpRight, Bell, Check, Copy, ExternalLink, Eye, LayoutDashboard, Search, Send, Settings, ShieldCheck, Sparkles, WalletCards } from 'lucide-react';

const sampleAddress = 'inj1zruaamrps5fyv28xw8jzn5lsl9xscgqljpg89l';
const assets = [
  { symbol: 'INJ', name: 'Injective', amount: '263.84', value: '$6,912.61', change: '+4.8%', color: '#9b87ff' },
  { symbol: 'USDT', name: 'Tether', amount: '1,842.20', value: '$1,842.20', change: '+0.1%', color: '#26a17b' },
  { symbol: 'HDRO', name: 'Hydro', amount: '12,450.00', value: '$613.08', change: '-2.4%', color: '#9a8cff' },
  { symbol: 'TIA', name: 'Celestia', amount: '41.06', value: '$338.75', change: '+1.9%', color: '#7c64ff' },
];
const recentActivity = [
  { type: 'Received', asset: '+12.50 INJ', detail: 'From inj1…9k2p', time: '8 min ago', incoming: true },
  { type: 'Swap', asset: '250 USDT → 9.54 INJ', detail: 'Helix', time: '2 hr ago', incoming: false },
  { type: 'Sent', asset: '-75.00 USDT', detail: 'To inj1…4m8q', time: 'Yesterday', incoming: false },
];

function Logo() {
  return <div className="brand-mark" aria-hidden="true"><span /><span /><span /></div>;
}

export default function Home() {
  const [address, setAddress] = useState(sampleAddress);
  const [trackedAddress, setTrackedAddress] = useState(sampleAddress);
  const [copied, setCopied] = useState(false);
  const [telegramStatus, setTelegramStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const shortAddress = useMemo(() => `${trackedAddress.slice(0, 8)}…${trackedAddress.slice(-5)}`, [trackedAddress]);

  function trackWallet(event: React.FormEvent) {
    event.preventDefault();
    if (/^inj1[a-z0-9]{20,}$/.test(address.trim())) setTrackedAddress(address.trim());
  }

  async function copyAddress() {
    await navigator.clipboard?.writeText(trackedAddress);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  async function testTelegram() {
    setTelegramStatus('sending');
    const response = await fetch('/api/telegram/test', { method: 'POST' });
    setTelegramStatus(response.ok ? 'sent' : 'error');
  }

  useEffect(() => {
    const modelContext = (document as Document & {
      modelContext?: { registerTool: (tool: unknown, options?: { signal?: AbortSignal }) => void | Promise<void> };
    }).modelContext;
    if (!modelContext?.registerTool) return;
    const lifecycle = new AbortController();
    void Promise.resolve(modelContext.registerTool({
      name: 'track_injective_wallet',
      title: 'Track Injective wallet',
      description: 'Set the Injective address shown in the read-only wallet tracker.',
      inputSchema: { type: 'object', properties: { address: { type: 'string', pattern: '^inj1[a-z0-9]{20,}$' } }, required: ['address'], additionalProperties: false },
      annotations: { readOnlyHint: false, untrustedContentHint: false },
      execute(input: unknown) {
        const candidate = typeof input === 'object' && input !== null && 'address' in input ? String(input.address).trim() : '';
        if (!/^inj1[a-z0-9]{20,}$/.test(candidate)) throw new Error('Enter a valid Injective address beginning with inj1.');
        setAddress(candidate);
        setTrackedAddress(candidate);
        return { address: candidate, status: 'tracking' };
      },
    }, { signal: lifecycle.signal })).catch(() => undefined);
    return () => lifecycle.abort();
  }, []);

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="wordmark" href="#top" aria-label="Flint home"><Logo /><span>flint</span></a>
        <nav aria-label="Primary navigation">
          <a className="nav-link active" href="#overview"><LayoutDashboard size={18} />Overview</a>
          <a className="nav-link" href="#assets"><WalletCards size={18} />Assets</a>
          <a className="nav-link" href="#activity"><Activity size={18} />Activity</a>
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-card"><ShieldCheck size={18} /><div><strong>Read-only by design</strong><span>No keys. No signing.</span></div></div>
          <a className="nav-link" href="#settings"><Settings size={18} />Settings</a>
        </div>
      </aside>

      <section className="workspace" id="top">
        <header className="topbar">
          <div><p className="eyebrow">Injective mainnet</p><h1>Wallet overview</h1></div>
          <div className="top-actions"><button className="icon-button" aria-label="Telegram alerts"><Bell size={18} /></button><span className="live-pill"><i />Live</span></div>
        </header>

        <div className="content">
          <form className="wallet-search" onSubmit={trackWallet}>
            <Search size={19} aria-hidden="true" />
            <label className="sr-only" htmlFor="wallet-address">Injective wallet address</label>
            <input id="wallet-address" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Paste an inj1… wallet address" spellCheck={false} />
            <button type="submit">Track wallet</button>
          </form>

          <section className="wallet-heading" id="overview">
            <div className="wallet-id"><div className="wallet-avatar"><Eye size={20} /></div><div><span>Tracking wallet</span><button onClick={copyAddress}>{shortAddress}{copied ? <Check size={14} /> : <Copy size={14} />}</button></div></div>
            <a href={`https://explorer.injective.network/account/${trackedAddress}`} target="_blank" rel="noreferrer">View explorer <ExternalLink size={14} /></a>
          </section>

          <section className="hero-grid">
            <article className="balance-card">
              <div className="card-label"><span>Total portfolio value</span><span className="gain">+3.72% <small>24h</small></span></div>
              <strong className="portfolio-value">$9,706.64</strong>
              <div className="chart" aria-label="Portfolio value increased over the last seven days">
                <svg viewBox="0 0 700 170" role="img"><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8b5cf6" stopOpacity=".36"/><stop offset="100%" stopColor="#8b5cf6" stopOpacity="0"/></linearGradient></defs><path className="area" d="M0 138 C75 135 82 105 145 112 S226 131 282 88 S376 114 425 71 S501 80 550 43 S630 55 700 15 L700 170 L0 170Z"/><path className="line" d="M0 138 C75 135 82 105 145 112 S226 131 282 88 S376 114 425 71 S501 80 550 43 S630 55 700 15"/></svg>
                <div className="chart-labels"><span>Oct 22</span><span>Oct 24</span><span>Oct 26</span><span>Today</span></div>
              </div>
            </article>
            <div className="stat-stack">
              <article className="stat-card"><div><span>Available balance</span><strong>$8,201.13</strong></div><div className="stat-icon mint"><WalletCards size={20} /></div></article>
              <article className="stat-card"><div><span>Staked value</span><strong>$1,505.51</strong><small>57.49 INJ</small></div><div className="stat-icon violet"><Sparkles size={20} /></div></article>
            </div>
          </section>

          <section className="lower-grid">
            <article className="panel" id="assets"><div className="panel-title"><div><p className="eyebrow">Portfolio</p><h2>Assets</h2></div><button>View all</button></div><div className="asset-list">{assets.map((asset) => <div className="asset-row" key={asset.symbol}><div className="token" style={{ background: asset.color }}>{asset.symbol.slice(0, 1)}</div><div className="asset-name"><strong>{asset.symbol}</strong><span>{asset.name}</span></div><div className="asset-amount"><strong>{asset.amount}</strong><span>{asset.symbol}</span></div><div className="asset-value"><strong>{asset.value}</strong><span className={asset.change.startsWith('-') ? 'loss' : 'gain'}>{asset.change}</span></div></div>)}</div></article>
            <article className="panel" id="activity"><div className="panel-title"><div><p className="eyebrow">Transactions</p><h2>Recent activity</h2></div><button>View all</button></div><div className="activity-list">{recentActivity.map((item, index) => <div className="activity-row" key={index}><div className={`activity-icon ${item.incoming ? 'incoming' : ''}`}>{item.incoming ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}</div><div><strong>{item.type}</strong><span>{item.detail}</span></div><div className="activity-value"><strong>{item.asset}</strong><span>{item.time}</span></div></div>)}</div></article>
          </section>

          <section className="telegram-panel" id="settings">
            <div className="telegram-icon"><Send size={21} /></div>
            <div><p className="eyebrow">Alert delivery · connected</p><h2>Telegram notifications</h2><span>New wallet transactions are checked every five seconds and sent straight to your private Telegram chat.</span></div>
            <div className="alert-tags"><span>Transfers</span><span>Balance</span><span>Large moves</span></div>
            <button onClick={testTelegram} disabled={telegramStatus === 'sending'}>{telegramStatus === 'sending' ? 'Sending…' : telegramStatus === 'sent' ? 'Test sent' : telegramStatus === 'error' ? 'Connect bot first' : 'Send test alert'}</button>
          </section>
        </div>
      </section>
    </main>
  );
}
