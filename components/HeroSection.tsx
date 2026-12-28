import { Caveat } from "next/font/google";
import { serif } from "../app/serif";
import { GitHubCalendar } from "./GitHubCalendar";
import { LastUpdated } from "./LastUpdated";

const handwriting = Caveat({ weight: "600", subsets: ["latin"] });

export function HeroSection() {
  return (
    <main className={`portfolio ${serif.variable}`}>
      <section className="portfolio-intro" aria-label="About Paul Rosario">
        <div className="portfolio-intro-body">
          <h1>Hey! I&apos;m Paul</h1>
          <p>This website is a passion project for me. Constantly being updated and modified</p>
          <footer className="social-links" aria-label="Social media">
            <a href="https://x.com/PaulRosario_" aria-label="X">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M18.9 2H22l-6.8 7.8L23.2 22H17l-4.9-7.4L5.6 22H2.5l7.4-8.5L.8 2h6.4l4.4 6.7L18.9 2Zm-1.1 18h1.7L6.3 3.9H4.5L17.8 20Z" />
              </svg>
            </a>
            <a href="https://www.instagram.com/paulrosario_/" aria-label="Instagram"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg></a>
            <a href="https://www.linkedin.com/in/paulrosario22/" aria-label="LinkedIn"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.2 3a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2ZM3.4 8.6h3.5V21H3.4V8.6Zm5.8 0h3.3v1.7h.1c.5-.9 1.6-2 3.6-2 3.8 0 4.4 2.5 4.4 5.7v7h-3.5v-6.2c0-1.5 0-3.4-2.1-3.4s-2.4 1.6-2.4 3.3V21H9.2V8.6Z" /></svg></a>
          </footer>
          <LastUpdated />
          <GitHubCalendar />
        </div>
        <figure className="portfolio-portrait">
          <picture>
            <source
              type="image/avif"
              srcSet="/paul-headshot-480.avif 480w, /paul-headshot-640.avif 640w, /paul-headshot-960.avif 960w, /paul-headshot.avif 1169w"
              sizes="(max-width: 800px) min(90vw, 600px), min(39vw, 480px)"
            />
            <img
              src="/paul-headshot.jpg"
              srcSet="/paul-headshot-480.webp 480w, /paul-headshot-640.webp 640w, /paul-headshot-960.webp 960w, /paul-headshot.jpg 1169w"
              sizes="(max-width: 800px) min(90vw, 600px), min(39vw, 480px)"
              fetchPriority="high"
              alt="Paul Rosario"
              width="1169"
              height="1169"
            />
          </picture>
          <figcaption className={`portrait-note ${handwriting.className}`}>
            <span className="portrait-caption">This is me <br />in <span>Japan</span></span>
            <svg
              viewBox="0 40 150 75"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M125 49C148 69 145 89 126 98C103 109 69 95 83 75C100 52 130 79 100 99C80 111 46 105 10 91" />
              <path d="M29 84Q19 90 10 91Q15 96 21 106" />
            </svg>
          </figcaption>
        </figure>
      </section>
    </main>
  );
}
