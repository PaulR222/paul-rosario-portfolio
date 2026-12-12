const destinations = [
  { path: "/", label: "Home" },
  { path: "/portfolio", label: "Portfolio", locked: true },
  { path: "/photography", label: "Photography" },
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
            <a href={item.path}
              aria-current={current === item.path ? "page" : undefined}
              aria-label={"locked" in item ? "Portfolio (password protected)" : undefined}
            >
              {item.label}
              {"locked" in item && <span className="site-nav-lock" aria-hidden="true" />}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
