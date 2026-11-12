const API_BASE = "http://localhost:8000";

async function get(path) {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) {
    throw new Error(`API error ${res.status}: ${path}`);
  }
  return res.json();
}

export const api = {
  health: () => get("/health"),
  stats: () => get("/stats"),
  statsGenres: () => get("/stats/genres"),
  statsStudios: () => get("/stats/studios"),
  statsAdaptationRate: () => get("/stats/adaptation-rate"),
  genres: () => get("/genres"),
  genre: (genre) => get(`/genres/${encodeURIComponent(genre)}`),
  studios: () => get("/studios"),
  studio: (studio) => get(`/studios/${encodeURIComponent(studio)}`),
  authors: () => get("/authors"),
  author: (author) => get(`/authors/${encodeURIComponent(author)}`),
  year: (year) => get(`/year/${year}`),
  malGap: (limit = 20) => get(`/leaderboards/mal-gap?limit=${limit}`),
  criticsVsSales: (limit = 50) => get(`/leaderboards/critics-vs-sales?limit=${limit}`),
  adaptationBoostLeaderboard: (limit = 50) => get(`/leaderboards/adaptation-boost?limit=${limit}`),
  latestWeek: () => get("/weeks/latest"),
  listWeeks: (limit = 50, offset = 0) =>
    get(`/weeks?limit=${limit}&offset=${offset}`),
  week: (id) => get(`/weeks/${id}`),

  searchSeries: (q) => get(`/series?q=${encodeURIComponent(q)}`),
  series: (id) => get(`/series/${id}`),
  seriesAdaptations: (id) => get(`/series/${id}/adaptations`),
  seriesImpact: (id) => get(`/series/${id}/impact`),
  seriesPercentiles: (id) => get(`/series/${id}/percentiles`),
  similarSeries: (id) => get(`/series/${id}/similar`),
  seriesSales: (id) => get(`/series/${id}/sales`),
  seriesSalesYearly: (id) => get(`/series/${id}/sales-yearly`),

  searchVolumes: (q) => get(`/volumes/search?q=${encodeURIComponent(q)}`),
  volume: (id) => get(`/volumes/${id}`),

  // Leaderboards
  topVolumes: (limit = 50, year) =>
    get(`/leaderboards/top-volumes?limit=${limit}${year ? `&year=${year}` : ""}`),
  biggestWeeks: (limit = 50, year) =>
    get(`/leaderboards/biggest-weeks?limit=${limit}${year ? `&year=${year}` : ""}`),
  longestCharting: (limit = 50, year) =>
    get(`/leaderboards/longest-charting?limit=${limit}${year ? `&year=${year}` : ""}`),
  firstWeeks: (limit = 50, year) =>
    get(`/leaderboards/first-weeks?limit=${limit}${year ? `&year=${year}` : ""}`),
  topSeries: (limit = 50, year, sort = "total") =>
    get(`/leaderboards/top-series?limit=${limit}${year ? `&year=${year}` : ""}${sort ? `&sort=${sort}` : ""}`),
};
