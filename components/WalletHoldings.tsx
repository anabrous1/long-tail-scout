'use client';

import { useCallback, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { TOKEN_PROGRAM_ID } from '@solana/spl-token';
import type { ScoredPool } from '@/lib/types';
import TokenCard from './TokenCard';

// Reads the connected wallet's SPL token accounts (public onchain data) via
// the Solana RPC, sends the mint list to our server, and gets back a
// CoinGecko-based score for every held token that has a tracked pool.
export default function WalletHoldings({
  watchedAddresses,
  onToggleWatch,
}: {
  watchedAddresses: Set<string>;
  onToggleWatch: (item: ScoredPool) => void;
}) {
  const { connection } = useConnection();
  const { publicKey, connected } = useWallet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scored, setScored] = useState<ScoredPool[] | null>(null);
  const [unscoredCount, setUnscoredCount] = useState(0);

  const run = useCallback(async () => {
    if (!publicKey) return;
    setBusy(true);
    setError(null);
    try {
      const accounts = await connection.getParsedTokenAccountsByOwner(publicKey, {
        programId: TOKEN_PROGRAM_ID,
      });
      const mints = Array.from(
        new Set(
          accounts.value
            .map((a) => a.account.data.parsed?.info)
            .filter((info) => info && Number(info.tokenAmount?.uiAmount || 0) > 0)
            .map((info) => info.mint as string),
        ),
      );
      if (!mints.length) {
        setScored([]);
        setUnscoredCount(0);
        return;
      }
      const res = await fetch('/api/wallet-score', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mints }),
      });
      if (!res.ok) throw new Error(`score request failed (${res.status})`);
      const json = await res.json();
      setScored(json.scored || []);
      setUnscoredCount((json.unscored || []).length);
    } catch (e: any) {
      setError(e?.message || 'Could not read wallet holdings.');
    } finally {
      setBusy(false);
    }
  }, [connection, publicKey]);

  if (!connected) {
    return (
      <section className="panel">
        <h2>Score your wallet</h2>
        <p className="muted">
          Connect Phantom to see how the tokens you already hold score with the same engine —
          no transaction, no signature, read-only.
        </p>
      </section>
    );
  }

  return (
    <section className="panel">
      <h2>Score your wallet</h2>
      <p className="muted small">Wallet: {publicKey?.toBase58()}</p>
      <button className="btn primary" onClick={run} disabled={busy}>
        {busy ? 'Reading token accounts…' : 'Score my held tokens'}
      </button>
      {error && <p className="error">{error}</p>}
      {scored && scored.length === 0 && !error && (
        <p className="muted">No held tokens with a tracked CoinGecko pool were found.</p>
      )}
      {unscoredCount > 0 && (
        <p className="muted small">{unscoredCount} held token(s) have no tracked pool yet and could not be scored.</p>
      )}
      <div className="grid">
        {(scored || []).map((item) => (
          <TokenCard
            key={item.pool.poolAddress}
            item={item}
            watched={watchedAddresses.has(item.pool.poolAddress)}
            onToggleWatch={onToggleWatch}
          />
        ))}
      </div>
    </section>
  );
}
