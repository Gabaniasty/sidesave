/**
 * The dark "scene" the whole launcher floats on (the reference look): a blurred night-city still, darkened, with a
 * violet glow pooled toward the top-centre and a vignette pulling the edges down. Sits behind everything and takes no
 * clicks. Shared by the home launcher and the flow panel so the app is one continuous scene.
 */
export function SceneBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <img src="art/texture-night-city-1600.webp" alt="" draggable={false} className="size-full scale-110 object-cover opacity-40 blur-[3px]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_55%_at_50%_30%,var(--loader-glow),transparent_70%)] opacity-70" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_120%_90%_at_50%_120%,#000,transparent_60%),linear-gradient(180deg,rgba(7,7,9,0.55),transparent_28%,rgba(7,7,9,0.82))]" />
    </div>
  );
}
