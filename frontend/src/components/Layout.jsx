import { Outlet, Link, useLocation } from "react-router-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import SearchBar from "./SearchBar.jsx";

export default function Layout() {
  const browseRef = useRef(null);
  const browseCloseTimer = useRef(null);
  const location = useLocation();
  const [browseOpen, setBrowseOpen] = useState(false);
  const isActive = (path) =>
    path === "/" ? location.pathname === "/" : location.pathname.startsWith(path);
  const browseActive = ["/genres", "/authors", "/studios"].some((path) =>
    location.pathname.startsWith(path)
  );
  const cancelBrowseClose = useCallback(() => {
    if (browseCloseTimer.current) {
      window.clearTimeout(browseCloseTimer.current);
      browseCloseTimer.current = null;
    }
  }, []);
  const closeBrowse = useCallback(() => {
    cancelBrowseClose();
    setBrowseOpen(false);
  }, [cancelBrowseClose]);
  const scheduleBrowseClose = useCallback(() => {
    cancelBrowseClose();
    browseCloseTimer.current = window.setTimeout(() => {
      browseCloseTimer.current = null;
      setBrowseOpen(false);
    }, 400);
  }, [cancelBrowseClose]);

  useEffect(() => {
    function handlePointerDown(event) {
      if (!browseRef.current?.contains(event.target)) closeBrowse();
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") closeBrowse();
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelBrowseClose();
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeBrowse, cancelBrowseClose]);

  return (
    <div className="app">
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand">
            Manga Sales
          </Link>
          <SearchBar />
          <nav className="nav" aria-label="Primary navigation">
            <Link to="/" className={isActive("/") ? "active" : undefined}>Latest</Link>
            <Link to="/leaderboards" className={isActive("/leaderboards") ? "active" : undefined}>Rankings</Link>
            <details
              ref={browseRef}
              className="nav-browse"
              open={browseOpen}
              onMouseEnter={() => {
                cancelBrowseClose();
                setBrowseOpen(true);
              }}
              onMouseLeave={scheduleBrowseClose}
              onToggle={(event) => setBrowseOpen(event.currentTarget.open)}
            >
              <summary className={browseActive ? "active" : undefined} onClick={(event) => {
                event.preventDefault();
                setBrowseOpen((open) => !open);
              }}>Browse</summary>
              <div className="nav-browse-menu">
                <Link to="/genres" onClick={closeBrowse}>Genres</Link>
                <Link to="/studios" onClick={closeBrowse}>Studios</Link>
                <Link to="/authors" onClick={closeBrowse}>Authors</Link>
              </div>
            </details>
            <Link to="/compare/volumes" className={isActive("/compare") ? "active" : undefined}>Compare</Link>
            <Link to="/stats" className={isActive("/stats") ? "active" : undefined}>Stats</Link>
          </nav>
        </div>
      </header>

      <main className="site-main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div>Data source: Oricon weekly manga sales rankings.</div>
          <div className="footer-note">Dataset covers March 2008 to present.</div>
        </div>
      </footer>
    </div>
  );
}
