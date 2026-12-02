import Link from 'next/link';

/* Studio-style header for collection pages (and a compact, photo-free version for search). */

const S = '/studio';
type Media = { img?: string; video?: string; pos?: string; label: string };

// Photo (or video) and a short line for each collection. Unknown/new collections fall back to DEFAULT.
const MEDIA: Record<string, Media> = {
  all: { img: 'model-man-black-arms.jpg', label: 'Everything we make' },
  'new-arrivals': { video: 'jive-intro-studio.mp4', img: 'jive-intro-studio-poster.jpg', label: 'Drop 08 — just landed' },
  'best-sellers': { img: 'model-woman-black-window.jpg', pos: '50% 45%', label: 'Most wanted right now' },
  premium: { img: 'hanger-38.jpg', pos: '50% 35%', label: 'Heavier fabric, bolder prints' },
  essentials: { img: 'model-woman-black-stool.jpg', label: 'The everyday rotation' },
  basics: { img: 'model-woman-white-phone.jpg', pos: '60% 40%', label: 'Clean, no-logo staples' },
  anime: { img: 'model-woman-black-back.jpg', label: 'Back prints & graphics' },
  streetwear: { img: 'model-man-black-box.jpg', label: 'Built for the street' },
  'oversized-t-shirts': { img: 'model-man-white-stool.jpg', label: '240 GSM, boxy fit' },
  'graphic-t-shirts': { img: 'model-man-white-back.jpg', label: 'Loud on the back' },
  'oversized-hoodies': { img: 'hanger-37.jpg', pos: '50% 35%', label: 'Heavy fleece, oversized' },
  'wholesale-blanks': { img: 'wholesale-model-black.jpg', pos: '50% 18%', label: 'Plain blanks · bulk prices' },
  sweatshirts: { img: 'model-man-white-warm.jpg', label: 'Layer up' },
};
const DEFAULT: Media = { img: 'model-man-white-warm.jpg', label: 'JIVE collection' };

const type = 'font-type text-[11px] uppercase tracking-[0.14em] md:text-[12px]';

export type Chip = { name: string; slug: string };

