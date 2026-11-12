import { useQuery } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import { api } from "../api.js";

function formatNumber(n) {
  return n.toLocaleString("en-US");
}

function formatDateLabel(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short" });
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0].payload;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-date">
        {formatDateLabel(p.start_date)} – {formatDateLabel(p.end_date)}
      </div>
      <div className="chart-tooltip-value">
        {formatNumber(p.total_copies)} copies
      </div>
    </div>
  );
}

export default function SeriesChart({ seriesId, adaptations = [] }) {
  const salesQuery = useQuery({
    queryKey: ["seriesSales", seriesId],
    queryFn: () => api.seriesSales(seriesId),
  });

  if (salesQuery.isLoading) {
    return <div className="loading">Loading sales…</div>;
  }

  if (salesQuery.error) {
    return <div className="error">Failed to load sales data.</div>;
  }

  const data = salesQuery.data ?? [];

  if (data.length === 0) {
    return null;
  }

  const eventWeeks = adaptations
    .filter((adaptation) => adaptation.type === "TV" || adaptation.type === "Movie")
    .reduce((events, adaptation) => {
    if (!adaptation.aired_from) return events;
    const airedTime = new Date(adaptation.aired_from).getTime();
    const nearest = data.reduce((best, row) => {
      const distance = Math.abs(new Date(row.start_date).getTime() - airedTime);
      return !best || distance < best.distance ? { row, distance } : best;
    }, null);
    if (!nearest) {
      return events;
    }
    const existing = events.find(
      (event) => event.start_date === nearest.row.start_date
    );
    if (existing) {
      const label = adaptation.type || "Anime";
      if (!existing.label.split(" · ").includes(label)) {
        existing.label = `${existing.label} · ${label}`;
      }
      return events;
    }
    return [
      ...events,
      {
        start_date: nearest.row.start_date,
        label: adaptation.type || "Anime",
      },
    ];
    }, [])
    .map((event, index) => ({
      ...event,
      labelOffset: (index % 3) * 14,
    }));

  return (
    <div className="card" style={{ padding: "20px 16px 8px", marginBottom: 24 }}>
      <h2 style={{ margin: "0 0 16px 8px" }}>Sales over time</h2>
      <ResponsiveContainer width="100%" height={280}>
        <AreaChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="seriesFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff4d8d" stopOpacity={0.45} />
              <stop offset="100%" stopColor="#ff4d8d" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#232833" vertical={false} />
          <XAxis
            dataKey="start_date"
            tickFormatter={(v) => new Date(v).getFullYear()}
            stroke="#7f8796"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            minTickGap={40}
          />
          <YAxis
            stroke="#7f8796"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) =>
              v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : `${v / 1000}k`
            }
            width={48}
          />
          <Tooltip content={<CustomTooltip />} />
          {eventWeeks.map((event) => (
            <ReferenceLine
              key={event.start_date}
              x={event.start_date}
              stroke="#ffc857"
              strokeDasharray="4 4"
              label={{
                value: event.label,
                position: "insideTop",
                fill: "#ffc857",
                fontSize: 10,
                dy: event.labelOffset,
              }}
            />
          ))}
          <Area
            type="monotone"
            dataKey="total_copies"
            stroke="#ff4d8d"
            strokeWidth={1.5}
            fill="url(#seriesFill)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
