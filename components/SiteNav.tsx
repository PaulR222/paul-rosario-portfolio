"use client";

import { useEffect, useRef } from "react";

const destinations = [
  { path: "/", label: "Home" },
  { path: "/photography", label: "Photography" },
  { path: "/golf", label: "Golf" },
  { path: "/desk", label: "Desk" },
] as const;

type UnlistedPath = "/portfolio" | "/blog" | "/tower-defense";

export function SiteNav({ current, theme = "paper", autoHide = true }: {
  current: (typeof destinations)[number]["path"] | UnlistedPath;
  theme?: "paper" | "photo";
  autoHide?: boolean;
}) {
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav || !autoHide) return;

    let lastY = window.scrollY;
    let accumulated = 0;
    let scrollFrame = 0;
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

      scrollFrame = 0;
    };

    const onScroll = () => {
      if (!scrollFrame) scrollFrame = window.requestAnimationFrame(update);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.cancelAnimationFrame(scrollFrame);
      nav.classList.remove("site-nav--hidden");
    };
  }, [autoHide]);

  return (
    <nav ref={navRef} className="site-nav" data-theme={theme} aria-label="Main navigation">
      <ul className="site-nav-links">
        {destinations.map((item) => (
          <li key={item.path}>
            <a href={item.path} aria-current={current === item.path ? "page" : undefined}>
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
