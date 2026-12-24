import Link from 'next/link';
import { Suspense } from 'react';
import { ProductGrid } from './ProductCard';
import { ActiveFilters, DesktopFilters, MobileFilters, SortSelect, type Facets } from './Filters';
import CollectionHero, { type Chip } from './CollectionHero';
import type { Product } from '@/lib/types';

export interface Listing { title: string; description: string; image: string; items: Product[]; total: number; page: number; pages: number; facets: Facets; groups?: { slug: string; label: string; count: number }[] }

export type SearchParams = Record<string, string | string[] | undefined>;

const KEYS = ['q', 'group', 'size', 'color', 'minPrice', 'maxPrice', 'inStock', 'sort', 'page'];

/** Builds the API query string from the page URL (only known keys are forwarded). */
export function listingQuery(searchParams: SearchParams, handle?: string) {
  const sp = new URLSearchParams();
  if (handle) sp.set('handle', handle);
  for (const k of KEYS) {
    const v = searchParams[k];
    if (typeof v === 'string' && v) sp.set(k, v);
  }
  return sp.toString();
}

function Pagination({ page, pages, basePath, searchParams }: { page: number; pages: number; basePath: string; searchParams: SearchParams }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const k of KEYS) {
      const v = searchParams[k];
      if (typeof v === 'string' && v && k !== 'page') sp.set(k, v);
    }
    if (p > 1) sp.set('page', String(p));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  const cell = 'flex h-11 min-w-11 items-center justify-center border px-3 font-type text-[13px] uppercase tracking-[0.1em] transition-colors';
  return (
    <nav className="mt-14 flex items-center justify-center gap-2" aria-label="Pagination">
      {page > 1 && <Link href={href(page - 1)} className={`${cell} border-line bg-white hover:border-ink`} rel="prev">← Prev</Link>}
      {nums.map((n, i) => (
        <span key={n} className="flex items-center gap-2">
          {i > 0 && n - nums[i - 1] > 1 && <span className="text-soft">…</span>}
          <Link href={href(n)} aria-current={n === page ? 'page' : undefined} className={`${cell} ${n === page ? 'border-ink bg-ink text-white' : 'border-line bg-white hover:border-ink'}`}>{n}</Link>
        </span>
      ))}
      {page < pages && <Link href={href(page + 1)} className={`${cell} border-line bg-white hover:border-ink`} rel="next">Next →</Link>}
    </nav>
  );
}

export default function ProductListing({ data, basePath, searchParams, slug, chips }: { data: Listing; basePath: string; searchParams: SearchParams; slug?: string; chips?: Chip[] }) {
  return (
    <div className="bg-sand">
      <CollectionHero title={data.title} description={data.description} total={data.total} slug={slug} chips={chips} groups={data.groups} group={typeof searchParams.group === 'string' ? searchParams.group : ''} fallbackImage={data.image || data.items[0]?.images?.[0]?.url || ''} />

      <div className="container py-8 md:py-12">
        <Suspense fallback={<div className="h-10" />}>
          <div className="mb-6 flex items-center justify-between gap-4 border-b border-line pb-4">
            <div className="flex items-center gap-4">
              <MobileFilters facets={data.facets} />
              <p className="font-type text-[12px] uppercase tracking-[0.12em] text-soft" role="status">Showing {data.items.length} of {data.total}</p>
            </div>
            <SortSelect />
          </div>
          <ActiveFilters />
        </Suspense>

        <div className="flex gap-10">
          <Suspense fallback={null}><DesktopFilters facets={data.facets} /></Suspense>
          <div className="min-w-0 flex-1">
            {data.items.length ? (
              <ProductGrid products={data.items} cols={3} priorityCount={3} />
            ) : (
              <div className="flex flex-col items-center border border-line bg-white px-6 py-20 text-center">
                <p className="font-studio text-[32px] font-black uppercase leading-none md:text-[44px]">Nothing matches</p>
                <p className="mt-4 max-w-sm text-[15px] leading-6 text-soft">Try removing a filter or two, or browse everything we make.</p>
                <Link href="/collections/all" className="mt-8 inline-flex h-[52px] items-center gap-3 border-[1.5px] border-ink bg-ink px-7 font-type text-[13px] font-bold uppercase tracking-[0.14em] text-white transition-colors hover:bg-graphite">Shop all →</Link>
              </div>
            )}
            <Pagination page={data.page} pages={data.pages} basePath={basePath} searchParams={searchParams} />
          </div>
        </div>
      </div>
    </div>
  );
}
