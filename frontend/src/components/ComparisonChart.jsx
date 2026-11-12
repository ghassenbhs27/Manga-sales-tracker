import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ReferenceLine,
} from "recharts";

function formatNumber(n) {
  return n.toLocaleString("en-US");
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-date">{label}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} style={{ color: entry.color }}>
          {entry.name}: {formatNumber(entry.value)}
        </div>
      ))}
    </div>
  );
}

/**
 * data: array of rows
 * lines: [{ key, name, color }]
 * xKey: key to use for X axis
 */
export default function ComparisonChart({ data, lines, xKey = "label", chartType = "line", markers = [] }) {
  if (!data || data.length === 0) {
    return null;
  }
  return (
    <div className="card" style={{ padding: "20px 16px 8px" }}>
      <ResponsiveContainer width="100%" height={320}>
        {chartType === "bar" ? (
          <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#232833" vertical={false} />
            <XAxis
              dataKey={xKey}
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
              width={52}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend wrapperStyle={{ fontSize: 12, color: "#8a93a4" }} />
            {lines.map((line) => (
              <Bar
                key={line.key}
                dataKey={line.key}
                name={line.name}
                fill={line.color}
                radius={[3, 3, 0, 0]}
              />
            ))}
          </BarChart>
        ) : (
          <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="#232833" vertical={false} />
          <XAxis
            dataKey={xKey}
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
            width={52}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend wrapperStyle={{ fontSize: 12, color: "#8a93a4" }} />
          {markers.map((marker) => (
            <ReferenceLine key={marker.x} x={marker.x} stroke="#ffc857" strokeDasharray="4 4" label={{ value: marker.label, fill: "#ffc857", fontSize: 10 }} />
          ))}
          {lines.map((line) => (
            <Line
              key={line.key}
              type="monotone"
              dataKey={line.key}
              name={line.name}
              stroke={line.color}
              strokeWidth={2}
              dot={false}
              connectNulls
            />
          ))}
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
