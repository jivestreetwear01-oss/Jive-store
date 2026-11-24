import { ProductGridSkeleton } from '@/components/ProductCard';

export default function Loading() {
  return (
    <div className="container py-12 md:py-16" aria-busy="true">
      <div className="skeleton h-4 w-32" />
      <div className="skeleton mt-4 h-14 w-2/3 max-w-xl" />
      <div className="mt-12"><ProductGridSkeleton /></div>
    </div>
  );
}
