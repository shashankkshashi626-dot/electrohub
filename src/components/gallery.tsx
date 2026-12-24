"use client";
import { useState } from "react";
import type { ProductImage } from "@/server/catalogue";
import { Pic } from "./pic";
import { External } from "./ui";

export function Gallery({ images }: { images: ProductImage[] }) {
  const [i, setI] = useState(0), img = images[i];
  return (
    <figure className="gallery">
      <div className="main"><Pic src={img?.url ?? null} alt={img?.alt ?? "No image available"} priority /></div>
      {images.length > 1 && <div className="thumbs">{images.map((x, j) => <button key={x.url} type="button" aria-pressed={i === j} aria-label={`Show image ${j + 1} of ${images.length}`} onClick={() => setI(j)}><Pic src={x.url} alt="" /></button>)}</div>}
      {img?.kind === "illustration" && <figcaption>Illustration of the package style, not a photo. The real part may look different.</figcaption>}
      {img?.kind === "photo" && (img.note || img.credit) && (
        <figcaption>
          {img.note && <>{img.note} </>}
          {img.credit && <>Photo by {img.credit_url ? <External href={img.credit_url}>{img.credit}</External> : img.credit}, cropped{img.licence && <>, {img.licence_url ? <External href={img.licence_url}>{img.licence}</External> : img.licence}</>}.</>}
        </figcaption>
      )}
    </figure>
  );
}
