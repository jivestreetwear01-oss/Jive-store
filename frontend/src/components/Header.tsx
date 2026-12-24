'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from './StoreProvider';
import { BagIcon, ChevronIcon, CloseIcon, HeartIcon, MenuIcon, SearchIcon, UserIcon } from './Icons';
import type { SiteConfig } from '@/lib/types';
import { WHOLESALE_GROUPS, wholesaleHref } from '@/lib/wholesale';

const FEATURED = [
  { label: 'New Arrivals', href: '/collections/new-arrivals' },
  { label: 'Sale', href: '/collections/sale' },
  { label: 'Shop All', href: '/collections/all' },
];

// Header menu columns: collections are grouped by Collection.menuGroup (set by the import script).
// 'main' = Anime / Pop Culture (one link each, every series inside), 'theme' = themes.
// Series (anime-series, pop-series) and brand collections still have pages but stay out of the menu.
const MENU_GROUPS = [
  { id: 'main', label: 'Collections' },
  { id: 'theme', label: 'Themes' },
];

export function AnnouncementBar({ messages }: { messages: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (messages.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % messages.length), 4000);
    return () => clearInterval(t);
  }, [messages.length]);
  if (!messages.length) return null;
  return (
    <div className="relative flex h-9 items-center justify-center overflow-hidden bg-ink text-white">
      <AnimatePresence mode="wait" initial={false}>
        <motion.p key={i} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }} transition={{ duration: 0.35 }} className="px-4 text-center text-[11px] font-medium uppercase tracking-label">
          {messages[i]}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

export default function Header({ config }: { config: SiteConfig | null }) {
  const { cartCount, wishlist, user, setCartOpen } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const [mega, setMega] = useState(false);
  const [wsMenu, setWsMenu] = useState(false); // Wholesale dropdown
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  const [mobileOpen, setMobileOpen] = useState<string | null>('categories');
  const [q, setQ] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const categories = (config?.categories || []).filter((c) => c.slug !== 'wholesale-blanks'); // Wholesale has its own menu tab
  const collections = config?.collections || [];
  const groups = MENU_GROUPS.map((g) => ({ ...g, items: collections.filter((c) => c.menuGroup === g.id) })).filter((g) => g.items.length);
  const ungrouped = collections.filter((c) => !c.menuGroup);

  // Close every overlay on navigation.
  useEffect(() => {
    setMega(false);
    setWsMenu(false);
    setDrawer(false);
    setSearch(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = drawer || search ? 'hidden' : '';
    if (search) setTimeout(() => searchRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (setSearch(false), setDrawer(false), setMega(false));
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [drawer, search]);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    router.push(`/search?q=${encodeURIComponent(q.trim())}`);
    setSearch(false);
  };

  const navLink = 'flex h-16 items-center text-[12px] font-semibold uppercase tracking-label transition-opacity hover:opacity-60';

  return (
    <header className="sticky top-0 z-50 border-b border-fog bg-white" onMouseLeave={() => setMega(false)}>
      <div className="container flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-3 lg:hidden">
          <button onClick={() => setDrawer(true)} aria-label="Open menu" className="-ml-2 p-2"><MenuIcon /></button>
        </div>

        <Link href="/" aria-label="JIVE Streetwear home" className="shrink-0 lg:mr-10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/studio/logo-black.png" alt="jive streetwear" width={640} height={363} className="h-10 w-auto md:h-11" />
        </Link>

        <nav className="hidden flex-1 items-center gap-8 lg:flex" aria-label="Main">
          <Link href="/" className={navLink} onMouseEnter={() => setMega(false)}>Home</Link>
          <Link href="/collections/new-arrivals" className={navLink} onMouseEnter={() => setMega(false)}>New Arrivals</Link>
          <button className={navLink} aria-expanded={mega} aria-haspopup="true" onMouseEnter={() => setMega(true)} onClick={() => setMega((m) => !m)}>
            Shop <ChevronIcon className={`ml-1 h-3.5 w-3.5 transition-transform ${mega ? 'rotate-180' : ''}`} />
          </button>
          <div className="relative" onMouseEnter={() => { setMega(false); setWsMenu(true); }} onMouseLeave={() => setWsMenu(false)}>
            <button className={navLink} aria-expanded={wsMenu} aria-haspopup="true" onClick={() => setWsMenu((o) => !o)}>
              Wholesale <ChevronIcon className={`ml-1 h-3.5 w-3.5 transition-transform ${wsMenu ? 'rotate-180' : ''}`} />
            </button>
            <AnimatePresence>
              {wsMenu && (
                <motion.ul initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }} className="absolute left-0 top-full z-50 w-64 border border-fog bg-white py-3 shadow-[0_24px_40px_-24px_rgba(0,0,0,0.25)]">
                  <li><Link href={wholesaleHref()} className="block px-5 py-2 text-[14px] font-semibold hover:bg-mist">All wholesale</Link></li>
                  {WHOLESALE_GROUPS.map((g) => (<li key={g.slug}><Link href={wholesaleHref(g.slug)} className="block px-5 py-2 text-[14px] hover:bg-mist">{g.label}</Link></li>))}
                </motion.ul>
              )}
            </AnimatePresence>
          </div>
          <Link href="/collections/sale" className={navLink} onMouseEnter={() => setMega(false)}>Sale</Link>
          <Link href="/about" className={navLink} onMouseEnter={() => setMega(false)}>About</Link>
          <Link href="/contact" className={navLink} onMouseEnter={() => setMega(false)}>Contact</Link>
        </nav>

        <div className="flex items-center gap-1">
          <button onClick={() => setSearch(true)} aria-label="Search" className="p-2 transition-opacity hover:opacity-60"><SearchIcon /></button>
          <Link href={user ? '/account' : '/login'} aria-label={user ? 'My account' : 'Sign in'} className="hidden p-2 transition-opacity hover:opacity-60 sm:block"><UserIcon /></Link>
          <Link href="/wishlist" aria-label={`Wishlist, ${wishlist.length} items`} className="relative hidden p-2 transition-opacity hover:opacity-60 sm:block">
            <HeartIcon />
            {wishlist.length > 0 && <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[10px] font-semibold text-white">{wishlist.length}</span>}
          </Link>
          <button onClick={() => setCartOpen(true)} aria-label={`Cart, ${cartCount} items`} className="relative -mr-2 p-2 transition-opacity hover:opacity-60">
            <BagIcon />
            {cartCount > 0 && <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[10px] font-semibold text-white">{cartCount}</span>}
          </button>
        </div>
      </div>

      {/* Mega menu */}
      <AnimatePresence>
        {mega && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }} className="absolute inset-x-0 top-full hidden border-b border-fog bg-white shadow-[0_24px_40px_-24px_rgba(0,0,0,0.25)] lg:block">
            <div className="container flex gap-10 py-10">
              <div className="min-w-[150px]">
                <p className="eyebrow mb-4">Shop by category</p>
                <ul className="space-y-2.5">
                  {categories.map((c) => (<li key={c._id}><Link href={`/collections/${c.slug}`} className="text-[15px] hover:underline hover:underline-offset-4">{c.name}</Link></li>))}
                </ul>
                <p className="eyebrow mb-4 mt-8">Featured</p>
                <ul className="space-y-2.5">
                  {FEATURED.map((f) => (<li key={f.href}><Link href={f.href} className="text-[15px] hover:underline hover:underline-offset-4">{f.label}</Link></li>))}
                </ul>
              </div>
              {groups.map((g) => (
                <div key={g.id} className="min-w-[140px]">
                  <p className="eyebrow mb-4">{g.label}</p>
                  <ul className={g.items.length > 9 ? 'grid grid-cols-2 gap-x-8 gap-y-2.5' : 'space-y-2.5'}>
                    {g.items.map((c) => (<li key={c._id}><Link href={`/collections/${c.slug}`} className="whitespace-nowrap text-[15px] hover:underline hover:underline-offset-4">{c.name}</Link></li>))}
                  </ul>
                </div>
              ))}
              {ungrouped.length > 0 && (
                <div className="min-w-[140px]">
                  <p className="eyebrow mb-4">Collections</p>
                  <ul className="space-y-2.5">
                    {ungrouped.map((c) => (<li key={c._id}><Link href={`/collections/${c.slug}`} className="text-[15px] hover:underline hover:underline-offset-4">{c.name}</Link></li>))}
                  </ul>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search overlay */}
      <AnimatePresence>
        {search && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] bg-black/40" onClick={() => setSearch(false)}>
            <motion.div initial={{ y: -30 }} animate={{ y: 0 }} exit={{ y: -30 }} className="bg-white" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Search">
              <form onSubmit={submitSearch} className="container flex h-24 items-center gap-4">
                <SearchIcon className="h-6 w-6 shrink-0" />
                <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tees, hoodies, collections…" aria-label="Search products" className="h-full flex-1 bg-transparent text-xl placeholder:text-ash focus:outline-none md:text-2xl" />
                <button type="button" onClick={() => setSearch(false)} aria-label="Close search" className="p-2"><CloseIcon className="h-6 w-6" /></button>
              </form>
              <div className="container flex flex-wrap gap-2 pb-6">
                <span className="eyebrow mr-2 self-center">Popular</span>
                {['Oversized tee', 'Hoodie', 'Crop top', 'One Piece', 'Jujutsu Kaisen'].map((s) => (
                  <Link key={s} href={`/search?q=${encodeURIComponent(s)}`} className="border border-fog px-3 py-1.5 text-[12px] uppercase tracking-wider hover:border-ink">{s}</Link>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile drawer */}
      <AnimatePresence>
        {drawer && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] bg-black/50 lg:hidden" onClick={() => setDrawer(false)}>
            <motion.aside initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'tween', duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="flex h-full w-[86%] max-w-sm flex-col bg-white" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Menu">
              <div className="flex h-16 items-center justify-between border-b border-fog px-5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/studio/logo-black.png" alt="jive streetwear" width={640} height={363} className="h-9 w-auto" />
                <button onClick={() => setDrawer(false)} aria-label="Close menu" className="-mr-2 p-2"><CloseIcon className="h-6 w-6" /></button>
              </div>
              <nav className="flex-1 overflow-y-auto px-5 py-2" aria-label="Mobile">
                <Link href="/collections/new-arrivals" className="block border-b border-mist py-4 font-display text-2xl uppercase">New Arrivals</Link>
                {[
                  { id: 'categories', label: 'Categories', items: categories },
                  ...groups,
                  ...(ungrouped.length ? [{ id: 'collections', label: 'Collections', items: ungrouped }] : []),
                ].map((group) => (
                  <div key={group.id} className="border-b border-mist">
                    <button onClick={() => setMobileOpen((o) => (o === group.id ? null : group.id))} aria-expanded={mobileOpen === group.id} className="flex w-full items-center justify-between py-4 font-display text-2xl uppercase">
                      {group.label} <ChevronIcon className={`h-5 w-5 transition-transform ${mobileOpen === group.id ? 'rotate-180' : ''}`} />
                    </button>
                    {mobileOpen === group.id && (
                      <ul className="space-y-3 pb-5 pl-1">
                        {group.items.map((c) => (<li key={c._id}><Link href={`/collections/${c.slug}`} className="text-[15px] text-graphite">{c.name}</Link></li>))}
                        <li><Link href="/collections/all" className="text-[15px] font-semibold underline underline-offset-4">View all</Link></li>
                      </ul>
                    )}
                  </div>
                ))}
                <div className="border-b border-mist">
                  <button onClick={() => setMobileOpen((o) => (o === 'wholesale' ? null : 'wholesale'))} aria-expanded={mobileOpen === 'wholesale'} className="flex w-full items-center justify-between py-4 font-display text-2xl uppercase">
                    Wholesale <ChevronIcon className={`h-5 w-5 transition-transform ${mobileOpen === 'wholesale' ? 'rotate-180' : ''}`} />
                  </button>
                  {mobileOpen === 'wholesale' && (
                    <ul className="space-y-3 pb-5 pl-1">
                      {WHOLESALE_GROUPS.map((g) => (<li key={g.slug}><Link href={wholesaleHref(g.slug)} className="text-[15px] text-graphite">{g.label}</Link></li>))}
                      <li><Link href={wholesaleHref()} className="text-[15px] font-semibold underline underline-offset-4">View all wholesale</Link></li>
                    </ul>
                  )}
                </div>
                {[['Sale', '/collections/sale'], ['About', '/about'], ['Contact', '/contact']].map(([label, href]) => (
                  <Link key={href} href={href} className="block border-b border-mist py-4 font-display text-2xl uppercase">{label}</Link>
                ))}
              </nav>
              <div className="grid grid-cols-2 gap-px border-t border-fog bg-fog text-[12px] font-semibold uppercase tracking-label">
                <Link href={user ? '/account' : '/login'} className="flex items-center justify-center gap-2 bg-white py-4"><UserIcon className="h-4 w-4" /> {user ? 'Account' : 'Sign in'}</Link>
                <Link href="/wishlist" className="flex items-center justify-center gap-2 bg-white py-4"><HeartIcon className="h-4 w-4" /> Wishlist ({wishlist.length})</Link>
                <Link href="/track-order" className="col-span-2 flex items-center justify-center bg-white py-4">Track order</Link>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
