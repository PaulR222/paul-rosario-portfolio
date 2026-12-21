import type { Metadata } from "next";
import DeskDiorama from "../../components/DeskDiorama";
import { SiteNav } from "../../components/SiteNav";
import styles from "./desk.module.css";

export const metadata: Metadata = {
  title: "Desk",
  description: "Explore Paul's interactive desk, flip through photos, and play a little music.",
};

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
