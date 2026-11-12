import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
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

export default function HomePage() {
  const navigate = useNavigate();
  usePageTitle("Latest week");

  const latestQuery = useQuery({
    queryKey: ["latestWeek"],
    queryFn: api.latestWeek,
  });

  const weekId = latestQuery.data?.id;

  const weekQuery = useQuery({
    queryKey: ["week", weekId],
    queryFn: () => api.week(weekId),
    enabled: !!weekId,
  });

  if (latestQuery.isLoading || weekQuery.isLoading) {
    return <div className="loading">Loading latest week…</div>;
  }

  if (latestQuery.error || weekQuery.error) {
    return (
      <div className="error">
        Failed to load data. Is the API running at http://localhost:8000?
      </div>
    );
  }

  const week = weekQuery.data.week;
  const sales = weekQuery.data.sales;

  return (
    <div className="sales-explorer-page">
      <div className="week-header">
        <div className="page-intro">
          <h1>Weekly Manga Sales</h1>
          <p className="subtle">
            Latest available dataset week · {formatWeekLabel(week.start_date, week.end_date)}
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

      <section aria-labelledby="latest-ranking-title">
        <h2 id="latest-ranking-title" className="sr-only">Latest weekly ranking</h2>
        <WeeklyRankingTable sales={sales} />
      </section>

      <p className="subtle" style={{ marginTop: 20 }}>
        <Link to="/leaderboards" className="link">
          View leaderboards →
        </Link>
      </p>
    </div>
  );
}
