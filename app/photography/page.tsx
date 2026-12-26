import { PhotoViewer } from "./PhotoViewer";
import { pageMetadata } from "../../src/lib/metadata";
import type { CSSProperties } from "react";
import mouldings from "../../src/data/frame-mouldings.json";
import photosData from "../../src/data/photos.json";
import type { Photo, PhotoFrame } from "../../src/types/photo";

export const metadata = pageMetadata(
  "/photography",
  "Photography | Paul Rosario",
  "Browse Paul Rosario’s photos and short videos, from Chicago’s river bridges and downtown architecture to golf courses, cats, and everyday moments.",
);

function imageAlt(photo: Photo) {
  return photo.alt || photo.caption || (photo.location ? `Photograph taken in ${photo.location}` : "Photograph from Paul Rosario's archive");
}

export default function PhotographyPage() {
  const photos = (photosData as Photo[]).toSorted((a, b) => b.archiveNumber - a.archiveNumber);

  return (
    <main className="photo-page">
      {photos.length ? (
        <PhotoViewer>
          {photos.map((photo, index) => {
            const variants = photo.variants?.toSorted((a, b) => a.width - b.width);
            const srcSet = variants?.map((variant) => `${variant.src} ${variant.width}w`).join(", ");
            const frame: PhotoFrame = photo.frame ?? { style: "ebony", mat: "none", accent: "#777777", width: 9, matWidth: 0, trim: "hairline", corner: "square", angle: 135 };
            const moulding = frame.moulding ? `/frames/${frame.moulding}.webp` : undefined;
            const imageRatio = photo.width && photo.height ? photo.width / photo.height : undefined;
            const rotatedRatio = photo.rotateClockwise ? imageRatio : undefined;
            const displayRatio = rotatedRatio ? 1 / rotatedRatio : imageRatio;
            const isLandscapePhoto = !photo.videoSrc && displayRatio !== undefined && displayRatio > 1;
            const mat = isLandscapePhoto ? "none" : frame.mat;
            const matWidth = isLandscapePhoto ? 0 : frame.matWidth;

            const ratio = photo.videoSrc ? (photo.videoPortrait ? 9 / 16 : 16 / 9) : displayRatio ?? 1;
            const scale = rotatedRatio ?? 1;
            const sizes = `min(${100 * scale}vw, ${100 * scale * ratio}vh)`;

            return (
              <article className="photo-entry" key={photo.id}>
                <figure className="photo-figure">
                  <div
                    className={`photo-frame photo-frame--${frame.style} photo-frame--mat-${mat} ${moulding ? "photo-frame--sculpted" : `photo-frame--trim-${frame.trim} photo-frame--corner-${frame.corner}`}`}
                    data-moulding={moulding}
                    data-profile={frame.moulding && mouldings[frame.moulding]}
                    style={{
                      "--display-ratio": ratio,
                      "--moulding": moulding && `url("${moulding}")`,
                      "--frame-accent": frame.accent,
                      "--frame-width": `${frame.width}px`,
                      "--mat-width": `${matWidth}px`,
                      "--frame-angle": `${frame.angle}deg`,
                    } as CSSProperties}
                  >
                    {!moulding && (frame.corner === "arch" ? (
                      <svg className="photo-crest" viewBox="0 0 160 40" fill="none" stroke="currentColor" aria-hidden="true">
                        <path d="M0 20h51l10-5m-34 9h25l9 4M160 20h-51l-10-5m34 9h-25l-9 4" />
                        <path fill="currentColor" stroke="none" d="M80 1 83 16 97 20 83 24 80 39 77 24 63 20 77 16Z" />
                        <path d="m69 9 6 6m10 10 6 6m0-22-6 6M75 25l-6 6" />
                      </svg>
                    ) : frame.trim === "inlay" && (
                      <span aria-hidden="true" className="photo-inlays" />
                    ))}
                    <div className="photo-art">
                    {photo.videoSrc ? (
                      <div className={`photo-video-frame${photo.videoPortrait ? " photo-video-frame--portrait" : ""}`}>
                        <video
                          className={`photo-video${photo.videoPortrait ? " photo-video--portrait" : ""}`}
                          loop
                          muted
                          playsInline
                          {...{ loading: "lazy" }}
                          preload="none"
                          poster={photo.src}
                          aria-label={imageAlt(photo)}
                        >
                          <source src={photo.videoSrc} type="video/mp4" />
                        </video>
                      </div>
                    ) : (
                      <div
                        className={rotatedRatio ? "photo-image-rotation" : undefined}
                        style={rotatedRatio ? {
                          aspectRatio: displayRatio,
                          "--photo-rotated-image-width": `${rotatedRatio * 100}%`,
                        } as CSSProperties : undefined}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          className="photo-image"
                          draggable={false}
                          src={photo.src}
                          srcSet={srcSet}
                          sizes={sizes}
                          fetchPriority={index === 0 ? "high" : undefined}
                          width={photo.width}
                          height={photo.height}
                          alt={imageAlt(photo)}
                          loading={index < 2 ? "eager" : "lazy"}
                          decoding="async"
                        />
                      </div>
                    )}
                    </div>
                  </div>
                </figure>
              </article>
            );
          })}
        </PhotoViewer>
      ) : (
        <section className="photo-empty" aria-label="Empty photography archive">
          <p>Archive in progress.</p>
        </section>
      )}
    </main>
  );
}
