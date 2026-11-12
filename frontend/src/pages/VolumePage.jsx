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

  const { volume, summary, weekly_sales, editions, adaptations } = volumeQuery.data;

  const volumeLabel =
    volume.volume_number > 0 ? `#${volume.volume_number}` : "";
  const displayTitle = volumeLabel
    ? `${volume.series_name} ${volumeLabel}`
    : volume.series_name;

  const showEditions = editions.length > 1;
  const chartedAdaptation = (adaptations ?? []).find((adaptation) =>
    weekly_sales.some((week) => {
      const start = new Date(week.start_date);
      const end = new Date(week.end_date);
      return start <= new Date(adaptation.aired_from) && new Date(adaptation.aired_from) <= end;
    })
  );

  return (
    <div className="volume-profile-page">
      <div className="week-header">
        <div className="page-intro">
          <p className="subtle" style={{ marginBottom: 4 }}>
            <Link to={`/series/${volume.series_id}`} className="link">
              ← Back to {volume.series_name}
            </Link>
          </p>
          <div className="volume-hero">
            {volume.image_url ? <img className="volume-hero-cover" src={volume.image_url} alt="" /> : <span className="volume-hero-cover volume-hero-cover-empty" aria-hidden="true">M</span>}
            <div>
              <h1>{displayTitle}</h1>
              <p className="subtle volume-context-label">Volume performance across recorded ranking weeks</p>
            </div>
          </div>
          {chartedAdaptation && (
            <span className="series-context-badge">
              Charted during {chartedAdaptation.type || "anime"}
              {chartedAdaptation.season ? ` ${chartedAdaptation.season}` : ""}
              {chartedAdaptation.aired_from
                ? ` (aired ${formatDate(chartedAdaptation.aired_from)}${chartedAdaptation.aired_to ? ` – ${formatDate(chartedAdaptation.aired_to)}` : ""})`
                : ""}
            </span>
          )}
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

      <section className="volume-overview" aria-label="Volume performance overview">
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
      </section>

      <VolumeChart data={weekly_sales} />

      {showEditions && (
        <section className="volume-section card detail-table-card" aria-labelledby="edition-breakdown-title">
          <h2 id="edition-breakdown-title" className="section-heading">Edition breakdown</h2>
          <p className="subtle table-note">Edition figures are included in the aggregated volume totals; do not add them to the total recorded figure again.</p>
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
        </section>
      )}

      <section className="volume-section card detail-table-card" aria-labelledby="ranking-history-title">
        <h2 id="ranking-history-title" className="section-heading">Ranking history</h2>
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
      </section>
    </div>
  );
}
