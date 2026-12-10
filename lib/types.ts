// Normalized pool shape used across the app (client + server).
// Raw CoinGecko onchain responses are normalized into this by lib/coingecko.ts.

export interface PoolData {
  poolAddress: string;
  name: string; // e.g. "SCOUT / SOL"
  baseTokenMint: string; // Solana mint address of the base token
  baseTokenSymbol: string;
  priceUsd: number | null;
  reserveUsd: number; // liquidity depth
  volumeH1Usd: number;
  volumeH24Usd: number;
  priceChangeH1Pct: number;
  priceChangeH24Pct: number;
  txH24: { buys: number; sells: number; buyers: number; sellers: number };
  poolCreatedAt: string | null; // ISO timestamp
  fdvUsd: number | null;
  dexId: string | null;
}

export interface ScoreBreakdown {
  liquidity: number; // 0..30
  momentum: number; // 0..25
  activity: number; // 0..20
  volumeHealth: number; // 0..15
  riskPenalty: number; // <= 0
}

export interface ScoredPool {
  pool: PoolData;
  score: number; // 0..100
  grade: 'A' | 'B' | 'C' | 'D';
  gradeLabel: string;
  breakdown: ScoreBreakdown;
  riskFlags: string[];
  summary: string; // plain-language agent summary
}

export type DataMode = 'analyst' | 'public' | 'sample';

export interface ScanResponse {
  mode: DataMode;
  scannedAt: string;
  results: ScoredPool[];
  note: string;
}
