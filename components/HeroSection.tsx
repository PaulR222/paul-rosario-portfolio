import { Instagram, Linkedin } from "lucide-react";

export function HeroSection() {
  return (
    <main className="portfolio">
      <section className="portfolio-intro" aria-label="About Paul Rosario">
        <h1>Hey! I&apos;m Paul</h1>
        <figure className="portfolio-portrait">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/paul-headshot.jpg" alt="Paul Rosario" width="1169" height="1169" />
        </figure>
        <div className="portfolio-intro-body">
          <p>This website is a passion project for me. Constantly being updated and modified</p>
        </div>
      </section>
      <footer className="social-links" aria-label="Social media">
        <a href="https://x.com/PaulRosario_" aria-label="X">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M18.9 2H22l-6.8 7.8L23.2 22H17l-4.9-7.4L5.6 22H2.5l7.4-8.5L.8 2h6.4l4.4 6.7L18.9 2Zm-1.1 18h1.7L6.3 3.9H4.5L17.8 20Z" />
          </svg>
        </a>
        <a href="https://www.instagram.com/paulrosario_/" aria-label="Instagram"><Instagram aria-hidden="true" /></a>
        <a href="https://www.linkedin.com/in/paulrosario22/" aria-label="LinkedIn"><Linkedin aria-hidden="true" /></a>
      </footer>
    </main>
  );
}
