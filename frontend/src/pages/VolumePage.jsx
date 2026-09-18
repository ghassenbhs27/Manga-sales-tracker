import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import VolumeChart from "../components/VolumeChart.jsx";
import { usePageTitle } from "../hooks/usePageTitle.js";

function formatNumber(n) {
  if (n === null || n === undefined) return "—";
  return n.toLocaleString("en-US");
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatShortRange(start, end) {
  const s = new Date(start);
  const e = new Date(end);
  const opts = { month: "short", day: "numeric" };
  return `${s.toLocaleDateString("en-US", opts)} – ${e.toLocaleDateString(
    "en-US",
    opts
  )}`;
}

export default function VolumePage() {
  const { volumeId } = useParams();
  const navigate = useNavigate();

  const volumeQuery = useQuery({
    queryKey: ["volume", volumeId],
    queryFn: () => api.volume(volumeId),
  });

  usePageTitle(
    volumeQuery.data
      ? `${volumeQuery.data.volume.series_name} #${volumeQuery.data.volume.volume_number}`
      : null
  );

  if (volumeQuery.isLoading) {
    return <div className="loading">Loading volume…</div>;
  }

  if (volumeQuery.error) {
    return (
      <div className="error">
        Failed to load volume. Is the API running at http://localhost:8000?
      </div>
    );
  }

  const { volume, summary, weekly_sales, editions } = volumeQuery.data;

  const volumeLabel =
    volume.volume_number > 0 ? `#${volume.volume_number}` : "";
  const displayTitle = volumeLabel
    ? `${volume.series_name} ${volumeLabel}`
    : volume.series_name;

  const showEditions = editions.length > 1;

  return (
    <div>
      <div className="week-header">
        <div>
          <p className="subtle" style={{ marginBottom: 4 }}>
            <Link to={`/series/${volume.series_id}`} className="link">
              ← Back to {volume.series_name}
            </Link>
          </p>
          <h1>{displayTitle}</h1>
        </div>
        <div className="week-nav">
          <Link
            to={`/compare/volumes?a=${volumeId}`}
            className="nav-btn"
          >
            Compare →
          </Link>
          <button
            className="nav-btn"
            disabled={!volume.prev_volume_id}
            onClick={() =>
              volume.prev_volume_id &&
              navigate(`/volumes/${volume.prev_volume_id}`)
            }
          >
            ← Previous
          </button>
          <button
            className="nav-btn"
            disabled={!volume.next_volume_id}
            onClick={() =>
              volume.next_volume_id &&
              navigate(`/volumes/${volume.next_volume_id}`)
            }
          >
            Next →
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat">
          <div className="stat-label">First week</div>
          <div className="stat-value">
            {summary.first_week ? formatDate(summary.first_week) : "—"}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Total recorded</div>
          <div className="stat-value">{formatNumber(summary.total_recorded)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Peak rank</div>
          <div className="stat-value">
            {summary.peak_rank != null ? (
              <span className={summary.peak_rank === 1 ? "rank-1" : ""}>
                #{summary.peak_rank}
              </span>
            ) : (
              "—"
            )}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Weeks tracked</div>
          <div className="stat-value">{summary.weeks_tracked ?? "—"}</div>
        </div>
      </div>

      <VolumeChart data={weekly_sales} />

      {showEditions && (
        <div className="card" style={{ padding: 0, marginBottom: 24 }}>
          <table>
            <thead>
              <tr>
                <th>Edition</th>
                <th className="num">Weeks</th>
                <th className="num">Total</th>
                <th>First week</th>
              </tr>
            </thead>
            <tbody>
              {editions.map((e) => (
                <tr key={e.edition_id}>
                  <td>{e.label ?? "Standard"}</td>
                  <td className="num">{e.weeks_tracked ?? "—"}</td>
                  <td className="num">{formatNumber(e.total_recorded)}</td>
                  <td className="subtle">{formatDate(e.first_week)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Week</th>
              <th className="num">Rank</th>
              <th className="num">Weekly</th>
            </tr>
          </thead>
          <tbody>
            {weekly_sales.map((w) => (
              <tr key={w.week_id}>
                <td>
                  <Link to={`/weeks/${w.week_id}`} className="title-link">
                    {formatShortRange(w.start_date, w.end_date)}
                  </Link>
                </td>
                <td className="num">
                  <span className={w.best_rank === 1 ? "rank-1" : ""}>
                    #{w.best_rank}
                  </span>
                </td>
                <td className="num">{formatNumber(w.weekly_copies)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
