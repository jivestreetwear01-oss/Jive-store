import Image from 'next/image';

type Props = { src?: string; alt: string; className?: string; sizes?: string; priority?: boolean };

/**
 * Fills its (relative-positioned) parent. Cloudinary images go through next/image for
 * automatic resizing and AVIF/WebP; local placeholder artwork is served as-is.
 */
export default function Img({ src, alt, className = 'object-cover', sizes = '(min-width: 1024px) 25vw, 50vw', priority = false }: Props) {
  if (!src) return <div className="absolute inset-0 bg-mist" aria-hidden />;
  if (src.includes('res.cloudinary.com')) return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={className} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={priority ? 'eager' : 'lazy'} decoding="async" className={`absolute inset-0 h-full w-full ${className}`} />;
}

/** Cloudinary video poster helper: swaps the extension for .jpg. */
export const posterOf = (videoUrl?: string, poster?: string) => poster || (videoUrl?.includes('res.cloudinary.com') ? videoUrl.replace(/\.[a-z0-9]+$/i, '.jpg') : '');
