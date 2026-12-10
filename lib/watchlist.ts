// Watchlist persistence: localStorage only (no account, no server copy).
// Entries are namespaced per connected wallet when one is connected, so two
// wallets on the same browser keep separate lists; a shared "guest" list is
// used when no wallet is connected.

export interface WatchlistEntry {
  poolAddress: string;
  baseTokenMint: string;
  symbol: string;
  savedAt: string; // ISO
  scoreAtSave: number;
}

const KEY_PREFIX = 'lts-watchlist:';

function keyFor(wallet: string | null): string {
  return KEY_PREFIX + (wallet || 'guest');
}

export function loadWatchlist(wallet: string | null): WatchlistEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(keyFor(wallet));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveWatchlist(wallet: string | null, entries: WatchlistEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(keyFor(wallet), JSON.stringify(entries));
  } catch {
    /* storage full/blocked — watchlist is a convenience, fail silently */
  }
}

export function isWatched(entries: WatchlistEntry[], poolAddress: string): boolean {
  return entries.some((e) => e.poolAddress === poolAddress);
}
