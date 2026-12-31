import type { Metadata } from "next";

export const siteUrl = "https://www.paulrosario.com";
export const siteName = "Paul Rosario";

export function pageMetadata(path: string, title: string, description: string, shareTitle = title): Metadata {
  const url = new URL(path, siteUrl).href;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title: shareTitle, description, url, siteName, type: "website" },
    twitter: { card: "summary", title: shareTitle, description },
  };
}
