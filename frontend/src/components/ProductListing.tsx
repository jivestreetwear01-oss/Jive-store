import Link from 'next/link';
import { Suspense } from 'react';
import { ProductGrid } from './ProductCard';
import { ActiveFilters, DesktopFilters, MobileFilters, SortSelect, type Facets } from './Filters';
import type { Product } from '@/lib/types';

export interface Listing { title: string; description: string; image: string; items: Product[]; total: number; page: number; pages: number; facets: Facets }

export type SearchParams = Record<string, string | string[] | undefined>;

const KEYS = ['q', 'size', 'color', 'minPrice', 'maxPrice', 'inStock', 'sort', 'page'];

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
  const cell = 'flex h-10 min-w-10 items-center justify-center border px-3 text-[13px] font-medium transition-colors';
  return (
    <nav className="mt-14 flex items-center justify-center gap-2" aria-label="Pagination">
      {page > 1 && <Link href={href(page - 1)} className={`${cell} border-fog hover:border-ink`} rel="prev">Prev</Link>}
      {nums.map((n, i) => (
        <span key={n} className="flex items-center gap-2">
          {i > 0 && n - nums[i - 1] > 1 && <span className="text-ash">…</span>}
          <Link href={href(n)} aria-current={n === page ? 'page' : undefined} className={`${cell} ${n === page ? 'border-ink bg-ink text-white' : 'border-fog hover:border-ink'}`}>{n}</Link>
        </span>
      ))}
      {page < pages && <Link href={href(page + 1)} className={`${cell} border-fog hover:border-ink`} rel="next">Next</Link>}
    </nav>
  );
}

export default function ProductListing({ data, basePath, searchParams, eyebrow = 'Collection' }: { data: Listing; basePath: string; searchParams: SearchParams; eyebrow?: string }) {
  return (
    <>
      <header className="border-b border-fog bg-bone">
        <div className="container py-12 md:py-16">
          <nav aria-label="Breadcrumb" className="mb-5 text-[11px] uppercase tracking-label text-ash">
            <Link href="/" className="hover:text-ink">Home</Link> <span className="mx-2">/</span> <span className="text-ink">{data.title}</span>
          </nav>
          <p className="eyebrow mb-3">{eyebrow}</p>
          <h1 className="display text-5xl md:text-7xl">{data.title}</h1>
          {data.description && <p className="mt-5 max-w-xl text-[15px] leading-7 text-graphite">{data.description}</p>}
        </div>
      </header>

      <div className="container py-8 md:py-12">
        <Suspense fallback={<div className="h-10" />}>
          <div className="mb-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <MobileFilters facets={data.facets} />
              <p className="text-[13px] text-ash" role="status">{data.total} {data.total === 1 ? 'product' : 'products'}</p>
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
              <div className="flex flex-col items-center py-24 text-center">
                <p className="font-display text-3xl uppercase">Nothing matches</p>
                <p className="mt-3 max-w-sm text-[14px] text-ash">Try removing a filter or two, or browse everything we make.</p>
                <Link href="/collections/all" className="btn mt-7">Shop all</Link>
              </div>
            )}
            <Pagination page={data.page} pages={data.pages} basePath={basePath} searchParams={searchParams} />
          </div>
        </div>
      </div>
    </>
  );
}
