import { cn } from '../lib/cn';

/**
 * The app's signature loading spinner: a glossy violet→magenta ring with a soft glow, matched to the loader tokens in
 * index.css (`--loader-a`/`--loader-b`/`--loader-glow`). Use it anywhere something is in flight. `size` is the ring's
 * diameter in pixels; the ring thickness scales with it. Respects reduced-motion (the ring stops rather than spins).
 */
export function Loader({ size = 26, className, label }: { size?: number; className?: string; label?: string }) {
  return (
    <span
      className={cn('sg-loader', className)}
      style={{ width: size, height: size }}
      role="status"
      aria-label={label ?? 'Loading'}
    />
  );
}

/**
 * The loader with a small pulsing core in the middle — a little richer, for full-screen or focal spots (the launch
 * screen, an empty panel that's waiting on the engine).
 */
export function LoaderOrb({ size = 46, className }: { size?: number; className?: string }) {
  return (
    <span className={cn('relative grid place-items-center', className)} style={{ width: size, height: size }} role="status" aria-label="Loading">
      <span className="sg-loader absolute inset-0" />
      <span className="sg-loader-core" style={{ width: size * 0.26, height: size * 0.26 }} />
    </span>
  );
}
