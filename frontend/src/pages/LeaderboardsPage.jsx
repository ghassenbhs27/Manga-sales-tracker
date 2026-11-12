import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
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

const DESTINATIONS = [
  {
    key: "volumes",
    label: "Volumes",
    description: "Explore cumulative, weekly, debut and longevity records.",
    tabs: [
      { key: "top-volumes", label: "Highest-selling" },
      { key: "biggest-weeks", label: "Single-week peak" },
      { key: "first-weeks", label: "Strongest debuts" },
      { key: "longest-charting", label: "Longest chart run" },
    ],
  },
  {
    key: "series",
    label: "Series",
    description: "Compare series by their recorded commercial performance.",
    tabs: [{ key: "top-series", label: "Best-performing series" }],
  },
  {
    key: "audience",
    label: "Audience vs sales",
    description: "See where MAL audience ratings and recorded sales diverge.",
    tabs: [
      { key: "mal-gap", label: "MAL rating vs sales" },
    ],
  },
  {
    key: "anime",
    label: "Anime impact",
    description: "Explore observed sales increases around anime premieres.",
    tabs: [
      { key: "adaptation-boost", label: "Biggest anime-associated increases" },
    ],
  },
];

const TABS = DESTINATIONS.flatMap((group) => group.tabs);
const TAB_TO_DESTINATION = Object.fromEntries(
  DESTINATIONS.flatMap((destination) =>
    destination.tabs.map((tab) => [tab.key, destination.key])
  )
);

const TAB_DETAILS = {
  "top-volumes": "Volumes ranked by total recorded copies across their available weekly observations.",
  "biggest-weeks": "Individual volume-week performances ranked by the highest recorded weekly sales.",
  "first-weeks": "Volumes ranked by copies recorded during their first observed charting week, which may not be release week.",
  "longest-charting": "Volumes ranked by the number of weeks they appear in the available Oricon data; weeks need not be consecutive.",
  "top-series": "Series compared by recorded commercial performance using the selected total or average metric.",
  "mal-gap": "Compare MAL score with recorded Oricon sales; this is not a professional critics' rating.",
  "adaptation-boost": "Series with the largest observed sales increases around anime premieres; this does not prove causation.",
};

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

const NAV_ICONS = {
  "top-volumes": "bars",
  "biggest-weeks": "pulse",
  "first-weeks": "spark",
  "longest-charting": "clock",
  "top-series": "stack",
  "mal-gap": "rating",
  "adaptation-boost": "trend",
};

function NavigationIcon({ name }) {
  const paths = {
    bars: <><path d="M4 19V9" /><path d="M10 19V5" /><path d="M16 19v-7" /></>,
    pulse: <path d="m3 12 4-4 3 8 4-11 3 7h4" />,
    spark: <><path d="M12 3v4" /><path d="M12 17v4" /><path d="m4.9 4.9 2.8 2.8" /><path d="m16.3 16.3 2.8 2.8" /><path d="M3 12h4" /><path d="M17 12h4" /></>,
    clock: <><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2" /></>,
    stack: <><path d="m4 8 8-4 8 4-8 4-8-4Z" /><path d="m4 12 8 4 8-4" /><path d="m4 16 8 4 8-4" /></>,
    rating: <><circle cx="12" cy="12" r="8" /><path d="m12 7 1.5 3 3.5.5-2.5 2.5.6 3.5-3.1-1.6-3.1 1.6.6-3.5L7 10.5l3.5-.5L12 7Z" /></>,
    trend: <><path d="M4 17 10 11l4 4 6-8" /><path d="M15 7h5v5" /></>,
  };
  return <svg className="leaderboard-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function CoverImage({ src, alt }) {
  return src ? (
    <img className="leaderboard-cover" src={src} alt={alt} loading="lazy" />
  ) : (
    <div className="leaderboard-cover leaderboard-cover-empty" aria-hidden="true">M</div>
  );
}

function RankingFrame({ title, description, children }) {
  return (
    <section className="leaderboard-results">
      <div className="leaderboard-results-heading">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {children}
    </section>
  );
}

