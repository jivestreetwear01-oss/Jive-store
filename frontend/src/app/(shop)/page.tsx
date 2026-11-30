import Link from 'next/link';
import { serverGet } from '@/lib/api';
import Img, { posterOf } from '@/components/Img';
import Reveal from '@/components/Reveal';
import Newsletter from '@/components/Newsletter';
import { ProductGrid } from '@/components/ProductCard';
import { CollectionTabs, HeroSlider, Marquee, VideoRail } from '@/components/home';
import { ArrowIcon } from '@/components/Icons';
import type { Banner, Product, Ref } from '@/lib/types';

const VALUES = ['240 GSM heavyweight', 'Oversized by design', 'Made in India', 'Small-batch drops', 'Pre-shrunk & bio-washed', 'Easy 7-day returns', 'Cash on delivery'];

function Tile({ item, tall = false }: { item: Ref; tall?: boolean }) {
  return (
    <Link href={`/collections/${item.slug}`} className={`group relative block overflow-hidden bg-mist ${tall ? 'aspect-[3/4]' : 'aspect-[4/5]'}`}>
      <Img src={item.image} alt={item.name} className="object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4 text-white md:p-6">
        <h3 className="display text-2xl md:text-4xl">{item.name}</h3>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/60 transition-colors group-hover:bg-white group-hover:text-ink md:h-11 md:w-11"><ArrowIcon /></span>
      </div>
    </Link>
  );
}

