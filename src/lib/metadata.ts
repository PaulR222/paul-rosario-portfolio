import type { Metadata } from "next";

export const siteUrl = "https://www.paulrosario.com";
export const siteName = "Paul Rosario";

export function pageMetadata(path: string, title: string, description: string): Metadata {
  const url = new URL(path, siteUrl).href;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName, type: "website" },
    twitter: { card: "summary", title, description },
  };
}
