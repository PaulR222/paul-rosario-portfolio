import { HeroSection } from "../components/HeroSection";
import { SiteNav } from "../components/SiteNav";
import { pageMetadata, siteName, siteUrl } from "../src/lib/metadata";
import "./portfolio.css";

export const metadata = pageMetadata(
  "/",
  "Paul Rosario | Photography & Interactive Projects",
  "Explore Paul Rosario’s personal site. Browse his photography, play a round of The Landing Spot, or look around his interactive 3D desk.",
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
