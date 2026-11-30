'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { ProductGrid, ProductGridSkeleton } from '@/components/ProductCard';
import { api } from '@/lib/api';
import type { Product } from '@/lib/types';

export default function WishlistPage() {
  const { wishlist, user, authReady } = useStore();
  const [items, setItems] = useState<Product[] | null>(null);
  const key = wishlist.join(',');

  useEffect(() => {
    if (!authReady) return;
    if (!wishlist.length) return setItems([]);
    api(`/products/by-ids?ids=${key}`).then((r) => setItems(r.items)).catch(() => setItems([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, authReady]);

  return (
    <section className="container py-10 md:py-16">
      <p className="eyebrow mb-3">Saved for later</p>
      <h1 className="display text-5xl md:text-7xl">Wishlist</h1>
      {!user && authReady && wishlist.length > 0 && (
        <p className="mt-5 text-[14px] text-graphite"><Link href="/login?next=/wishlist" className="font-semibold text-ink underline underline-offset-4">Sign in</Link> to keep your wishlist on every device.</p>
      )}
      <div className="mt-10">
        {items === null ? (
          <ProductGridSkeleton count={4} />
        ) : items.length ? (
          <ProductGrid products={items} />
        ) : (
          <div className="flex flex-col items-center border border-fog px-6 py-20 text-center">
            <p className="font-display text-3xl uppercase">Your wishlist is empty</p>
            <p className="mt-3 max-w-sm text-[14px] text-graphite">Tap the heart on any product to save it here.</p>
            <Link href="/collections/all" className="btn mt-7">Discover products</Link>
          </div>
        )}
      </div>
    </section>
  );
}
