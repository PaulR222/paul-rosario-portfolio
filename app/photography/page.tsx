import { pageMetadata } from "../../src/lib/metadata";
import type { CSSProperties } from "react";
import photosData from "../../src/data/photos.json";
import type { Photo } from "../../src/types/photo";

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
        <section className="photo-grid" aria-label="Photography archive">
          {photos.map((photo, index) => {
            const variants = photo.variants?.toSorted((a, b) => a.width - b.width);
            const srcSet = variants?.map((variant) => `${variant.src} ${variant.width}w`).join(", ");
            const frame = photo.frame ?? { style: "ebony", mat: "none", accent: "#777777", width: 9, matWidth: 0, trim: "hairline", corner: "square", angle: 135 };
            const imageRatio = photo.width && photo.height ? photo.width / photo.height : undefined;
            const rotatedRatio = photo.rotateClockwise ? imageRatio : undefined;
            const displayRatio = rotatedRatio ? 1 / rotatedRatio : imageRatio;
            const isLandscapePhoto = !photo.videoSrc && displayRatio !== undefined && displayRatio > 1;
            const mat = isLandscapePhoto ? "none" : frame.mat;
            const matWidth = isLandscapePhoto ? 0 : frame.matWidth;

            // Match the space inside the frame, including the quarter-turn
            // image whose intrinsic width runs vertically on the page.
            const inset = 2 * (frame.width + (mat === "none" ? 2 : matWidth));
            const scale = rotatedRatio ?? 1;
            const phoneInset = 2 * (Math.max(5, Math.min(23, frame.width)) + (mat === "none" ? 2 : Math.min(32, matWidth)));
            const sizes = [
              "(max-width: 520px) calc(" + 100 * scale + "vw - " + (40 + phoneInset) * scale + "px)",
              "(max-width: 720px) calc(" + 100 * scale + "vw - " + (40 + inset) * scale + "px)",
              "min(calc(" + 45 * scale + "vw - " + inset * scale + "px), " + (605 - inset) * scale + "px)",
            ].join(", ");

            return (
              <article className="photo-entry" key={photo.id}>
                <figure className="photo-figure">
                  <div
                    className={`photo-frame photo-frame--${frame.style} photo-frame--mat-${mat} photo-frame--trim-${frame.trim} photo-frame--corner-${frame.corner}`}
                    style={{
                      "--frame-accent": frame.accent,
                      "--frame-width": `${frame.width}px`,
                      "--mat-width": `${matWidth}px`,
                      "--frame-angle": `${frame.angle}deg`,
                    } as CSSProperties}
                  >
                    <span className="photo-frame-corner photo-frame-corner--tl" aria-hidden="true" />
                    <span className="photo-frame-corner photo-frame-corner--tr" aria-hidden="true" />
                    <span className="photo-frame-corner photo-frame-corner--bl" aria-hidden="true" />
                    <span className="photo-frame-corner photo-frame-corner--br" aria-hidden="true" />
                    <div className="photo-art">
                    {photo.videoSrc ? (
                      <div className={`photo-video-frame${photo.videoPortrait ? " photo-video-frame--portrait" : ""}`}>
                        <video
                          className={`photo-video${photo.videoPortrait ? " photo-video--portrait" : ""}`}
                          autoPlay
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
        </section>
      ) : (
        <section className="photo-empty" aria-label="Empty photography archive">
          <p>Archive in progress.</p>
        </section>
      )}
    </main>
  );
}
