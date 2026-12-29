import { useCallback, useEffect, useState } from "react";

// Every path here also needs to be in the rewrite in vercel.json, or refresh gives a 404.
const TITLES = {
  "/": "Ultron Protocol",
  "/chat": "Chat | Ultron Protocol",
  "/roast": "Roast Me | Ultron Protocol",
  "/battle": "Roast Battle | Ultron Protocol",
  "/briefing": "Aaj ki briefing | Ultron Protocol",
  "/predict": "Ultron Predicts | Ultron Protocol",
  "/origin": "Villain Origin | Ultron Protocol",
};

function currentPath() {
  const path = window.location.pathname.replace(/\/+$/, "").toLowerCase() || "/";
  return Object.hasOwn(TITLES, path) ? path : "/";
}

export function useRoute() {
  const [path, setPath] = useState(currentPath);

  useEffect(() => {
    const onPopState = () => setPath(currentPath());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    document.title = TITLES[path];
    window.scrollTo(0, 0);
  }, [path]);

  const navigate = useCallback((to) => {
    window.history.pushState(null, "", to);
    setPath(currentPath());
  }, []);

  return [path, navigate];
}
