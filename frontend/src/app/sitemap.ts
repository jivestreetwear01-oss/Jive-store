import type { MetadataRoute } from 'next';
import { serverGet } from '@/lib/api';
import type { SiteConfig } from '@/lib/types';
import { SITE_URL } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const fixed = ['', '/collections/all', '/collections/new-arrivals', '/collections/best-sellers', '/shop-by-video', '/about', '/contact', '/size-guide', '/faq', '/policies/shipping', '/policies/returns', '/policies/privacy', '/policies/terms'];
  const entries: MetadataRoute.Sitemap = fixed.map((p) => ({ url: `${SITE_URL}${p}`, lastModified: now, changeFrequency: p === '' ? 'daily' : 'weekly', priority: p === '' ? 1 : 0.6 }));

  const [config, products] = await Promise.all([serverGet<SiteConfig>('/storefront/config'), serverGet<{ items: { slug: string }[] }>('/products?limit=48&sort=newest')]);
  for (const c of [...(config?.categories || []), ...(config?.collections || [])]) entries.push({ url: `${SITE_URL}/collections/${c.slug}`, lastModified: now, changeFrequency: 'daily', priority: 0.8 });
  for (const p of products?.items || []) entries.push({ url: `${SITE_URL}/products/${p.slug}`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 });
  return entries;
}
