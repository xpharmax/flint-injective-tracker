'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Activity, BarChart3, Blocks, Bot, Check, Copy, ExternalLink, Fingerprint, Gauge, Search, ShieldCheck, Sparkles, WalletCards } from 'lucide-react';

type WalletProfile = {
  address: string; mode: 'live' | 'demo'; network: string; updatedAt: string;
  summary: { balanceHype: string; transactionCount: number; firstSeen: string; activeDays: number };
  intelligence: { score: number; confidence: 'low' | 'medium' | 'high'; archetype: string; riskBand: string };
  metrics: Array<{ label: string; value: string; detail: string; tone: 'positive' | 'neutral' | 'warning' }>;
  labels: Array<{ name: string; confidence: number; evidence: string }>;
  signals: Array<{ title: string; detail: string; time: string; tone: 'positive' | 'neutral' | 'warning' }>;
};

const sampleAddress = '0x4f2A8b72A3ef2D88cF85b4737B3Aa1C91d6F8c20';

function Logo() { return <div className="brand-mark" aria-hidden="true"><span /><span /><span /></div>; }
function scoreClass(score: number) { return score >= 75 ? 'score-high' : score >= 50 ? 'score-medium' : 'score-low'; }

export default function Home() {
  const [address, setAddress] = useState(sampleAddress);
  const [profile, setProfile] = useState<WalletProfile | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [copied, setCopied] = useState(false);

  async function loadProfile(candidate: string) {
    setStatus('loading');
    try {
      const response = await fetch(`/api/wallet/${candidate}`);
      if (!response.ok) throw new Error('profile unavailable');
      setProfile((await response.json()) as WalletProfile);
      setStatus('ready');
    } catch { setStatus('error'); }
  }

  useEffect(() => { void loadProfile(sampleAddress); }, []);
  function inspectWallet(event: FormEvent) {
    event.preventDefault();
    const candidate = address.trim();
    if (/^0x[a-fA-F0-9]{40}$/.test(candidate)) void loadProfile(candidate); else setStatus('error');
  }
  async function copyAddress() {
    if (!profile) return;
    await navigator.clipboard?.writeText(profile.address);
    setCopied(true); window.setTimeout(() => setCopied(false), 1400);
  }
  const shortAddress = profile ? `${profile.address.slice(0, 8)}…${profile.address.slice(-6)}` : 'Loading…';

  return <main className="app-shell">
    <aside className="sidebar">
      <a className="wordmark" href="#top" aria-label="Flint home"><Logo /><span>flint</span></a>
      <nav aria-label="Primary navigation">
        <a className="nav-link active" href="#overview"><Gauge size={18} />Intelligence</a>
        <a className="nav-link" href="#signals"><Activity size={18} />Signals</a>
        <a className="nav-link" href="#labels"><Fingerprint size={18} />Labels</a>
      </nav>
      <div className="sidebar-bottom"><div className="privacy-card"><ShieldCheck size={18} /><div><strong>Evidence first</strong><span>Every label shows its basis.</span></div></div><span className="network-note">Built for Elysium × HyperCore</span></div>
    </aside>

    <section className="workspace" id="top">
      <header className="topbar"><div><p className="eyebrow">Wallet intelligence protocol</p><h1>Know the wallet behind the trade.</h1></div><span className="live-pill"><i />Elysium preview</span></header>
      <div className="content">
        <form className="wallet-search" onSubmit={inspectWallet}><Search size={19} aria-hidden="true" /><label className="sr-only" htmlFor="wallet-address">EVM wallet address</label><input id="wallet-address" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Enter a 0x wallet address" spellCheck={false} /><button type="submit">Analyze wallet</button></form>
        {status === 'error' && <div className="error-banner">Enter a valid 42-character EVM address and try again.</div>}
        {profile && <>
          <section className="wallet-heading" id="overview"><div className="wallet-id"><div className="wallet-avatar"><WalletCards size={20} /></div><div><span>Wallet profile</span><button onClick={copyAddress}>{shortAddress}{copied ? <Check size={14} /> : <Copy size={14} />}</button></div></div><div className="provenance"><span className={profile.mode}>{profile.mode === 'live' ? 'Live RPC' : 'Demo dataset'}</span><small>Updated {new Date(profile.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div></section>
          <section className="hero-grid">
            <article className="score-card"><div className="score-copy"><p className="eyebrow">Transparent reputation</p><h2>Wallet intelligence score</h2><p>Behavioral quality across performance, risk, activity, and execution. The component evidence stays visible—no black box.</p><div className="archetype"><Sparkles size={16} /><div><span>Likely archetype</span><strong>{profile.intelligence.archetype}</strong></div></div></div><div className={`score-ring ${scoreClass(profile.intelligence.score)}`} style={{ '--score': `${profile.intelligence.score * 3.6}deg` } as React.CSSProperties}><div><strong>{profile.intelligence.score}</strong><span>/ 100</span></div></div></article>
            <div className="stat-stack"><article className="stat-card"><div><span>Native balance</span><strong>{profile.summary.balanceHype} HYPE</strong><small>{profile.network}</small></div><div className="stat-icon violet"><Blocks size={20} /></div></article><article className="stat-card"><div><span>Risk band</span><strong>{profile.intelligence.riskBand}</strong><small>{profile.intelligence.confidence} confidence</small></div><div className="stat-icon mint"><ShieldCheck size={20} /></div></article></div>
          </section>
          {profile.mode === 'demo' && <div className="data-notice"><Bot size={17} /><div><strong>Product preview</strong><span>Behavioral metrics use a deterministic demo profile. Connect an Elysium RPC and indexer before using them for decisions.</span></div></div>}
          <section className="metric-grid" aria-label="Wallet metrics">{profile.metrics.map((metric) => <article className="metric-card" key={metric.label}><span>{metric.label}</span><strong className={metric.tone}>{metric.value}</strong><small>{metric.detail}</small></article>)}</section>
          <section className="lower-grid">
            <article className="panel" id="signals"><div className="panel-title"><div><p className="eyebrow">Event stream</p><h2>Recent signals</h2></div><Activity size={17} /></div><div className="signal-list">{profile.signals.map((signal) => <div className="signal-row" key={signal.title}><i className={signal.tone} /><div><strong>{signal.title}</strong><span>{signal.detail}</span></div><time>{signal.time}</time></div>)}</div></article>
            <article className="panel" id="labels"><div className="panel-title"><div><p className="eyebrow">Explainable classification</p><h2>Wallet labels</h2></div><Fingerprint size={17} /></div><div className="label-list">{profile.labels.map((label) => <div className="label-row" key={label.name}><div><strong>{label.name}</strong><span>{label.evidence}</span></div><div className="confidence"><b>{label.confidence}%</b><span><i style={{ width: `${label.confidence}%` }} /></span></div></div>)}</div></article>
          </section>
          <section className="protocol-strip"><div><BarChart3 size={20} /><div><p className="eyebrow">Composable by design</p><h2>One profile. Every Elysium application.</h2></div></div><p>Explorer widgets, alert feeds, API responses, and versioned on-chain attestations share the same evidence model.</p><a href="https://elysium.kinetiq.xyz/docs" target="_blank" rel="noreferrer">Elysium docs <ExternalLink size={14} /></a></section>
        </>}
        {status === 'loading' && <div className="loading-state"><span /><p>Building wallet profile…</p></div>}
      </div>
    </section>
  </main>;
}
