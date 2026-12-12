import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SiteNav } from "../../components/SiteNav";
import { SpendCounter } from "../../components/SpendCounter";
import { hasSiteAccess, passwordMatches, SITE_ACCESS_COOKIE, siteAccessToken } from "../../src/lib/site-access";

export const metadata: Metadata = {
  title: "Portfolio — Paul Rosario",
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
    const measuredAt = Date.now();
    const initialSpend = historicalManagedSpend + Math.max(0, measuredAt - calculationStart) / 1000 * spendPerSecond;

    return (
      <>
        <SiteNav current="/portfolio" />
        <main className="portfolio">
          <h1 className="portfolio-title">Portfolio</h1>
          <section className="portfolio-showcase" aria-label="Managed ad spend">
            <div className="portfolio-illustration">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/paul-illustration.png" alt="Illustration of Paul Rosario as a wizard" />
            </div>
            <SpendCounter initialSpend={initialSpend} measuredAt={measuredAt} spendPerSecond={spendPerSecond} />
          </section>
        </main>
      </>
    );
  }

  const invalidPassword = (await searchParams).error === "1";
  return (
    <>
      <SiteNav current="/portfolio" />
      <main className="access-page">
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
