import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api.js";
import ComparisonChart from "../components/ComparisonChart.jsx";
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

const COLORS = ["#ff4d8d", "#8ab4ff"];

// --- Search box for picking an item ---
function Picker({ type, label, value, onSelect, onClear }) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);

  const searchQuery = useQuery({
    queryKey: ["picker-search", type, debounced],
    queryFn: () =>
      type === "volumes"
        ? api.searchVolumes(debounced)
        : api.searchSeries(debounced),
    enabled: debounced.length >= 1,
  });

  const results = searchQuery.data ?? [];

  return (
    <div className="picker">
      <div className="picker-label">{label}</div>
      {value && !editMode ? (
        <div className="picker-value picker-value-editable">
          <span
            className="picker-value-label"
            onClick={() => setEditMode(true)}
          >
            {value.label}
          </span>
          <button
            type="button"
            className="picker-clear"
            onClick={() => {
              setEditMode(false);
              setQ("");
              onClear();
            }}
            aria-label="Clear"
          >
            ×
          </button>
        </div>
      ) : (
        <div className="picker-input-wrap">
          <input
            className="search-input"
            placeholder={`Search ${type}…`}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => q && setOpen(true)}
            autoFocus={editMode}
          />
          {open && debounced.length >= 1 && results.length > 0 && (
            <div className="search-dropdown">
              {results.slice(0, 15).map((r) => (
                <div
                  key={r.id ?? r.volume_id}
                  className="search-result"
                  onClick={() => {
                    onSelect(r);
                    setOpen(false);
                    setQ("");
                    setEditMode(false);
                  }}
                >
                  <div className="search-result-name">
                    {type === "volumes"
                      ? `${r.series_name} #${r.volume_number}`
                      : r.name}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// --- Stats side by side ---
function StatsTable({ a, b, type }) {
  const rows =
    type === "volumes"
      ? [
          ["First week", formatDate(a.first_week), formatDate(b.first_week)],
          ["Total recorded", formatNumber(a.total_recorded), formatNumber(b.total_recorded)],
          ["Weeks tracked", a.weeks_tracked ?? "—", b.weeks_tracked ?? "—"],
          ["Peak rank", a.peak_rank != null ? `#${a.peak_rank}` : "—",
                       b.peak_rank != null ? `#${b.peak_rank}` : "—"],
        ]
      : [
          ["Volumes tracked", a.volume_count, b.volume_count],
          ["MAL score", a.mal_score?.toFixed?.(2) ?? "—", b.mal_score?.toFixed?.(2) ?? "—"],
          ["MAL members", a.mal_members?.toLocaleString?.("en-US") ?? "—", b.mal_members?.toLocaleString?.("en-US") ?? "—"],
          ["Adaptations", a.adaptation_count ?? "—", b.adaptation_count ?? "—"],
          ["First studio", a.first_studio ?? "—", b.first_studio ?? "—"],
          ["First week", formatDate(a.first_week), formatDate(b.first_week)],
          ["Last week", formatDate(a.last_week), formatDate(b.last_week)],
          ["Total recorded", formatNumber(a.total_recorded), formatNumber(b.total_recorded)],
          ["Peak rank", a.peak_rank != null ? `#${a.peak_rank}` : "—",
                       b.peak_rank != null ? `#${b.peak_rank}` : "—"],
        ];

  return (
    <div className="card" style={{ padding: 0, marginBottom: 24 }}>
      <table>
        <thead>
          <tr>
            <th>Metric</th>
            <th className="num">{a.label}</th>
            <th className="num">{b.label}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([metric, av, bv]) => (
            <tr key={metric}>
              <td className="subtle">{metric}</td>
              <td className="num">{av}</td>
              <td className="num">{bv}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ComparisonSummary({ a, b }) {
  const totalA = a.summary.total_recorded;
  const totalB = b.summary.total_recorded;
  const avgA = a.summary.average_per_volume;
  const avgB = b.summary.average_per_volume;
  const statements = [];
  if (totalA != null && totalB != null && totalA !== totalB) {
    statements.push(`${a.label} has higher total recorded sales.`);
    if (totalB > totalA) statements[statements.length - 1] = `${b.label} has higher total recorded sales.`;
  }
  if (avgA != null && avgB != null && avgA !== avgB) {
    statements.push(`${avgA > avgB ? a.label : b.label} has higher average recorded sales per tracked volume.`);
  }
  if (statements.length === 0) return null;
  return (
    <div className="comparison-summary">
      <strong>Comparison at a glance</strong>
      <ul>{statements.map((statement) => <li key={statement}>{statement}</li>)}</ul>
    </div>
  );
}

// --- Main page ---
export default function ComparePage() {
  const { type } = useParams(); // "volumes" or "series"
  usePageTitle(`Compare ${type === "volumes" ? "volumes" : "series"}`);
  const [searchParams, setSearchParams] = useSearchParams();
  const aId = searchParams.get("a");
  const bId = searchParams.get("b");
  const [alignBy, setAlignBy] = useState("release"); // release | date

  const prevTypeRef = useRef(null);

  // Reset picked items when type changes
  useEffect(() => {
    if (prevTypeRef.current !== null && prevTypeRef.current !== type) {
      setSearchParams({});
    }
    prevTypeRef.current = type;
  }, [type, setSearchParams]);

  // Fetch the two items once both IDs are known
  const aQuery = useQuery({
    queryKey: ["compare-a", type, aId],
    queryFn: async () => {
      if (type === "volumes") {
        const data = await api.volume(aId);
        return {
          label: `${data.volume.series_name} #${data.volume.volume_number}`,
          imageUrl: data.volume.image_url,
          linkTo: `/volumes/${aId}`,
          summary: data.summary,
          weekly: data.weekly_sales,
          first_week: data.summary.first_week,
        };
      } else {
        const [detail, yearly, adaptations] = await Promise.all([
          api.series(aId),
          api.seriesSalesYearly(aId),
          api.seriesAdaptations(aId),
        ]);
        return {
          label: detail.series.name,
          imageUrl: detail.metadata?.image_url,
          linkTo: `/series/${aId}`,
          summary: {
            ...detail.summary,
            mal_score: detail.metadata?.score,
            mal_members: detail.metadata?.members,
            adaptation_count: adaptations.length,
            first_studio: adaptations.find((adaptation) => adaptation.studios)?.studios,
          },
          yearly: yearly,
          adaptations,
          first_week: detail.summary.first_week,
        };
      }
    },
    enabled: !!aId,
  });

  const bQuery = useQuery({
    queryKey: ["compare-b", type, bId],
    queryFn: async () => {
      if (type === "volumes") {
        const data = await api.volume(bId);
        return {
          label: `${data.volume.series_name} #${data.volume.volume_number}`,
          imageUrl: data.volume.image_url,
          linkTo: `/volumes/${bId}`,
          summary: data.summary,
          weekly: data.weekly_sales,
          first_week: data.summary.first_week,
        };
      } else {
        const [detail, yearly, adaptations] = await Promise.all([
          api.series(bId),
          api.seriesSalesYearly(bId),
          api.seriesAdaptations(bId),
        ]);
        return {
          label: detail.series.name,
          imageUrl: detail.metadata?.image_url,
          linkTo: `/series/${bId}`,
          summary: {
            ...detail.summary,
            mal_score: detail.metadata?.score,
            mal_members: detail.metadata?.members,
            adaptation_count: adaptations.length,
            first_studio: adaptations.find((adaptation) => adaptation.studios)?.studios,
          },
          yearly: yearly,
          adaptations,
          first_week: detail.summary.first_week,
        };
      }
    },
    enabled: !!bId,
  });

  const ready = aQuery.data && bQuery.data;

  // Build chart data
  let chartData = [];
  let xKey = "label";
  let markers = [];

  if (ready) {
    const A = aQuery.data;
    const B = bQuery.data;

    if (type === "volumes") {
      if (alignBy === "release") {
        const maxLen = Math.max(A.weekly.length, B.weekly.length);
        for (let i = 0; i < maxLen; i++) {
          chartData.push({
            label: `Week ${i + 1}`,
            [A.label]: A.weekly[i]?.weekly_copies ?? null,
            [B.label]: B.weekly[i]?.weekly_copies ?? null,
          });
        }
      } else {
        const byDate = new Map();
        A.weekly.forEach((w) => {
          const key = w.start_date;
          const cur = byDate.get(key) || { label: key };
          cur[A.label] = w.weekly_copies;
          byDate.set(key, cur);
        });
        B.weekly.forEach((w) => {
          const key = w.start_date;
          const cur = byDate.get(key) || { label: key };
          cur[B.label] = w.weekly_copies;
          byDate.set(key, cur);
        });
        chartData = Array.from(byDate.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([, v]) => v);
      }
    } else {
      const years = new Set();
      A.yearly.forEach((y) => years.add(y.year));
      B.yearly.forEach((y) => years.add(y.year));
      const sortedYears = Array.from(years).sort((a, b) => a - b);
      const aByYear = Object.fromEntries(A.yearly.map((y) => [y.year, y.total_copies]));
      const bByYear = Object.fromEntries(B.yearly.map((y) => [y.year, y.total_copies]));
      chartData = sortedYears.map((year) => ({
        label: String(year),
        [A.label]: aByYear[year] ?? null,
        [B.label]: bByYear[year] ?? null,
      }));
      markers = [
        ...new Set([
          ...A.adaptations.filter((a) => a.aired_from).map((a) => String(new Date(a.aired_from).getFullYear())),
          ...B.adaptations.filter((a) => a.aired_from).map((a) => String(new Date(a.aired_from).getFullYear())),
        ]),
      ].map((year) => ({ x: year, label: "Anime" }));
    }
  }

  const lines = ready
    ? [
        { key: aQuery.data.label, name: aQuery.data.label, color: COLORS[0] },
        { key: bQuery.data.label, name: bQuery.data.label, color: COLORS[1] },
      ]
    : [];

  function pickA(item) {
    const id = type === "volumes" ? item.volume_id : item.id;
    setSearchParams({ a: String(id), b: bId ?? "" });
  }
  function pickB(item) {
    const id = type === "volumes" ? item.volume_id : item.id;
    setSearchParams({ a: aId ?? "", b: String(id) });
  }
  function clearA() {
    setSearchParams({ a: "", b: bId ?? "" });
  }
  function clearB() {
    setSearchParams({ a: aId ?? "", b: "" });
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
          <h1>Compare {type === "volumes" ? "volumes" : "series"}</h1>
          <p className="subtle">
            Compare recorded sales using the existing {type === "volumes" ? "first-observation alignment" : "yearly totals"} methodology.
          </p>
        </div>
      </div>

      <div className="compare-mode-switch" aria-label="Comparison type">
        <Link
          to="/compare/volumes"
          className={"compare-mode" + (type === "volumes" ? " active" : "")}
        >
          Volumes
        </Link>
        <Link
          to="/compare/series"
          className={"compare-mode" + (type === "series" ? " active" : "")}
        >
          Series
        </Link>
      </div>

      <div className="compare-pickers">
        <Picker
          type={type}
          label="Item A"
          value={aQuery.data ? { label: aQuery.data.label } : null}
          onSelect={pickA}
          onClear={clearA}
        />
        <Picker
          type={type}
          label="Item B"
          value={bQuery.data ? { label: bQuery.data.label } : null}
          onSelect={pickB}
          onClear={clearB}
        />
      </div>

      {ready && (
        <>
          <div className="comparison-entities">
            <div className="comparison-entity"><span className="comparison-dot comparison-dot-a" />{aQuery.data.imageUrl && <img src={aQuery.data.imageUrl} alt="" loading="lazy" />}{aQuery.data.label}</div>
            <div className="comparison-entity"><span className="comparison-dot comparison-dot-b" />{bQuery.data.imageUrl && <img src={bQuery.data.imageUrl} alt="" loading="lazy" />}{bQuery.data.label}</div>
          </div>
          <StatsTable
            a={{
              ...aQuery.data.summary,
              label: aQuery.data.label,
            }}
            b={{
              ...bQuery.data.summary,
              label: bQuery.data.label,
            }}
            type={type}
          />
          {type === "series" && <ComparisonSummary a={aQuery.data} b={bQuery.data} />}

          {type === "volumes" && (
            <div className="lb-controls" style={{ marginBottom: 12 }}>
              <label className="lb-control">
                <span>Align by</span>
                <select
                  value={alignBy}
                  onChange={(e) => setAlignBy(e.target.value)}
                >
                  <option value="release">Release week</option>
                  <option value="date">Calendar date</option>
                </select>
              </label>
            </div>
          )}

          <ComparisonChart
            data={chartData}
            lines={lines}
            xKey={xKey}
            chartType={type === "volumes" ? "bar" : "line"}
            markers={markers}
          />
        </>
      )}
    </div>
  );
}
