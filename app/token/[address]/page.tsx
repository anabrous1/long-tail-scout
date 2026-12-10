'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { ScoredPool } from '@/lib/types';

interface DetailResponse {
  mode: string;
  scored: ScoredPool;
  topTraders: { address: string; volumeUsd: number; txCount: number }[];
}

const usd = (n: number | null) =>
  n == null ? '—' : n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M` : n >= 1_000 ? `$${(n / 1_000).toFixed(1)}k` : `$${n.toFixed(2)}`;
const pct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
const short = (a: string) => (a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

export default function TokenDetailPage() {
  const params = useParams<{ address: string }>();
  const address = params.address;
  const [data, setData] = useState<DetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/token/${address}`);
        if (!res.ok) throw new Error('Token detail unavailable');
        const json = await res.json();
        if (!cancelled) setData(json);
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Failed to load');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [address]);

  if (error) {
    return (
      <main className="wrap">
        <p><Link href="/">← Back to scan</Link></p>
        <p className="error">{error}</p>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="wrap">
        <p className="muted">Loading agent detail…</p>
      </main>
    );
  }

  const { scored, topTraders, mode } = data;
  const p = scored.pool;

  return (
    <main className="wrap">
      <p><Link href="/">← Back to scan</Link></p>
      <header className="topbar">
        <div>
          <h1>{p.name}</h1>
          <p className="muted small">
            Pool {short(p.poolAddress)} · mint {short(p.baseTokenMint)} · {p.dexId || 'unknown dex'} ·
            data mode: <strong>{mode}</strong>
          </p>
        </div>
        <div className="score-badge big">
          <span className="score-num">{scored.score}</span>
          <span className="score-grade">{scored.grade} · {scored.gradeLabel}</span>
        </div>
      </header>

      <section className="panel">
        <h2>Agent summary</h2>
        <p className="summary">{scored.summary}</p>
        {scored.riskFlags.length > 0 && (
          <ul className="flags">
            {scored.riskFlags.map((f) => (
              <li key={f}>⚠ {f}</li>
            ))}
          </ul>
        )}
        <dl className="breakdown wide">
          <div><dt>Price</dt><dd>{p.priceUsd != null ? `$${p.priceUsd}` : '—'}</dd></div>
          <div><dt>Liquidity (reserve)</dt><dd>{usd(p.reserveUsd)}</dd></div>
          <div><dt>FDV</dt><dd>{usd(p.fdvUsd)}</dd></div>
          <div><dt>Volume 1h</dt><dd>{usd(p.volumeH1Usd)}</dd></div>
          <div><dt>Volume 24h</dt><dd>{usd(p.volumeH24Usd)}</dd></div>
          <div><dt>Price change 1h</dt><dd>{pct(p.priceChangeH1Pct)}</dd></div>
          <div><dt>Price change 24h</dt><dd>{pct(p.priceChangeH24Pct)}</dd></div>
          <div><dt>Buys / sells 24h</dt><dd>{p.txH24.buys} / {p.txH24.sells}</dd></div>
          <div><dt>Traders 24h</dt><dd>{p.txH24.buyers + p.txH24.sellers}</dd></div>
          <div><dt>Pool created</dt><dd>{p.poolCreatedAt ? new Date(p.poolCreatedAt).toLocaleString() : '—'}</dd></div>
        </dl>
        <dl className="breakdown">
          <div><dt>Liquidity pts</dt><dd>{scored.breakdown.liquidity}/30</dd></div>
          <div><dt>Momentum pts</dt><dd>{scored.breakdown.momentum}/25</dd></div>
          <div><dt>Activity pts</dt><dd>{scored.breakdown.activity}/20</dd></div>
          <div><dt>Vol. health pts</dt><dd>{scored.breakdown.volumeHealth}/15</dd></div>
          <div><dt>Risk penalty</dt><dd>{scored.breakdown.riskPenalty}</dd></div>
        </dl>
      </section>

      <section className="panel">
        <h2>Top traders (CoinGecko)</h2>
        {topTraders.length === 0 ? (
          <p className="muted">No top-trader data returned for this token in the current data mode.</p>
        ) : (
          <table className="table">
            <thead>
              <tr><th>Wallet</th><th>Volume (USD)</th><th>Transactions</th></tr>
            </thead>
            <tbody>
              {topTraders.map((t) => (
                <tr key={t.address}>
                  <td>{short(t.address)}</td>
                  <td>{usd(t.volumeUsd)}</td>
                  <td>{t.txCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <footer className="footer">
        <p className="muted small">
          Market data by <a href="https://www.coingecko.com" target="_blank" rel="noreferrer">CoinGecko</a>{' '}
          (CoinGecko API). Scores are a research aid, not financial advice.
        </p>
      </footer>
    </main>
  );
}
