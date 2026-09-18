import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api.js";

export default function SearchBar() {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);

  const searchQuery = useQuery({
    queryKey: ["searchSeries", debounced],
    queryFn: () => api.searchSeries(debounced),
    enabled: debounced.length >= 1,
  });

  const results = searchQuery.data ?? [];

  useEffect(() => {
    function onClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  function selectResult(seriesId) {
    setOpen(false);
    setQ("");
    setActiveIndex(-1);
    navigate(`/series/${seriesId}`);
  }

  function onKeyDown(e) {
    if (!open || results.length === 0) {
      if (e.key === "Enter" && results.length > 0) setOpen(true);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const idx = activeIndex >= 0 ? activeIndex : 0;
      selectResult(results[idx].id);
    } else if (e.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  return (
    <div className="search-container" ref={containerRef}>
      <input
        type="text"
        className="search-input"
        placeholder="Search series…"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={() => q.trim() && setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {open && debounced.length >= 1 && (
        <div className="search-dropdown">
          {searchQuery.isLoading && (
            <div className="search-empty">Searching…</div>
          )}
          {!searchQuery.isLoading && results.length === 0 && (
            <div className="search-empty">No results for "{debounced}"</div>
          )}
          {results.map((s, i) => (
            <div
              key={s.id}
              className={"search-result" + (i === activeIndex ? " active" : "")}
              onMouseEnter={() => setActiveIndex(i)}
              onClick={() => selectResult(s.id)}
            >
              <div className="search-result-name">{s.name}</div>
              <div className="search-result-meta">
                {s.volume_count} volume{s.volume_count === 1 ? "" : "s"}
                {s.first_seen && s.last_seen && (
                  <>
                    {" · "}
                    {new Date(s.first_seen).getFullYear()}–
                    {new Date(s.last_seen).getFullYear()}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
