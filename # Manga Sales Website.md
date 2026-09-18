# Manga Sales Website

Interactive database of Oricon weekly manga sales (2008–present).

## Architecture

- **Data**: Google Sheets → MySQL (`manga_sales`) via `import_manga_mysql.py`
- **API**: FastAPI at `http://localhost:8000`, defined in `api.py`
- **Frontend**: React + Vite at `http://localhost:5173`, in `frontend/`

## Key design decisions

- Editions (Limited, Special) are child rows of volumes. The volume page aggregates them by default.
- `total_copies` is computed as `SUM(weekly_copies)`. Never store it.
- Series search ranks: exact match → starts-with → no-space match → contains.
- Dates can cross year boundaries. Week 2026-12-28 → 2027-01-04 is valid.

## Running

Two terminals:
- `cd "C:\Users\ghass\Oricon Data Project" && python api.py`
- `cd "C:\Users\ghass\Oricon Data Project\frontend" && npm run dev`