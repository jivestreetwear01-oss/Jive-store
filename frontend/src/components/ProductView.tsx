'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from './StoreProvider';
import Img, { posterOf } from './Img';
import SizeChart from './SizeChart';
import { QtyStepper } from './CartDrawer';
import { ProductGrid } from './ProductCard';
import { ChevronIcon, CloseIcon, HeartIcon, PlayIcon, Spinner, Stars } from './Icons';
import { api, errorMessage } from '@/lib/api';
import type { Product, Ref, Review } from '@/lib/types';
import { formatDate, inr } from '@/lib/utils';
import { BULK_LABELS, bandPrices, lineMax, WHOLESALE_MAX_QTY } from '@/lib/wholesale';

const RECENT_KEY = 'jive_recent';

function Accordion({ title, children, defaultOpen = false }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-fog">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between py-5 text-left text-[12px] font-semibold uppercase tracking-label">
        {title} <ChevronIcon className={`h-4 w-4 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
            <div className="whitespace-pre-line pb-6 text-[14px] leading-7 text-graphite">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Gallery({ product, active, setActive }: { product: Product; active: number; setActive: (n: number) => void }) {
  const media = useMemo(
    () => [...product.images.map((m) => ({ type: 'image' as const, ...m })), ...(product.videos || []).map((m) => ({ type: 'video' as const, ...m }))],
    [product]
  );
  const current = media[active] || media[0];

  return (
    <div className="lg:sticky lg:top-24 lg:flex lg:gap-4 lg:self-start">
      {/* Desktop: thumbnail rail + main image */}
      <div className="no-scrollbar hidden max-h-[80vh] w-20 shrink-0 flex-col gap-3 overflow-y-auto lg:flex" role="tablist" aria-label="Product media">
        {media.map((m, i) => (
          <button key={i} role="tab" aria-selected={i === active} aria-label={m.type === 'video' ? 'Product video' : `View image ${i + 1}`} onClick={() => setActive(i)} className={`relative aspect-[3/4] w-full shrink-0 overflow-hidden bg-mist transition-opacity ${i === active ? 'ring-1 ring-ink ring-offset-2' : 'opacity-60 hover:opacity-100'}`}>
            <Img src={m.type === 'video' ? posterOf(m.url, m.poster) : m.url} alt="" sizes="80px" />
            {m.type === 'video' && <span className="absolute inset-0 flex items-center justify-center bg-black/20 text-white"><PlayIcon /></span>}
          </button>
        ))}
      </div>
      <div className="relative hidden aspect-[3/4] flex-1 overflow-hidden bg-mist lg:block">
        {current?.type === 'video' ? (
          <video key={current.url} src={current.url} poster={posterOf(current.url, current.poster)} controls autoPlay muted loop playsInline className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={current?.url} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
              <Img src={current?.url} alt={current?.alt || product.name} priority sizes="(min-width:1024px) 45vw, 100vw" />
            </motion.div>
          </AnimatePresence>
        )}
        {product.discountPercent > 0 && <span className="absolute left-4 top-4 bg-ink px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-white">−{product.discountPercent}%</span>}
      </div>

      {/* Mobile: swipeable strip */}
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory overflow-x-auto lg:hidden">
        {media.map((m, i) => (
          <div key={i} className="relative aspect-[3/4] w-[88vw] shrink-0 snap-center bg-mist first:ml-0">
            {m.type === 'video' ? (
              <video src={m.url} poster={posterOf(m.url, m.poster)} controls muted playsInline preload="none" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <Img src={m.url} alt={m.alt || `${product.name} — image ${i + 1}`} priority={i === 0} sizes="88vw" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Reviews({ product, initial }: { product: Product; initial: Review[] }) {
  const { user, toast } = useStore();
  const [reviews, setReviews] = useState(initial);
  const [form, setForm] = useState({ rating: 5, title: '', comment: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  const avg = reviews.length ? reviews.reduce((n, r) => n + r.rating, 0) / reviews.length : 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { review } = await api(`/products/${product._id}/reviews`, { body: form });
      setReviews((prev) => [review, ...prev.filter((r) => r._id !== review._id)]);
      setOpen(false);
      setForm({ rating: 5, title: '', comment: '' });
      toast('Thanks for your review');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="reviews" className="container border-t border-fog py-16 md:py-20" aria-labelledby="reviews-title">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 id="reviews-title" className="section-title">Reviews</h2>
          {reviews.length > 0 ? (
            <div className="mt-6 flex items-end gap-4">
              <span className="font-display text-6xl leading-none">{avg.toFixed(1)}</span>
              <span><Stars value={avg} className="h-4 w-4" /><span className="mt-1 block text-[13px] text-ash">{reviews.length} review{reviews.length > 1 ? 's' : ''}</span></span>
            </div>
          ) : (
            <p className="mt-5 text-[14px] text-graphite">No reviews yet. Be the first to share how it fits.</p>
          )}
          {user ? (
            <button onClick={() => setOpen((o) => !o)} className="btn-outline mt-7">{open ? 'Cancel' : 'Write a review'}</button>
          ) : (
            <Link href={`/login?next=/products/${product.slug}`} className="btn-outline mt-7">Sign in to review</Link>
          )}
        </div>

        <div className="lg:col-span-8">
          {open && (
            <form onSubmit={submit} className="mb-10 space-y-5 border border-fog p-5 md:p-7">
              <fieldset>
                <legend className="label">Your rating</legend>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" onClick={() => setForm((f) => ({ ...f, rating: n }))} aria-label={`${n} star${n > 1 ? 's' : ''}`} aria-pressed={form.rating === n} className="p-1">
                      <svg viewBox="0 0 24 24" className="h-7 w-7" fill={form.rating >= n ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.5} aria-hidden><path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.5 6.5 20.4l1-6.3L3 9.7l6.2-.9L12 3Z" /></svg>
                    </button>
                  ))}
                </div>
              </fieldset>
              <div><label htmlFor="rv-title" className="label">Headline (optional)</label><input id="rv-title" className="input" maxLength={120} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} /></div>
              <div><label htmlFor="rv-comment" className="label">Your review</label><textarea id="rv-comment" required minLength={3} maxLength={2000} rows={4} className="input" value={form.comment} onChange={(e) => setForm((f) => ({ ...f, comment: e.target.value }))} placeholder="How is the fit, fabric and quality?" /></div>
              {error && <p className="field-error" role="alert">{error}</p>}
              <button type="submit" disabled={busy} className="btn">{busy ? <Spinner /> : 'Submit review'}</button>
            </form>
          )}
          <ul className="divide-y divide-mist">
            {reviews.map((r) => (
              <li key={r._id} className="py-6 first:pt-0">
                <div className="flex items-center justify-between gap-4">
                  <Stars value={r.rating} />
                  <time className="text-[12px] text-ash" dateTime={r.createdAt}>{formatDate(r.createdAt)}</time>
                </div>
                {r.title && <p className="mt-3 text-[15px] font-semibold">{r.title}</p>}
                <p className="mt-2 text-[14px] leading-7 text-graphite">{r.comment}</p>
                <p className="mt-3 text-[12px] uppercase tracking-wider text-ash">{r.name}{r.verifiedPurchase && <span className="ml-2 text-ink">· Verified buyer</span>}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function RecentlyViewed({ excludeId }: { excludeId?: string }) {
  const [items, setItems] = useState<Product[]>([]);
  useEffect(() => {
    let ids: string[] = [];
    try {
      ids = JSON.parse(window.localStorage.getItem(RECENT_KEY) || '[]');
    } catch {
      /* ignore */
    }
    ids = ids.filter((id) => id !== excludeId).slice(0, 4);
    if (!ids.length) return;
    api(`/products/by-ids?ids=${ids.join(',')}`).then((r) => setItems(r.items)).catch(() => {});
  }, [excludeId]);
  if (!items.length) return null;
  return (
    <section className="container border-t border-fog py-16 md:py-20">
      <h2 className="section-title mb-8 md:mb-12">Recently viewed</h2>
      <ProductGrid products={items} />
    </section>
  );
}

export default function ProductView({ product, related, reviews, shipping }: { product: Product; related: Product[]; reviews: Review[]; shipping?: { freeAbove: number; estimatedDays: string } }) {
  const { addToCart, wishlist, toggleWishlist, toast } = useStore();
  const router = useRouter();
  const [color, setColor] = useState(product.colors[0]?.name || '');
  const [size, setSize] = useState('');
  const [qty, setQty] = useState(1);
  const [active, setActive] = useState(0);
  const [sizeError, setSizeError] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);

  const category = typeof product.category === 'object' ? (product.category as Ref) : null;
  const isFleece = /hoodie|sweat/i.test(category?.name || product.name);
  const stockOf = (s: string, c = color) => product.variants.find((v) => v.size === s && v.color === c)?.stock || 0;
  const stock = size ? stockOf(size) : 0;
  const colorStock = product.sizes.reduce((n, s) => n + stockOf(s), 0);
  const soldOut = product.totalStock <= 0;
  const shownPrice = (product.isWholesale && bandPrices(product, size)?.[0]) || product.finalPrice;
  const wished = wishlist.includes(product._id);

  // Remember this product for the "Recently viewed" rail.
  useEffect(() => {
    try {
      const ids: string[] = JSON.parse(window.localStorage.getItem(RECENT_KEY) || '[]');
      window.localStorage.setItem(RECENT_KEY, JSON.stringify([product._id, ...ids.filter((id) => id !== product._id)].slice(0, 12)));
    } catch {
      /* ignore */
    }
  }, [product._id]);

  // Products with a photo per colour show only the picked colour's photos; a colour without its own photo
  // shows the photos without a colour (the original model photo) and a note with its swatch.
  const perColour = product.images.some((m) => m.color);
  const ownPhoto = !perColour || product.images.some((m) => m.color === color);
  const shown = useMemo(() => {
    if (!perColour) return product;
    const own = product.images.filter((m) => m.color === color);
    return { ...product, images: own.length ? own : product.images.filter((m) => !m.color) };
  }, [product, perColour, color]);
  const colorHex = product.colors.find((c) => c.name === color)?.hex;

  const pickColor = (name: string) => {
    setColor(name);
    setQty(1);
    if (size && !stockOf(size, name)) setSize('');
    if (perColour) return setActive(0);
    const idx = product.images.findIndex((m) => (m.alt || '').toLowerCase().includes(name.toLowerCase()));
    if (idx >= 0) setActive(idx);
  };

  const buildItem = () => {
    if (!size) {
      setSizeError(true);
      document.getElementById('size-picker')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return null;
    }
    const image = product.images.find((m) => m.color === color)?.url || (perColour && product.images.find((m) => !m.color)?.url) || product.images.find((m) => (m.alt || '').toLowerCase().includes(color.toLowerCase()))?.url || product.images[0]?.url || '';
    const tiers = product.isWholesale ? bandPrices(product, size) : null;
    return {
      productId: product._id, slug: product.slug, name: product.name, image, size, color, qty, stock,
      price: tiers ? tiers[0] : product.finalPrice, mrp: tiers ? tiers[0] : product.price,
      ...(tiers && { tiers, maxQty: WHOLESALE_MAX_QTY }),
    };
  };

  const add = () => {
    const item = buildItem();
    if (!item) return;
    addToCart(item);
    toast('Added to cart');
  };
  const buyNow = () => {
    const item = buildItem();
    if (!item) return;
    addToCart(item);
    router.push('/checkout');
  };

  const stockNote = !size ? (colorStock > 0 ? 'In stock' : 'Sold out in this colour') : stock <= 0 ? 'Sold out in this size' : stock <= 5 ? `Only ${stock} left — selling fast` : 'In stock, ready to ship';
  const stockTone = (!size && colorStock > 0) || stock > 5 ? 'bg-emerald-600' : stock > 0 ? 'bg-amber-500' : 'bg-red-600';

  return (
    <>
      <div className="container pb-16 pt-6 md:pb-24 md:pt-10">
        <nav aria-label="Breadcrumb" className="mb-6 text-[11px] uppercase tracking-label text-ash">
          <Link href="/" className="hover:text-ink">Home</Link><span className="mx-2">/</span>
          {category && (<><Link href={`/collections/${category.slug}`} className="hover:text-ink">{category.name}</Link><span className="mx-2">/</span></>)}
          <span className="text-ink">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-16">
          <Gallery product={shown} active={active} setActive={setActive} />

          <div>
            <div className="flex flex-wrap gap-2">
              {product.isNewArrival && <span className="border border-ink px-2 py-1 text-[10px] font-semibold uppercase tracking-wider">New arrival</span>}
              {product.isBestSeller && <span className="bg-ink px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">Best seller</span>}
            </div>
            <h1 className="display mt-4 text-4xl md:text-5xl">{product.name}</h1>
            {reviews.length > 0 && (
              <a href="#reviews" className="mt-3 inline-flex items-center gap-2 text-[13px] text-graphite"><Stars value={product.ratingAvg} /> {product.ratingAvg.toFixed(1)} <span className="underline underline-offset-4">({reviews.length} review{reviews.length > 1 ? 's' : ''})</span></a>
            )}

            <div className="mt-5 flex flex-wrap items-baseline gap-3">
              <span className="text-2xl font-semibold tabular-nums">{inr(shownPrice)}</span>
              {product.discountPercent > 0 && (
                <>
                  <s className="text-[16px] tabular-nums text-ash">{inr(product.price)}</s>
                  <span className="bg-ink px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">Save {product.discountPercent}%</span>
                </>
              )}
            </div>
            <p className="mt-1 text-[12px] text-ash">{product.isWholesale ? 'Per piece for 1–49 pcs, inclusive of 5% GST' : 'MRP inclusive of all taxes'}</p>
            {product.isWholesale && <BulkTable product={product} size={size} />}

            {/* Colour */}
            <fieldset className="mt-8">
              <legend className="label">Colour: <span className="font-normal normal-case tracking-normal text-ash">{color}</span></legend>
              <div className="flex flex-wrap gap-3">
                {product.colors.map((c) => (
                  <button key={c.name} type="button" onClick={() => pickColor(c.name)} aria-label={c.name} aria-pressed={color === c.name} title={c.name} className={`h-9 w-9 rounded-full border transition-shadow ${color === c.name ? 'border-ink ring-1 ring-ink ring-offset-2' : 'border-fog hover:ring-1 hover:ring-fog hover:ring-offset-2'}`} style={{ backgroundColor: c.hex }} />
                ))}
              </div>
              {!ownPhoto && colorHex && (
                <p className="mt-3 flex items-center gap-2.5 text-[12px] text-ash">
                  <span className="h-5 w-5 shrink-0 rounded-full border border-fog" style={{ backgroundColor: colorHex }} aria-hidden />
                  Photo shows this style in another colour. Your {color} looks like the swatch.
                </p>
              )}
              {perColour && ownPhoto && (
                <p className="mt-3 text-[12px] text-ash">Colour preview: {color}. The real shade may differ slightly.</p>
              )}
            </fieldset>

            {/* Size */}
            <fieldset className="mt-7" id="size-picker">
              <div className="mb-2 flex items-center justify-between">
                <legend className="label !mb-0">Size{size && <span className="font-normal normal-case tracking-normal text-ash">: {size}</span>}</legend>
                <button type="button" onClick={() => setChartOpen(true)} className="text-[12px] underline underline-offset-4">Size chart</button>
              </div>
              <div className="grid grid-cols-6 gap-2">
                {product.sizes.map((s) => {
                  const out = stockOf(s) <= 0;
                  return (
                    <button key={s} type="button" disabled={out} aria-pressed={size === s} onClick={() => { setSize(s); setSizeError(false); setQty(1); }} className={`relative h-12 border text-[13px] font-semibold transition-colors ${size === s ? 'border-ink bg-ink text-white' : out ? 'cursor-not-allowed border-mist text-fog line-through' : 'border-fog hover:border-ink'}`}>
                      {s}<span className="sr-only">{out ? ' — sold out' : ''}</span>
                    </button>
                  );
                })}
              </div>
              {sizeError && <p className="field-error" role="alert">Please select a size</p>}
            </fieldset>

            <p className="mt-5 flex items-center gap-2 text-[13px]" role="status"><span className={`h-2 w-2 rounded-full ${stockTone}`} />{stockNote}</p>

            {/* Actions */}
            <div className="mt-6 flex gap-3">
              <QtyStepper qty={qty} max={Math.max(1, lineMax({ stock, tiers: product.isWholesale ? [0] : undefined }))} onChange={setQty} />
              <button onClick={add} disabled={soldOut || (!!size && stock <= 0)} className="btn-outline flex-1">{soldOut ? 'Sold out' : 'Add to cart'}</button>
              <button onClick={() => toggleWishlist(product._id)} aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'} aria-pressed={wished} className="flex h-12 w-12 shrink-0 items-center justify-center border border-fog transition-colors hover:border-ink"><HeartIcon filled={wished} /></button>
            </div>
            {!soldOut && <button onClick={buyNow} disabled={!!size && stock <= 0} className="btn mt-3 w-full">Buy it now</button>}

            <ul className="mt-7 grid grid-cols-2 gap-px border border-fog bg-fog text-[12px]">
              {[
                shipping?.freeAbove ? `Free shipping above ${inr(shipping.freeAbove)}` : 'Fast shipping across India',
                `Delivery in ${shipping?.estimatedDays || '4–7 business days'}`,
                product.isWholesale ? 'No returns or refunds (wholesale)' : 'Easy 7-day returns & exchanges',
                product.isWholesale ? 'Online payment only — no COD' : 'UPI, cards, net banking & COD',
              ].map((t) => (<li key={t} className="bg-white px-4 py-3.5 text-graphite">{t}</li>))}
            </ul>

            <div className="mt-8 border-t border-fog">
              <Accordion title="Description" defaultOpen>{product.description || 'Details coming soon.'}</Accordion>
              {product.fabric && <Accordion title="Fabric details">{product.fabric}</Accordion>}
              {product.fit && <Accordion title="Fit information">{product.fit}</Accordion>}
              <Accordion title="Size chart"><SizeChart name={isFleece ? 'Hoodies & Sweatshirts' : 'Oversized T-Shirts'} /></Accordion>
              {product.care && <Accordion title="Washing instructions">{product.care}</Accordion>}
            </div>
          </div>
        </div>
      </div>

      <Reviews product={product} initial={reviews} />

      {related.length > 0 && (
        <section className="container border-t border-fog py-16 md:py-20">
          <h2 className="section-title mb-8 md:mb-12">You may also like</h2>
          <ProductGrid products={related} />
        </section>
      )}
      <RecentlyViewed excludeId={product._id} />

      {/* Size chart modal */}
      <AnimatePresence>
        {chartOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 md:items-center md:p-6" onClick={() => setChartOpen(false)}>
            <motion.div initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto bg-white p-6 md:p-9" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Size chart">
              <div className="mb-6 flex items-start justify-between">
                <h2 className="display text-3xl">Size chart</h2>
                <button onClick={() => setChartOpen(false)} aria-label="Close" className="-mr-2 -mt-2 p-2"><CloseIcon /></button>
              </div>
              <SizeChart name={isFleece ? 'Hoodies & Sweatshirts' : 'Oversized T-Shirts'} />
              <p className="mt-5 text-[13px] leading-6 text-ash">Measurements are of the garment laid flat, with a tolerance of ±0.5 in. Our pieces are cut oversized — take your usual size for the intended fit.</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile sticky bar */}
      {!soldOut && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-fog bg-white p-3 lg:hidden">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-medium uppercase">{product.name}</p>
            <p className="text-[13px] font-semibold tabular-nums">{inr(shownPrice)}{size && <span className="ml-2 font-normal text-ash">{size} / {color}</span>}</p>
          </div>
          <button onClick={add} className="btn h-11 shrink-0 px-6">Add to cart</button>
        </div>
      )}
    </>
  );
}

/** Bulk price table for wholesale blanks. Quantities add up across every wholesale style in the cart. */
function BulkTable({ product, size }: { product: Product; size: string }) {
  const bands = product.wholesaleBands || [];
  const prices = bandPrices(product, size);
  if (!prices) return null;
  const sizeNote = bands.length > 1 ? (size ? ` (size ${size})` : ` (${bands[0].sizes.join(', ') || 'all sizes'}; pick a size for its price)`) : '';
  return (
    <div className="mt-6 border border-fog">
      <p className="border-b border-fog bg-mist px-4 py-2.5 text-[11px] font-semibold uppercase tracking-label">Wholesale price per piece{sizeNote}</p>
      <div className="grid grid-cols-5 divide-x divide-fog text-center">
        {prices.map((p, i) => (
          <div key={i} className="px-1 py-3">
            <p className="text-[10px] uppercase tracking-wider text-ash">{BULK_LABELS[i]}</p>
            <p className="mt-1 text-[14px] font-semibold tabular-nums">{inr(p)}</p>
          </div>
        ))}
      </div>
      <p className="border-t border-fog px-4 py-2.5 text-[12px] text-ash">Mix styles, colours and sizes: the price is based on your total wholesale quantity in the cart. Plain blanks, no print.</p>
      <p className="border-t border-fog px-4 py-2.5 text-[12px] font-semibold">Wholesale items are online payment only (no COD), non-returnable and non-refundable. Please check sizes and colours before ordering.</p>
    </div>
  );
}
