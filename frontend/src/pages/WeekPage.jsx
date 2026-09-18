import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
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

function formatNumber(n) {
  return n.toLocaleString("en-US");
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
    <div>
      <div className="week-header">
        <div>
          <p className="subtle" style={{ marginBottom: 4 }}>
            <Link to="/" className="link">
              ← Back to latest
            </Link>
          </p>
          <h1>Weekly Manga Sales</h1>
          <p className="subtle">
            {formatWeekLabel(week.start_date, week.end_date)}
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

      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th className="rank">#</th>
              <th>Title</th>
              <th className="num">Weekly</th>
              <th className="num">Overall</th>
            </tr>
          </thead>
          <tbody>
            {sales.map((row) => {
              const rankClass =
                row.rank === 1
                  ? "rank-1"
                  : row.rank === 2
                  ? "rank-2"
                  : row.rank === 3
                  ? "rank-3"
                  : "";
              return (
                <tr key={`${row.volume_id}-${row.edition_label ?? "std"}`}>
                  <td className={`rank ${rankClass}`}>{row.rank}</td>
                  <td>
                    <Link to={`/volumes/${row.volume_id}`} className="title-link">
                      {row.series_name}
                      {row.volume_number > 0 && (
                        <span className="vol-num"> #{row.volume_number}</span>
                      )}
                      {row.edition_label && (
                        <span className="edition">{row.edition_label}</span>
                      )}
                    </Link>
                  </td>
                  <td className="num">{formatNumber(row.weekly_copies)}</td>
                  <td className="num muted-num">{formatNumber(row.cumulative_copies)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
