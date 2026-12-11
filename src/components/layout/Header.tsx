import { navigate, type Route } from "../../hooks/useHashRoute";

const NAV: { route: Route; label: string }[] = [
  { route: "lookup", label: "Lookup" },
  { route: "cidr", label: "CIDR" },
  { route: "batch", label: "Batch" },
  { route: "docs", label: "API docs" },
];

export function Header({ route }: { route: Route }) {
  return (
    <header className="site-header">
      <div className="header-inner">
        <a
          className="brand"
          href="#/"
          onClick={(event) => {
            event.preventDefault();
            navigate("lookup");
          }}
        >
          <img className="brand-mark" src="/logo.svg" alt="" width="28" height="28" />
          <span className="brand-name">IP Intel</span>
        </a>
        <nav className="site-nav" aria-label="Tools">
          {NAV.map((item) => (
            <a
              key={item.route}
              href={item.route === "lookup" ? "#/" : `#/${item.route}`}
              className={route === item.route ? "nav-link is-active" : "nav-link"}
              aria-current={route === item.route ? "page" : undefined}
              onClick={(event) => {
                event.preventDefault();
                navigate(item.route);
              }}
            >
              {item.label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
