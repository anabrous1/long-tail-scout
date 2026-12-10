import { NextResponse } from 'next/server';
import { runScan } from '@/lib/coingecko';
import { scoreAndRank } from '@/lib/scoring';
import type { ScanResponse } from '@/lib/types';

// Server-side proxy: the CoinGecko key (if configured) is used here only and
// never reaches the browser. The browser receives normalized, scored data.
export async function GET() {
  const { pools, mode } = await runScan(20);
  const body: ScanResponse = {
    mode,
    scannedAt: new Date().toISOString(),
    results: scoreAndRank(pools),
    note:
      mode === 'analyst'
        ? 'Live data via the CoinGecko Analyst API (onchain megafilter + trending pools).'
        : mode === 'public'
          ? 'Live data via the public CoinGecko API (no Analyst key configured — set COINGECKO_API_KEY to unlock the megafilter scan).'
          : 'Sample data — live CoinGecko endpoints were unreachable, showing bundled demo pools.',
  };
  return NextResponse.json(body);
}