function EmptyResults() {
  return <div className="card leaderboard-empty">No results match this selection.</div>;
}

function VolumeLink({ row }) {
  return (
    <Link to={`/volumes/${row.volume_id}`} className="title-link leaderboard-volume-link">
      <CoverImage src={row.image_url} alt="" />
      <span className="leaderboard-volume-name">
      {row.series_name}
      {row.volume_number > 0 && <span className="vol-num"> #{row.volume_number}</span>}
      </span>
    </Link>
  );
}

function uniqueSeriesRows(rows, enabled) {
  if (!enabled) return rows;
  const seen = new Set();
  return rows.filter((row) => {
    if (seen.has(row.series_id)) return false;
    seen.add(row.series_id);
    return true;
  });
}

function TopVolumesFeatured({ year, limit, onePerSeries }) {
  const q = useQuery({
    queryKey: ["lb-top-volumes", year, limit],
    queryFn: () => api.topVolumes(limit, year || undefined),
  });
  if (q.isLoading) return <div className="loading">Loading…</div>;
  if (q.error) return <div className="error">Failed to load.</div>;
  if (!q.data.length) return <EmptyResults />;
  return (
    <div className="leaderboard-featured-grid">
      {uniqueSeriesRows(q.data, onePerSeries).slice(0, 3).map((row, i) => (
        <Link to={`/volumes/${row.volume_id}`} className={`leaderboard-featured-card leaderboard-featured-${i + 1}`} key={`featured-${row.volume_id}`}>
          <span className="leaderboard-featured-rank">#{i + 1}</span>
          <CoverImage src={row.image_url} alt="" />
          <span className="leaderboard-featured-title">{row.series_name}{row.volume_number > 0 ? ` #${row.volume_number}` : ""}</span>
          <strong>{formatNumber(row.total_recorded)}</strong>
          <small>Total recorded copies</small>
        </Link>
      ))}
    </div>
  );
}

function TopVolumesTable({ year, limit, onePerSeries }) {
  const q = useQuery({
    queryKey: ["lb-top-volumes", year, limit],
    queryFn: () => api.topVolumes(limit, year || undefined),
  });
  if (q.isLoading) return <div className="loading">Loading…</div>;
  if (q.error) return <div className="error">Failed to load.</div>;
  if (!q.data.length) return <EmptyResults />;
  if (q.data.length <= 3) return null;
  return (
    <div className="card leaderboard-table-card">
      <table>
        <thead>
          <tr>
            <th className="rank">#</th>
            <th>Volume</th>
            <th className="num">Total recorded</th>
          </tr>
        </thead>
        <tbody>
          {uniqueSeriesRows(q.data, onePerSeries).slice(3).map((row, i) => (
            <tr key={`${row.series_id}-${row.volume_id}`}>
              <td className="rank">{i + 4}</td>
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
  if (!q.data.length) return <EmptyResults />;
  return (
    <div className="card leaderboard-table-card">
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
            <tr key={`${row.volume_id}-${row.start_date}`} className="leaderboard-metric-row">
              <td className="rank">{i + 1}</td>
              <td><VolumeLink row={row} /></td>
              <td className="subtle">{formatDate(row.start_date)}</td>
              <td className="num">
                <span className={row.rank === 1 ? "rank-1" : ""}>#{row.rank}</span>
              </td>
              <td className="num leaderboard-bar-cell">
                <span className="leaderboard-bar" style={{ width: `${Math.max(8, (row.weekly_copies / q.data[0].weekly_copies) * 100)}%` }} />
                <span>{formatNumber(row.weekly_copies)}</span>
              </td>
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
    <div className="card leaderboard-table-card">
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
            <tr key={`${row.volume_id}-${row.start_date}`} className={i < 3 ? `leaderboard-top-${i + 1}` : ""}>
              <td className="rank">{i + 1}</td>
              <td><VolumeLink row={row} /></td>
              <td className="subtle">{formatDate(row.start_date)}</td>
              <td className="num">
                <span className={row.first_week_rank === 1 ? "rank-1" : ""}>
                  #{row.first_week_rank}
                </span>
              </td>
              <td className="num leaderboard-primary">{formatNumber(row.first_week_copies)}</td>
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
    <div className="card leaderboard-table-card">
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
            <tr key={`${row.series_id}-${row.volume_id}`} className="leaderboard-metric-row">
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
                <Link to={`/series/${row.series_id}`} className="title-link leaderboard-volume-link">
                  <CoverImage src={row.image_url} alt="" />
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

function GapTable({ title, rows }) {
  return (
    <div className="card" style={{ padding: 0 }}>
      <table>
        <caption className="leaderboard-caption">{title}</caption>
        <thead>
          <tr>
            <th>Series</th>
            <th className="num">MAL</th>
            <th className="num">Sales</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.series_id}>
              <td><Link to={`/series/${row.series_id}`} className="title-link leaderboard-volume-link"><CoverImage src={row.image_url} alt="" />{row.series_name}</Link></td>
              <td className="num">{Number(row.mal_score).toFixed(2)}</td>
              <td className="num">{formatNumber(row.total_copies)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CriticsVsSalesTable({ kind }) {
  const query = useQuery({
    queryKey: ["lb-critics-vs-sales"],
    queryFn: () => api.criticsVsSales(50),
  });
  if (query.isLoading) return <div className="loading">Loading…</div>;
  if (query.error) return <div className="error">Failed to load.</div>;
  return (
    <GapTable
      title={kind === "ignored" ? "Highly rated, lower-selling" : "High-selling, lower-rated (MAL < 7.5)"}
      rows={kind === "ignored" ? query.data.acclaimed_ignored : query.data.massive_meh}
    />
  );
}

function AdaptationBoostTable() {
  const query = useQuery({
    queryKey: ["lb-adaptation-boost"],
    queryFn: () => api.adaptationBoostLeaderboard(50),
  });
  if (query.isLoading) return <div className="loading">Loading…</div>;
  if (query.error) return <div className="error">Failed to load.</div>;
  return (
    <div className="card" style={{ padding: 0 }}>
      <table>
        <caption className="leaderboard-caption">Peak sales lift after adaptation</caption>
        <thead><tr><th>Series</th><th>Anime</th><th className="num">Lift</th></tr></thead>
        <tbody>
          {query.data.map((row) => (
            <tr key={`${row.series_id}-${row.aired_from}`}>
              <td><Link to={`/series/${row.series_id}`} className="title-link">{row.series_name}</Link></td>
              <td className="subtle">{row.adaptation_title || row.adaptation_type}</td>
              <td className="num insight-positive">+{Number(row.percentage_boom).toFixed(0)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LeaderboardsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = TABS.some((tab) => tab.key === searchParams.get("category"))
    ? searchParams.get("category")
    : "top-volumes";
  const year = searchParams.get("year") || "";
  const seriesSort = searchParams.get("sort") === "average" ? "average" : "total";
  const malView = searchParams.get("view") === "massive" ? "massive" : "ignored";
  const onePerSeries = searchParams.get("diversity") === "series";
  const activeDestination = TAB_TO_DESTINATION[activeTab];
  const defaultLimit = activeDestination === "series" ? 20 : 50;
  const limit = LIMITS.includes(Number(searchParams.get("limit")))
    ? Number(searchParams.get("limit"))
    : defaultLimit;
  usePageTitle("Rankings");

  function updateParams(updates) {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === "" || value === null || value === undefined) next.delete(key);
      else next.set(key, String(value));
    });
    setSearchParams(next);
  }

  return (
    <div className="leaderboards-page">
      <div className="week-header">
        <div>
          <h1>Rankings</h1>
          <p className="leaderboards-lede">Explore top-selling volumes, standout series, audience ratings and anime-related sales trends.</p>
          <p className="leaderboards-coverage">ORICON DATA · MARCH 2008 – PRESENT</p>
        </div>
      </div>

      <div className="leaderboards-layout">
        <main className="leaderboard-main">
          <nav className="rankings-destinations" aria-label="Ranking destinations">
            {DESTINATIONS.map((destination) => {
              const selected = activeDestination === destination.key;
              return (
                <button
                  type="button"
                  className={`rankings-destination${selected ? " active" : ""}`}
                  key={destination.key}
                  aria-pressed={selected}
                  onClick={() => updateParams({ category: destination.tabs[0].key, view: "", limit: destination.key === "series" ? 20 : "" })}
                >
                  <NavigationIcon name={NAV_ICONS[destination.tabs[0].key]} />
                  <span>
                    <strong>{destination.label}</strong>
                    <small>{destination.description}</small>
                  </span>
                </button>
              );
            })}
          </nav>

          <label className="leaderboard-mobile-selector">
            <span>Ranking view</span>
            <select value={activeTab} onChange={(e) => updateParams({ category: e.target.value, view: "" })}>
              {DESTINATIONS.map((destination) => (
                <optgroup label={destination.label} key={destination.key}>
                  {destination.tabs.map((tab) => <option value={tab.key} key={tab.key}>{tab.label}</option>)}
                </optgroup>
              ))}
            </select>
          </label>

          <RankingFrame title={TABS.find((tab) => tab.key === activeTab).label} description={TAB_DETAILS[activeTab]}>
            <nav className="rankings-views" aria-label={`${DESTINATIONS.find((item) => item.key === activeDestination).label} views`}>
              {activeDestination === "audience" ? (
                <>
                  <button type="button" className={malView === "ignored" ? "active" : ""} onClick={() => updateParams({ category: "mal-gap", view: "ignored" })}>Highly rated, lower-selling</button>
                  <button type="button" className={malView === "massive" ? "active" : ""} onClick={() => updateParams({ category: "mal-gap", view: "massive" })}>High-selling, lower-rated</button>
                </>
              ) : DESTINATIONS.find((item) => item.key === activeDestination).tabs.map((tab) => (
                <button type="button" className={activeTab === tab.key ? "active" : ""} key={tab.key} onClick={() => updateParams({ category: tab.key, view: "" })}>
                  {tab.label}
                </button>
              ))}
            </nav>
            <div className="leaderboard-toolbar">
              <label className="leaderboard-filter">
                <span>Period</span>
                <select value={year} onChange={(e) => updateParams({ year: e.target.value })}>
                  {YEARS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <label className="leaderboard-filter">
                <span>Results</span>
                <select value={limit} onChange={(e) => updateParams({ limit: e.target.value })}>
                  {LIMITS.map((value) => <option key={value} value={value}>Top {value}</option>)}
                </select>
              </label>
              {activeDestination === "volumes" && (
                <label className="rankings-toggle">
                  <input type="checkbox" checked={onePerSeries} onChange={(event) => updateParams({ diversity: event.target.checked ? "series" : "" })} />
                  <span>One volume per series</span>
                </label>
              )}
              {activeTab === "top-series" && (
                <label className="leaderboard-filter">
                  <span>Ranking metric</span>
                  <select value={seriesSort} onChange={(e) => updateParams({ sort: e.target.value })}>
                    <option value="total">Total recorded copies</option>
                    <option value="average">Average per tracked volume</option>
                  </select>
                </label>
              )}
            </div>

            {activeTab === "top-volumes" && (
              <>
                <TopVolumesFeatured year={year} limit={limit} onePerSeries={onePerSeries} />
                <TopVolumesTable year={year} limit={limit} onePerSeries={onePerSeries} />
              </>
            )}
            {activeTab === "biggest-weeks" && <BiggestWeeksTable year={year} limit={limit} />}
            {activeTab === "first-weeks" && <FirstWeeksTable year={year} limit={limit} />}
            {activeTab === "longest-charting" && <LongestChartingTable year={year} limit={limit} />}
            {activeTab === "top-series" && <TopSeriesTable year={year} limit={limit} sort={seriesSort} />}
            {activeTab === "mal-gap" && (
              <CriticsVsSalesTable kind={malView} />
            )}
            {activeTab === "adaptation-boost" && <AdaptationBoostTable />}
          </RankingFrame>
        </main>
      </div>
    </div>
  );
}
