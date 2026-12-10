'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useWallet } from '@solana/wallet-adapter-react';
import type { ScanResponse, ScoredPool } from '@/lib/types';
import { loadWatchlist, saveWatchlist, type WatchlistEntry } from '@/lib/watchlist';
import TokenCard from '@/components/TokenCard';
import WalletHoldings from '@/components/WalletHoldings';

const WalletMultiButton = dynamic(
  async () => (await import('@solana/wallet-adapter-react-ui')).WalletMultiButton,
  { ssr: false },
);

export default function HomePage() {
  const { publicKey } = useWallet();
  const walletKey = publicKey?.toBase58() || null;

  const [scan, setScan] = useState<ScanResponse | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>([]);

  useEffect(() => {
    setWatchlist(loadWatchlist(walletKey));
  }, [walletKey]);

  const runScan = useCallback(async () => {
    setScanning(true);
    setScanError(null);
    try {
      const res = await fetch('/api/scan', { cache: 'no-store' });
      if (!res.ok) throw new Error(`scan failed (${res.status})`);
      setScan(await res.json());
    } catch (e: any) {
      setScanError(e?.message || 'Scan failed.');
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    runScan();
  }, [runScan]);

  const toggleWatch = useCallback(
    (item: ScoredPool) => {
      setWatchlist((prev) => {
        const exists = prev.some((e) => e.poolAddress === item.pool.poolAddress);
        const next = exists
          ? prev.filter((e) => e.poolAddress !== item.pool.poolAddress)
          : [
              ...prev,
              {
                poolAddress: item.pool.poolAddress,
                baseTokenMint: item.pool.baseTokenMint,
                symbol: item.pool.baseTokenSymbol,
                savedAt: new Date().toISOString(),
                scoreAtSave: item.score,
              },
            ];
        saveWatchlist(walletKey, next);
        return next;
      });
    },
    [walletKey],
  );

  const watchedAddresses = useMemo(() => new Set(watchlist.map((e) => e.poolAddress)), [watchlist]);
  const scoreByAddress = useMemo(() => {
    const m = new Map<string, number>();
    (scan?.results || []).forEach((r) => m.set(r.pool.poolAddress, r.score));
    return m;
  }, [scan]);

  return (
    <main className="wrap">
      <header className="topbar">
        <div>
          <h1>🔭 Long-Tail Scout</h1>
          <p className="muted">
            An agent that scans Solana&apos;s long tail with the CoinGecko API and explains, in plain
            language, what is worth watching — and what to avoid.
          </p>
        </div>
        <WalletMultiButton />
      </header>

      <section className="panel">
        <div className="row-between">
          <h2>Latest scan</h2>
          <button className="btn primary" onClick={runScan} disabled={scanning}>
            {scanning ? 'Scanning…' : '↻ Run a fresh scan'}
          </button>
        </div>
        {scan && (
          <p className="muted small">
            {scan.note} Scanned at {new Date(scan.scannedAt).toLocaleString()} · data mode:{' '}
            <strong>{scan.mode}</strong>
          </p>
        )}
        {scanError && <p className="error">{scanError}</p>}
        {!scan && !scanError && <p className="muted">Running the first scan…</p>}
        <div className="grid">
          {(scan?.results || []).map((item) => (
            <TokenCard
              key={item.pool.poolAddress}
              item={item}
              watched={watchedAddresses.has(item.pool.poolAddress)}
              onToggleWatch={toggleWatch}
            />
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>Your watchlist {walletKey ? '(this wallet)' : '(guest)'}</h2>
        {watchlist.length === 0 ? (
          <p className="muted">Nothing saved yet — hit “Save to watchlist” on any token above.</p>
        ) : (
          <ul className="watchlist">
            {watchlist.map((e) => (
              <li key={e.poolAddress}>
                <span>
                  <strong>{e.symbol}</strong> · saved at score {e.scoreAtSave}
                  {scoreByAddress.has(e.poolAddress) && (
                    <> · latest scan score {scoreByAddress.get(e.poolAddress)}</>
                  )}
                </span>
                <a className="btn ghost" href={`/token/${e.poolAddress}`}>
                  Detail →
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <WalletHoldings watchedAddresses={watchedAddresses} onToggleWatch={toggleWatch} />

      <footer className="footer">
        <p className="muted small">
          Market data by <a href="https://www.coingecko.com" target="_blank" rel="noreferrer">CoinGecko</a>{' '}
          (CoinGecko API). Wallet features run on Solana mainnet-beta, read-only. Scores are a research
          aid, not financial advice.
        </p>
      </footer>
    </main>
  );
}
