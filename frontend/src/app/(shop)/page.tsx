import Link from 'next/link';
import { serverGet } from '@/lib/api';
import Reveal from '@/components/Reveal';
import Newsletter from '@/components/Newsletter';
import { ProductGrid } from '@/components/ProductCard';
import ContactForm from '@/components/ContactForm';
import { ArrowIcon } from '@/components/Icons';
import { StudioAbout, StudioBanners, StudioFeatures, StudioHead, StudioHero, StudioLooks, StudioMarquee, label, studioH2 } from '@/components/studio';
import type { Product } from '@/lib/types';

/* Homepage — "Studio" design (Option E). The previous homepage is kept in design/backup-before-studio. */

const VALUES = ['Anime drops', 'Oversized fit', 'Hoodies & jackets', 'Pop culture', 'Cash on delivery', '7-day returns'];

export default async function HomePage() {
  const data = await serverGet<any>('/storefront/home');

  if (!data) {
    return (
      <section className="container flex min-h-[70vh] flex-col items-center justify-center text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/studio/logo-black.png" alt="jive streetwear" className="h-24 w-auto" />
        <p className="mt-6 max-w-md text-graphite">We could not load the store right now. Please refresh in a moment.</p>
      </section>
    );
  }

  const { newArrivals, bestSellers, hoodies, settings } = data as { newArrivals: Product[]; bestSellers: Product[]; hoodies: Product[]; settings: any };
  const store = settings?.store || {};

  return (
    <div className="bg-sand">
      <StudioHero />
      <StudioMarquee items={VALUES} />

      {/* Why JIVE */}
      <section className="container py-16 md:py-28">
        <Reveal>
          <StudioHead title="Why JIVE" note="Bold designs, heavyweight fabric and an oversized fit — with easy returns if it is not right." />
          <StudioFeatures />
        </Reveal>
      </section>

      {/* Shop the look */}
      <section className="container pb-16 md:pb-28">
        <Reveal>
          <StudioHead title="Shop the look" href="/collections/all" cta="Shop all" />
          <StudioLooks />
        </Reveal>
      </section>

      {/* New collection (live products) */}
      {newArrivals?.length > 0 && (
        <section className="container pb-16 md:pb-28">
          <Reveal>
            <StudioHead title="Just dropped" href="/collections/new-arrivals" cta="View all" />
            <ProductGrid products={newArrivals.slice(0, 4)} priorityCount={2} />
          </Reveal>
        </section>
      )}

      <StudioBanners />

      {/* Best sellers */}
      {bestSellers?.length > 0 && (
        <section className="container py-16 md:py-28">
          <Reveal>
            <StudioHead title="Best sellers" href="/collections/best-sellers" cta="View all" />
            <ProductGrid products={bestSellers.slice(0, 8)} />
          </Reveal>
        </section>
      )}

      {/* Hoodies */}
      {hoodies?.length > 0 && (
        <section className="container pb-16 md:pb-28">
          <Reveal>
            <StudioHead title="Hoodies" href="/collections/oversized-hoodies" cta="Shop hoodies" />
            <ProductGrid products={hoodies.slice(0, 4)} />
          </Reveal>
        </section>
      )}

      <StudioAbout />

      {/* Contact */}
      <section id="contact" className="py-16 md:py-28">
        <div className="container grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <Reveal>
            <span className={`${label} text-soft`}>Contact</span>
            <h2 className={`${studioH2} mt-4`}>Talk<br />to us.</h2>
            <p className="mt-5 max-w-[40ch] text-[16px] leading-7 text-soft">Sizing, orders, returns or bulk printing. We reply Mon–Sat, 10am–7pm IST.</p>
            <div className="mt-10 border-t border-ink">
              {store.email && <a href={`mailto:${store.email}`} className="flex items-center justify-between border-b border-line py-5 text-[16px] font-semibold"><span>{store.email}</span><span className={label}>Email <ArrowIcon /></span></a>}
              {store.phone && <a href={`tel:${store.phone}`} className="flex items-center justify-between border-b border-line py-5 text-[16px] font-semibold"><span>{store.phone}</span><span className={label}>Call <ArrowIcon /></span></a>}
              {store.instagram && <a href={store.instagram} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between border-b border-line py-5 text-[16px] font-semibold"><span>Follow JIVE</span><span className={label}>Instagram <ArrowIcon /></span></a>}
              <Link href="/track-order" className="flex items-center justify-between border-b border-line py-5 text-[16px] font-semibold"><span>Track your order</span><span className={label}>Orders <ArrowIcon /></span></Link>
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="border border-line bg-white p-5 sm:p-8 md:p-10"><ContactForm /></div>
          </Reveal>
        </div>
      </section>

      {/* Newsletter */}
      <section className="border-t border-line bg-white py-16 md:py-24">
        <Reveal className="container max-w-2xl text-center">
          <span className={`${label} text-soft`}>Members only</span>
          <h2 className="mt-4 font-studio text-[36px] font-black uppercase leading-none tracking-[-0.02em] md:text-[52px]">Get on the list</h2>
          <p className="mx-auto mb-8 mt-5 max-w-md text-[15px] leading-6 text-soft">Early access to every drop, restock alerts and offers we do not post anywhere else.</p>
          <div className="mx-auto max-w-md text-left"><Newsletter /></div>
        </Reveal>
      </section>
    </div>
  );
}
