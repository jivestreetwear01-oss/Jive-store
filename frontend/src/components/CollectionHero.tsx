import Link from 'next/link';

/* Studio-style header for collection pages (and a compact, photo-free version for search). */

const S = '/studio';
// Photo + short line for each collection. Product photos come from Cloudinary (resized there); no video.
// Collections not listed (series, themes, new ones) use the photo of their first product.
type Media = { img?: string; url?: string; product?: string; pos?: string; label: string };
const CL = 'https://res.cloudinary.com/c5wcj35q/image/upload';
const photo = (product: string) => `${CL}/w_1100,h_1000,c_fill,g_auto,f_auto,q_auto/jive/products/${product}/1.jpg`;
const resize = (url: string) => url.replace('/image/upload/', '/image/upload/w_1100,h_1000,c_fill,g_auto,f_auto,q_auto/');

const MEDIA: Record<string, Media> = {
  all: { product: '8-gates-jacket', label: 'Every design, one place' },
  'new-arrivals': { product: 'kokushibo-hoodie', label: 'Just landed' },
  sale: { product: 'madara-jacket', label: 'Marked down now' },
  anime: { product: 'berserk-spider-lily-hoodie', label: 'Every anime series in one place' },
  'pop-culture': { product: 'conor-mcgregor-oversized-hoodie', label: 'Music, sport & TV' },
  'oversized-t-shirts': { product: 'south-india-coastal-oversize-t-shirt', label: 'Boxy fit, bold prints' },
  'oversized-hoodies': { product: 'roy-mustang-hoodie', label: 'Heavy fleece, oversized' },
  jackets: { product: 'requim-jacket', label: 'Statement outerwear' },
  'crop-tops': { product: 'youre-the-problem-crop-top', label: 'Fitted crop tops' },
  'gym-power-mode': { product: 'iron-mike-tyson-oversized-hoodie', label: 'Train loud' },
  'wholesale-blanks': { img: 'wholesale-model-black.jpg', pos: '50% 18%', label: 'Plain blanks · bulk prices' },
};

const type = 'font-type text-[11px] uppercase tracking-[0.14em] md:text-[12px]';

export type Chip = { name: string; slug: string };

export default function CollectionHero({ title, description, total, slug, chips = [], groups = [], group = '', fallbackImage = '' }: { title: string; description?: string; total: number; slug?: string; chips?: Chip[]; groups?: { slug: string; label: string; count: number }[]; group?: string; fallbackImage?: string }) {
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

  const m: Media = MEDIA[slug] || { label: 'Collection' };
  const src = m.url ? m.url : m.product ? photo(m.product) : m.img ? `${S}/${m.img}` : fallbackImage ? resize(fallbackImage) : photo('8-gates-jacket');
  const isWholesale = slug === WHOLESALE_SLUG;
  // Wholesale has its own tab, so it never shows streetwear chips and streetwear chips skip it.
  const others = isWholesale ? [] : chips.filter((c) => c.slug !== slug && c.slug !== WHOLESALE_SLUG);

  return (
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
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" aria-hidden fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: m.pos || '50% 30%' }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${S}/logo-white.png`} alt="" aria-hidden className="absolute bottom-4 right-4 h-9 w-auto opacity-90 drop-shadow md:h-11" />
      </div>
    </header>
  );
}

const WHOLESALE_SLUG = 'wholesale-blanks';

