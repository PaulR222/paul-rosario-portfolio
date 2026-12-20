import { HeroSection } from "../components/HeroSection";
import { SiteNav } from "../components/SiteNav";
import "./portfolio.css";

export default function Home() {
  return (
    <>
      <SiteNav current="/" />
      <HeroSection />
    </>
  );
}
