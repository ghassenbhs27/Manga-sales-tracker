import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api.js";
import { usePageTitle } from "../hooks/usePageTitle.js";
import YearlyChart from "../components/YearlyChart.jsx";

function formatNumber(n) {
  if (n === null || n === undefined) return "—";
  return n.toLocaleString("en-US");
}

function formatBig(n) {
  if (n === null || n === undefined) return "—";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(0)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return n.toString();
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function StatCard({ label, value, sub }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

function RecordCard({ title, primary, secondary, tertiary, to }) {
  const inner = (
    <div className="record-card">
      <div className="record-card-title">{title}</div>
      <div className="record-card-primary">{primary}</div>
      <div className="record-card-secondary">{secondary}</div>
      {tertiary && <div className="record-card-tertiary">{tertiary}</div>}
    </div>
  );
  return to ? (
    <Link to={to} className="record-card-link">
      {inner}
    </Link>
  ) : (
    inner
  );
}

export default function StatsPage() {
  usePageTitle("Stats");

  const q = useQuery({
    queryKey: ["stats"],
    queryFn: api.stats,
  });

  if (q.isLoading) {
    return <div className="loading">Loading stats…</div>;
  }
  if (q.error) {
    return (
      <div className="error">
        Failed to load stats. Is the API running at http://localhost:8000?
      </div>
    );
  }

  const { totals, records } = q.data;

  const debut = records.biggest_debut;
  const week = records.biggest_week;
  const series = records.biggest_series;
  const charting = records.longest_charting;
  const year = records.biggest_year;

  return (
    <div>
      <div className="week-header">
        <div>
          <h1>Dataset Stats</h1>
          <p className="subtle">
            Site-wide numbers and all-time records from Oricon weekly rankings.
          </p>
        </div>
      </div>

      <div className="stats-grid" style={{ marginBottom: 32 }}>
        <StatCard label="Sales rows" value={formatNumber(totals.sales_rows)} />
        <StatCard label="Volumes" value={formatNumber(totals.volumes)} />
        <StatCard label="Series" value={formatNumber(totals.series)} />
        <StatCard label="Weeks tracked" value={formatNumber(totals.weeks)} />
        <StatCard
          label="Total copies"
          value={formatBig(totals.total_copies)}
          sub="sum of every weekly record"
        />
        <StatCard
          label="Date range"
          value={`${new Date(totals.first_week).getFullYear()}–${new Date(
            totals.last_week
          ).getFullYear()}`}
          sub={`${totals.first_week} → ${totals.last_week}`}
        />
      </div>

      <YearlyChart />

      <h2 style={{ margin: "32px 0 16px" }}>All-time records</h2>
      <div className="records-grid">
        <RecordCard
          title="Biggest debut"
          primary={debut.series_name + " #" + debut.volume_number}
          secondary={`${formatNumber(debut.first_week_copies)} copies`}
          tertiary={`Week of ${formatDate(debut.start_date)}`}
          to={`/volumes/${debut.volume_id}`}
        />
        <RecordCard
          title="Biggest single week"
          primary={week.series_name + " #" + week.volume_number}
          secondary={`${formatNumber(week.weekly_copies)} copies`}
          tertiary={`Week of ${formatDate(week.start_date)}`}
          to={`/volumes/${week.volume_id}`}
        />
        <RecordCard
          title="Biggest series"
          primary={series.series_name}
          secondary={`${formatNumber(series.total_copies)} copies`}
          tertiary={`${series.volume_count} volumes tracked`}
          to={`/series/${series.series_id}`}
        />
        <RecordCard
          title="Longest charting volume"
          primary={charting.series_name + " #" + charting.volume_number}
          secondary={`${charting.weeks_tracked} weeks in the top 50`}
          to={`/volumes/${charting.volume_id}`}
        />
        <RecordCard
          title="Biggest year"
          primary={String(year.year)}
          secondary={`${formatNumber(year.total_copies)} copies`}
          tertiary={`${year.series_count} series · ${year.weeks} weeks`}
        />
      </div>
    </div>
  );
}
