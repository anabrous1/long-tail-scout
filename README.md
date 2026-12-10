# 🔭 Long-Tail Scout

**An AI agent that scans Solana's long-tail tokens with the CoinGecko API and emits a scored,
plain-language watchlist.**

Built for the **Long Tail (CoinGecko × Solana) hackathon** — **AI Agents** track.
Project started during the hackathon window (from 1 Dec 2026).

**Live demo:** https://long-tail-scout-anabrous.vercel.app

---

## What it does

Most Solana token tools drown you in raw numbers. Long-Tail Scout's agent does the reading for you:

1. **Scan** — the agent sweeps Solana long-tail pools via the CoinGecko API
   (Analyst **onchain megafilter** + trending pools) and normalizes every pool.
2. **Score** — each pool gets a transparent 0–100 score: liquidity depth (30), volume-backed
   momentum (25), breadth of trader activity (20), volume/liquidity health (15), minus explicit
   risk penalties (thin liquidity, sell-heavy flow, extreme 1h spikes, brand-new pools,
   wash-trading patterns). Every score ships with its full breakdown and named risk flags.
3. **Explain** — the agent writes a plain-language summary per token ("Liquidity is solid for a
   long-tail token… Momentum is strong and backed by volume… Risks: …"), so a non-trader can
   act on it.
4. **Watchlist** — save tokens to a watchlist (per-wallet, stored locally in your browser).
5. **Score your wallet** — connect Phantom and the agent scores the tokens you *already hold*
   with the same engine, reading your token accounts from Solana mainnet (read-only: no
   transaction, no signature).

## Screenshots

![Scored scan with data-mode badge](docs/screenshots/01-scan.png)
![Token detail: breakdown, risk flags, top traders](docs/screenshots/02-token-detail.png)
![Watchlist with saved-at scores](docs/screenshots/03-watchlist.png)

## How CoinGecko API is used

CoinGecko is the core data engine here, not decoration.

| CoinGecko API surface | Role in Long-Tail Scout |
|---|---|
| `POST /onchain/megafilter` (Analyst-exclusive) | The discovery scan itself — filtered Solana pools (min liquidity / volume), sorted by 24h volume |
| `GET /onchain/networks/solana/trending_pools` | Discovery feed / fallback scan |
| `GET /onchain/networks/solana/pools/{address}` | Per-token detail page |
| `GET /onchain/networks/solana/tokens/{mint}/top_traders` | Top-trader activity on the detail page |
| `GET /onchain/networks/solana/tokens/{mint}/pools` | Finds the top pool for each wallet-held mint so it can be scored |

All CoinGecko calls happen **server-side** (Next.js API routes under `app/api/`). The API key is
read from the `COINGECKO_API_KEY` environment variable on the server only — it never reaches
the browser, the repo, or any log. Screens that show CoinGecko data carry CoinGecko attribution.

## How Solana is used

- **Phantom wallet connect** via `@solana/wallet-adapter` (Solana mainnet-beta).
- **Held-token scoring**: the browser reads the connected wallet's SPL token accounts through a
  Solana RPC (`getParsedTokenAccountsByOwner`) and sends the mint list to the server, which
  scores each held token from its top CoinGecko pool.
- Watchlists are namespaced per connected wallet address.

## Data modes (honest by design)

The UI always shows which mode served the data:

- `analyst` — a `COINGECKO_API_KEY` (Analyst plan) is configured; megafilter scan is live.
- `public` — no key configured; the public CoinGecko API serves trending pools.
- `sample` — live endpoints unreachable; bundled demo pools are shown and labelled as sample data.

So the app runs end-to-end **with or without** the Analyst key.

## Run it locally

```bash
npm install
cp .env.example .env.local   # optionally add your COINGECKO_API_KEY
npm run dev                  # http://localhost:3000
```

Production build:

```bash
npm run build
npm run start
```

### Environment variables

| Variable | Required | Notes |
|---|---|---|
| `COINGECKO_API_KEY` | No (unlocks Analyst mode) | Server-side only. **Never commit it** — a leaked key disqualifies the hackathon entry. `.env*.local` is git-ignored. |
| `NEXT_PUBLIC_SOLANA_RPC` | No | Defaults to `https://api.mainnet-beta.solana.com`. |

## Demo (≤ 3 minutes)

1. Open the app → the first scan runs automatically; point out the data-mode badge and
   CoinGecko attribution in the footer.
2. Read one **A-grade** token card: score breakdown + plain-language summary.
3. Open a **D-grade** token's detail page: show the named risk flags (thin liquidity,
   sell-heavy flow, extreme spike) and the top-traders table.
4. Save a token to the **watchlist**; show the saved-at score vs the latest scan score.
5. Connect **Phantom** → "Score my held tokens" → show a held token scored by the same engine.
6. Re-run a fresh scan to close.

## Project layout

```
app/
  page.tsx                 Home: scan results, watchlist, wallet scoring
  token/[address]/         Per-token agent detail page
  api/scan/                Server proxy: discovery scan + scoring
  api/token/[address]/     Server proxy: pool detail + top traders
  api/wallet-score/        Server proxy: score a list of held mints
components/
  AppWalletProvider.tsx    Phantom / wallet-adapter wiring
  TokenCard.tsx            Scored token card
  WalletHoldings.tsx       Held-token scoring flow
lib/
  coingecko.ts             Server-side CoinGecko client (key stays on the server)
  scoring.ts               Transparent 0–100 scoring engine
  watchlist.ts             localStorage watchlist (per wallet)
  sampleData.ts            Bundled fallback pools (labelled sample mode)
  types.ts                 Shared normalized types
```

## Notes

- Scores are a research aid, **not financial advice**.
- Built with Next.js 15, React 19, `@solana/wallet-adapter`, `@solana/web3.js`.
