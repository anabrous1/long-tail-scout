// SERVER-SIDE ONLY CoinGecko client.
//
// The API key is read from process.env.COINGECKO_API_KEY inside the Next.js
// server (API routes). It is never sent to the browser, never logged, and
// never included in any response. When no key is configured, the client
// falls back to the public CoinGecko API (lower rate limits, no megafilter),
// and callers may fall back further to bundled sample data.

import type { PoolData, DataMode } from './types';
import { SAMPLE_POOLS } from './sampleData';

const PRO_BASE = 'https://pro-api.coingecko.com/api/v3';
const PUBLIC_BASE = 'https://api.coingecko.com/api/v3';

export function currentMode(): DataMode {
  return process.env.COINGECKO_API_KEY ? 'analyst' : 'public';
}

function headers(): Record<string, string> {
  const key = process.env.COINGECKO_API_KEY;
  return key ? { 'x-cg-pro-api-key': key, accept: 'application/json' } : { accept: 'application/json' };
}

function base(): string {
  return process.env.COINGECKO_API_KEY ? PRO_BASE : PUBLIC_BASE;
}

async function cgFetch(path: string, init?: RequestInit): Promise<any> {
  const res = await fetch(`${base()}${path}`, {
    ...init,
    headers: { ...headers(), ...(init?.headers || {}) },
    // Pool data changes fast; keep a short cache to respect rate limits.
    next: { revalidate: 30 },
  });
  if (!res.ok) throw new Error(`CoinGecko request failed: ${res.status} ${path.split('?')[0]}`);
  return res.json();
}

// --- normalization ---------------------------------------------------------

function num(v: any, d = 0): number {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : d;
}

export function normalizePool(raw: any): PoolData | null {
  const a = raw?.attributes;
  if (!a?.address) return null;
  const rel = raw?.relationships || {};
  const baseId: string = rel.base_token?.data?.id || '';
  const mint = baseId.startsWith('solana_') ? baseId.slice('solana_'.length) : baseId;
  const name: string = a.name || 'UNKNOWN / SOL';
  const symbol = name.split('/')[0]?.trim() || 'UNKNOWN';
  const tx = a.transactions || {};
  return {
    poolAddress: a.address,
    name,
    baseTokenMint: mint,
    baseTokenSymbol: symbol,
    priceUsd: a.base_token_price_usd != null ? num(a.base_token_price_usd, NaN) || null : null,
    reserveUsd: num(a.reserve_in_usd),
    volumeH1Usd: num(a.volume_usd?.h1),
    volumeH24Usd: num(a.volume_usd?.h24),
    priceChangeH1Pct: num(a.price_change_percentage?.h1),
    priceChangeH24Pct: num(a.price_change_percentage?.h24),
    txH24: {
      buys: num(tx.h24?.buys),
      sells: num(tx.h24?.sells),
      buyers: num(tx.h24?.buyers),
      sellers: num(tx.h24?.sellers),
    },
    poolCreatedAt: a.pool_created_at || null,
    fdvUsd: a.fdv_usd != null ? num(a.fdv_usd, NaN) || null : null,
    dexId: rel.dex?.data?.id || null,
  };
}

// --- discovery scan --------------------------------------------------------

/** Analyst-only: the onchain megafilter — the scored scan itself. */
async function megafilterScan(limit: number): Promise<PoolData[]> {
  const body = {
    filters: [
      { network: 'solana' },
      { reserve_in_usd: { min: 3000 } },
      { volume_usd_h24: { min: 1000 } },
    ],
    sort: [{ volume_usd_h24: 'desc' }],
    page: 1,
    per_page: limit,
  };
  const json = await cgFetch('/onchain/megafilter', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const rows: any[] = json?.data || [];
  return rows.map(normalizePool).filter(Boolean) as PoolData[];
}

/** Works on both tiers: trending Solana pools. */
async function trendingScan(limit: number): Promise<PoolData[]> {
  const json = await cgFetch(`/onchain/networks/solana/trending_pools?page=1`);
  const rows: any[] = json?.data || [];
  return rows.map(normalizePool).filter(Boolean).slice(0, limit) as PoolData[];
}

/**
 * Run one discovery scan. Returns the pools plus which data mode actually
 * served them (a failed Analyst call degrades to public, then to sample,
 * and the mode is reported honestly to the UI).
 */
export async function runScan(limit = 20): Promise<{ pools: PoolData[]; mode: DataMode }> {
  if (process.env.COINGECKO_API_KEY) {
    try {
      const pools = await megafilterScan(limit);
      if (pools.length) return { pools, mode: 'analyst' };
    } catch {
      /* fall through to trending on the pro API */
    }
    try {
      const pools = await trendingScan(limit);
      if (pools.length) return { pools, mode: 'analyst' };
    } catch {
      /* fall through */
    }
  }
  try {
    const pools = await trendingScan(limit);
    if (pools.length) return { pools, mode: 'public' };
  } catch {
    /* fall through to sample */
  }
  return { pools: SAMPLE_POOLS, mode: 'sample' };
}

// --- token detail ----------------------------------------------------------

export interface TokenDetail {
  pool: PoolData;
  topTraders: { address: string; volumeUsd: number; txCount: number }[];
  mode: DataMode;
}

export async function fetchTokenDetail(poolAddress: string): Promise<TokenDetail> {
  const mode = currentMode();
  try {
    const json = await cgFetch(`/onchain/networks/solana/pools/${poolAddress}`);
    const pool = normalizePool(json?.data);
    if (!pool) throw new Error('pool not found');

    let topTraders: TokenDetail['topTraders'] = [];
    if (pool.baseTokenMint) {
      try {
        const tt = await cgFetch(`/onchain/networks/solana/tokens/${pool.baseTokenMint}/top_traders`);
        // Real shape: data is one object whose attributes.traders is the array;
        // each trader carries total_buy_usd / total_sell_usd / *_count fields.
        const rows: any[] = tt?.data?.attributes?.traders || [];
        topTraders = rows.slice(0, 10).map((t: any) => ({
          address: t?.address || '',
          volumeUsd: num(t?.total_buy_usd) + num(t?.total_sell_usd),
          txCount: num(t?.total_buy_count) + num(t?.total_sell_count),
        }));
      } catch {
        /* top traders is an enhancement, not a hard dependency */
      }
    }
    return { pool, topTraders, mode };
  } catch {
    const sample = SAMPLE_POOLS.find((p) => p.poolAddress === poolAddress);
    if (sample) return { pool: sample, topTraders: [], mode: 'sample' };
    throw new Error('Token detail unavailable');
  }
}

// --- wallet-held token scoring ----------------------------------------------

/** Find the top pool for a mint and return its raw pool data (unscored). */
export async function topPoolForMint(mint: string): Promise<PoolData | null> {
  try {
    const json = await cgFetch(`/onchain/networks/solana/tokens/${mint}/pools?page=1`);
    const rows: any[] = json?.data || [];
    const pools = rows.map(normalizePool).filter(Boolean) as PoolData[];
    if (!pools.length) return null;
    return pools.sort((a, b) => b.reserveUsd - a.reserveUsd)[0];
  } catch {
    return SAMPLE_POOLS.find((p) => p.baseTokenMint === mint) || null;
  }
}
