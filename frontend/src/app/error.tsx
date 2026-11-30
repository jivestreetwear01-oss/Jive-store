'use client';

import Link from 'next/link';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="container flex min-h-[70vh] flex-col items-center justify-center text-center">
      <p className="eyebrow mb-3">Something went wrong</p>
      <h1 className="display text-5xl md:text-7xl">We hit a snag</h1>
      <p className="mt-5 max-w-md text-[15px] text-graphite">That page did not load properly. Try again, or head back to the store.</p>
      <div className="mt-8 flex gap-3">
        <button onClick={reset} className="btn">Try again</button>
        <Link href="/" className="btn-outline">Go home</Link>
      </div>
    </main>
  );
}
