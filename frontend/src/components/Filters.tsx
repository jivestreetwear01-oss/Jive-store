'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CloseIcon, FilterIcon } from './Icons';
import type { Color } from '@/lib/types';
import { inr } from '@/lib/utils';

export interface Facets { sizes: string[]; colors: Color[]; minPrice: number; maxPrice: number }

const SORTS = [
  ['featured', 'Featured'],
  ['newest', 'Newest'],
  ['best-selling', 'Best selling'],
  ['price-asc', 'Price: low to high'],
  ['price-desc', 'Price: high to low'],
  ['rating', 'Top rated'],
];

function useFilterNav() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  const apply = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) v ? next.set(k, v) : next.delete(k);
    next.delete('page'); // any filter change returns to page 1
    const qs = next.toString();
    start(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  const list = (key: string) => (params.get(key) || '').split(',').filter(Boolean);
  const toggle = (key: string, value: string) => {
    const cur = list(key);
    const out = cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value];
    apply({ [key]: out.join(',') || null });
  };
  return { params, apply, list, toggle, pending };
}

function Panel({ facets }: { facets: Facets }) {
  const { params, apply, list, toggle } = useFilterNav();
  const [min, setMin] = useState(params.get('minPrice') || '');
  const [max, setMax] = useState(params.get('maxPrice') || '');
  useEffect(() => {
    setMin(params.get('minPrice') || '');
    setMax(params.get('maxPrice') || '');
  }, [params]);

  const sizes = list('size');
  const colors = list('color');
  const head = 'mb-4 text-[11px] font-semibold uppercase tracking-label';

  return (
    <div className="space-y-9">
      <fieldset>
        <legend className={head}>Size</legend>
        <div className="grid grid-cols-3 gap-2">
          {facets.sizes.map((s) => (
            <button key={s} type="button" aria-pressed={sizes.includes(s)} onClick={() => toggle('size', s)} className={`h-10 border text-[12px] font-semibold transition-colors ${sizes.includes(s) ? 'border-ink bg-ink text-white' : 'border-fog hover:border-ink'}`}>{s}</button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={head}>Colour</legend>
        <div className="space-y-2.5">
          {facets.colors.map((c) => (
            <button key={c.name} type="button" aria-pressed={colors.includes(c.name)} onClick={() => toggle('color', c.name)} className="flex w-full items-center gap-3 text-left text-[14px]">
              <span className={`h-5 w-5 rounded-full border ${colors.includes(c.name) ? 'border-ink ring-2 ring-ink ring-offset-2' : 'border-fog'}`} style={{ backgroundColor: c.hex }} />
              <span className={colors.includes(c.name) ? 'font-semibold' : ''}>{c.name}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={head}>Price</legend>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            apply({ minPrice: min || null, maxPrice: max || null });
          }}
        >
          <input type="number" inputMode="numeric" min={0} value={min} onChange={(e) => setMin(e.target.value)} placeholder={`${facets.minPrice}`} aria-label="Minimum price" className="input h-10 px-3" />
          <span className="text-ash">–</span>
          <input type="number" inputMode="numeric" min={0} value={max} onChange={(e) => setMax(e.target.value)} placeholder={`${facets.maxPrice}`} aria-label="Maximum price" className="input h-10 px-3" />
          <button type="submit" className="h-10 shrink-0 border border-ink px-3 text-[11px] font-semibold uppercase tracking-wider hover:bg-ink hover:text-white">Go</button>
        </form>
        <p className="mt-2 text-[12px] text-ash">{inr(facets.minPrice)} – {inr(facets.maxPrice)}</p>
      </fieldset>

      <label className="flex cursor-pointer items-center gap-3 text-[14px]">
        <input type="checkbox" checked={params.get('inStock') === '1'} onChange={(e) => apply({ inStock: e.target.checked ? '1' : null })} className="h-4 w-4 accent-black" />
        In stock only
      </label>
    </div>
  );
}

export function SortSelect() {
  const { params, apply } = useFilterNav();
  return (
    <label className="flex items-center gap-2 text-[12px] uppercase tracking-wider">
      <span className="hidden text-ash sm:inline">Sort</span>
      <select value={params.get('sort') || 'featured'} onChange={(e) => apply({ sort: e.target.value === 'featured' ? null : e.target.value })} className="h-10 cursor-pointer border border-fog bg-white px-3 text-[13px] font-medium normal-case tracking-normal focus:border-ink focus:outline-none">
        {SORTS.map(([v, l]) => (<option key={v} value={v}>{l}</option>))}
      </select>
    </label>
  );
}

export function ActiveFilters() {
  const { params, apply, list, toggle } = useFilterNav();
  const chips: { label: string; clear: () => void }[] = [
    ...list('size').map((s) => ({ label: `Size ${s}`, clear: () => toggle('size', s) })),
    ...list('color').map((c) => ({ label: c, clear: () => toggle('color', c) })),
  ];
  if (params.get('minPrice') || params.get('maxPrice')) chips.push({ label: `${params.get('minPrice') ? inr(Number(params.get('minPrice'))) : 'Any'} – ${params.get('maxPrice') ? inr(Number(params.get('maxPrice'))) : 'Any'}`, clear: () => apply({ minPrice: null, maxPrice: null }) });
  if (params.get('inStock')) chips.push({ label: 'In stock', clear: () => apply({ inStock: null }) });
  if (!chips.length) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <button key={c.label} onClick={c.clear} className="flex items-center gap-2 border border-ink px-3 py-1.5 text-[12px] font-medium" aria-label={`Remove filter ${c.label}`}>{c.label} <CloseIcon className="h-3 w-3" /></button>
      ))}
      <button onClick={() => apply({ size: null, color: null, minPrice: null, maxPrice: null, inStock: null })} className="ml-1 text-[12px] underline underline-offset-4">Clear all</button>
    </div>
  );
}

export function DesktopFilters({ facets }: { facets: Facets }) {
  return (
    <aside className="hidden w-56 shrink-0 lg:block" aria-label="Filters">
      <div className="sticky top-24"><Panel facets={facets} /></div>
    </aside>
  );
}

export function MobileFilters({ facets }: { facets: Facets }) {
  const [open, setOpen] = useState(false);
  const { params } = useFilterNav();
  const count = ['size', 'color', 'minPrice', 'maxPrice', 'inStock'].filter((k) => params.get(k)).length;
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);
  return (
    <>
      <button onClick={() => setOpen(true)} className="flex h-10 items-center gap-2 border border-fog px-4 text-[12px] font-semibold uppercase tracking-wider lg:hidden"><FilterIcon /> Filter{count ? ` (${count})` : ''}</button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] bg-black/50 lg:hidden" onClick={() => setOpen(false)}>
            <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'tween', duration: 0.35 }} className="absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col bg-white" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Filters">
              <div className="flex h-14 shrink-0 items-center justify-between border-b border-fog px-5">
                <h2 className="text-[12px] font-semibold uppercase tracking-label">Filters</h2>
                <button onClick={() => setOpen(false)} aria-label="Close filters" className="-mr-2 p-2"><CloseIcon /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-5"><Panel facets={facets} /></div>
              <div className="shrink-0 border-t border-fog p-4"><button onClick={() => setOpen(false)} className="btn w-full">Show results</button></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
