import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api.js";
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

const TABS = [
  { key: "top-volumes", label: "Top volumes" },
  { key: "biggest-weeks", label: "Biggest weeks" },
  { key: "first-weeks", label: "Biggest debuts" },
  { key: "longest-charting", label: "Longest charting" },
  { key: "top-series", label: "Top series" },
];

const YEARS = [
  { value: "", label: "All-time" },
  { value: "2026", label: "2026" },
  { value: "2025", label: "2025" },
  { value: "2024", label: "2024" },
  { value: "2023", label: "2023" },
  { value: "2022", label: "2022" },
  { value: "2021", label: "2021" },
  { value: "2020", label: "2020" },
  { value: "2019", label: "2019" },
  { value: "2018", label: "2018" },
  { value: "2017", label: "2017" },
  { value: "2016", label: "2016" },
  { value: "2015", label: "2015" },
  { value: "2014", label: "2014" },
  { value: "2013", label: "2013" },
  { value: "2012", label: "2012" },
  { value: "2011", label: "2011" },
  { value: "2010", label: "2010" },
  { value: "2009", label: "2009" },
  { value: "2008", label: "2008" },
];

const LIMITS = [20, 50, 100];

function VolumeLink({ row }) {
  return (
    <Link to={`/volumes/${row.volume_id}`} className="title-link">
      {row.series_name}
      {row.volume_number > 0 && <span className="vol-num"> #{row.volume_number}</span>}
    </Link>
  );
}

function TopVolumesTable({ year, limit }) {
  const q = useQuery({
    queryKey: ["lb-top-volumes", year, limit],
    queryFn: () => api.topVolumes(limit, year || undefined),
  });
  if (q.isLoading) return <div className="loading">Loading…</div>;
  if (q.error) return <div className="error">Failed to load.</div>;
  return (
    <div className="card" style={{ padding: 0 }}>
      <table>
        <thead>
          <tr>
            <th className="rank">#</th>
            <th>Volume</th>
            <th className="num">Total recorded</th>
          </tr>
        </thead>
        <tbody>
          {q.data.map((row, i) => (
            <tr key={`${row.series_id}-${row.volume_id}`}>
              <td className="rank">{i + 1}</td>
              <td><VolumeLink row={row} /></td>
              <td className="num">{formatNumber(row.total_recorded)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BiggestWeeksTable({ year, limit }) {
  const q = useQuery({
    queryKey: ["lb-biggest-weeks", year, limit],
    queryFn: () => api.biggestWeeks(limit, year || undefined),
  });
  if (q.isLoading) return <div className="loading">Loading…</div>;
  if (q.error) return <div className="error">Failed to load.</div>;
  return (
    <div className="card" style={{ padding: 0 }}>
      <table>
        <thead>
          <tr>
            <th className="rank">#</th>
            <th>Volume</th>
            <th>Week</th>
            <th className="num">Rank</th>
            <th className="num">Weekly</th>
          </tr>
        </thead>
        <tbody>
          {q.data.map((row, i) => (
            <tr key={`${row.volume_id}-${row.start_date}`}>
              <td className="rank">{i + 1}</td>
              <td><VolumeLink row={row} /></td>
              <td className="subtle">{formatDate(row.start_date)}</td>
              <td className="num">
                <span className={row.rank === 1 ? "rank-1" : ""}>#{row.rank}</span>
              </td>
              <td className="num">{formatNumber(row.weekly_copies)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FirstWeeksTable({ year, limit }) {
  const q = useQuery({
    queryKey: ["lb-first-weeks", year, limit],
    queryFn: () => api.firstWeeks(limit, year || undefined),
  });
  if (q.isLoading) return <div className="loading">Loading…</div>;
  if (q.error) return <div className="error">Failed to load.</div>;
  return (
    <div className="card" style={{ padding: 0 }}>
      <table>
        <thead>
          <tr>
            <th className="rank">#</th>
            <th>Volume</th>
            <th>Debut week</th>
            <th className="num">Rank</th>
            <th className="num">First week</th>
          </tr>
        </thead>
        <tbody>
          {q.data.map((row, i) => (
            <tr key={`${row.volume_id}-${row.start_date}`}>
              <td className="rank">{i + 1}</td>
              <td><VolumeLink row={row} /></td>
              <td className="subtle">{formatDate(row.start_date)}</td>
              <td className="num">
                <span className={row.first_week_rank === 1 ? "rank-1" : ""}>
                  #{row.first_week_rank}
                </span>
              </td>
              <td className="num">{formatNumber(row.first_week_copies)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LongestChartingTable({ year, limit }) {
  const q = useQuery({
    queryKey: ["lb-longest-charting", year, limit],
    queryFn: () => api.longestCharting(limit, year || undefined),
  });
  if (q.isLoading) return <div className="loading">Loading…</div>;
  if (q.error) return <div className="error">Failed to load.</div>;
  return (
    <div className="card" style={{ padding: 0 }}>
      <table>
        <thead>
          <tr>
            <th className="rank">#</th>
            <th>Volume</th>
            <th className="num">Weeks tracked</th>
            <th className="num">Total recorded</th>
          </tr>
        </thead>
        <tbody>
          {q.data.map((row, i) => (
            <tr key={`${row.series_id}-${row.volume_id}`}>
              <td className="rank">{i + 1}</td>
              <td><VolumeLink row={row} /></td>
              <td className="num">{row.weeks_tracked}</td>
              <td className="num">{formatNumber(row.total_recorded)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TopSeriesTable({ year, limit, sort }) {
  const q = useQuery({
    queryKey: ["lb-top-series", year, limit, sort],
    queryFn: () => api.topSeries(limit, year || undefined, sort),
  });
  if (q.isLoading) return <div className="loading">Loading…</div>;
  if (q.error) return <div className="error">Failed to load.</div>;
  return (
    <div className="card" style={{ padding: 0 }}>
      <table>
        <thead>
          <tr>
            <th className="rank">#</th>
            <th>Series</th>
            <th className="num">Volumes</th>
            <th className="num">Total</th>
            <th className="num">Avg per volume</th>
          </tr>
        </thead>
        <tbody>
          {q.data.map((row, i) => (
            <tr key={row.series_id}>
              <td className="rank">{i + 1}</td>
              <td>
                <Link to={`/series/${row.series_id}`} className="title-link">
                  {row.series_name}
                </Link>
              </td>
              <td className="num">{row.volume_count}</td>
              <td className="num">{formatNumber(row.total_recorded)}</td>
              <td className="num muted-num">{formatNumber(row.average_per_volume)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LeaderboardsPage() {
  const [activeTab, setActiveTab] = useState("top-volumes");
  const [year, setYear] = useState("");
  const [limit, setLimit] = useState(50);
  const [seriesSort, setSeriesSort] = useState("total");
  usePageTitle("Leaderboards");

  return (
    <div>
      <div className="week-header">
        <div>
          <h1>Leaderboards</h1>
          <p className="subtle">All-time records and yearly rankings.</p>
          <p className="subtle" style={{ fontSize: 12, marginTop: 2 }}>
            Dataset covers March 2008 to present.
          </p>
        </div>
      </div>

      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t.key}
            className={"tab" + (activeTab === t.key ? " active" : "")}
            onClick={() => setActiveTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="lb-controls">
        <label className="lb-control">
          <span>Year</span>
          <select value={year} onChange={(e) => setYear(e.target.value)}>
            {YEARS.map((y) => (
              <option key={y.value} value={y.value}>
                {y.label}
              </option>
            ))}
          </select>
        </label>
        {activeTab === "top-series" && (
          <label className="lb-control">
            <span>Sort by</span>
            <select
              value={seriesSort}
              onChange={(e) => setSeriesSort(e.target.value)}
            >
              <option value="total">Total sales</option>
              <option value="average">Average per volume</option>
            </select>
          </label>
        )}
        <label className="lb-control">
          <span>Show</span>
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
            {LIMITS.map((l) => (
              <option key={l} value={l}>
                Top {l}
              </option>
            ))}
          </select>
        </label>
      </div>

      {activeTab === "top-volumes" && <TopVolumesTable year={year} limit={limit} />}
      {activeTab === "biggest-weeks" && (
        <BiggestWeeksTable year={year} limit={limit} />
      )}
      {activeTab === "first-weeks" && <FirstWeeksTable year={year} limit={limit} />}
      {activeTab === "longest-charting" && (
        <LongestChartingTable year={year} limit={limit} />
      )}
      {activeTab === "top-series" && (
        <TopSeriesTable year={year} limit={limit} sort={seriesSort} />
      )}
    </div>
  );
}
