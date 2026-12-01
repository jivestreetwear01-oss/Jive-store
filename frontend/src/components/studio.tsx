'use client';

/* "Studio" homepage sections (Option E): photography-led, Archivo headlines, typewriter labels. */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowIcon } from './Icons';

const S = '/studio';
const ease = [0.22, 1, 0.36, 1] as const;

export const label = 'font-type text-[12px] uppercase tracking-[0.14em] md:text-[13px]';
export const studioH2 = 'font-studio text-[40px] font-black uppercase leading-[0.95] tracking-[-0.02em] md:text-[64px] lg:text-[76px]';
const btn = `inline-flex h-[52px] items-center gap-3 border-[1.5px] border-ink px-6 font-type text-[12px] font-bold uppercase tracking-[0.14em] transition-colors duration-300 md:px-7 md:text-[13px]`;
export const btnDark = `${btn} bg-ink text-white hover:bg-graphite`;
export const btnLine = `${btn} text-ink hover:bg-ink hover:text-white`;
const btnLight = `${btn} border-white text-white hover:bg-white hover:text-ink`;

/* ---------- Hero: intro video + headline + photo strip ---------- */
const STRIP = [
  { src: `${S}/model-woman-white-walk.jpg`, alt: 'Model in a white oversized tee', label: 'Tees', href: '/collections/graphic-t-shirts' },
  { src: `${S}/model-woman-black-window.jpg`, alt: 'Model in a black tee by a window', label: 'Essentials', href: '/collections/essentials' },
  { src: `${S}/model-man-white-back.jpg`, alt: 'Back print on a white tee', label: 'Back prints', href: '/collections/new-arrivals' },
];

