import Script from "next/script";
import { preload, preloadModule } from "react-dom";
import { pageMetadata } from "../../src/lib/metadata";
import { SiteNav } from "../../components/SiteNav";
import { DeskTools } from "./DeskTools";
import styles from "./desk.module.css";

export const metadata = pageMetadata(
  "/desk",
  "Interactive 3D Desk | Paul Rosario",
  "Explore Paul Rosario’s walnut standing desk. Inspect the curved ultrawide monitor, switch the salt lamp on and off, and switch between a rainy night and a sunny day in Tokyo.",
);

const portrait = "/studio/portrait-sm.webp?v=7 560w, /studio/portrait.webp?v=7 928w";
const standing = "/studio/standing-sm.webp?v=7 1480w, /studio/standing.webp?v=7 2400w";
const tallScreen = "(max-aspect-ratio: 9/10)";

export default function DeskPage() {
  // Send the matching opening view ahead of the framework and WebGL scripts.
  preload("/studio/portrait.webp?v=7", {
    as: "image", imageSrcSet: portrait, imageSizes: "max(100vw, 50vh)", media: tallScreen, fetchPriority: "high",
  });
  preload("/studio/standing.webp?v=7", {
    as: "image", imageSrcSet: standing, imageSizes: "max(100vw, 100vh)", media: `not all and ${tallScreen}`, fetchPriority: "high",
  });
  for (const name of ["controls", "geometry", "layout"]) {
    preloadModule(`/studio/${name}.mjs`);
  }
  preloadModule("/studio/room.mjs?v=7");
  for (const name of ["module", "core"]) {
    preload(`/golf/v1/vendor/three.${name}.min.js`, { as: "script", crossOrigin: "anonymous", fetchPriority: "low" });
  }

  return (
    <>
      <SiteNav current="/desk" theme="photo" autoHide={false} />
      <main className={styles.page} aria-label="Desk">
        <picture className={styles.view}>
          <source media={tallScreen} srcSet={portrait} sizes="max(100vw, 50vh)" />
          {/* Show the desk without WebGL, too. */}
          <img
            src="/studio/standing.webp?v=7"
            srcSet={standing}
            sizes="max(100vw, 100vh)"
            alt="A walnut standing desk with a curved ultrawide showing Paul’s homepage and a Codex prompt beside a glowing salt lamp overlooking Tokyo Tower on a rainy night."
            fetchPriority="high"
          />
        </picture>
        <canvas
          className={styles.scene}
          id="scene"
          tabIndex={0}
          aria-label="Interactive 3D desk. Drag to orbit, scroll or pinch to zoom. Tap an object or press Enter to browse. Escape returns or resets. H adjusts height. W or a tap on the window switches between a cold, rainy night and a sunny day."
        />
        <div className={styles.rain} aria-hidden="true" />
        <DeskTools />
        <div id="object-label" className={styles.label} aria-hidden="true" hidden />
        <div id="status" role="status" className={styles.hiddenText} />
      </main>
      <script type="module" defer src="/studio/controls.mjs" />
      <script type="module" defer src="/studio/geometry.mjs" />
      <script type="module" defer src="/studio/textures.mjs" />
      <Script type="module" src="/studio/desk.mjs?v=7" crossOrigin="anonymous" strategy="afterInteractive" />
    </>
  );
}
