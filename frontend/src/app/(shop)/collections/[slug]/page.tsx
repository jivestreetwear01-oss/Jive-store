import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { serverGet } from '@/lib/api';
import ProductListing, { listingQuery, type Listing, type SearchParams } from '@/components/ProductListing';
import type { SiteConfig } from '@/lib/types';

// The API may need ~30-50 s to wake up (Render free plan); give the page time to wait for it.
export const maxDuration = 60;

type Props = { params: { slug: string }; searchParams: SearchParams };

// One route serves Shop All, New Arrivals, Best Sellers and every category/collection created in the admin panel.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await serverGet<Listing>(`/products?handle=${encodeURIComponent(params.slug)}&limit=1`);
  if (!data) return { title: 'Collection' };
  return {
    title: data.title,
    description: data.description || `Shop ${data.title} from JIVE — premium oversized streetwear.`,
    alternates: { canonical: `/collections/${params.slug}` },
    openGraph: { title: `${data.title} | JIVE`, images: data.image ? [data.image] : undefined },
  };
}

export default async function CollectionPage({ params, searchParams }: Props) {
  const [data, config] = await Promise.all([
    serverGet<Listing>(`/products?${listingQuery(searchParams, params.slug)}`, { strict: true }),
    serverGet<SiteConfig>('/storefront/config'),
  ]);
  if (!data) notFound();
  // Quick links to the other collections shown under the hero.
  const chips = [
    { name: 'New arrivals', slug: 'new-arrivals' },
    ...(config?.categories || []).filter((c) => c.slug !== 'wholesale-blanks').map((c) => ({ name: c.name, slug: c.slug })),
    // same as the header menu: Anime / Pop Culture / themes; series and brand collections stay off the list
    ...(config?.collections || []).filter((c) => !c.menuGroup || c.menuGroup === 'main' || c.menuGroup === 'theme').map((c) => ({ name: c.name, slug: c.slug })),
    { name: 'Shop all', slug: 'all' },
  ];
  return <ProductListing data={data} basePath={`/collections/${params.slug}`} searchParams={searchParams} slug={params.slug} chips={chips} />;
}
