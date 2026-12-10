'use client';

import Link from 'next/link';
import type { ScoredPool } from '@/lib/types';

const usd = (n: number | null) =>
  n == null ? '—' : n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M` : n >= 1_000 ? `$${(n / 1_000).toFixed(1)}k` : `$${n.toFixed(2)}`;
const pct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;

export default function TokenCard({
  item,
  watched,
  onToggleWatch,
}: {
  item: ScoredPool;
  watched: boolean;
  onToggleWatch: (item: ScoredPool) => void;
}) {
  const { pool, score, grade, gradeLabel, breakdown } = item;
  return (
    <article className={`card grade-${grade.toLowerCase()}`}>
      <header className="card-head">
        <div>
          <h3>
            <Link href={`/token/${pool.poolAddress}`}>{pool.name}</Link>
          </h3>
          <p className="muted small">
            {pool.dexId || 'unknown dex'} · liquidity {usd(pool.reserveUsd)} · 24h volume {usd(pool.volumeH24Usd)}
          </p>
        </div>
        <div className="score-badge" aria-label={`Score ${score} out of 100`}>
          <span className="score-num">{score}</span>
          <span className="score-grade">
            {grade} · {gradeLabel}
          </span>
        </div>
      </header>

      <p className="summary">{item.summary}</p>

      <dl className="breakdown">
        <div><dt>Liquidity</dt><dd>{breakdown.liquidity}/30</dd></div>
        <div><dt>Momentum</dt><dd>{breakdown.momentum}/25</dd></div>
        <div><dt>Activity</dt><dd>{breakdown.activity}/20</dd></div>
        <div><dt>Vol. health</dt><dd>{breakdown.volumeHealth}/15</dd></div>
        <div><dt>Risk</dt><dd>{breakdown.riskPenalty}</dd></div>
        <div><dt>24h change</dt><dd>{pct(pool.priceChangeH24Pct)}</dd></div>
      </dl>

      {item.riskFlags.length > 0 && (
        <ul className="flags">
          {item.riskFlags.map((f) => (
            <li key={f}>⚠ {f}</li>
          ))}
        </ul>
      )}

      <footer className="card-foot">
        <Link className="btn ghost" href={`/token/${pool.poolAddress}`}>
          Agent detail →
        </Link>
        <button className="btn" onClick={() => onToggleWatch(item)}>
          {watched ? '★ In watchlist' : '☆ Save to watchlist'}
        </button>
      </footer>
    </article>
  );
}
