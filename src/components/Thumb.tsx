import { useState, type ReactNode } from 'react';
import { cn } from '../lib/cn';

/**
 * A remote picture that quietly steps aside: while it loads the box shows its background, and when there's no address
 * or the picture can't be loaded (offline, missing), the fallback shows instead. Never a broken-image icon.
 */
export function Thumb({ src, alt, className, fallback }: { src: string | null | undefined; alt: string; className?: string; fallback?: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  if (!src || failed === src) return <>{fallback ?? null}</>;
  return (
    <img
      key={src}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(src)}
      onError={() => setFailed(src)}
      className={cn('object-contain transition-opacity duration-200', loaded === src ? 'opacity-100' : 'opacity-0', className)}
    />
  );
}
