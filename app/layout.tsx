import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Flint — Injective wallet tracker',
  description: 'Private, always-on Injective wallet monitoring with direct Telegram transaction alerts.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  openGraph: {
    title: 'Flint — Injective wallet tracker',
    description: 'Injective wallet tracking, made clear.',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Flint Injective wallet tracker' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Flint — Injective wallet tracker',
    description: 'Injective wallet tracking, made clear.',
    images: ['/og.png'],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body className={`${geistSans.variable} ${geistMono.variable}`}>{children}</body></html>;
}
