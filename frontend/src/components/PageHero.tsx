import Link from 'next/link';

export default function PageHero({ eyebrow, title, intro }: { eyebrow: string; title: string; intro?: string }) {
  return (
    <header className="border-b border-fog bg-bone">
      <div className="container py-12 md:py-20">
        <nav aria-label="Breadcrumb" className="mb-5 text-[11px] uppercase tracking-label text-ash">
          <Link href="/" className="hover:text-ink">Home</Link> <span className="mx-2">/</span> <span className="text-ink">{title}</span>
        </nav>
        <p className="eyebrow mb-3">{eyebrow}</p>
        <h1 className="display text-5xl md:text-7xl">{title}</h1>
        {intro && <p className="mt-5 max-w-xl text-[15px] leading-7 text-graphite">{intro}</p>}
      </div>
    </header>
  );
}
