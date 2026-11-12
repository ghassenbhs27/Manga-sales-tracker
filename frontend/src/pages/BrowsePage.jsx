import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import { usePageTitle } from "../hooks/usePageTitle.js";

function formatNumber(value) {
  if (value === null || value === undefined) return "—";
  return Number(value).toLocaleString("en-US", { maximumFractionDigits: 0 });
}

function formatPercent(value) {
  return value === null || value === undefined ? "—" : `${value}%`;
}

function formatAirDate(start, end) {
  if (!start && !end) return "Date unavailable";
  if (!end || start === end) return start || end;
  return `${start || "Unknown"} – ${end}`;
}

function SortControls({ sort, onSortChange, page, pageCount, resultCount, options = null }) {
  return (
    <div className="browse-controls">
      <label className="lb-control">
        <span>Sort by</span>
        <select value={sort} onChange={(event) => onSortChange(event.target.value)}>
          {(options || [["total_copies", "Total copies"], ["mal_score", "MAL score"]]).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <div className="browse-page-info">
        {resultCount} results · Page {page} of {pageCount}
      </div>
    </div>
  );
}

function Pagination({ page, pageCount, onPageChange }) {
  return (
    <div className="browse-pagination">
      <button
        type="button"
        className="nav-btn"
        disabled={page === 1}
        onClick={() => onPageChange(page - 1)}
      >
        ← Previous
      </button>
      <button
        type="button"
        className="nav-btn"
        disabled={page === pageCount}
        onClick={() => onPageChange(page + 1)}
      >
        Next →
      </button>
    </div>
  );
}

function Breadcrumbs({ section, value, returnQuery = "" }) {
  const title = section[0].toUpperCase() + section.slice(1);
  return (
    <nav className="browse-breadcrumbs" aria-label="Breadcrumb">
      <Link to={`/${section}`} className="link">Browse</Link>
      <span>›</span>
      <Link to={`/${section}${returnQuery}`} className="link">{title}</Link>
      {value && <><span>›</span><span>{value}</span></>}
    </nav>
  );
}

function SeriesTable({ rows, sort, onSortChange, page, setPage, resultCount, authorMode = false, showControls = true }) {
  const sorted = [...rows].sort((a, b) => {
    if (sort === "mal_score") return (Number(b.mal_score) || -Infinity) - (Number(a.mal_score) || -Infinity);
    if (sort === "avg_sales_per_volume") {
      return (Number(b.avg_sales_per_volume) || -Infinity) - (Number(a.avg_sales_per_volume) || -Infinity);
    }
    if (sort === "series_count") {
      return (Number(b.series_count) || 0) - (Number(a.series_count) || 0)
        || (Number(b.adaptation_count) || 0) - (Number(a.adaptation_count) || 0);
    }
    if (sort === "name") return a.series_name.localeCompare(b.series_name);
    return (Number(b.total_copies) || 0) - (Number(a.total_copies) || 0);
  });
  const pageCount = Math.max(1, Math.ceil(sorted.length / 20));
  return (
    <>
      {showControls && <SortControls sort={sort} onSortChange={onSortChange} page={page} pageCount={pageCount} resultCount={resultCount}
        options={authorMode ? [["total_copies", "Total copies"], ["avg_sales_per_volume", "Average recorded sales per tracked volume"], ["mal_score", "MAL score"], ["name", "Series title"]] : undefined} />}
      <div className="card browse-table-card">
        {sorted.length === 0 ? <p className="subtle browse-empty">No associated series found.</p> : <table>
          <thead><tr><th>Series</th><th>Genres</th><th className="num">MAL</th><th className="num">Recorded copies</th><th className="num">Average recorded sales per tracked volume</th><th className="num">Tracked volumes</th></tr></thead>
          <tbody>{sorted.slice((page - 1) * 20, page * 20).map((row) => (
            <tr key={row.series_id}>
              <td><Link to={`/series/${row.series_id}`} className="browse-series-cell">
                {row.image_url ? <img src={row.image_url} alt="" className="browse-cover" /> : <span className="browse-cover browse-cover-empty" />}
                <span className="title-link">{row.series_name}</span>
              </Link></td>
              <td>{(row.genres || "").split("|").filter(Boolean).join(", ") || "—"}</td>
              <td className="num">{row.mal_score?.toFixed?.(2) ?? "—"}</td>
              <td className="num">{formatNumber(row.total_copies)}</td>
              <td className="num">{formatNumber(row.avg_sales_per_volume)}</td>
              <td className="num">{row.volume_count ?? "—"}</td>
            </tr>
          ))}</tbody>
        </table>}
      </div>
      <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />
    </>
  );
}

function AuthorWorksGrid({ rows, sort, page, setState }) {
  const sorted = [...rows].sort((a, b) => {
    if (sort === "newest") {
      if (a.first_week && !b.first_week) return -1;
      if (!a.first_week && b.first_week) return 1;
      if (a.first_week && b.first_week) {
        const dateOrder = new Date(b.first_week).getTime() - new Date(a.first_week).getTime();
        if (dateOrder) return dateOrder;
      }
      return (Number(b.mal_members) || -Infinity) - (Number(a.mal_members) || -Infinity);
    }
    return (Number(b.mal_members) || -Infinity) - (Number(a.mal_members) || -Infinity)
      || (a.first_week ? new Date(a.first_week).getTime() : Infinity) - (b.first_week ? new Date(b.first_week).getTime() : Infinity);
  });
  const pageCount = Math.max(1, Math.ceil(sorted.length / 20));
  const visibleRows = sorted.slice((page - 1) * 20, page * 20);
  const updateSort = (nextSort) => setState(nextSort, 1);

  return (
    <>
      <div className="author-works-toolbar">
        <label className="lb-control">
          <span>Sort works by</span>
          <select value={sort} onChange={(event) => updateSort(event.target.value)}>
            <option value="popularity">Popularity</option>
            <option value="newest">Newest</option>
          </select>
        </label>
        <span className="browse-page-info">{rows.length} works · Page {page} of {pageCount}</span>
      </div>
      {visibleRows.length === 0 ? (
        <div className="author-empty">No associated manga works are available.</div>
      ) : (
        <div className="author-works-grid">
          {visibleRows.map((row) => (
            <Link to={`/series/${row.series_id}`} className="author-work-card" key={row.series_id}>
              <div className="author-work-cover-wrap">
                {row.image_url ? (
                  <>
                    <img
                      src={row.image_url}
                      alt={`${row.series_name} cover`}
                      className="author-work-cover"
                      loading="lazy"
                      decoding="async"
                      onError={(event) => {
                        event.currentTarget.style.display = "none";
                        event.currentTarget.nextElementSibling.style.display = "flex";
                      }}
                    />
                    <div className="author-work-cover author-work-cover-empty author-work-cover-error">
                      Cover unavailable
                    </div>
                  </>
                ) : (
                  <div className="author-work-cover author-work-cover-empty">No cover</div>
                )}
              </div>
              <div className="author-work-body">
                <h3>{row.series_name}</h3>
                <p className="author-work-genres">
                  {(row.genres || "").split("|").filter(Boolean).join(" · ") || "Genres unavailable"}
                </p>
                <div className="author-work-meta">
                  <span>MAL {row.mal_score?.toFixed?.(2) ?? "—"}</span>
                  <span>{formatNumber(row.mal_members)} MAL members</span>
                  <span>{formatNumber(row.volume_count)} tracked volumes</span>
                </div>
                <div className="author-work-sales">
                  <strong>{formatNumber(row.total_copies)}</strong>
                  <span>recorded copies</span>
                </div>
                <p className="author-work-average">
                  {formatNumber(row.avg_sales_per_volume)} average recorded sales per tracked volume
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
      <Pagination page={page} pageCount={pageCount} onPageChange={(nextPage) => setState(sort, nextPage)} />
    </>
  );
}

function AuthorDetail({ value, data, sort, page, setState, returnQuery }) {
  return <><Breadcrumbs section="authors" value={value} returnQuery={returnQuery} />
    <div className="author-profile-header">
      <div>
        <span className="author-profile-kicker">Manga creator profile</span>
        <h1>{value}</h1>
        <p className="subtle">Explore the manga works associated with this creator.</p>
      </div>
      <div className="author-profile-count"><strong>{data.series_count ?? 0}</strong><span>associated series</span></div>
    </div>
    <div className="author-overview">
      <div className="stat"><div className="stat-label">Series</div><div className="stat-value">{data.series_count}</div></div>
      <div className="stat"><div className="stat-label">Aggregated recorded copies</div><div className="stat-value">{formatNumber(data.total_copies)}</div></div>
      <div className="stat"><div className="stat-label">Average recorded sales per tracked volume</div><div className="stat-value">{formatNumber(data.avg_sales_per_volume)}</div></div>
      <div className="stat"><div className="stat-label">Average MAL</div><div className="stat-value">{data.avg_mal_score?.toFixed?.(2) ?? "—"}</div></div>
    </div>
    <section className="author-works-section">
      <div className="author-works-heading">
        <div>
          <h2>Associated manga works</h2>
          <p className="subtle">Sales shown are aggregated recorded sales of associated works, not author revenue or exclusive attributable sales.</p>
        </div>
      </div>
      <AuthorWorksGrid rows={data.series ?? []} sort={sort} page={page} setState={setState} />
    </section>
  </>;
}

function StudioAdaptationGrid({ rows, searchParams, setSearchParams }) {
  const type = searchParams.get("format") || "";
  const year = searchParams.get("year") || "";
  const sort = searchParams.get("adaptationSort") || "newest";
  const page = Math.max(1, Number(searchParams.get("adaptationPage")) || 1);
  const types = [...new Set(rows.map((row) => row.type).filter(Boolean))].sort();
  const years = [...new Set(rows.map((row) => Number(row.year)).filter((item) => Number.isInteger(item) && item > 0))]
    .sort((a, b) => b - a);
  const filtered = rows.filter((row) => {
    return (!type || row.type === type)
      && (!year || String(row.year || "").trim() === year);
  });
  const sorted = [...filtered].sort((a, b) => {
    if (sort === "oldest") return String(a.aired_from || "").localeCompare(String(b.aired_from || ""))
      || String(a.adaptation_title || "").localeCompare(String(b.adaptation_title || ""));
    if (sort === "title") return String(a.adaptation_title || "").localeCompare(String(b.adaptation_title || ""));
    if (sort === "score") return (Number(b.adaptation_score) || -Infinity) - (Number(a.adaptation_score) || -Infinity);
    return String(b.aired_from || "").localeCompare(String(a.aired_from || ""))
      || String(a.adaptation_title || "").localeCompare(String(b.adaptation_title || ""));
  });
  const pageCount = Math.max(1, Math.ceil(sorted.length / 20));
  const visibleRows = sorted.slice((page - 1) * 20, page * 20);
  const update = (changes, nextPage = 1) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });
    next.set("adaptationPage", String(nextPage));
    setSearchParams(next);
  };
  return (
    <>
      <div className="studio-adaptation-controls">
        <label className="lb-control"><span>Format</span><select value={type} onChange={(event) => update({ format: event.target.value })}><option value="">All formats</option>{types.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="lb-control"><span>Air year</span><select value={year} onChange={(event) => update({ year: event.target.value })}><option value="">All years</option>{years.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="lb-control"><span>Sort</span><select value={sort} onChange={(event) => update({ adaptationSort: event.target.value })}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Anime title</option><option value="score">MAL score</option></select></label>
        <span className="browse-page-info">{sorted.length} productions · Page {page} of {pageCount}</span>
      </div>
      {visibleRows.length === 0 ? <div className="author-empty">No adaptation records match these filters.</div> : <div className="studio-adaptation-grid">
        {visibleRows.map((row) => (
          <div className="studio-adaptation-card" key={row.mal_id ?? row.adaptation_id}>
            <div className="studio-adaptation-poster">
              {row.adaptation_image_url ? <><img src={row.adaptation_image_url} alt={`${row.adaptation_title || "Anime"} poster`} loading="lazy" decoding="async" onError={(event) => { event.currentTarget.style.display = "none"; event.currentTarget.nextElementSibling.style.display = "flex"; }} /><div className="studio-adaptation-placeholder studio-adaptation-error">Poster unavailable</div></> : <div className="studio-adaptation-placeholder">Poster unavailable</div>}
            </div>
            <div className="studio-adaptation-body">
              <h3><Link to={`/series/${row.series_id}`}>{row.adaptation_title || "Untitled adaptation"}</Link></h3>
              <div className="studio-adaptation-meta"><span className="studio-format-badge">{row.type || "Format unavailable"}</span><span>{formatAirDate(row.aired_from, row.aired_to)}</span></div>
              <div className="studio-adaptation-score">MAL {row.adaptation_score?.toFixed?.(2) ?? "—"}</div>
              <div className="studio-adaptation-series">
                <span>Manga:</span>
                {(row.related_series || [{ series_id: row.series_id, series_name: row.series_name }]).map((series) => (
                  <Link key={series.series_id} to={`/series/${series.series_id}`} onClick={(event) => event.stopPropagation()}>
                    {series.series_name}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>}
      <Pagination page={page} pageCount={pageCount} onPageChange={(nextPage) => update({}, nextPage)} />
    </>
  );
}

function StudioDetail({ value, data, returnQuery, searchParams, setSearchParams }) {
  const adaptations = data.adaptations ?? [];
  return <><Breadcrumbs section="studios" value={value} returnQuery={returnQuery} />
    <div className="browse-detail-header"><h1>{value}</h1><p className="subtle">Anime adaptations credited to this studio.</p></div>
    <div className="genre-stat-grid">
      <div className="stat"><div className="stat-label">Adaptation records</div><div className="stat-value">{data.adaptation_count}</div></div>
      <div className="stat"><div className="stat-label">Unique series</div><div className="stat-value">{data.series_count}</div></div>
      <div className="stat"><div className="stat-label">Average recorded sales per tracked volume</div><div className="stat-value">{formatNumber(data.avg_sales_per_volume)}</div></div>
    </div>
    <section className="studio-credits-section">
      <div className="studio-section-heading">
        <div><h2>Anime productions</h2><p className="subtle">Posters and metadata come from the anime source record. Each card links to its related manga sales context.</p></div>
        <span className="studio-record-count">{data.adaptation_count} records</span>
      </div>
      <StudioAdaptationGrid rows={adaptations} searchParams={searchParams} setSearchParams={setSearchParams} />
    </section>
  </>;
}

function GenreCatalogue({ rows, sort, page, setState }) {
  const sortedRows = [...rows].sort((a, b) => {
    if (sort === "mal_score") return (Number(b.avg_mal_score) || 0) - (Number(a.avg_mal_score) || 0);
    return (Number(b.median_copies) || 0) - (Number(a.median_copies) || 0);
  });
  const pageSize = 20;
  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const visibleRows = sortedRows.slice((page - 1) * pageSize, page * pageSize);

  return (
    <>
      <SortControls
        sort={sort}
        onSortChange={(nextSort) => setState(nextSort, 1)}
        page={page}
        pageCount={pageCount}
        resultCount={sortedRows.length}
      />
      <div className="card browse-table-card">
        {sortedRows.length === 0 ? <p className="subtle browse-empty">No results found.</p> : <table>
          <thead>
            <tr>
              <th>Genre</th>
              <th className="num">Series</th>
              <th className="num">Median copies</th>
              <th className="num">Avg MAL</th>
              <th className="num">Top-quarter</th>
              <th className="num">Adapted</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={row.genre}>
                <td>
                  <Link to={`/genres/${encodeURIComponent(row.genre)}?sort=total_copies&page=1&returnSort=${sort}&returnPage=${page}`} className="title-link">
                    {row.genre}
                  </Link>
                </td>
                <td className="num">{row.series_count}</td>
                <td className="num">{formatNumber(row.median_copies)}</td>
                <td className="num">{row.avg_mal_score?.toFixed?.(2) ?? "—"}</td>
                <td className="num">{formatPercent(row.success_percent)}</td>
                <td className="num">{formatPercent(row.adapted_percent)}</td>
              </tr>
            ))}
          </tbody>
        </table>}
      </div>
      <Pagination page={page} pageCount={pageCount} onPageChange={(nextPage) => setState(sort, nextPage)} />
    </>
  );
}

function GenreDetail({ genre, data, sort, page, setState, returnQuery }) {
  const stats = data.stats;
  const sortedRows = [...data.series].sort((a, b) => {
    if (sort === "mal_score") return (Number(b.mal_score) || -Infinity) - (Number(a.mal_score) || -Infinity);
    return (Number(b.total_copies) || 0) - (Number(a.total_copies) || 0);
  });
  const pageSize = 20;
  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const visibleRows = sortedRows.slice((page - 1) * pageSize, page * pageSize);

  return (
    <>
      <nav className="browse-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/genres" className="link">Browse</Link>
        <span>›</span>
        <Link to={`/genres${returnQuery}`} className="link">Genres</Link>
        <span>›</span>
        <span>{genre}</span>
      </nav>
      <div className="browse-detail-header">
        <h1>{genre}</h1>
        <p className="subtle">
          Series tagged with this genre. A series may appear in multiple genre lists.
        </p>
      </div>

      {stats && (
        <div className="genre-stat-grid">
          <div className="stat"><div className="stat-label">Series</div><div className="stat-value">{stats.series_count}</div></div>
          <div className="stat"><div className="stat-label">Median copies</div><div className="stat-value">{formatNumber(stats.median_copies)}</div></div>
          <div className="stat"><div className="stat-label">Average debut</div><div className="stat-value">{formatNumber(stats.avg_debut)}</div></div>
          <div className="stat"><div className="stat-label">Median weeks</div><div className="stat-value">{stats.median_weeks ?? "—"}</div></div>
          <div className="stat"><div className="stat-label">Top-quarter success</div><div className="stat-value">{formatPercent(stats.success_percent)}</div></div>
          <div className="stat"><div className="stat-label">Anime adapted</div><div className="stat-value">{formatPercent(stats.adapted_percent)}</div></div>
        </div>
      )}

      <h2 className="browse-section-title">Associated series</h2>
      <p className="subtle browse-methodology">
        Results are ordered by the selected sort. Genre memberships overlap, so these rows should not be added together as market shares.
      </p>
      <SortControls
        sort={sort}
        onSortChange={(nextSort) => setState(nextSort, 1)}
        page={page}
        pageCount={pageCount}
        resultCount={sortedRows.length}
      />
      <div className="card browse-table-card">
        <table>
          <thead>
            <tr>
              <th>Series</th>
              <th className="num">MAL</th>
              <th className="num">Copies</th>
              <th className="num">Volumes</th>
              <th className="num">Weeks</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={row.series_id}>
                <td>
                  <Link to={`/series/${row.series_id}`} className="browse-series-cell">
                    {row.image_url ? <img src={row.image_url} alt="" className="browse-cover" /> : <span className="browse-cover browse-cover-empty" />}
                    <span className="title-link">{row.series_name}</span>
                  </Link>
                </td>
                <td className="num">{row.mal_score?.toFixed?.(2) ?? "—"}</td>
                <td className="num">{formatNumber(row.total_copies)}</td>
                <td className="num">{row.volume_count ?? "—"}</td>
                <td className="num">{row.weeks_tracked ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pageCount={pageCount} onPageChange={(nextPage) => setState(sort, nextPage)} />
    </>
  );
}

export default function BrowsePage() {
  const { section, value } = useParams();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const isDetail = Boolean(value);
  const title = section[0].toUpperCase() + section.slice(1);
  const isGenres = section === "genres";
  const sort = searchParams.get("sort") || (section === "studios" && !value ? "adaptation_count" : "total_copies");
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const returnSort = searchParams.get("returnSort") || "total_copies";
  const returnPage = searchParams.get("returnPage") || "1";
  const returnLetter = searchParams.get("returnLetter") || "";
  usePageTitle(value ? `${value} · ${title}` : title);

  useEffect(() => {
    if (!searchParams.get("sort") || !searchParams.get("page")) {
      const next = new URLSearchParams(searchParams);
      if (!next.get("sort")) next.set("sort", section === "studios" && !value ? "adaptation_count" : "total_copies");
      if (!next.get("page")) next.set("page", "1");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const query = useQuery({
    queryKey: ["browse", section, value, location.search],
    queryFn: () => {
      if (section === "genres") return value ? api.genre(value) : api.genres();
      if (section === "studios") return value ? api.studio(value) : api.studios();
      if (section === "authors") return value ? api.author(value) : api.authors();
      return api.authors();
    },
  });

  if (query.isLoading) return <div className="loading">Loading {title.toLowerCase()}…</div>;
  if (query.error) return <div className="error">Failed to load {title.toLowerCase()}.</div>;

  const data = query.data;
  const returnQuery = `?sort=${encodeURIComponent(returnSort)}&page=${returnPage}${returnLetter ? `&letter=${encodeURIComponent(returnLetter)}` : ""}`;
  const setState = (nextSort, nextPage, nextDirection) => {
    const next = new URLSearchParams(searchParams);
    next.set("sort", nextSort);
    next.set("page", String(nextPage));
    if (nextDirection) next.set("direction", nextDirection);
    setSearchParams(next);
  };
  if (section === "authors" && isDetail) {
    return <div><AuthorDetail value={value} data={data} sort={sort === "newest" ? "newest" : "popularity"} page={page} setState={setState} returnQuery={returnQuery} /></div>;
  }
  if (section === "studios" && isDetail) {
    return <div><StudioDetail value={value} data={data} sort={sort} page={page} setState={setState} returnQuery={returnQuery} searchParams={searchParams} setSearchParams={setSearchParams} /></div>;
  }
  const rows = isDetail ? data.series : data;
  const studioLetter = section === "studios" ? (searchParams.get("letter") || "").toUpperCase() : "";
  const filteredRows = section === "studios" && studioLetter
    ? rows.filter((row) => String(row.studio || "").toUpperCase().startsWith(studioLetter))
    : rows;
  const sortedRows = [...filteredRows].sort((a, b) => {
    if (sort === "mal_score") {
      return (Number(b.mal_score ?? b.avg_mal_score ?? b.median_mal_score) || -Infinity) - (Number(a.mal_score ?? a.avg_mal_score ?? a.median_mal_score) || -Infinity);
    }
    if (sort === "name") {
      return String(a[section.slice(0, -1)] || "").localeCompare(String(b[section.slice(0, -1)] || ""));
    }
    if (sort === "avg_sales_per_volume") {
      return (Number(b.avg_sales_per_volume) || -Infinity) - (Number(a.avg_sales_per_volume) || -Infinity);
    }
    if (section === "studios") {
      return (Number(b.adaptation_count) || 0) - (Number(a.adaptation_count) || 0)
        || (Number(b.total_copies) || 0) - (Number(a.total_copies) || 0)
        || String(a.studio || "").localeCompare(String(b.studio || ""));
    }
    return (Number(b.total_copies) || 0) - (Number(a.total_copies) || 0);
  });

  if (isGenres && isDetail) {
    return (
      <div>
        <GenreDetail genre={value} data={data} sort={sort} page={page} setState={setState} returnQuery={returnQuery} />
      </div>
    );
  }

  return (
    <div>
      {section === "studios" && <Breadcrumbs section="studios" returnQuery={`?sort=${encodeURIComponent(sort)}&page=${page}${studioLetter ? `&letter=${encodeURIComponent(studioLetter)}` : ""}`} />}
      <div className="week-header">
        <div>
          <h1>{title}</h1>
          <p className="subtle">
            {`Explore the dataset by ${section.slice(0, -1)}.`}
          </p>
        </div>
      </div>
      {isGenres ? (
        <GenreCatalogue rows={rows} sort={sort} page={page} setState={setState} />
      ) : (
        <>
          {section === "authors" ? (
            <SortControls
              sort={sort}
              onSortChange={(nextSort) => setState(nextSort, 1)}
              page={page}
              pageCount={Math.max(1, Math.ceil(sortedRows.length / 20))}
              resultCount={sortedRows.length}
              options={[["total_copies", "Aggregated recorded copies"], ["avg_sales_per_volume", "Average recorded sales per tracked volume"], ["mal_score", "Average MAL"], ["name", "Author name"]]}
            />
          ) : (
            <div className="browse-controls">
              <label className="lb-control studio-sort-control">
                <span>Sort studios by</span>
                <select value={sort} onChange={(event) => setState(event.target.value, 1)}>
                  <option value="adaptation_count">Adaptation records</option>
                  <option value="series_count">Unique manga series</option>
                  <option value="name">Studio name</option>
                </select>
              </label>
              <div className="studio-letter-filter">
                <span>First letter</span>
                <div className="studio-letter-list" role="group" aria-label="Filter studios by first letter">
                  <button
                    type="button"
                    className={`studio-letter-btn${!studioLetter ? " active" : ""}`}
                    onClick={() => {
                      const next = new URLSearchParams(searchParams);
                      next.delete("letter");
                      next.set("page", "1");
                      setSearchParams(next);
                    }}
                  >
                    All
                  </button>
                  {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter) => (
                    <button
                      type="button"
                      key={letter}
                      className={`studio-letter-btn${studioLetter === letter ? " active" : ""}`}
                      onClick={() => {
                        const next = new URLSearchParams(searchParams);
                        next.set("letter", letter);
                        next.set("page", "1");
                        setSearchParams(next);
                      }}
                    >
                      {letter}
                    </button>
                  ))}
                </div>
              </div>
              <div className="browse-page-info">
                {sortedRows.length} studios · Page {page} of {Math.max(1, Math.ceil(sortedRows.length / 20))}
              </div>
            </div>
          )}
          <div className="card browse-table-card">
            <table>
              <thead>
                <tr>
                  <th>{title}</th>
                  <th className="num">{section === "authors" ? "Series" : "Adaptations"}</th>
                  <th className="num">{section === "authors" ? "Avg MAL" : "Unique series"}</th>
                  {section === "authors" && <th className="num">Aggregated recorded copies</th>}
                  <th className="num">{section === "authors" ? "Average recorded sales per tracked volume" : "Aggregated recorded copies of associated works"}</th>
                </tr>
              </thead>
              <tbody>
                {sortedRows
                  .slice((page - 1) * 20, page * 20)
                  .map((row) => {
                    const name = row[section.slice(0, -1)] || row.genre || row.studio || row.author || row.title;
                    const href = section === "studios"
                      ? `/${section}/${encodeURIComponent(name)}?sort=total_copies&page=1&returnSort=${encodeURIComponent(sort)}&returnPage=${page}${studioLetter ? `&returnLetter=${encodeURIComponent(studioLetter)}` : ""}`
                      : `/${section}/${encodeURIComponent(name)}`;
                    return (
                      <tr key={`${row.series_id ?? name}-${row.id ?? "row"}`}>
                        <td><Link to={href} className="title-link">{name}</Link></td>
                        <td className="num">{section === "authors" ? row.series_count : row.adaptation_count}</td>
                        <td className="num">{section === "authors" ? row.avg_mal_score?.toFixed?.(2) ?? "—" : row.series_count}</td>
                        {section === "authors" && <td className="num">{formatNumber(row.total_copies)}</td>}
                        <td className="num">{section === "authors" ? formatNumber(row.avg_sales_per_volume) : formatNumber(row.total_copies)}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageCount={Math.max(1, Math.ceil(sortedRows.length / 20))} onPageChange={(nextPage) => setState(sort, nextPage)} />
        </>
      )}
    </div>
  );
}
