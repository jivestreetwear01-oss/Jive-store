import type { Metadata, Viewport } from 'next';
import { Anton, Archivo, Courier_Prime, Inter_Tight } from 'next/font/google';
import StoreProvider from '@/components/StoreProvider';
import { SITE_URL } from '@/lib/utils';
import './globals.css';

const sans = Inter_Tight({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const display = Anton({ subsets: ['latin'], weight: '400', variable: '--font-display', display: 'swap' });
// "Studio" homepage: heavy grotesk headlines + typewriter labels that echo the STREETWEAR lettering in the logo.
const studio = Archivo({ subsets: ['latin'], weight: ['700', '800', '900'], variable: '--font-studio', display: 'swap' });
const typewriter = Courier_Prime({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-type', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'JIVE — Premium Oversized Streetwear', template: '%s | JIVE' },
  description: 'JIVE is premium Indian streetwear: heavyweight oversized t-shirts, hoodies and sweatshirts. Free shipping on prepaid orders above ₹1,499.',
  keywords: ['JIVE', 'streetwear', 'oversized t-shirts', 'oversized hoodies', 'anime t-shirts', 'premium streetwear India'],
  openGraph: { type: 'website', siteName: 'JIVE', locale: 'en_IN', title: 'JIVE — Premium Oversized Streetwear', description: 'Heavyweight oversized tees, hoodies and sweatshirts. Built heavy. Worn loose.' },
  twitter: { card: 'summary_large_image' },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { themeColor: '#0a0a0a', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${sans.variable} ${display.variable} ${studio.variable} ${typewriter.variable}`}>
      <body>
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
