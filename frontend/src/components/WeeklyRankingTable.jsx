import { Link } from "react-router-dom";

function formatNumber(value) {
  if (value === null || value === undefined) return "—";
  return Number(value).toLocaleString("en-US");
}

export default function WeeklyRankingTable({ sales }) {
  if (!sales.length) {
    return <div className="card ranking-empty">No sales were recorded for this week.</div>;
  }

  return (
    <div className="card ranking-table-card">
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th className="rank">#</th>
              <th>Series / volume</th>
              <th className="num">Weekly copies</th>
              <th className="num">Total recorded</th>
            </tr>
          </thead>
          <tbody>
            {sales.map((row) => {
              const rankClass =
                row.rank === 1 ? "rank-1" : row.rank === 2 ? "rank-2" : row.rank === 3 ? "rank-3" : "";
              return (
                <tr key={`${row.volume_id}-${row.edition_label ?? "std"}`}>
                  <td className={`rank ${rankClass}`}>{row.rank}</td>
                  <td>
                    <Link to={`/volumes/${row.volume_id}`} className="title-link ranking-title">
                      {row.image_url ? <img className="weekly-ranking-cover" src={row.image_url} alt="" loading="lazy" /> : <span className="weekly-ranking-cover weekly-ranking-cover-empty" aria-hidden="true">M</span>}
                      <span>{row.series_name}</span>
                      {row.volume_number > 0 && <span className="vol-num"> #{row.volume_number}</span>}
                      {row.edition_label && <span className="edition">{row.edition_label}</span>}
                    </Link>
                  </td>
                  <td className="num ranking-primary">{formatNumber(row.weekly_copies)}</td>
                  <td className="num muted-num">{formatNumber(row.cumulative_copies)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
