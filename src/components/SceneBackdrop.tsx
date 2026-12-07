/**
 * The scene the app floats on. Night: the city after dark, ink-violet, a pink glow pooled near the top. Day: the
 * sunset palms, washed out to cream, a peach glow. A slow drift keeps it alive without ever pulling the eye. Takes no
 * clicks; shared by the home screen and the flow panel so the app reads as one place.
 */
export function SceneBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <img
        src="art/texture-night-city-1600.webp"
        alt=""
        draggable={false}
        className="drift absolute inset-0 hidden size-full object-cover opacity-45 blur-[2px] dark:block"
      />
      <img
        src="art/texture-sunset-palms-1600.webp"
        alt=""
        draggable={false}
        className="drift absolute inset-0 size-full object-cover opacity-35 blur-[2px] saturate-[1.1] dark:hidden"
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_55%_at_50%_20%,var(--chrome-glow),transparent_70%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--chrome)_55%,transparent),color-mix(in_srgb,var(--chrome)_20%,transparent)_30%,color-mix(in_srgb,var(--chrome)_88%,transparent))]" />
    </div>
  );
}
