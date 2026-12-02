'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useStore } from './StoreProvider';
import Img from './Img';
import { HeartIcon } from './Icons';
import type { Product } from '@/lib/types';
import { inr } from '@/lib/utils';

export default function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const { wishlist, toggleWishlist, addToCart, toast } = useStore();
  const [quick, setQuick] = useState(false);
  const wished = wishlist.includes(product._id);
  const soldOut = product.totalStock <= 0;
  const color = product.colors[0];
  const stockFor = (size: string) => product.variants.find((v) => v.size === size && v.color === color?.name)?.stock || 0;

  const quickAdd = (size: string) => {
    const stock = stockFor(size);
    if (!stock || !color) return;
    addToCart({ productId: product._id, slug: product.slug, name: product.name, image: product.images[0]?.url || '', size, color: color.name, qty: 1, price: product.finalPrice, mrp: product.price, stock });
    toast(`Added ${product.name} (${size})`);
    setQuick(false);
  };

  return (
    <article className="group relative" onMouseLeave={() => setQuick(false)}>
      <div className="relative aspect-[3/4] overflow-hidden bg-mist">
        <Link href={`/products/${product.slug}`} aria-label={product.name} className="absolute inset-0">
          <Img src={product.images[0]?.url} alt={product.images[0]?.alt || product.name} priority={priority} className="object-cover transition-all duration-700 ease-out group-hover:scale-[1.04]" />
          {product.images[1] && (
            <span className="absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100">
              <Img src={product.images[1].url} alt="" className="object-cover" />
            </span>
          )}
        </Link>

        <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-col items-start gap-1.5">
          {soldOut ? (
            <span className="bg-white px-2 py-1 text-[10px] font-semibold uppercase tracking-wider">Sold out</span>
          ) : (
            <>
              {product.discountPercent > 0 && <span className="bg-ink px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">−{product.discountPercent}%</span>}
              {product.isNewArrival && <span className="bg-white px-2 py-1 text-[10px] font-semibold uppercase tracking-wider">New</span>}
            </>
          )}
        </div>

        <button onClick={() => toggleWishlist(product._id)} aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'} aria-pressed={wished} className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 transition-transform hover:scale-110">
          <HeartIcon className="h-4 w-4" filled={wished} />
        </button>

        {!soldOut && !product.isWholesale && (
          <div className="absolute inset-x-2.5 bottom-2.5 translate-y-2 opacity-0 transition-all duration-300 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 max-lg:hidden">
            {quick ? (
              <div className="grid grid-cols-6 gap-px bg-fog" role="group" aria-label="Choose a size">
                {product.sizes.map((s) => (
                  <button key={s} onClick={() => quickAdd(s)} disabled={!stockFor(s)} className="h-10 bg-white text-[11px] font-semibold transition-colors hover:bg-ink hover:text-white disabled:text-fog disabled:line-through disabled:hover:bg-white disabled:hover:text-fog">{s}</button>
                ))}
              </div>
            ) : (
              <button onClick={() => setQuick(true)} className="h-10 w-full bg-white text-[11px] font-semibold uppercase tracking-label transition-colors hover:bg-ink hover:text-white">Quick add</button>
            )}
          </div>
        )}
      </div>

      <div className="pt-3">
        <h3 className="truncate text-[13px] font-medium uppercase tracking-wide"><Link href={`/products/${product.slug}`}>{product.name}</Link></h3>
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="flex items-baseline gap-2 text-[14px] tabular-nums">
            {product.isWholesale && <span className="text-[11px] text-ash">from</span>}
            <span className="font-semibold">{inr(product.finalPrice)}</span>
            {product.isWholesale && <span className="text-[11px] text-ash">· bulk pricing</span>}
            {product.discountPercent > 0 && <s className="text-[12px] text-ash">{inr(product.price)}</s>}
          </p>
          {product.colors.length > 1 && (
            <span className="flex gap-1" aria-label={`${product.colors.length} colours`}>
              {product.colors.slice(0, 4).map((c) => (<span key={c.name} title={c.name} className="h-3 w-3 rounded-full border border-fog" style={{ backgroundColor: c.hex }} />))}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ products, cols = 4, priorityCount = 0 }: { products: Product[]; cols?: 3 | 4; priorityCount?: number }) {
  return (
    <div className={`grid grid-cols-2 gap-x-3 gap-y-8 md:gap-x-5 md:gap-y-12 ${cols === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
      {products.map((p, i) => (<ProductCard key={p._id} product={p} priority={i < priorityCount} />))}
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:gap-x-5 md:gap-y-12 lg:grid-cols-4" aria-busy="true" aria-label="Loading products">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i}>
          <div className="skeleton aspect-[3/4]" />
          <div className="skeleton mt-3 h-3 w-3/4" />
          <div className="skeleton mt-2 h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}
