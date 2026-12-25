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
        <canvas
          className={styles.scene}
          id="scene"
          tabIndex={0}
          aria-label="Interactive 3D desk. Drag to orbit, scroll or pinch to zoom. Select an object to inspect it. Tab and Enter select objects. Escape returns or resets. H adjusts height, W changes weather, N changes the collection."
        />
        <div id="objects" className={styles.objects} />
        <div id="status" role="status" className={styles.hiddenText} />
        <noscript>This desk needs JavaScript enabled.</noscript>
      </main>
      <Script type="module" src="/studio/desk.mjs" strategy="afterInteractive" />
    </>
  );
}
