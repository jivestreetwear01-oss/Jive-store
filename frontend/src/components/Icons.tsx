type P = { className?: string };
const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, viewBox: '0 0 24 24', 'aria-hidden': true };

export const SearchIcon = ({ className = 'h-5 w-5' }: P) => (<svg {...base} className={className}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>);
export const UserIcon = ({ className = 'h-5 w-5' }: P) => (<svg {...base} className={className}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></svg>);
export const BagIcon = ({ className = 'h-5 w-5' }: P) => (<svg {...base} className={className}><path d="M5 8h14l-1 13H6L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>);
export const HeartIcon = ({ className = 'h-5 w-5', filled = false }: P & { filled?: boolean }) => (<svg {...base} fill={filled ? 'currentColor' : 'none'} className={className}><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20Z" /></svg>);
export const MenuIcon = ({ className = 'h-6 w-6' }: P) => (<svg {...base} className={className}><path d="M3 7h18M3 12h18M3 17h18" /></svg>);
export const CloseIcon = ({ className = 'h-5 w-5' }: P) => (<svg {...base} className={className}><path d="M5 5l14 14M19 5 5 19" /></svg>);
export const ChevronIcon = ({ className = 'h-4 w-4' }: P) => (<svg {...base} className={className}><path d="m6 9 6 6 6-6" /></svg>);
export const ArrowIcon = ({ className = 'h-4 w-4' }: P) => (<svg {...base} className={className}><path d="M4 12h16m-6-6 6 6-6 6" /></svg>);
export const PlusIcon = ({ className = 'h-4 w-4' }: P) => (<svg {...base} className={className}><path d="M12 5v14M5 12h14" /></svg>);
export const MinusIcon = ({ className = 'h-4 w-4' }: P) => (<svg {...base} className={className}><path d="M5 12h14" /></svg>);
export const TrashIcon = ({ className = 'h-4 w-4' }: P) => (<svg {...base} className={className}><path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13" /></svg>);
export const PlayIcon = ({ className = 'h-5 w-5' }: P) => (<svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden><path d="M8 5v14l11-7L8 5Z" /></svg>);
export const CheckIcon = ({ className = 'h-5 w-5' }: P) => (<svg {...base} className={className}><path d="m5 12 5 5 9-10" /></svg>);
export const FilterIcon = ({ className = 'h-4 w-4' }: P) => (<svg {...base} className={className}><path d="M4 6h16M7 12h10M10 18h4" /></svg>);

export const Stars = ({ value, className = 'h-3.5 w-3.5' }: { value: number; className?: string }) => (
  <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <svg key={n} viewBox="0 0 24 24" className={className} fill={value >= n - 0.25 ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.5} aria-hidden>
        <path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.5 6.5 20.4l1-6.3L3 9.7l6.2-.9L12 3Z" />
      </svg>
    ))}
  </span>
);

export const Spinner = ({ className = 'h-5 w-5' }: P) => (
  <svg viewBox="0 0 24 24" className={`animate-spin ${className}`} fill="none" aria-label="Loading">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="2.5" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);
