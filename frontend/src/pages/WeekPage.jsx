import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import WeeklyRankingTable from "../components/WeeklyRankingTable.jsx";
import { usePageTitle } from "../hooks/usePageTitle.js";

function formatWeekLabel(start, end) {
  const s = new Date(start);
  const e = new Date(end);
  const opts = { month: "short", day: "numeric" };
  const year = s.getFullYear();
  return `${s.toLocaleDateString("en-US", opts)} – ${e.toLocaleDateString(
    "en-US",
    opts
  )}, ${year}`;
}

export default function WeekPage() {
  const { weekId } = useParams();
  const navigate = useNavigate();

  const weekQuery = useQuery({
    queryKey: ["week", weekId],
    queryFn: () => api.week(weekId),
  });

  usePageTitle(
    weekQuery.data
      ? `${weekQuery.data.week.start_date} – ${weekQuery.data.week.end_date}`
      : null
  );

  if (weekQuery.isLoading) {
    return <div className="loading">Loading week…</div>;
  }

  if (weekQuery.error) {
    return (
      <div className="error">
        Failed to load week. Is the API running at http://localhost:8000?
      </div>
    );
  }

  const week = weekQuery.data.week;
  const sales = weekQuery.data.sales;

  return (
    <div className="sales-explorer-page">
      <div className="week-header">
        <div className="page-intro">
          <p className="subtle" style={{ marginBottom: 4 }}>
            <Link to="/" className="link">
              ← Back to latest
            </Link>
          </p>
          <h1>Weekly Manga Sales</h1>
          <p className="subtle">
            Selected ranking period · {formatWeekLabel(week.start_date, week.end_date)}
          </p>
        </div>
        <div className="week-nav">
          <button
            className="nav-btn"
            disabled={!week.prev_week_id}
            onClick={() =>
              week.prev_week_id && navigate(`/weeks/${week.prev_week_id}`)
            }
          >
            ← Previous
          </button>
          <button
            className="nav-btn"
            disabled={!week.next_week_id}
            onClick={() =>
              week.next_week_id && navigate(`/weeks/${week.next_week_id}`)
            }
          >
            Next →
          </button>
        </div>
      </div>

      <WeeklyRankingTable sales={sales} />
    </div>
  );
}
