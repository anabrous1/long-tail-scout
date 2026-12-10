import type { PoolData, ScoredPool, ScoreBreakdown } from './types';

// ---------------------------------------------------------------------------
// Long-Tail Scout scoring engine.
//
// Design goals for a long-tail scanner:
//  - reward real liquidity (a token you cannot exit is not a candidate),
//  - reward healthy, two-sided activity over one-off spikes,
//  - reward momentum only when it is backed by volume,
//  - penalize classic rug / honeypot shapes hard and explain why, in plain
//    language a non-trader can understand.
// Every point is traceable: the breakdown + risk flags are rendered in the UI
// and woven into the agent's plain-language summary.
// ---------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function liquidityPoints(reserveUsd: number): number {
  // Log scale: ~$1k -> 0 pts, ~$10k -> 10, ~$100k -> 20, ~$1M+ -> 30.
  if (reserveUsd <= 1000) return 0;
  return clamp(Math.round((Math.log10(reserveUsd) - 3) * 10), 0, 30);
}

function momentumPoints(p: PoolData): number {
  // 24h price change is only worth points when 24h volume backs it up.
  const change = clamp(p.priceChangeH24Pct, -60, 120);
  let pts = 10 + change * 0.15; // neutral drift ~10 pts
  if (p.volumeH24Usd < 5000) pts *= 0.4; // unbacked move -> heavily discounted
  // A violent 1h spike on top of the daily move is exhaustion, not momentum.
  if (Math.abs(p.priceChangeH1Pct) > 60) pts -= 6;
  return clamp(Math.round(pts), 0, 25);
}

function activityPoints(p: PoolData): number {
  const totalTx = p.txH24.buys + p.txH24.sells;
  const uniqueTraders = p.txH24.buyers + p.txH24.sellers;
  const txPts = clamp(Math.log10(Math.max(totalTx, 1)) * 5, 0, 12); // 100 tx ~10 pts
  const traderPts = clamp(Math.log10(Math.max(uniqueTraders, 1)) * 4, 0, 8); // 100 traders ~8 pts
  return Math.round(txPts + traderPts);
}

function volumeHealthPoints(p: PoolData): number {
  // Volume / liquidity ratio in a healthy band (~0.3x–3x daily) scores best.
  // Near-zero volume = dead pool; extreme churn on thin liquidity = wash risk.
  if (p.reserveUsd <= 0) return 0;
  const ratio = p.volumeH24Usd / p.reserveUsd;
  if (ratio < 0.02) return 1;
  if (ratio < 0.1) return 6;
  if (ratio <= 3) return 15;
  if (ratio <= 8) return 9;
  return 4;
}

function riskAssessment(p: PoolData): { penalty: number; flags: string[] } {
  const flags: string[] = [];
  let penalty = 0;

  if (p.reserveUsd < 5000) {
    flags.push('Very thin liquidity — even a small sell can crash the price.');
    penalty -= 18;
  } else if (p.reserveUsd < 20000) {
    flags.push('Thin liquidity — expect heavy slippage on entry and exit.');
    penalty -= 8;
  }

  const totalTx = p.txH24.buys + p.txH24.sells;
  if (totalTx >= 20 && p.txH24.sells / Math.max(totalTx, 1) > 0.72) {
    flags.push('Sell-heavy flow — far more sellers than buyers in the last 24h.');
    penalty -= 10;
  }

  if (p.priceChangeH1Pct > 150) {
    flags.push('Extreme 1h spike — late entries historically get dumped on.');
    penalty -= 10;
  }

  if (p.poolCreatedAt) {
    const ageHours = (Date.now() - new Date(p.poolCreatedAt).getTime()) / 3_600_000;
    if (ageHours < 6) {
      flags.push('Brand-new pool (under 6h old) — no track record yet.');
      penalty -= 8;
    }
  }

  if (p.volumeH24Usd > 0 && p.reserveUsd > 0 && p.volumeH24Usd / p.reserveUsd > 12) {
    flags.push('Volume dwarfs liquidity — pattern often seen in wash trading.');
    penalty -= 8;
  }

  return { penalty, flags };
}

function gradeFor(score: number): { grade: ScoredPool['grade']; label: string } {
  if (score >= 75) return { grade: 'A', label: 'Strong candidate' };
  if (score >= 55) return { grade: 'B', label: 'Worth watching' };
  if (score >= 35) return { grade: 'C', label: 'Speculative — small size only' };
  return { grade: 'D', label: 'Avoid for now' };
}

function summarize(p: PoolData, score: number, b: ScoreBreakdown, flags: string[]): string {
  const bits: string[] = [];
  bits.push(
    `${p.baseTokenSymbol} scores ${score}/100. ` +
      (p.reserveUsd >= 100000
        ? `Liquidity is solid for a long-tail token ($${fmt(p.reserveUsd)} in the pool). `
        : p.reserveUsd >= 20000
          ? `Liquidity is workable ($${fmt(p.reserveUsd)}). `
          : `Liquidity is thin ($${fmt(p.reserveUsd)}) — treat with care. `),
  );
  if (b.momentum >= 16) bits.push(`Momentum is strong (${signed(p.priceChangeH24Pct)} in 24h) and backed by $${fmt(p.volumeH24Usd)} of volume. `);
  else if (b.momentum <= 6) bits.push(`Momentum is weak (${signed(p.priceChangeH24Pct)} in 24h). `);
  if (b.activity >= 14) bits.push(`${p.txH24.buyers + p.txH24.sellers} distinct traders were active in 24h, so interest is broad, not one wallet. `);
  if (flags.length) bits.push(`Risks: ${flags.join(' ')}`);
  else bits.push('No major risk flags from the current data.');
  return bits.join('');
}

const fmt = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(1)}k` : n.toFixed(0);
const signed = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;

export function scorePool(pool: PoolData): ScoredPool {
  const breakdown: ScoreBreakdown = {
    liquidity: liquidityPoints(pool.reserveUsd),
    momentum: momentumPoints(pool),
    activity: activityPoints(pool),
    volumeHealth: volumeHealthPoints(pool),
    riskPenalty: 0,
  };
  const risk = riskAssessment(pool);
  breakdown.riskPenalty = risk.penalty;
  const raw =
    breakdown.liquidity + breakdown.momentum + breakdown.activity + breakdown.volumeHealth + breakdown.riskPenalty;
  const score = clamp(Math.round(raw), 0, 100);
  const { grade, label } = gradeFor(score);
  return {
    pool,
    score,
    grade,
    gradeLabel: label,
    breakdown,
    riskFlags: risk.flags,
    summary: summarize(pool, score, breakdown, risk.flags),
  };
}

export function scoreAndRank(pools: PoolData[]): ScoredPool[] {
  return pools.map(scorePool).sort((a, b) => b.score - a.score);
}
