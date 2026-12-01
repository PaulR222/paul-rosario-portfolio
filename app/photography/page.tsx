import type { Metadata } from "next";
import type { CSSProperties } from "react";
import photosData from "../../src/data/photos.json";
import type { Photo } from "../../src/types/photo";

export const metadata: Metadata = {
  title: "Photography — Paul Rosario",
  description: "A personal photography archive by Paul Rosario.",
};

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});

function dateValue(date?: string) {
  if (!date) return Number.NEGATIVE_INFINITY;
  const value = Date.parse(date);
  return Number.isNaN(value) ? Number.NEGATIVE_INFINITY : value;
}

function humanDate(date?: string) {
  const value = dateValue(date);
  return value === Number.NEGATIVE_INFINITY ? undefined : dateFormatter.format(value);
}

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
            const storedLocation = photo.location?.trim();
            const location = storedLocation?.toLowerCase() === "unknown location" ? undefined : storedLocation;
            const variants = photo.variants?.toSorted((a, b) => a.width - b.width);
            const srcSet = variants?.map((variant) => `${variant.src} ${variant.width}w`).join(", ");
            const primaryMetadata = [location, humanDate(photo.dateTaken)].filter(Boolean).join(" · ");
            const cameraLine = [photo.camera, photo.lens].filter(Boolean).join(" · ");
            const frame = photo.frame ?? { style: "ebony", mat: "none", accent: "#777777", width: 9, matWidth: 0, trim: "hairline", corner: "square", angle: 135 };

            return (
              <article className="photo-entry" key={photo.id}>
                <figure className="photo-figure">
                  <div
                    className={`photo-frame photo-frame--${frame.style} photo-frame--mat-${frame.mat} photo-frame--trim-${frame.trim} photo-frame--corner-${frame.corner}`}
                    style={{
                      "--frame-accent": frame.accent,
                      "--frame-width": `${frame.width}px`,
                      "--mat-width": `${frame.matWidth}px`,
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
                          preload="metadata"
                          poster={photo.src}
                          aria-label={imageAlt(photo)}
                        >
                          <source src={photo.videoSrc} type="video/mp4" />
                        </video>
                      </div>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        className="photo-image"
                        src={photo.src}
                        srcSet={srcSet}
                        sizes="(max-width: 720px) calc(100vw - 40px), (max-width: 1200px) 46vw, 560px"
                        width={photo.width}
                        height={photo.height}
                        alt={imageAlt(photo)}
                        loading={index < 2 ? "eager" : "lazy"}
                        decoding="async"
                      />
                    )}
                    </div>
                  </div>
                  <figcaption>
                    {photo.caption && <p className="photo-caption">{photo.caption}</p>}
                    {primaryMetadata && <p className="photo-primary-meta">{primaryMetadata}</p>}
                    {cameraLine && <p className="photo-secondary-meta">{cameraLine}</p>}
                  </figcaption>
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
