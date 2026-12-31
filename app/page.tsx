import { HeroSection } from "../components/HeroSection";
import { SiteNav } from "../components/SiteNav";
import { pageMetadata, siteName, siteUrl } from "../src/lib/metadata";
import "./portfolio.css";

export const metadata = pageMetadata(
  "/",
  "Home",
  "Visit Paul Rosario’s personal website to browse his photography, play a round of golf, and explore his desk in 3D.",
  "Home | Paul Rosario",
);

const website = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: siteName,
  url: siteUrl + "/",
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(website) }} />
      <SiteNav current="/" />
      <HeroSection />
    </>
  );
}
