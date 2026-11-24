import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/utils';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/account', '/checkout', '/cart', '/order', '/wishlist', '/login', '/register', '/forgot-password'] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