export default function CollectionHero({ title, description, total, slug, chips = [], groups = [], group = '' }: { title: string; description?: string; total: number; slug?: string; chips?: Chip[]; groups?: { slug: string; label: string; count: number }[]; group?: string }) {
  const crumbs = (
    <nav aria-label="Breadcrumb" className={`${type} text-soft`}>
      <Link href="/" className="hover:text-ink">Home</Link><span className="mx-2">/</span>
      {slug && <><Link href="/collections/all" className="hover:text-ink">Shop</Link><span className="mx-2">/</span></>}
      <span className="text-ink">{title}</span>
    </nav>
  );
  const count = <span className={`${type} text-soft`}>{total} {total === 1 ? 'piece' : 'pieces'}</span>;
  const heading = <h1 className="font-studio text-[13vw] font-black uppercase leading-[0.9] tracking-[-0.025em] sm:text-[64px] lg:text-[clamp(64px,6vw,104px)]">{title}</h1>;

  // Search and other non-collection listings: compact header, no photo.
  if (!slug) {
    return (
      <header className="border-b border-line bg-sand">
        <div className="container py-10 md:py-14">
          {crumbs}
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">{heading}{count}</div>
          {description && <p className="mt-4 max-w-xl text-[15px] leading-7 text-soft">{description}</p>}
        </div>
      </header>
    );
  }

  const m = MEDIA[slug] || DEFAULT;
  const isWholesale = slug === WHOLESALE_SLUG;
  // Wholesale has its own tab, so it never shows streetwear chips and streetwear chips skip it.
  const others = isWholesale ? [] : chips.filter((c) => c.slug !== slug && c.slug !== WHOLESALE_SLUG);

  return (
    <>
    <header className="grid grid-cols-1 border-b border-line bg-sand lg:min-h-[480px] lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div className="order-2 flex min-w-0 flex-col justify-between gap-8 px-4 py-8 sm:px-10 md:py-12 lg:order-1 lg:px-14">
        <div>
          {crumbs}
          <div className="mt-6 flex items-center gap-3"><span className="h-2 w-2 rounded-full bg-signal" /><span className={`${type} text-soft`}>{m.label}</span></div>
          <div className="mt-4">{heading}</div>
          {description && <p className="mt-5 max-w-[46ch] text-[15px] leading-7 text-soft md:text-[16px]">{description}</p>}
          <div className="mt-5">{count}</div>
        </div>
        {isWholesale && groups.length > 0 && (
          <nav aria-label="Wholesale categories" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
            {[{ slug: '', label: 'All', count: groups.reduce((n, g) => n + g.count, 0) }, ...groups].map((g) => {
              const on = (group || '') === g.slug;
              return (
                <Link key={g.slug || 'all'} href={g.slug ? `/collections/${WHOLESALE_SLUG}?group=${g.slug}` : `/collections/${WHOLESALE_SLUG}`} aria-current={on ? 'page' : undefined} scroll={false}
                  className={`shrink-0 border px-3.5 py-2 font-type text-[11px] uppercase tracking-[0.12em] transition-colors md:text-[12px] ${on ? 'border-ink bg-ink text-white' : 'border-ink/20 bg-white hover:border-ink'}`}>
                  {g.label} <span className={on ? 'text-white/60' : 'text-soft'}>{g.count}</span>
                </Link>
              );
            })}
          </nav>
        )}
        {others.length > 0 && (
          <nav aria-label="Other collections" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
            {others.map((c) => (
              <Link key={c.slug} href={`/collections/${c.slug}`} className="shrink-0 border border-ink/20 bg-white px-3.5 py-2 font-type text-[11px] uppercase tracking-[0.12em] transition-colors hover:border-ink hover:bg-ink hover:text-white md:text-[12px]">{c.name}</Link>
            ))}
          </nav>
        )}
      </div>
      <div className="relative order-1 h-[42svh] min-h-[280px] overflow-hidden bg-stone lg:order-2 lg:h-auto">
        {m.video ? (
          <video src={`${S}/${m.video}`} poster={m.img ? `${S}/${m.img}` : undefined} autoPlay muted loop playsInline preload="metadata" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`${S}/${m.img}`} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: m.pos || '50% 30%' }} />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${S}/logo-white.png`} alt="" aria-hidden className="absolute bottom-4 right-4 h-9 w-auto opacity-90 drop-shadow md:h-11" />
      </div>
    </header>
    {/* Streetwear | Wholesale switch sits under the page header (below the sub-tabs). */}
    <ShopTabs active={isWholesale ? 'wholesale' : 'streetwear'} />
    </>
  );
}

const WHOLESALE_SLUG = 'wholesale-blanks';

/** Streetwear | Wholesale switch shown above every collection page. */
export function ShopTabs({ active }: { active: 'streetwear' | 'wholesale' }) {
  const tab = (on: boolean) => `relative -mb-px flex items-baseline gap-2 border-b-2 py-3.5 ${type} ${on ? 'border-ink text-ink' : 'border-transparent text-soft hover:text-ink'}`;
  return (
    <nav aria-label="Shop" className="border-b border-line bg-white">
      <div className="container flex gap-8">
        <Link href="/collections/all" aria-current={active === 'streetwear' ? 'page' : undefined} className={tab(active === 'streetwear')}>Streetwear</Link>
        <Link href={`/collections/${WHOLESALE_SLUG}`} aria-current={active === 'wholesale' ? 'page' : undefined} className={tab(active === 'wholesale')}>
          Wholesale <span className="hidden normal-case tracking-normal text-[11px] text-soft sm:inline">· plain blanks, bulk prices</span>
        </Link>
      </div>
    </nav>
  );
}
