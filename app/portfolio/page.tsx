import { serif } from "../serif";
import type { Metadata } from "next";
import "../portfolio.css";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SiteNav } from "../../components/SiteNav";
import { SpendCounter } from "../../components/SpendCounter";
import { hasSiteAccess, passwordMatches, SITE_ACCESS_COOKIE, siteAccessToken } from "../../src/lib/site-access";

export const metadata: Metadata = {
  title: "Portfolio | Paul Rosario",
  description: "Paul Rosario’s password-protected portfolio.",
  robots: { index: false, follow: false },
};

const historicalManagedSpend = 26_000_000;
const spendPerSecond = 2_000_000 / (30.4375 * 24 * 60 * 60);
const calculationStart = new Date("2026-07-20T00:00:00-05:00").getTime();

async function unlock(formData: FormData) {
  "use server";

  const password = formData.get("password");
  if (typeof password !== "string" || !passwordMatches(password)) {
    redirect("/portfolio?error=1");
  }

  const token = siteAccessToken();
  if (!token) redirect("/portfolio?error=1");

  (await cookies()).set(SITE_ACCESS_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/portfolio");
}

export default async function PortfolioPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const cookieValue = (await cookies()).get(SITE_ACCESS_COOKIE)?.value;
  if (hasSiteAccess(cookieValue)) {
    return (
      <>
        <SiteNav current="/portfolio" />
        <main className={`portfolio ${serif.variable}`}>
          <h1 className="portfolio-title">Portfolio</h1>
          <section className="portfolio-showcase" aria-label="Managed ad spend">
            <div className="portfolio-illustration">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/paul-illustration.png" width="1148" height="1370" alt="Illustration of Paul Rosario as a wizard" />
            </div>
            <SpendCounter initialSpend={historicalManagedSpend} startTime={calculationStart} spendPerSecond={spendPerSecond} />
          </section>
        </main>
      </>
    );
  }

  const invalidPassword = (await searchParams).error === "1";
  return (
    <>
      <SiteNav current="/portfolio" />
      <main className={`access-page ${serif.variable}`}>
        <div className="access-card">
          <h1>Portfolio</h1>
          <form action={unlock}>
            <input
              id="site-password"
              name="password"
              type="password"
              aria-label="Password"
              aria-invalid={invalidPassword}
              autoComplete="current-password"
              required
              placeholder="Portfolio password"
            />
            <button type="submit">Unlock</button>
            {invalidPassword && <p className="access-error" role="alert">Incorrect password.</p>}
          </form>
        </div>
      </main>
    </>
  );
}
