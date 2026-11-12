import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import { usePageTitle } from "../hooks/usePageTitle.js";

function formatNumber(value) {
  return value == null ? "—" : value.toLocaleString("en-US");
}

function formatDate(value) {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function volumeLabel(row) {
  return `${row.series_name}${row.volume_number > 0 ? ` #${row.volume_number}` : ""}`;
}

export default function YearPage() {
  const { year } = useParams();
  const yearQuery = useQuery({
    queryKey: ["year", year],
    queryFn: () => api.year(year),
  });

  usePageTitle(year ? `Year ${year}` : "Year");

  if (yearQuery.isLoading) return <div className="loading">Loading year…</div>;
  if (yearQuery.error) {
    return <div className="error">Failed to load yearly summary.</div>;
  }

  const { top_volumes, top_series, biggest_weeks } = yearQuery.data;

  return (
    <div>
      <div className="week-header">
        <div>
          <p className="subtle" style={{ marginBottom: 4 }}>
            <Link to="/stats" className="link">← Back to stats</Link>
          </p>
          <h1>{year} yearly summary</h1>
          <p className="subtle">Top volumes, series, and individual weeks.</p>
        </div>
      </div>

      <h2>Top volumes</h2>
      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead><tr><th className="rank">#</th><th>Volume</th><th className="num">Total</th></tr></thead>
          <tbody>{top_volumes.map((row, index) => (
            <tr key={row.volume_id}>
              <td className="rank">{index + 1}</td>
              <td><Link className="title-link" to={`/volumes/${row.volume_id}`}>{volumeLabel(row)}</Link></td>
              <td className="num">{formatNumber(row.total_recorded)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>

      <h2>Top series</h2>
      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead><tr><th className="rank">#</th><th>Series</th><th className="num">Volumes</th><th className="num">Total</th></tr></thead>
          <tbody>{top_series.map((row, index) => (
            <tr key={row.series_id}>
              <td className="rank">{index + 1}</td>
              <td><Link className="title-link" to={`/series/${row.series_id}`}>{row.series_name}</Link></td>
              <td className="num">{row.volume_count}</td>
              <td className="num">{formatNumber(row.total_recorded)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>

      <h2>Biggest weeks</h2>
      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead><tr><th className="rank">#</th><th>Volume</th><th>Week</th><th className="num">Weekly</th></tr></thead>
          <tbody>{biggest_weeks.map((row, index) => (
            <tr key={`${row.volume_id}-${row.week_id}`}>
              <td className="rank">{index + 1}</td>
              <td><Link className="title-link" to={`/volumes/${row.volume_id}`}>{volumeLabel(row)}</Link></td>
              <td className="subtle">{formatDate(row.start_date)}</td>
              <td className="num">{formatNumber(row.weekly_copies)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
