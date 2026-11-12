import { useQuery } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
import { api } from "../api.js";

function formatNumber(n) {
  return n.toLocaleString("en-US");
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0].payload;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-date">{p.year}</div>
      <div className="chart-tooltip-value">
        {formatNumber(p.total_copies)} copies
      </div>
      <div className="chart-tooltip-sub">{p.series_count} series · {p.weeks} weeks</div>
    </div>
  );
}

export default function YearlyChart() {
  const q = useQuery({
    queryKey: ["stats"],
    queryFn: api.stats,
  });

  if (q.isLoading) return <div className="loading">Loading chart…</div>;
  if (q.error) return <div className="error">Failed to load chart.</div>;

  const data = q.data.yearly;
  const maxYear = data.reduce(
    (best, y) => (y.total_copies > best.total_copies ? y : best),
    data[0]
  );

  return (
    <div className="card" style={{ padding: "20px 16px 8px", marginBottom: 24 }}>
      <h2 style={{ margin: "0 0 16px 8px" }}>Total copies sold per year</h2>
      <ResponsiveContainer width="100%" height={320}>
        <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="#232833" vertical={false} />
          <XAxis
            dataKey="year"
            stroke="#7f8796"
            fontSize={11}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            stroke="#7f8796"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => `${(v / 1_000_000).toFixed(0)}M`}
            width={48}
          />
          <Tooltip
            content={<CustomTooltip />}
            cursor={{ fill: "rgba(255,255,255,0.04)" }}
          />
          <Bar dataKey="total_copies" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {data.map((entry) => (
              <Cell
                key={entry.year}
                fill={entry.year === maxYear.year ? "#ff4d8d" : "#8ab4ff"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
