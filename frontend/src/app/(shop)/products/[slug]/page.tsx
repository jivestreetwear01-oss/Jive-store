import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { serverGet } from '@/lib/api';
import ProductView from '@/components/ProductView';
import type { Product, Review, SiteConfig } from '@/lib/types';
import { SITE_URL } from '@/lib/utils';

// The API may need ~30-50 s to wake up (Render free plan); give the page time to wait for it.
export const maxDuration = 60;

type Props = { params: { slug: string } };
type Data = { product: Product; related: Product[]; reviews: Review[] };

const abs = (url?: string) => (!url ? undefined : url.startsWith('http') ? url : `${SITE_URL}${url}`);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await serverGet<Data>(`/products/${encodeURIComponent(params.slug)}`);
  if (!data) return { title: 'Product not found' };
  const p = data.product;
  const description = (p.description || `${p.name} by JIVE.`).slice(0, 160);
  return {
    title: p.name,
    description,
    alternates: { canonical: `/products/${p.slug}` },
    openGraph: { title: `${p.name} | JIVE`, description, images: p.images[0] ? [{ url: p.images[0].url, alt: p.name }] : undefined },
  };
}

export default async function ProductPage({ params }: Props) {
  const [data, config] = await Promise.all([serverGet<Data>(`/products/${encodeURIComponent(params.slug)}`, { strict: true }), serverGet<SiteConfig>('/storefront/config')]);
  if (!data) notFound();
  const p = data.product;
  // renamed product reached by its old address: send the visitor (and Google) to the current one
  if (p.slug && p.slug !== params.slug.toLowerCase()) permanentRedirect(`/products/${p.slug}`);

  // Structured data so Google can show price, stock and rating in search results.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: p.description,
    image: p.images.map((m) => abs(m.url)),
    brand: { '@type': 'Brand', name: 'JIVE Streetwear' },
    sku: p.variants[0]?.sku || p._id,
    offers: {
      '@type': 'Offer',
      url: `${SITE_URL}/products/${p.slug}`,
      priceCurrency: 'INR',
      price: p.finalPrice,
      availability: p.totalStock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    },
    ...(p.ratingCount > 0 ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.ratingAvg, reviewCount: p.ratingCount } } : {}),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <ProductView key={p._id} product={p} related={data.related} reviews={data.reviews} shipping={config?.settings.shipping} />
    </>
  );
}
