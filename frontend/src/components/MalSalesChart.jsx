import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

function formatNumber(value) {
  return value.toLocaleString("en-US");
}

function TooltipContent({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="chart-tooltip">
      <strong>{point.series_name}</strong>
      <div>MAL score: {Number(point.mal_score).toFixed(2)}</div>
      <div>{formatNumber(point.total_copies)} Oricon copies</div>
    </div>
  );
}

export default function MalSalesChart({ data }) {
  if (!data || data.length === 0) return null;

  return (
    <div className="card" style={{ padding: "20px 16px 8px" }}>
      <h2 style={{ margin: "0 0 16px 8px" }}>MAL score vs. Oricon sales</h2>
      <ResponsiveContainer width="100%" height={340}>
        <ScatterChart margin={{ top: 12, right: 20, bottom: 20, left: 8 }}>
          <CartesianGrid stroke="#232833" />
          <XAxis
            type="number"
            dataKey="mal_score"
            name="MAL score"
            domain={[0, 10]}
            stroke="#7f8796"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            label={{ value: "MAL score", position: "bottom", fill: "#7f8796" }}
          />
          <YAxis
            type="number"
            dataKey="total_copies"
            name="Oricon copies"
            scale="log"
            domain={["auto", "auto"]}
            stroke="#7f8796"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value) =>
              value >= 1_000_000
                ? `${(value / 1_000_000).toFixed(0)}M`
                : `${Math.round(value / 1000)}k`
            }
            width={52}
          />
          <Tooltip content={<TooltipContent />} />
          <Scatter data={data} fill="#ff4d8d" fillOpacity={0.6} />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
