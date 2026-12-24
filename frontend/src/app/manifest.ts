import type { MetadataRoute } from 'next';

// Web app manifest: lets shoppers install the store as an app ("Add to Home Screen" on iPhone,
// "Install app" on Android/Chrome). Icons and iPhone splash screens live in /public/pwa.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'JIVE Streetwear',
    short_name: 'JIVE',
    description: 'Premium oversized t-shirts and hoodies. Anime and pop-culture streetwear, made in India.',
    start_url: '/?source=app',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0a0a0a',
    theme_color: '#0a0a0a',
    categories: ['shopping', 'lifestyle'],
    lang: 'en-IN',
    icons: [
      { src: '/pwa/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Shop all', url: '/collections/all', icons: [{ src: '/pwa/icon-192.png', sizes: '192x192' }] },
      { name: 'Cart', url: '/cart', icons: [{ src: '/pwa/icon-192.png', sizes: '192x192' }] },
      { name: 'Track order', url: '/track-order', icons: [{ src: '/pwa/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
