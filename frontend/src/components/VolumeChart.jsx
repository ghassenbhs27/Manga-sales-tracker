import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

function formatNumber(n) {
  return n.toLocaleString("en-US");
}

function formatDateLabel(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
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
        {formatNumber(p.weekly_copies)} copies
      </div>
      <div className="chart-tooltip-sub">Rank #{p.best_rank}</div>
    </div>
  );
}

export default function VolumeChart({ data }) {
  if (!data || data.length === 0) {
    return null;
  }

  return (
    <div className="card" style={{ padding: "20px 16px 8px", marginBottom: 24 }}>
      <h2 style={{ margin: "0 0 16px 8px" }}>Weekly sales</h2>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="#232833" vertical={false} />
          <XAxis
            dataKey="start_date"
            tickFormatter={(v) =>
              new Date(v).toLocaleDateString("en-US", {
                year: "numeric",
                month: "short",
              })
            }
            stroke="#7f8796"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            minTickGap={30}
          />
          <YAxis
            stroke="#7f8796"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) =>
              v >= 1_000_000
                ? `${(v / 1_000_000).toFixed(1)}M`
                : v >= 1000
                ? `${Math.round(v / 1000)}k`
                : v
            }
            width={48}
          />
          <Tooltip
            content={<CustomTooltip />}
            cursor={{ fill: "rgba(255,255,255,0.04)" }}
          />
          <Bar dataKey="weekly_copies" fill="#ff4d8d" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
