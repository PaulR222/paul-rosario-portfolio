import { HeroSection } from "../components/HeroSection";
import { SiteNav } from "../components/SiteNav";

export default function Home() {
  return (
    <>
      <SiteNav current="/" />
      <HeroSection />
    </>
  );
}
