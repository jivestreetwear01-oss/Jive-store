import type { Metadata } from 'next';
import Link from 'next/link';
import { serverGet } from '@/lib/api';
import ProductListing, { listingQuery, type Listing, type SearchParams } from '@/components/ProductListing';
import { SearchIcon } from '@/components/Icons';

export const metadata: Metadata = { title: 'Search', robots: { index: false } };

export default async function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  const q = typeof searchParams.q === 'string' ? searchParams.q.trim() : '';

  if (!q) {
    return (
      <section className="container max-w-2xl py-20 md:py-28">
        <p className="eyebrow mb-3">Search</p>
        <h1 className="display text-5xl md:text-7xl">What are you looking for?</h1>
        <form action="/search" className="mt-10 flex border-b border-ink">
          <label htmlFor="q" className="sr-only">Search products</label>
          <input id="q" name="q" required autoFocus placeholder="Oversized tee, hoodie, anime…" className="h-14 flex-1 bg-transparent text-xl placeholder:text-ash focus:outline-none" />
          <button type="submit" aria-label="Search" className="px-3"><SearchIcon className="h-6 w-6" /></button>
        </form>
        <div className="mt-8 flex flex-wrap gap-2">
          {['Oversized tee', 'Hoodie', 'Anime', 'Sweatshirt', 'Black'].map((s) => (
            <Link key={s} href={`/search?q=${encodeURIComponent(s)}`} className="border border-fog px-4 py-2 text-[12px] uppercase tracking-wider hover:border-ink">{s}</Link>
          ))}
        </div>
      </section>
    );
  }

  const data = await serverGet<Listing>(`/products?${listingQuery(searchParams)}`);
  if (!data) {
    return (
      <section className="container py-28 text-center">
        <h1 className="display text-5xl">Search is unavailable</h1>
        <p className="mt-4 text-graphite">Please try again in a moment.</p>
      </section>
    );
  }
  return <ProductListing data={data} basePath="/search" searchParams={searchParams} eyebrow="Search" />;
}
