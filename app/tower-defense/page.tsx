import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SiteNav } from "@/components/SiteNav";
import { hasTowerAccess, towerCookie, towerLifetime, towerPath, unlockTower } from "@/src/lib/tower-access";
import { TowerPlayer } from "./TowerPlayer";
import styles from "./tower.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Tower Defense | Paul Rosario",
  robots: { index: false, follow: false },
};

async function setAccess(token: string) {
  (await cookies()).set(towerCookie, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: towerPath,
    maxAge: token ? towerLifetime : 0,
  });
  redirect(towerPath);
}

async function unlock(data: FormData) {
  "use server";
  const token = unlockTower(data.get("password"));
  if (!token) redirect(`${towerPath}?error=1`);
  await setAccess(token);
}

async function lock() {
  "use server";
  await setAccess("");
}

function Fortress() {
  return (
    <svg className={styles.fortress} viewBox="0 0 100 104" aria-hidden="true">
      <path d="M3 72 50 48 97 72 50 96Z" fill="#123434" stroke="#367d71" />
      <path d="M3 78 50 102 97 78" stroke="#246059" fill="none" />
      <path d="M21 72 28 36 50 47 50 87Z" fill="#49d89a" />
      <path d="M21 72 50 47V87Z" fill="#64f9b5" />
      <path d="M79 72 72 36 50 47V87Z" fill="#188570" />
      <path d="M50 87 79 72 72 36Z" fill="#25ad85" />
      <path d="M28 36 50 47 72 36 73 43 50 55 27 43Z" fill="#0c4746" />
      <path d="M20 23 50 8 80 23 50 38Z" fill="#c4ffe5" />
      <path d="M31 23 50 13 69 23 50 33Z" fill="#0b5957" />
      <path d="M20 23 50 38V49L20 34Z" fill="#64f9b5" />
      <path d="M80 23 50 38V49L80 34Z" fill="#2fc68c" />
      <path d="M40 21 50 2 60 21 50 29Z" fill="#64f9b5" />
      <path d="M40 21 50 2V29Z" fill="#e4fff4" />
      <path d="M34 51 40 54V66L34 63ZM60 54 66 51V63L60 66Z" fill="#08111f" />
    </svg>
  );
}

export default async function TowerDefensePage({ searchParams }: {
  searchParams: Promise<{ error?: string }>;
}) {
  const unlocked = hasTowerAccess((await cookies()).get(towerCookie)?.value);
  const invalid = (await searchParams).error === "1";
  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        <SiteNav current={towerPath} theme="photo" />
        {unlocked && (
          <form action={lock}>
            <button className={styles.lock} type="submit" aria-label="Lock Tower Defense" title="Lock Tower Defense">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <rect x="5" y="10" width="14" height="11" rx="2.5" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
              </svg>
            </button>
          </form>
        )}
      </header>
      {unlocked ? (
        <main className={styles.player} aria-label="Tower Defense">
          <TowerPlayer />
        </main>
      ) : (
        <main className={styles.gate}>
          <form action={unlock} className={styles.form}>
            <Fortress />
            <h1>Tower Defense</h1>
            <input id="tower-password" name="password" type="password" autoComplete="current-password"
              aria-label="Password" aria-invalid={invalid} aria-describedby={invalid ? "tower-error" : undefined}
              required placeholder="Password" />
            <button type="submit">Unlock</button>
            {invalid && <p role="alert" id="tower-error">Incorrect password.</p>}
          </form>
        </main>
      )}
    </div>
  );
}
