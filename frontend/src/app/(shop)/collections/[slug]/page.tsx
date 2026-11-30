import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { serverGet } from '@/lib/api';
import ProductListing, { listingQuery, type Listing, type SearchParams } from '@/components/ProductListing';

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
  const data = await serverGet<Listing>(`/products?${listingQuery(searchParams, params.slug)}`);
  if (!data) notFound();
  return <ProductListing data={data} basePath={`/collections/${params.slug}`} searchParams={searchParams} />;
}
