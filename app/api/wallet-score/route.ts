import { NextResponse } from 'next/server';
import { topPoolForMint } from '@/lib/coingecko';
import { scorePool } from '@/lib/scoring';
import type { ScoredPool } from '@/lib/types';

// Scores the tokens a connected wallet actually holds. The browser sends the
// mint addresses it read from the wallet's token accounts (public data); the
// server looks up each mint's top CoinGecko pool and scores it.
export async function POST(req: Request) {
  let mints: string[] = [];
  try {
    const body = await req.json();
    if (Array.isArray(body?.mints)) mints = body.mints.filter((m: any) => typeof m === 'string').slice(0, 50);
  } catch {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 });
  }

  const scored: ScoredPool[] = [];
  const unscored: string[] = [];
  for (const mint of mints) {
    const pool = await topPoolForMint(mint);
    if (pool) scored.push(scorePool(pool));
    else unscored.push(mint);
  }
  scored.sort((a, b) => b.score - a.score);
  return NextResponse.json({ scored, unscored });
}
