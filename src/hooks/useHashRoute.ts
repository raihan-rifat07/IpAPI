import { useEffect, useState } from "react";

export type Route = "lookup" | "cidr" | "batch" | "docs";

const ROUTES: Route[] = ["lookup", "cidr", "batch", "docs"];

function routeFromHash(): Route {
  const name = window.location.hash.replace(/^#\/?/, "").split("?")[0];
  return (ROUTES as string[]).includes(name) ? (name as Route) : "lookup";
}

export function navigate(route: Route): void {
  window.location.hash = route === "lookup" ? "/" : `/${route}`;
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => routeFromHash());

  useEffect(() => {
    const onChange = () => {
      setRoute(routeFromHash());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  return route;
}
