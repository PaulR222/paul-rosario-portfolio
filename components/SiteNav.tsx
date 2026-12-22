"use client";

import { useEffect, useRef } from "react";

const destinations = [
  { path: "/", label: "Home" },
  { path: "/portfolio", label: "Portfolio", comingSoon: true },
  { path: "/photography", label: "Photography" },
  { path: "/blog", label: "Blog", comingSoon: true },
  { path: "/golf", label: "Golf" },
] as const;

export function SiteNav({ current, theme = "paper" }: {
  current: (typeof destinations)[number]["path"] | "/desk";
  theme?: "paper" | "photo";
}) {
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    let lastY = window.scrollY;
    let accumulated = 0;
    let ticking = false;
    const threshold = 24;

    const update = () => {
      const y = Math.max(0, window.scrollY);
      const delta = y - lastY;
      lastY = y;

      if (y < 24) {
        nav.classList.remove("site-nav--hidden");
        accumulated = 0;
      } else if (delta > 0) {
        accumulated = accumulated > 0 ? accumulated + delta : delta;
        if (accumulated > threshold) nav.classList.add("site-nav--hidden");
      } else if (delta < 0) {
        accumulated = accumulated < 0 ? accumulated + delta : delta;
        if (accumulated < -threshold) nav.classList.remove("site-nav--hidden");
      }

      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(update);
        ticking = true;
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav ref={navRef} className="site-nav" data-theme={theme} aria-label="Main navigation">
      <ul className="site-nav-links">
        {destinations.map((item) => (
          <li key={item.path}>
            {"comingSoon" in item ? (
              <span data-nosnippet="" className="site-nav-soon" role="link" aria-label={item.label} aria-disabled="true" aria-describedby={`${item.label.toLowerCase()}-soon`} tabIndex={0}>
                {item.label}
                <span id={`${item.label.toLowerCase()}-soon`} className="site-nav-tip" role="tooltip">Coming soon</span>
              </span>
            ) : (
              <a href={item.path} aria-current={current === item.path ? "page" : undefined}>
                {item.label}
              </a>
            )}
          </li>
        ))}
        <li>
          <details className="site-nav-archive">
            <summary>Archive</summary>
            <div className="site-nav-submenu">
              <a href="/desk" aria-current={current === "/desk" ? "page" : undefined}>Desk</a>
            </div>
          </details>
        </li>
      </ul>
    </nav>
  );
}
