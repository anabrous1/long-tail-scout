import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import AppWalletProvider from '@/components/AppWalletProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Long-Tail Scout — Solana long-tail token agent',
  description:
    'An AI agent that scans Solana long-tail tokens via the CoinGecko API and emits a scored, plain-language watchlist.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppWalletProvider>{children}</AppWalletProvider>
      </body>
    </html>
  );
}
