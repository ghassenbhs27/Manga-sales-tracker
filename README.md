# Oricon Manga Sales Database

An interactive web database of Oricon weekly manga sales rankings (March 2008 – present),
enriched with MyAnimeList metadata and anime adaptation data.

## Architecture

- **Data source**: Oricon weekly manga sales rankings (Google Sheets) → MySQL database `manga_sales`
- **Enrichment**: MyAnimeList metadata + anime adaptations, backfilled via `backfill_metadata.py` and `backfill_anime.py`
- **API**: FastAPI, read-only, served at `http://localhost:8000` (docs at `/docs`), defined in `api.py`
- **Frontend**: React + Vite, served at `http://localhost:5173`, located in `frontend/`

## Application Preview

Explore Japanese manga sales history through an interactive database covering more than 18 years of Oricon weekly rankings.

<p align="center">
  <img src="artifacts/ui-screenshots/home-desktop.png" alt="Manga Sales homepage" width="100%">
</p>

<p align="center">
  <em>The latest Oricon rankings at a glance.</em>
</p>

### Explore the application

| Manga & Volume Details | Rankings Explorer |
|:---:|:---:|
| ![One Piece series page](artifacts/ui-screenshots/series-one-piece.png) | ![Volume rankings](artifacts/ui-screenshots/rankings-volumes.png) |
| *Explore manga sales history, volumes and anime adaptations.* | *Discover top-selling volumes and historical records.* |
| ![One Piece volume page](artifacts/ui-screenshots/volume-one-piece.png) | ![Anime Impact rankings](artifacts/ui-screenshots/rankings-anime-impact.png) |
| *Follow the performance of individual volumes over time.* | *Explore the relationship between anime adaptations and manga sales.* |

### Compare & Discover

| Series Comparison | Volume Comparison |
|:---:|:---:|
| ![One Piece vs Naruto series comparison](artifacts/ui-screenshots/compare-series-one-piece-naruto.png) | ![One Piece vs Naruto volume comparison](artifacts/ui-screenshots/compare-volumes-one-piece-naruto.png) |
| *Compare the historical performance of One Piece and Naruto.* | *Compare weekly sales trajectories across individual volumes.* |

| Browse Studios | Statistical Overview |
|:---:|:---:|
| ![Anime studio detail page](artifacts/ui-screenshots/browse-studio-detail.png) | ![Manga sales statistics](artifacts/ui-screenshots/stats-desktop.png) |
| *Discover anime adaptations and their associated studios.* | *Explore historical trends and dataset-wide statistics.* |

More screenshots are available in [`artifacts/ui-screenshots/`](artifacts/ui-screenshots/).

## Database schema

Database: `manga_sales` (MySQL, `localhost:3306`, user `root`, no password).

| Table | Purpose |
|---|---|
| `series` | Manga series. `name`, `name_normalized` (used for search) |
| `volumes` | Volumes belonging to a series. `series_id`, `volume_number` |
| `editions` | Child rows of volumes (e.g. Limited, Special editions) with a `label` |
| `weeks` | Oricon ranking weeks. `start_date`, `end_date`, `year` |
| `weekly_sales` | Fact table. One row per (week, edition): `rank`, `weekly_copies` |
| `series_metadata` | MAL metadata keyed by `series_id`: `mal_id`, titles, `type`, `genres`, `themes`, `demographics`, `authors`, `serializations`, `synopsis`, `image_url`, `score`, `members`, `match_score` |
| `series_adaptations` | Anime adaptations keyed by `series_id`: `mal_id`, titles, `type`, `aired_from`, `aired_to`, `year`, `season`, `episodes`, `studios`, `score`, `members`, `match_score` |
| `volume_flags` | Volume-level flags |
| `parse_failures` | Records of rows that failed to import |

Pipe-delimited text columns (`genres`, `themes`, `demographics`, `authors`, `serializations`, `studios`)
are split on `|` by the frontend.

## Updating the data

### Data source and synchronization

The database is populated from a Google Sheet containing the weekly Oricon manga sales rankings. The source spreadsheet is maintained and updated weekly by its owner.

**Important:** The local MySQL database is not automatically synchronized with the Google Sheet. New rankings added to the spreadsheet will not appear in the application until the database is refreshed.

### Data update workflow

The synchronization process follows these steps:

1. The Google Sheet owner updates the source spreadsheet with the latest weekly rankings.
2. `import_manga_mysql.py` reads the spreadsheet using the configured Google Sheets service account.
3. The imported ranking data is stored in the local MySQL database (`manga_sales`).
4. The FastAPI backend reads the updated database, making the new rankings available to the frontend.

### Requirements

Before running the importer, make sure that:

