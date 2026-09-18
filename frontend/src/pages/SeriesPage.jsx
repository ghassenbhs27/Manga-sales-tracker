import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import SeriesChart from "../components/SeriesChart.jsx";
import { usePageTitle } from "../hooks/usePageTitle.js";

function formatNumber(n) {
  if (n === null || n === undefined) return "—";
  return n.toLocaleString("en-US");
}

function formatYearMonth(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
  });
}

function formatYear(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).getFullYear();
}

function splitPipeList(s) {
  if (!s) return [];
  return s.split("|").map((x) => x.trim()).filter(Boolean);
}

export default function SeriesPage() {
  const { seriesId } = useParams();
  const [activeAdaptationType, setActiveAdaptationType] = useState(null);

  const seriesQuery = useQuery({
    queryKey: ["series", seriesId],
    queryFn: () => api.series(seriesId),
  });

  const adaptationsQuery = useQuery({
    queryKey: ["seriesAdaptations", seriesId],
    queryFn: () => api.seriesAdaptations(seriesId),
  });

  const impactQuery = useQuery({
    queryKey: ["seriesImpact", seriesId],
    queryFn: () => api.seriesImpact(seriesId),
  });

  usePageTitle(seriesQuery.data?.series?.name ?? null);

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

  const { series, summary, volumes, metadata } = seriesQuery.data;

  const genres = splitPipeList(metadata?.genres);
  const themes = splitPipeList(metadata?.themes);
  const demographics = splitPipeList(metadata?.demographics);
  const adaptations = adaptationsQuery.data ?? [];
  const impact = impactQuery.data;
  const adaptationGroups = adaptations.reduce((groups, adaptation) => {
    const type = adaptation.type || "Other";
    if (!groups[type]) groups[type] = [];
    groups[type].push(adaptation);
    return groups;
  }, {});
  const adaptationTypeOrder = [
    "TV",
    "Movie",
    "Special",
    "TV Special",
    "OVA",
    "ONA",
    "Music",
    "Other",
  ];
  const adaptationTypes = [
    ...adaptationTypeOrder.filter((type) => adaptationGroups[type]),
    ...Object.keys(adaptationGroups).filter(
      (type) => !adaptationTypeOrder.includes(type)
    ),
  ];

  function adaptationTypeLabel(type) {
    if (type === "TV") return "TV anime";
    if (type === "Special") return "TV specials";
    return type;
  }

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

      {metadata && (
        <div className="series-header-block">
          {metadata.image_url && (
            <img
              src={metadata.image_url}
              alt={series.name}
              className="series-cover"
            />
          )}
          <div className="series-meta">
            {demographics.length > 0 && (
              <div className="series-meta-row">
                {demographics.map((d) => (
                  <span key={d} className="tag tag-demographic">
                    {d}
                  </span>
                ))}
              </div>
            )}
            {genres.length > 0 && (
              <div className="series-meta-row">
                {genres.map((g) => (
                  <span key={g} className="tag tag-genre">
                    {g}
                  </span>
                ))}
              </div>
            )}
            {themes.length > 0 && (
              <div className="series-meta-row">
                {themes.map((t) => (
                  <span key={t} className="tag tag-theme">
                    {t}
                  </span>
                ))}
              </div>
            )}
            {metadata.authors && (
              <div className="series-meta-line">
                <span className="subtle">Author:</span> {metadata.authors}
              </div>
            )}
            {metadata.serializations && (
              <div className="series-meta-line">
                <span className="subtle">Published in:</span>{" "}
                {metadata.serializations}
              </div>
            )}
            {metadata.synopsis && (
              <p className="series-synopsis">{metadata.synopsis}</p>
            )}
          </div>
        </div>
      )}

      {adaptations.length > 0 && (
        <details className="adaptations-section">
          <summary className="adaptations-summary">
            <span>Anime adaptations</span>
            <span className="subtle">{adaptations.length} found</span>
          </summary>
          <div className="adaptation-type-tabs">
            {adaptationTypes.map((type) => (
              <button
                type="button"
                className={
                  "adaptation-type-tab" +
                  ((activeAdaptationType ?? adaptationTypes[0]) === type
                    ? " active"
                    : "")
                }
                key={type}
                onClick={() => setActiveAdaptationType(type)}
              >
                {adaptationTypeLabel(type)}
                <span>{adaptationGroups[type].length}</span>
              </button>
            ))}
          </div>
          <div className="adaptations-grid">
            {(adaptationGroups[activeAdaptationType ?? adaptationTypes[0]] ?? []).map(
              (adaptation) => (
                <div className="adaptation-card" key={adaptation.id}>
                  <div className="adaptation-title">
                    {adaptation.title_english || adaptation.title}
                  </div>
                  <div className="adaptation-meta">
                    {adaptation.year ? `${adaptation.year}` : "Year unknown"}
                    {adaptation.season ? ` · ${adaptation.season}` : ""}
                    {adaptation.episodes ? ` · ${adaptation.episodes} eps` : ""}
                  </div>
                  {(adaptation.aired_from || adaptation.aired_to) && (
                    <div className="adaptation-dates">
                      {formatYearMonth(adaptation.aired_from)}
                      {adaptation.aired_to
                        ? ` – ${formatYearMonth(adaptation.aired_to)}`
                        : " – present"}
                    </div>
                  )}
                  {adaptation.studios && (
                    <div className="adaptation-studio">{adaptation.studios}</div>
                  )}
                  {adaptation.score != null && (
                    <div className="adaptation-score">
                      Score {Number(adaptation.score).toFixed(2)}
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        </details>
      )}

      {impact?.pre_avg != null && impact.post_avg != null && (
        <section className="impact-card">
          <div className="impact-heading">
            <div>
              <h2>Sales around anime adaptation</h2>
              <p className="subtle">
                Eight weeks before vs. eight weeks after{" "}
                {formatYearMonth(impact.adaptation.aired_from)}
              </p>
            </div>
            <span className="impact-event">
              {impact.adaptation.title_english || impact.adaptation.title}
            </span>
          </div>
          <div className="impact-stats">
            <div>
              <span className="impact-label">Before</span>
              <strong>{formatNumber(Math.round(impact.pre_avg))}/week</strong>
            </div>
            <div>
              <span className="impact-label">After</span>
              <strong>{formatNumber(Math.round(impact.post_avg))}/week</strong>
            </div>
            <div>
              <span className="impact-label">Change</span>
              <strong className={impact.absolute_boom >= 0 ? "impact-positive" : "impact-negative"}>
                {impact.absolute_boom >= 0 ? "+" : ""}
                {formatNumber(Math.round(impact.absolute_boom))}/week
              </strong>
            </div>
            <div>
              <span className="impact-label">Increase</span>
              <strong className={impact.percentage_boom >= 0 ? "impact-positive" : "impact-negative"}>
                {impact.percentage_boom >= 0 ? "+" : ""}
                {impact.percentage_boom.toFixed(0)}%
              </strong>
            </div>
          </div>
        </section>
      )}

      <SeriesChart seriesId={series.id} adaptations={adaptations} />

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
