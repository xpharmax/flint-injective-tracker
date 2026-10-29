import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Flint — Wallet intelligence for Elysium',
  description: 'Explainable wallet reputation, risk signals, and behavioral intelligence for Elysium and HyperCore.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  openGraph: {
    title: 'Flint — Wallet intelligence for Elysium',
    description: 'Know the wallet behind the trade.',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Flint wallet intelligence' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Flint — Wallet intelligence for Elysium',
    description: 'Know the wallet behind the trade.',
    images: ['/og.png'],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body className={`${geistSans.variable} ${geistMono.variable}`}>{children}</body></html>;
}
