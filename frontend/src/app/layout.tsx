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

const BRAND = 'JIVE Streetwear';
const DESCRIPTION = 'JIVE Streetwear (jivestreetwear.in) is a premium Indian streetwear brand from Bengaluru: heavyweight 240 GSM oversized t-shirts, back-print graphic tees and oversized hoodies, made in small batches. Free shipping over ₹1,499, cash on delivery and 7-day returns across India.';

// iPhone "Add to Home Screen" launch screens (logo on black), one per screen size.
const IOS_SPLASH = [
  { url: '/pwa/splash-1290x2796.png', media: '(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },
  { url: '/pwa/splash-1179x2556.png', media: '(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },
  { url: '/pwa/splash-1284x2778.png', media: '(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },
  { url: '/pwa/splash-1170x2532.png', media: '(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },
  { url: '/pwa/splash-1242x2688.png', media: '(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },
  { url: '/pwa/splash-828x1792.png', media: '(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },
  { url: '/pwa/splash-1125x2436.png', media: '(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },
  { url: '/pwa/splash-1242x2208.png', media: '(device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },
  { url: '/pwa/splash-750x1334.png', media: '(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },
  { url: '/pwa/splash-640x1136.png', media: '(device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },
  { url: '/pwa/splash-1320x2868.png', media: '(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },
  { url: '/pwa/splash-1206x2622.png', media: '(device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },
];

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${BRAND} — Premium Oversized T-Shirts & Hoodies | jivestreetwear.in`, template: `%s | ${BRAND}` },
  description: DESCRIPTION,
  applicationName: BRAND,
  appleWebApp: { capable: true, title: 'JIVE', statusBarStyle: 'black', startupImage: IOS_SPLASH },
  formatDetection: { telephone: false },
  keywords: ['JIVE Streetwear', 'jivestreetwear', 'jive streetwear India', 'JIVE', 'oversized t-shirts', 'oversized hoodies', 'graphic t-shirts', 'back print t-shirts', 'anime t-shirts', 'premium streetwear India', 'streetwear Bengaluru'],
  alternates: { canonical: '/' },
  openGraph: { type: 'website', siteName: BRAND, locale: 'en_IN', url: '/', title: `${BRAND} — Built heavy. Worn loose.`, description: 'Premium oversized t-shirts and hoodies in heavyweight cotton. Made in India, shipped across India.' },
  twitter: { card: 'summary_large_image', title: `${BRAND} — Built heavy. Worn loose.`, description: 'Premium oversized t-shirts and hoodies, made in India.' },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } : undefined,
};

// Brand facts for Google (Knowledge Panel / AI Overviews) and other search & AI engines.
// Street address is intentionally omitted (home address); only city/region/country are published.
const brandJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': ['Organization', 'OnlineStore'],
      '@id': `${SITE_URL}/#organization`,
      name: BRAND,
      alternateName: ['JIVE', 'Jive Streetwear', 'jivestreetwear', 'jivestreetwear.in'],
      url: `${SITE_URL}/`,
      logo: { '@type': 'ImageObject', url: `${SITE_URL}/studio/logo-square-512.png`, width: 512, height: 512 },
      image: `${SITE_URL}/opengraph-image.jpg`,
      description: DESCRIPTION,
      slogan: 'Built heavy. Worn loose.',
      email: 'jivestreetwear01@gmail.com',
      telephone: '+91-9902820529',
      address: { '@type': 'PostalAddress', addressLocality: 'Bengaluru', addressRegion: 'Karnataka', addressCountry: 'IN' },
      areaServed: { '@type': 'Country', name: 'India' },
      sameAs: ['https://www.instagram.com/jive_streetwear'],
      contactPoint: [{ '@type': 'ContactPoint', contactType: 'customer service', email: 'jivestreetwear01@gmail.com', telephone: '+91-9902820529', areaServed: 'IN', availableLanguage: ['English', 'Hindi', 'Kannada'] }],
      hasMerchantReturnPolicy: { '@type': 'MerchantReturnPolicy', applicableCountry: 'IN', returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow', merchantReturnDays: 7, returnMethod: 'https://schema.org/ReturnByMail' },
      knowsAbout: ['Oversized t-shirts', 'Heavyweight cotton streetwear', 'Graphic back-print tees', 'Oversized hoodies'],
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: BRAND,
      alternateName: ['JIVE', 'jivestreetwear'],
      url: `${SITE_URL}/`,
      inLanguage: 'en-IN',
      publisher: { '@id': `${SITE_URL}/#organization` },
      potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/search?q={search_term_string}` }, 'query-input': 'required name=search_term_string' },
    },
  ],
};

export const viewport: Viewport = { themeColor: '#0a0a0a', width: 'device-width', initialScale: 1, minimumScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${sans.variable} ${display.variable} ${studio.variable} ${typewriter.variable}`}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(brandJsonLd).replace(/</g, '\\u003c') }} />
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
