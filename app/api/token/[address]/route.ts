import { NextResponse } from 'next/server';
import { fetchTokenDetail } from '@/lib/coingecko';
import { scorePool } from '@/lib/scoring';

export async function GET(_req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  try {
    const detail = await fetchTokenDetail(address);
    return NextResponse.json({
      mode: detail.mode,
      scored: scorePool(detail.pool),
      topTraders: detail.topTraders,
    });
  } catch {
    return NextResponse.json({ error: 'Token detail unavailable' }, { status: 404 });
  }
}
