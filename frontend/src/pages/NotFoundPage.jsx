import { Link } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle.js";

export default function NotFoundPage() {
  usePageTitle("Not found");
  return (
    <div>
      <h1>Page not found</h1>
      <p className="subtle" style={{ marginTop: 8 }}>
        That page doesn't exist. Maybe try a search, or start from the latest week.
      </p>
      <p style={{ marginTop: 24 }}>
        <Link to="/" className="link">
          ← Back to latest week
        </Link>
      </p>
    </div>
  );
}
