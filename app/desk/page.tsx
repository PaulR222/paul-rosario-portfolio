import { pageMetadata } from "../../src/lib/metadata";
import DeskDiorama from "../../components/DeskDiorama";
import { SiteNav } from "../../components/SiteNav";
import styles from "./desk.module.css";

export const metadata = pageMetadata(
  "/desk",
  "Interactive 3D Desk | Paul Rosario",
  "Look around Paul Rosario’s interactive 3D desk. Click objects, flip through photos, play music, and switch between day and night.",
);

export default function DeskPage() {
  return (
    <>
      <SiteNav current="/desk" />
      <main className={styles.page} aria-label="Desk">
        <DeskDiorama className={styles.diorama} />
      </main>
    </>
  );
}
