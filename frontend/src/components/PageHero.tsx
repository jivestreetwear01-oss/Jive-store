import Link from 'next/link';
import { productPhoto } from '@/lib/photos';

// Header for info pages (Contact, FAQ, Size guide, Policies): text on the left, a product photo on the right.
export default function PageHero({ eyebrow, title, intro, photo = 'heveanly-restrictions-jacket' }: { eyebrow: string; title: string; intro?: string; photo?: string }) {
  return (
    <header className="grid grid-cols-1 border-b border-fog bg-bone md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
      <div className="container py-12 md:py-20">
        <nav aria-label="Breadcrumb" className="mb-5 text-[11px] uppercase tracking-label text-ash">
          <Link href="/" className="hover:text-ink">Home</Link> <span className="mx-2">/</span> <span className="text-ink">{title}</span>
        </nav>
        <p className="eyebrow mb-3">{eyebrow}</p>
        <h1 className="display text-5xl md:text-7xl">{title}</h1>
        {intro && <p className="mt-5 max-w-xl text-[15px] leading-7 text-graphite">{intro}</p>}
      </div>
      <div className="relative hidden min-h-[320px] overflow-hidden bg-ink md:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={productPhoto(photo, 'w_900,h_800,c_fill,g_auto')} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
      </div>
    </header>
  );
}