function SectionHead({ eyebrow, title, href, cta = 'View all' }: { eyebrow?: string; title: string; href?: string; cta?: string }) {
  return (
    <div className="mb-8 flex items-end justify-between gap-6 md:mb-12">
      <div>
        {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
        <h2 className="section-title">{title}</h2>
      </div>
      {href && <Link href={href} className="link-underline shrink-0">{cta}</Link>}
    </div>
  );
}

function WideBanner({ b }: { b: Banner }) {
  return (
    <section className="relative flex min-h-[520px] items-center overflow-hidden bg-coal text-white md:min-h-[640px]">
      {b.videoUrl ? (
        <video src={b.videoUrl} poster={posterOf(b.videoUrl, b.image)} autoPlay muted loop playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <Img src={b.image} alt="" sizes="100vw" />
      )}
      <div className="absolute inset-0 bg-black/35" />
      <Reveal className="container relative text-center">
        {b.eyebrow && <p className="mb-5 text-[11px] font-semibold uppercase tracking-label text-white/80">{b.eyebrow}</p>}
        <h2 className="display mx-auto max-w-5xl text-6xl md:text-8xl lg:text-[128px]">{b.title}</h2>
        {b.subtitle && <p className="mx-auto mt-6 max-w-md text-[15px] text-white/80">{b.subtitle}</p>}
        <Link href={b.link || '/collections/all'} className="btn-light mt-9">{b.ctaText || 'Shop now'}</Link>
      </Reveal>
    </section>
  );
}

export default async function HomePage() {
  const data = await serverGet<any>('/storefront/home');

  if (!data) {
    return (
      <section className="container flex min-h-[70vh] flex-col items-center justify-center text-center">
        <h1 className="display text-7xl md:text-9xl">JIVE</h1>
        <p className="mt-6 max-w-md text-graphite">We could not load the store right now. Please refresh in a moment.</p>
        <p className="mt-2 max-w-md text-[13px] text-ash">Store owner: make sure the API is running and NEXT_PUBLIC_API_URL points to it.</p>
      </section>
    );
  }

  const { banners, categories, collections, showcase, newArrivals, bestSellers, featured, hoodies, allProducts, videos, settings } = data as {
    banners: { hero: Banner[]; promo: Banner[]; video: Banner[] };
    categories: Ref[];
    collections: Ref[];
    showcase: { collection: Ref; products: Product[] }[];
    newArrivals: Product[];
    bestSellers: Product[];
    featured: Product[];
    hoodies: Product[];
    allProducts: Product[];
    videos: any[];
    settings: any;
  };
  const story = settings.brandStory;
  const insta: string[] = settings.instagram || [];

  return (
    <>
      <HeroSlider banners={banners.hero} />

      {/* New collection */}
      {newArrivals.length > 0 && (
        <section className="container py-16 md:py-24">
          <Reveal>
            <SectionHead eyebrow="Just dropped" title="New collection" href="/collections/new-arrivals" />
            <ProductGrid products={newArrivals.slice(0, 4)} priorityCount={2} />
          </Reveal>
        </section>
      )}

      {/* Shop by category */}
      {collections.length > 0 && (
        <section className="container pb-16 md:pb-24">
          <Reveal>
            <SectionHead eyebrow="Find your fit" title="Shop by category" href="/collections/all" cta="Shop all" />
            <div className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4">
              {collections.slice(0, 4).map((c) => (<Tile key={c._id} item={c} tall />))}
            </div>
          </Reveal>
        </section>
      )}

      <Marquee items={VALUES} />

      {/* Premium / Essentials / Basics / Anime */}
      <section className="container py-16 md:py-24">
        <Reveal><CollectionTabs groups={showcase} /></Reveal>
      </section>

      {banners.video[0] && <WideBanner b={banners.video[0]} />}

      {/* Categories: tees, graphic, hoodies, sweatshirts */}
      {categories.length > 0 && (
        <section className="container py-16 md:py-24">
          <Reveal>
            <SectionHead eyebrow="The line-up" title="Tees, hoodies & sweats" />
            <div className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4">
              {categories.slice(0, 4).map((c) => (<Tile key={c._id} item={c} />))}
            </div>
          </Reveal>
        </section>
      )}

      {/* Best sellers */}
      {bestSellers.length > 0 && (
        <section className="bg-bone py-16 md:py-24">
          <Reveal className="container">
            <SectionHead eyebrow="Most wanted" title="Best sellers" href="/collections/best-sellers" />
            <ProductGrid products={bestSellers.slice(0, 8)} />
          </Reveal>
        </section>
      )}

      {/* Oversized hoodies */}
      {hoodies.length > 0 && (
        <section className="container py-16 md:py-24">
          <Reveal>
            <SectionHead eyebrow="380 GSM fleece" title="Oversized hoodies" href="/collections/oversized-hoodies" />
            <ProductGrid products={hoodies} />
          </Reveal>
        </section>
      )}

      {banners.promo[0] && <WideBanner b={banners.promo[0]} />}

      {/* Shop by video */}
      {videos.length > 0 && (
        <section className="overflow-hidden py-16 md:py-24">
          <div className="container">
            <SectionHead eyebrow="See it move" title="Shop by video" href="/shop-by-video" cta="Watch all" />
            <VideoRail reels={videos} />
          </div>
        </section>
      )}

      {/* Featured */}
      {featured.length > 0 && (
        <section className="container pb-16 md:pb-24">
          <Reveal>
            <SectionHead eyebrow="Editor's picks" title="Featured" href="/collections/featured" />
            <ProductGrid products={featured.slice(0, 4)} />
          </Reveal>
        </section>
      )}

      {/* Brand story */}
      <section className="bg-ink text-white">
        <div className="grid lg:grid-cols-2">
          <div className="relative min-h-[420px] lg:min-h-[720px]"><Img src={story.image} alt="Inside the JIVE studio" sizes="(min-width:1024px) 50vw, 100vw" /></div>
          <Reveal className="flex flex-col justify-center px-6 py-16 md:px-16 lg:px-24">
            <p className="mb-5 text-[11px] font-semibold uppercase tracking-label text-white/50">Our story</p>
            <h2 className="display text-5xl md:text-7xl">{story.title}</h2>
            <p className="mt-8 max-w-lg text-[16px] leading-8 text-white/70">{story.body}</p>
            <Link href="/about" className="btn-light mt-10 self-start">Read our story</Link>
          </Reveal>
        </div>
      </section>

      {/* All products */}
      {allProducts.length > 0 && (
        <section className="container py-16 md:py-24">
          <Reveal>
            <SectionHead eyebrow="Everything" title="All products" href="/collections/all" />
            <ProductGrid products={allProducts.slice(0, 8)} />
            <div className="mt-12 text-center"><Link href="/collections/all" className="btn-outline">View all products</Link></div>
          </Reveal>
        </section>
      )}

      {/* Instagram */}
      {insta.length > 0 && (
        <section className="pb-16 md:pb-24">
          <div className="container"><SectionHead eyebrow="@jive on Instagram" title="Worn by you" href={settings.store.instagram || undefined} cta="Follow us" /></div>
          <div className="grid grid-cols-3 gap-px md:grid-cols-6">
            {insta.slice(0, 6).map((src, i) => (
              <a key={i} href={settings.store.instagram || '#'} target="_blank" rel="noopener noreferrer" aria-label={`JIVE on Instagram, photo ${i + 1}`} className="group relative block aspect-square overflow-hidden bg-mist">
                <Img src={src} alt="" sizes="(min-width:768px) 16vw, 33vw" className="object-cover transition-transform duration-700 group-hover:scale-110" />
                <span className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/25" />
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Newsletter */}
      <section className="border-t border-fog bg-bone py-16 md:py-24">
        <Reveal className="container max-w-2xl text-center">
          <p className="eyebrow mb-4">Members only</p>
          <h2 className="section-title">Get on the list</h2>
          <p className="mx-auto mb-8 mt-5 max-w-md text-[15px] text-graphite">Early access to every drop, restock alerts and offers we do not post anywhere else.</p>
          <div className="mx-auto max-w-md text-left"><Newsletter /></div>
        </Reveal>
      </section>
    </>
  );
}
