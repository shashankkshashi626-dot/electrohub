import Image from "next/image";

/** Illustrations are small SVG files served as they are. Uploaded photos go through the image optimiser. */
export function Pic({ src, alt, priority }: { src: string | null; alt: string; priority?: boolean }) {
  if (!src) return <div role={alt ? "img" : undefined} aria-label={alt || undefined} style={{ aspectRatio: "5 / 4", display: "grid", placeItems: "center" }} className="muted small">No image yet</div>;
  const svg = src.endsWith(".svg");
  return <Image src={src} alt={alt} width={600} height={480} unoptimized={svg} priority={priority} sizes="(max-width: 680px) 90vw, (max-width: 960px) 45vw, 400px" />;
}
