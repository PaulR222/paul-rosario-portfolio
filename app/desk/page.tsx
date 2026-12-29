import Script from "next/script";
import { preload, preloadModule } from "react-dom";
import { pageMetadata } from "../../src/lib/metadata";
import { SiteNav } from "../../components/SiteNav";
import { DeskTools } from "./DeskTools";
import styles from "./desk.module.css";

export const metadata = pageMetadata(
  "/desk",
  "Interactive 3D Desk | Paul Rosario",
  "Explore Paul Rosario’s walnut standing desk. Inspect the miniatures, change the lighting and discover different collections.",
);

const portrait = "/studio/portrait-sm.webp 560w, /studio/portrait.webp 928w";
const standing = "/studio/standing-sm.webp 1480w, /studio/standing.webp 2400w";
const tallScreen = "(max-aspect-ratio: 9/10)";

export default function DeskPage() {
  // Send the matching Blender render ahead of the framework and WebGL scripts.
  preload("/studio/portrait.webp", {
    as: "image", imageSrcSet: portrait, imageSizes: "max(100vw, 50vh)", media: tallScreen, fetchPriority: "high",
  });
  preload("/studio/standing.webp", {
    as: "image", imageSrcSet: standing, imageSizes: "max(100vw, 100vh)", media: `not all and ${tallScreen}`, fetchPriority: "high",
  });
  for (const name of ["controls", "geometry", "layout", "room"]) {
    preloadModule(`/studio/${name}.mjs`);
  }
  for (const name of ["module", "core"]) {
    preload(`/golf/v1/vendor/three.${name}.min.js`, { as: "script", crossOrigin: "anonymous", fetchPriority: "low" });
  }

  return (
    <>
      <SiteNav current="/desk" theme="photo" autoHide={false} />
      <main className={styles.page} aria-label="Desk">
        <picture className={styles.view}>
          <source media={tallScreen} srcSet={portrait} sizes="max(100vw, 50vh)" />
          {/* The two Blender cameras also provide a still view without WebGL. */}
          <img
            src="/studio/standing.webp"
            srcSet={standing}
            sizes="max(100vw, 100vh)"
            alt="A walnut standing desk and miniature objects overlooking Tokyo Tower on a rainy night."
            fetchPriority="high"
          />
        </picture>
        <canvas
          className={styles.scene}
          id="scene"
          tabIndex={0}
          aria-label="Interactive 3D desk. Drag to orbit, scroll or pinch to zoom. Tap an object or press Enter to browse. Escape returns or resets. H adjusts height, W changes weather, N or a tap on the walnut surface changes the collection."
        />
        <div className={styles.rain} aria-hidden="true" />
        <DeskTools />
        <div id="object-label" className={styles.label} aria-hidden="true" hidden />
        <div id="status" role="status" className={styles.hiddenText} />
      </main>
      <script type="module" defer src="/studio/controls.mjs" />
      <script type="module" defer src="/studio/geometry.mjs" />
      <script type="module" defer src="/studio/textures.mjs" />
      <Script type="module" src="/studio/desk.mjs" crossOrigin="anonymous" strategy="afterInteractive" />
    </>
  );
}
