import Script from "next/script";
import { pageMetadata } from "../../src/lib/metadata";
import { SiteNav } from "../../components/SiteNav";
import styles from "./desk.module.css";

export const metadata = pageMetadata(
  "/desk",
  "Interactive 3D Desk | Paul Rosario",
  "Explore Paul Rosario’s walnut standing desk. Inspect the miniatures, change the lighting and discover different collections.",
);

export default function DeskPage() {
  return (
    <>
      <div className={styles.menu} tabIndex={-1}>
        <SiteNav current="/desk" theme="photo" />
      </div>
      <main className={styles.page} aria-label="Desk">
        <picture className={styles.view}>
          <source
            media="(max-aspect-ratio: 9/10)"
            srcSet="/studio/portrait-sm.webp 560w, /studio/portrait.webp 928w"
            sizes="max(100vw, 50vh)"
          />
          {/* The two Blender cameras also provide a still view without WebGL. */}
          <img
            src="/studio/standing.webp"
            srcSet="/studio/standing-sm.webp 1480w, /studio/standing.webp 2400w"
            sizes="max(100vw, 100vh)"
            alt="A walnut standing desk and miniature objects overlooking Tokyo Tower on a rainy night."
            fetchPriority="high"
          />
        </picture>
        <canvas
          className={styles.scene}
          id="scene"
          tabIndex={0}
          aria-label="Interactive 3D desk. Drag to orbit, scroll or pinch to zoom. Select an object to inspect it. Tab and Enter select objects. Escape returns or resets. H adjusts height, W changes weather, N or a tap on the walnut surface changes the collection."
        />
        <div id="objects" className={styles.objects} />
        <div id="status" role="status" className={styles.hiddenText} />
      </main>
      <Script type="module" src="/studio/desk.mjs" strategy="afterInteractive" />
    </>
  );
}