- MySQL is running and the `manga_sales` database is available.
- Google Sheets API access is configured.
- The service account credentials file (`credentials.json`) is present in the project root.
- The service account has access to the source spreadsheet.
- The required Python dependencies are installed.

### Important: Current importer behavior

The current implementation of `import_manga_mysql.py` performs a **full rebuild** of the ranking data rather than an incremental synchronization.

It clears existing ranking data before importing the spreadsheet contents again.

Consequently:

- Do not treat it as a routine incremental weekly update.
- Back up the database before running it.
- Ensure the complete source spreadsheet is accessible and importable.

An incremental, non-destructive synchronization workflow is a planned improvement.

### Verification

After a successful import, verify that the API is serving the latest data:

- `GET /health` — check API status and database row count.
- `GET /weeks/latest` — retrieve the most recent imported ranking week.

## Key design decisions

- **Editions are child rows of volumes.** The volume page aggregates them by default.
- **`total_copies` is computed as `SUM(weekly_copies)`.** It is never stored.
- **Series search ranks**: exact match → starts-with → no-space match → contains.
- **Dates can cross year boundaries.** Week 2026-12-28 → 2027-01-04 is valid.
- **`match_score`** on `series_metadata` and `series_adaptations` records confidence of the
  series↔MyAnimeList match; rows below a threshold can be filtered out when displaying.

## API endpoints

All endpoints are read-only and return JSON.

### Health
- `GET /health` — server status + `weekly_sales` row count

### Weeks
- `GET /weeks?limit=&offset=` — list weeks, newest first
- `GET /weeks/latest` — most recent week
- `GET /weeks/{week_id}` — full ranking for a week, plus `prev_week_id` / `next_week_id`
  and per-volume `cumulative_copies` up to that week

### Series
- `GET /series?q=&limit=` — search series by name (ranked)
- `GET /series/{series_id}` — series detail: summary, volumes, metadata
- `GET /series/{series_id}/adaptations` — anime adaptations for the series
- `GET /series/{series_id}/impact` — weekly-sales before/after the first anime premiere
  (pre-avg, post-avg, absolute change, percentage change)
- `GET /series/{series_id}/sales` — weekly total sales across all volumes
- `GET /series/{series_id}/sales-yearly` — yearly totals

### Volumes
- `GET /volumes/search?q=&limit=` — search volumes; accepts `"series name 113"` form
- `GET /volumes/{volume_id}` — volume detail: summary, weekly sales, editions breakdown, prev/next volume

### Stats
- `GET /stats` — site-wide totals, yearly breakdown, all-time records
  (biggest debut, biggest single week, biggest series, longest-charting volume, biggest year)

### Leaderboards
- `GET /leaderboards/top-volumes?limit=&year=`
- `GET /leaderboards/biggest-weeks?limit=&year=`
- `GET /leaderboards/longest-charting?limit=&year=`
- `GET /leaderboards/first-weeks?limit=&year=`
- `GET /leaderboards/top-series?limit=&year=&sort=total|average`

## Frontend

React + Vite. Data fetching via React Query (`@tanstack/react-query`).
Routing via React Router.

### Pages

| Route | Page | Contents |
|---|---|---|
| `/` | `HomePage` | Latest week overview |
| `/weeks/:weekId` | `WeekPage` | Full ranking for a week |
| `/series/:seriesId` | `SeriesPage` | MAL metadata block, adaptation list, adaptation-impact card, sales chart, volume table |
| `/volumes/:volumeId` | `VolumePage` | Volume summary, weekly sales, editions |
| `/leaderboards` | `LeaderboardsPage` | Five leaderboard tabs |
| `/compare/:type` | `ComparePage` | Compare two volumes or two series side-by-side (chart + stats) |
| `/stats` | `StatsPage` | Site-wide totals, yearly, records |
| `*` | `NotFoundPage` | 404 |

### Components

- `Layout` — header (brand, search bar, nav), footer
- `SearchBar` — global series/volume search
- `SeriesChart` — series weekly-sales chart; accepts `adaptations` to draw premiere markers
- `ComparisonChart` — overlay chart for the compare page
- `YearlyChart` — yearly totals chart

### Hooks

- `usePageTitle` — sets `document.title`

### API client

All calls go through `frontend/src/api.js`, which wraps `fetch` against
`http://localhost:8000` and exposes one method per endpoint.

## Running the project

Both servers must be running at the same time: the API on `:8000` and the frontend dev
server on `:5173`. The frontend expects the API at `http://localhost:8000` (hardcoded in
`frontend/src/api.js`).

### Prerequisites

- Python 3.13
- Node.js + npm
- MySQL running locally with a `manga_sales` database already populated

Python dependencies:
