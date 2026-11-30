import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col bg-ink text-white">
      <div className="container py-6"><Link href="/" className="font-display text-4xl tracking-[0.12em]">JIVE</Link></div>
      <div className="container flex flex-1 flex-col items-start justify-center pb-24">
        <p className="display text-[38vw] leading-[0.8] text-white/10 md:text-[280px]" aria-hidden>404</p>
        <h1 className="display -mt-6 text-5xl md:-mt-16 md:text-8xl">Lost in the streets</h1>
        <p className="mt-5 max-w-md text-[15px] leading-7 text-white/70">The page you are looking for has moved, sold out or never existed.</p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link href="/" className="btn-light">Back to home</Link>
          <Link href="/collections/new-arrivals" className="inline-flex h-12 items-center border border-white/50 px-7 text-[12px] font-semibold uppercase tracking-label transition-colors hover:bg-white hover:text-ink">New arrivals</Link>
          <Link href="/search" className="inline-flex h-12 items-center border border-white/50 px-7 text-[12px] font-semibold uppercase tracking-label transition-colors hover:bg-white hover:text-ink">Search</Link>
        </div>
      </div>
    </main>
  );
}
