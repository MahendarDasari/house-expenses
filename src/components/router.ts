"use client";
import { useEffect, useState } from "react";

/** Tiny hash router: #/entries?category=x. Keeps the app a single static page that any free host can serve. */
export interface Route {
  path: string;
  params: URLSearchParams;
}

function read(): Route {
  if (typeof window === "undefined") return { path: "/", params: new URLSearchParams() };
  const raw = window.location.hash.replace(/^#/, "") || "/";
  const [path, query] = raw.split("?");
  return { path: path || "/", params: new URLSearchParams(query ?? "") };
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => read());
  useEffect(() => {
    const on = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    on();
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export function go(path: string, params?: Record<string, string | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) if (v) q.set(k, v);
  const qs = q.toString();
  window.location.hash = `${path}${qs ? `?${qs}` : ""}`;
}

export function back(fallback = "/") {
  if (window.history.length > 1) window.history.back();
  else go(fallback);
}
