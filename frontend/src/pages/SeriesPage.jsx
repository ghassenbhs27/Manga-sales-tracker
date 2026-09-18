import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import SeriesChart from "../components/SeriesChart.jsx";

function formatNumber(n) {
  if (n === null || n === undefined) return "—";
  return n.toLocaleString("en-US");
}

function formatYearMonth(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short" });
}

function formatYear(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).getFullYear();
}

export default function SeriesPage() {
  const { seriesId } = useParams();

  const seriesQuery = useQuery({
    queryKey: ["series", seriesId],
    queryFn: () => api.series(seriesId),
  });

  if (seriesQuery.isLoading) {
    return <div className="loading">Loading series…</div>;
  }

  if (seriesQuery.error) {
    return (
      <div className="error">
        Failed to load series. Is the API running at http://localhost:8000?
      </div>
    );
  }

  const { series, summary, volumes } = seriesQuery.data;

  return (
    <div>
      <div className="week-header">
        <div>
          <p className="subtle" style={{ marginBottom: 4 }}>
            <Link to="/" className="link">
              ← Back to latest
            </Link>
          </p>
          <h1>{series.name}</h1>
          <p className="subtle">
            {summary.volume_count} volume
            {summary.volume_count === 1 ? "" : "s"} tracked
            {summary.first_week && summary.last_week && (
              <>
                {" · "}
                {formatYear(summary.first_week)}–{formatYear(summary.last_week)}
              </>
            )}
            {summary.total_recorded != null && (
              <> · {formatNumber(summary.total_recorded)} copies</>
            )}
          </p>
        </div>
        <div className="week-nav">
          <Link to={`/compare/series?a=${series.id}`} className="nav-btn">
            Compare →
          </Link>
        </div>
      </div>

      <SeriesChart seriesId={series.id} />

      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Volume</th>
              <th>First week</th>
              <th className="num">Weeks</th>
              <th className="num">Total</th>
              <th className="num">Peak rank</th>
            </tr>
          </thead>
          <tbody>
            {volumes.map((v) => (
              <tr key={v.volume_id}>
                <td>
                  <Link to={`/volumes/${v.volume_id}`} className="title-link">
                    {v.volume_number > 0 ? `#${v.volume_number}` : "—"}
                  </Link>
                </td>
                <td className="subtle">{formatYearMonth(v.first_week)}</td>
                <td className="num">{v.weeks_tracked ?? "—"}</td>
                <td className="num">{formatNumber(v.total_recorded)}</td>
                <td className="num">
                  {v.peak_rank != null ? (
                    <span className={v.peak_rank === 1 ? "rank-1" : ""}>
                      #{v.peak_rank}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
