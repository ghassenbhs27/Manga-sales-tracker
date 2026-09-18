import { useEffect } from "react";

const BASE = "Manga Sales";

export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${BASE}` : BASE;
  }, [title]);
}
