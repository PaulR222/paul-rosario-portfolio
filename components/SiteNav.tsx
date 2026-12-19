const destinations = [
  { path: "/", label: "Home" },
  { path: "/portfolio", label: "Portfolio", comingSoon: true },
  { path: "/photography", label: "Photography" },
  { path: "/blog", label: "Blog" },
  { path: "/golf", label: "Golf" },
] as const;

export function SiteNav({ current, theme = "paper" }: {
  current: (typeof destinations)[number]["path"];
  theme?: "paper" | "photo";
}) {
  return (
    <nav className="site-nav" data-theme={theme} aria-label="Main navigation">
      <ul className="site-nav-links">
        {destinations.map((item) => (
          <li key={item.path}>
            {"comingSoon" in item ? (
              <span className="site-nav-soon" role="link" aria-label="Portfolio" aria-disabled="true" aria-describedby="portfolio-soon" tabIndex={0}>
                {item.label}
                <span id="portfolio-soon" className="site-nav-tip" role="tooltip">Coming soon</span>
              </span>
            ) : (
              <a href={item.path} aria-current={current === item.path ? "page" : undefined}>
                {item.label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
