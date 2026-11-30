'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Img, { posterOf } from './Img';
import { ProductGrid } from './ProductCard';
import { ArrowIcon, PlayIcon } from './Icons';
import type { Banner, Product, Ref } from '@/lib/types';
import { inr } from '@/lib/utils';

/* ---------- Hero ---------- */
export function HeroSlider({ banners }: { banners: Banner[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = banners.length;

  useEffect(() => {
    if (n < 2 || paused) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 6500);
    return () => clearInterval(t);
  }, [n, paused]);

  if (!n) {
    return (
      <section className="flex h-[70vh] items-center justify-center bg-ink text-white">
        <div className="text-center">
          <h1 className="display text-7xl md:text-9xl">JIVE</h1>
          <Link href="/collections/all" className="btn-light mt-8">Shop all</Link>
        </div>
      </section>
    );
  }
  const b = banners[i];

  return (
    <section className="relative h-[calc(100svh-6.25rem)] min-h-[520px] max-h-[900px] overflow-hidden bg-ink" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} aria-roledescription="carousel" aria-label="Featured campaigns">
      <AnimatePresence initial={false}>
        <motion.div key={b._id} className="absolute inset-0" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}>
          {b.videoUrl ? (
            <video src={b.videoUrl} poster={posterOf(b.videoUrl, b.image)} autoPlay muted loop playsInline className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <>
              <div className="absolute inset-0 hidden md:block"><Img src={b.image} alt="" priority={i === 0} sizes="100vw" /></div>
              <div className="absolute inset-0 md:hidden"><Img src={b.mobileImage || b.image} alt="" priority={i === 0} sizes="100vw" /></div>
            </>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
        </motion.div>
      </AnimatePresence>

      <div className="container relative flex h-full flex-col justify-end pb-14 text-white md:pb-20">
        <motion.div key={`t-${b._id}`} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.25, ease: [0.22, 1, 0.36, 1] }} className="max-w-3xl">
          {b.eyebrow && <p className="mb-4 text-[11px] font-semibold uppercase tracking-label text-white/80">{b.eyebrow}</p>}
          <h1 className="display text-[15vw] sm:text-7xl lg:text-[112px]">{b.title}</h1>
          {b.subtitle && <p className="mt-5 max-w-md text-[15px] leading-6 text-white/80 md:text-base">{b.subtitle}</p>}
          <Link href={b.link || '/collections/all'} className="btn-light mt-8">{b.ctaText || 'Shop now'} <ArrowIcon /></Link>
        </motion.div>
      </div>

      {n > 1 && (
        <div className="absolute bottom-6 right-4 flex gap-2 md:right-12">
          {banners.map((x, k) => (
            <button key={x._id} onClick={() => setI(k)} aria-label={`Show slide ${k + 1}`} aria-current={k === i} className="group py-3">
              <span className={`block h-0.5 w-10 transition-colors ${k === i ? 'bg-white' : 'bg-white/35 group-hover:bg-white/70'}`} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------- Value marquee ---------- */
export function Marquee({ items }: { items: string[] }) {
  const row = [...items, ...items];
  return (
    <div className="overflow-hidden border-y border-ink bg-white py-4" aria-hidden>
      <div className="flex w-max animate-marquee gap-10 hover:[animation-play-state:paused]">
        {[0, 1].map((k) => (
          <div key={k} className="flex shrink-0 items-center gap-10">
            {row.map((t, idx) => (
              <span key={idx} className="flex items-center gap-10 font-display text-xl uppercase tracking-wide md:text-2xl">
                {t} <span className="h-1.5 w-1.5 rounded-full bg-ink" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Collections with tabs ---------- */
export function CollectionTabs({ groups }: { groups: { collection: Ref; products: Product[] }[] }) {
  const usable = groups.filter((g) => g.products.length);
  const [active, setActive] = useState(0);
  if (!usable.length) return null;
  const g = usable[Math.min(active, usable.length - 1)];
  return (
    <div>
      <div className="mb-8 flex flex-col gap-6 md:mb-12 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow mb-3">The collections</p>
          <div className="no-scrollbar -mx-4 flex gap-6 overflow-x-auto px-4 md:mx-0 md:gap-10 md:px-0" role="tablist" aria-label="Collections">
            {usable.map((x, k) => (
              <button key={x.collection._id} role="tab" aria-selected={k === active} onClick={() => setActive(k)} className={`section-title shrink-0 transition-colors ${k === active ? 'text-ink' : 'text-fog hover:text-ash'}`}>
                {x.collection.name}
              </button>
            ))}
          </div>
        </div>
        <Link href={`/collections/${g.collection.slug}`} className="link-underline shrink-0 self-start md:self-auto">View all {g.collection.name}</Link>
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={g.collection._id} role="tabpanel" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
          {g.collection.description && <p className="mb-8 max-w-xl text-[15px] text-graphite">{g.collection.description}</p>}
          <ProductGrid products={g.products.slice(0, 4)} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ---------- Shop by video ---------- */
export interface Reel { _id: string; title: string; videoUrl: string; poster: string; product: Product | null }

export function VideoCard({ reel }: { reel: Reel }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const poster = posterOf(reel.videoUrl, reel.poster) || reel.product?.images[0]?.url;

  // Play only while on screen; never auto-download off-screen clips.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
        else {
          el.pause();
          setPlaying(false);
        }
      },
      { threshold: 0.6 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const p = reel.product;
  return (
    <article className="group w-[62vw] shrink-0 snap-start sm:w-[300px]">
      <div className="relative aspect-[9/16] overflow-hidden bg-coal">
        {reel.videoUrl ? (
          <video ref={ref} src={reel.videoUrl} poster={poster} muted loop playsInline preload="none" className="absolute inset-0 h-full w-full object-cover" aria-label={reel.title || p?.name || 'Product video'} />
        ) : (
          <Img src={poster} alt={reel.title || p?.name || ''} sizes="300px" />
        )}
        {!playing && (
          <span className="pointer-events-none absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink"><PlayIcon /></span>
        )}
        {p && (
          <Link href={`/products/${p.slug}`} className="absolute inset-x-3 bottom-3 flex items-center gap-3 bg-white p-2.5 transition-transform duration-300 group-hover:-translate-y-1">
            <span className="relative block h-14 w-11 shrink-0 overflow-hidden bg-mist"><Img src={p.images[0]?.url} alt="" sizes="44px" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-semibold uppercase tracking-wide">{p.name}</span>
              <span className="text-[13px] tabular-nums">{inr(p.finalPrice)} {p.discountPercent > 0 && <s className="ml-1 text-[11px] text-ash">{inr(p.price)}</s>}</span>
            </span>
            <ArrowIcon className="mr-1 h-4 w-4 shrink-0" />
          </Link>
        )}
      </div>
    </article>
  );
}

export function VideoRail({ reels }: { reels: Reel[] }) {
  if (!reels.length) return null;
  return (
    <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 md:-mx-8 md:gap-5 md:px-8 xl:-mx-12 xl:px-12">
      {reels.map((r) => (<VideoCard key={r._id} reel={r} />))}
    </div>
  );
}
