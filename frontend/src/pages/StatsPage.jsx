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

function InsightSection({ title, description, query, columns, renderCell }) {
  if (query.isLoading) {
    return (
      <section className="stats-section">
        <h2 className="stats-section-title">{title}</h2>
        <div className="loading">Loading…</div>
      </section>
    );
  }
  if (query.error) {
    return (
      <section className="stats-section">
        <h2 className="stats-section-title">{title}</h2>
        <div className="error">Failed to load this section.</div>
      </section>
    );
  }
  return (
    <section className="stats-section">
      <h2 className="stats-section-title">{title}</h2>
      <p className="subtle stats-section-description">{description}</p>
      <div className="card stats-table-card">
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.label} className={column.numeric ? "num" : ""}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(query.data ?? []).slice(0, 15).map((row) => (
              <tr key={row[columns[0].key]}>
                {columns.map((column) => (
                  <td className={column.numeric ? "num" : ""} key={column.key}>
                    {renderCell(row, column.key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function StatsPage() {
  usePageTitle("Stats");

  const q = useQuery({
    queryKey: ["stats"],
    queryFn: api.stats,
  });

  const genreQuery = useQuery({ queryKey: ["statsGenres"], queryFn: api.statsGenres });
  const studioQuery = useQuery({ queryKey: ["statsStudios"], queryFn: api.statsStudios });
  const rateQuery = useQuery({ queryKey: ["statsAdaptationRate"], queryFn: api.statsAdaptationRate });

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

      <div className="stats-sections">
        <InsightSection
          title="Genre success patterns"
          description="Genres are ranked by median lifetime sales. Success rate means the share of series in the top quarter of observed sales, not just total copies sent."
          query={genreQuery}
          columns={[
            { key: "genre", label: "Genre" },
            { key: "series_count", label: "Series", numeric: true },
            { key: "median_copies", label: "Median copies", numeric: true },
            { key: "avg_debut", label: "Avg debut", numeric: true },
            { key: "median_weeks", label: "Median weeks", numeric: true },
            { key: "success_percent", label: "Top-quarter", numeric: true },
            { key: "adapted_percent", label: "Adapted", numeric: true },
          ]}
          renderCell={(row, key) =>
            key === "genre"
              ? <Link to={`/genres/${encodeURIComponent(row.genre)}`} className="title-link">{row.genre}</Link>
              : key.endsWith("percent")
              ? `${row[key]}%`
              : key === "median_copies" || key === "avg_debut"
                ? formatBig(row[key])
                : row[key] ?? "—"
          }
        />
        <InsightSection
          title="Studio success patterns"
          description="Studios are ranked by the share of their connected manga series that reach the top quarter of observed sales. The genre column shows where their successful adaptations cluster."
          query={studioQuery}
          columns={[
            { key: "studio", label: "Studio" },
            { key: "adaptation_count", label: "Series", numeric: true },
            { key: "successful_count", label: "Successful", numeric: true },
            { key: "success_percent", label: "Success rate", numeric: true },
            { key: "median_mal_score", label: "Median MAL", numeric: true },
            { key: "successful_genres", label: "Strongest genres" },
          ]}
          renderCell={(row, key) =>
            key === "studio"
              ? <Link to={`/studios/${encodeURIComponent(row.studio)}`} className="title-link">{row.studio}</Link>
              : key === "success_percent"
              ? `${row[key]}%`
              : key === "median_mal_score"
                ? row[key]?.toFixed?.(2) ?? "—"
                : key === "successful_genres"
                  ? row[key]
                  : row[key] ?? "—"
          }
        />
        <InsightSection
          title="Adaptation rate by demographic"
          description="The share of metadata-tagged series with at least one manga adaptation, useful for seeing where anime investment is concentrated."
          query={rateQuery}
          columns={[
            { key: "demographic", label: "Demographic" },
            { key: "series_count", label: "Series", numeric: true },
            { key: "adapted_count", label: "Adapted", numeric: true },
            { key: "adaptation_percent", label: "Adaptation rate", numeric: true },
          ]}
          renderCell={(row, key) =>
            key === "adaptation_percent"
              ? `${row[key]}%`
              : row[key] ?? "—"
          }
        />
      </div>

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