export function StudioHero() {
  const reduce = useReducedMotion();
  return (
    <section className="grid border-b border-line lg:min-h-[calc(100svh-104px)] lg:grid-cols-[1.05fr_0.95fr]">
      <div className="relative h-[64svh] min-h-[420px] overflow-hidden bg-stone sm:h-[72svh] lg:h-auto">
        <video
          src={`${S}/jive-intro-studio.mp4`}
          poster={`${S}/jive-intro-studio-poster.jpg`}
          autoPlay={!reduce}
          muted
          loop
          playsInline
          preload="metadata"
          aria-label="JIVE intro: models in JIVE oversized tees, then the JIVE logo and the tagline Built heavy, worn loose"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <Link href="/collections/new-arrivals" className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-4 bg-white px-4 py-3 shadow-[0_10px_30px_rgba(0,0,0,0.08)] sm:bottom-6 sm:left-6 sm:right-auto">
          <span className="flex items-center gap-3"><span className="h-2 w-2 shrink-0 rounded-full bg-signal" /><span className={label}>Drop 08 — new tees &amp; hoodies</span></span>
          <ArrowIcon />
        </Link>
      </div>

      <div className="flex flex-col justify-between gap-10 bg-sand px-4 py-8 sm:px-10 sm:py-12 lg:px-14 lg:py-14">
        <div>
          <span className={`${label} text-soft`}>Drop 08 — out now</span>
          <h1 className="mt-5 font-studio text-[15vw] font-black uppercase leading-[0.92] tracking-[-0.025em] sm:text-[86px] lg:text-[clamp(64px,6.4vw,112px)]">
            {['Built heavy.', 'Worn loose.'].map((t, k) => (
              <span key={t} className="block overflow-hidden">
                <motion.span className={`block ${k === 1 ? 'text-transparent [-webkit-text-stroke:2px_#0a0a0a]' : ''}`} initial={reduce ? false : { y: '105%' }} animate={{ y: 0 }} transition={{ duration: 0.9, delay: 0.1 + k * 0.1, ease }}>
                  {t}
                </motion.span>
              </span>
            ))}
          </h1>
          <motion.div initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.4, ease }}>
            <p className="mt-6 max-w-[40ch] text-[16px] leading-7 text-soft md:text-[18px]">Premium oversized tees and hoodies in 240 GSM cotton. Designed in India, printed in small batches, made to be lived in.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/collections/new-arrivals" className={btnDark}>Shop the drop <ArrowIcon /></Link>
              <Link href="/collections/oversized-hoodies" className={btnLine}>Shop hoodies</Link>
            </div>
          </motion.div>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {STRIP.map((s) => (
            <Link key={s.label} href={s.href} className="group relative aspect-[3/4] overflow-hidden bg-stone">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.src} alt={s.alt} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
              <span className="absolute bottom-2 left-2 bg-white px-2 py-1 font-type text-[10px] uppercase tracking-[0.12em] sm:text-[11px]">{s.label}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Marquee ---------- */
export function StudioMarquee({ items }: { items: string[] }) {
  const row = [...items, ...items];
  return (
    <div className="overflow-hidden border-b border-line bg-white" aria-hidden>
      <div className="flex w-max animate-marquee gap-12 py-4 md:py-5">
        {row.map((t, i) => (
          <span key={i} className="flex items-center gap-12 font-studio text-[16px] font-extrabold uppercase md:text-[20px]">
            {t}<span className="h-2 w-2 rounded-full bg-signal" />
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------- Section heading ---------- */
export function StudioHead({ title, note, href, cta }: { title: string; note?: string; href?: string; cta?: string }) {
  return (
    <div className="mb-8 flex flex-col items-start justify-between gap-4 md:mb-12 md:flex-row md:items-end md:gap-8">
      <h2 className={studioH2}>{title}</h2>
      {note && <p className="max-w-[40ch] text-[15px] leading-6 text-soft">{note}</p>}
      {href && cta && <Link href={href} className={`${btnLine} shrink-0`}>{cta} <ArrowIcon /></Link>}
    </div>
  );
}

/* ---------- Why JIVE ---------- */
const FEATURES = [
  { t: '240 GSM cotton', d: 'Thick, soft and structured. It holds its shape wash after wash.', icon: <path d="M4 7l4-3h8l4 3-3 3v10H7V10z" /> },
  { t: 'Oversized fit', d: 'Dropped shoulders and a boxy body. Order your usual size.', icon: <path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4" /> },
  { t: 'Limited drops', d: 'Small batches only. Once a design sells out, it rarely comes back.', icon: <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></> },
  { t: 'Easy returns', d: '7-day returns, cash on delivery and free shipping over ₹1,499.', icon: <path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" /> },
];

export function StudioFeatures() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
      {FEATURES.map((f, k) => (
        <div key={f.t} className="flex flex-col gap-3 border border-line bg-white p-6 transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(0,0,0,0.06)] sm:min-h-[280px] md:p-7">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-sand">
            <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-ink" strokeWidth={1.7} aria-hidden>{f.icon}</svg>
          </span>
          <span className={`${label} text-soft`}>{String(k + 1).padStart(2, '0')}</span>
          <h3 className="font-studio text-[22px] font-black uppercase leading-none sm:mt-auto md:text-[24px]">{f.t}</h3>
          <p className="text-[15px] leading-6 text-soft">{f.d}</p>
        </div>
      ))}
    </div>
  );
}

/* ---------- Shop the look (lookbook photos that link into collections) ---------- */
const LOOKS = [
  { src: `${S}/model-man-black-box.jpg`, alt: 'Model in a black oversized tee', name: 'Black oversized tees', href: '/collections/essentials', badge: 'Best seller' },
  { src: `${S}/model-woman-white-phone.jpg`, alt: 'Model in a white oversized tee', name: 'White oversized tees', href: '/collections/basics' },
  { src: `${S}/model-woman-black-back.jpg`, alt: 'Back print on a black tee', name: 'Back print tees', href: '/collections/graphic-t-shirts', badge: 'New' },
  { src: `${S}/hanger-37.jpg`, alt: 'Bone heavyweight hoodie with back print', name: 'Heavy hoodies', href: '/collections/oversized-hoodies', badge: 'Hoodie' },
];

export function StudioLooks() {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {LOOKS.map((l) => (
        <Link key={l.name} href={l.href} className="group flex flex-col gap-3">
          <div className="relative aspect-[3/4] overflow-hidden bg-stone">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={l.src} alt={l.alt} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
            {l.badge && <span className="absolute left-3 top-3 bg-ink px-2 py-1 font-type text-[10px] uppercase tracking-[0.12em] text-white md:text-[11px]">{l.badge}</span>}
          </div>
          <span className="flex items-center justify-between gap-2 text-[14px] font-semibold md:text-[15px]">{l.name}<ArrowIcon /></span>
        </Link>
      ))}
    </div>
  );
}

/* ---------- Banner carousel (3 Studio banners, wide on desktop, tall on phones) ---------- */
const BANNERS = [
  { n: 1, href: '/collections/graphic-t-shirts', alt: 'Loud on the back. The back print collection: oversized black tees with bold back prints.' },
  { n: 2, href: '/collections/new-arrivals', alt: '10% off your first order with code JIVE10. Minimum order ₹999, maximum discount ₹500.' },
  { n: 3, href: '/collections/all', alt: 'Everyday. Oversized. Free shipping over ₹1,499, cash on delivery and easy 7-day returns.' },
];

export function StudioBanners() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (paused || reduce) return;
    const t = setInterval(() => setI((v) => (v + 1) % BANNERS.length), 6000);
    return () => clearInterval(t);
  }, [paused, reduce]);
  return (
    <section aria-roledescription="carousel" aria-label="JIVE campaigns" className="relative" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="relative aspect-[4/5] overflow-hidden bg-stone md:aspect-[12/5]">
        {BANNERS.map((b, k) => (
          <Link key={b.n} href={b.href} aria-hidden={k !== i} tabIndex={k === i ? 0 : -1} className={`absolute inset-0 transition-opacity duration-700 ${k === i ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
            <picture>
              <source media="(min-width: 768px)" srcSet={`${S}/banner-${b.n}-wide.jpg`} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${S}/banner-${b.n}-tall.jpg`} alt={b.alt} loading={k === 0 ? 'eager' : 'lazy'} className="h-full w-full object-cover" />
            </picture>
          </Link>
        ))}
      </div>
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2 md:bottom-6">
        {BANNERS.map((b, k) => (
          <button key={b.n} onClick={() => setI(k)} aria-label={`Show banner ${k + 1}`} aria-current={k === i} className={`h-1.5 transition-all duration-300 ${k === i ? 'w-8 bg-signal' : 'w-4 bg-ink/30 hover:bg-ink/60'}`} />
        ))}
      </div>
    </section>
  );
}

/* ---------- About ---------- */
export function StudioAbout() {
  return (
    <section id="about" className="bg-ink py-16 text-white md:py-28">
      <div className="container grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <div className="grid h-[420px] grid-cols-[1.2fr_1fr] grid-rows-2 gap-2 sm:h-[560px] sm:gap-3 lg:h-[640px]">
          {[['model-man-black-arms.jpg', 'Model in a black JIVE tee', 'row-span-2'], ['model-woman-black-stool.jpg', 'Model in a black tee on a stool', ''], ['ghost-black-print.jpg', 'Black JIVE printed tee', '']].map(([f, a, c]) => (
            <div key={f} className={`overflow-hidden bg-coal ${c}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${S}/${f}`} alt={a} loading="lazy" className="h-full w-full object-cover" />
            </div>
          ))}
        </div>
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${S}/logo-white.png`} alt="jive streetwear" width={640} height={363} className="h-auto w-44 md:w-56" />
          <h2 className="mt-7 font-studio text-[40px] font-black uppercase leading-[0.95] tracking-[-0.02em] md:text-[64px]">Made for the street. Made here.</h2>
          <p className="mt-6 max-w-[48ch] text-[16px] leading-7 text-[#b9b6ae] md:text-[17px]">JIVE started with one problem: oversized tees that went thin and shapeless after a month. So we made ours heavier, cut them looser and print every design ourselves, in small runs, in India.</p>
          <div className="my-10 grid grid-cols-3 border-t border-white/15">
            {[['240', 'GSM fabric'], ['7-day', 'Easy returns'], ['100%', 'Made in India']].map(([n, l]) => (
              <div key={l} className="pt-5">
                <b className="block font-studio text-[32px] font-black md:text-[44px]">{n}</b>
                <span className="font-type text-[10px] uppercase tracking-[0.08em] text-[#9d9a93] sm:text-[12px] sm:tracking-[0.14em] md:text-[13px]">{l}</span>
              </div>
            ))}
          </div>
          <Link href="/about" className={btnLight}>Read our story <ArrowIcon /></Link>
        </div>
      </div>
    </section>
  );
}
