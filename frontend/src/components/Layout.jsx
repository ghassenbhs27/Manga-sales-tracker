import { Outlet, Link } from "react-router-dom";
import SearchBar from "./SearchBar.jsx";

export default function Layout() {
  return (
    <div className="app">
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand">
            Manga Sales
          </Link>
          <SearchBar />
          <nav className="nav">
            <Link to="/">Latest</Link>
            <Link to="/leaderboards">Leaderboards</Link>
            <Link to="/compare/volumes">Compare</Link>
            <Link to="/stats">Stats</Link>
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
