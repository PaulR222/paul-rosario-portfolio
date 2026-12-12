export function HeroSection() {
  return (
    <main className="portfolio">
      <section className="portfolio-intro" aria-label="About Paul Rosario">
        <h1>Hey! I&apos;m Paul. I love marketing.</h1>
        <figure className="portfolio-portrait">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/paul-headshot.jpg" alt="Paul Rosario" width="1169" height="1169" />
        </figure>
        <div className="portfolio-intro-body">
          <p>I have over 6 years of marketing experience with 3 of those years being in paid media.</p>
          <p>
            I am deeply experienced in analytics, reporting, client communication,
            campaign &amp; project management, strategy, automation, and AI systems.
            I use all of those for our partners everyday.
          </p>
          <p>I&apos;m very much a growth oriented individual who is hungry for meaningful responsibilities.</p>
        </div>
      </section>
    </main>
  );
}
