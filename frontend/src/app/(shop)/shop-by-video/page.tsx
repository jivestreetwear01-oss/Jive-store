import type { Metadata } from 'next';
import Link from 'next/link';
import { serverGet } from '@/lib/api';
import { VideoCard, type Reel } from '@/components/home';

export const metadata: Metadata = { title: 'Shop by Video', description: 'See how every JIVE piece fits and moves before you buy.' };

export default async function ShopByVideoPage() {
  const data = await serverGet<{ videos: Reel[] }>('/storefront/videos');
  const reels = data?.videos || [];
  return (
    <>
      <header className="bg-ink text-white">
        <div className="container py-14 md:py-20">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-label text-white/50">See it move</p>
          <h1 className="display text-6xl md:text-8xl">Shop by video</h1>
          <p className="mt-5 max-w-lg text-[15px] leading-7 text-white/70">Fit, drape and fabric weight are hard to judge from a photo. Watch each piece on body, then shop it in one tap.</p>
        </div>
      </header>
      <section className="container py-12 md:py-16">
        {reels.length ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4 [&>article]:w-full">
            {reels.map((r) => (<VideoCard key={r._id} reel={r} />))}
          </div>
        ) : (
          <div className="flex flex-col items-center py-24 text-center">
            <p className="font-display text-3xl uppercase">Videos are on the way</p>
            <p className="mt-3 text-[14px] text-graphite">Our next shoot is being edited. Check back soon.</p>
            <Link href="/collections/all" className="btn mt-7">Shop all</Link>
          </div>
        )}
      </section>
    </>
  );
}
