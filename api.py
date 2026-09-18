"""
Read-only API for the manga sales database.
Run:  python api.py
Docs: http://localhost:8000/docs
"""

from datetime import timedelta
from typing import Optional

import mysql.connector
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

DB_CONFIG = {
    "host":        "localhost",
    "port":        3306,
    "user":        "root",
    "password":    "",
    "database":    "manga_sales",
    "charset":     "utf8mb4",
    "use_unicode": True,
}

app = FastAPI(title="Manga Sales API", version="1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def db():
    return mysql.connector.connect(**DB_CONFIG)


def rows_as_dicts(cur):
    cols = [c[0] for c in cur.description]
    return [dict(zip(cols, r)) for r in cur.fetchall()]


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

@app.get("/health")
def health():
    conn = db(); cur = conn.cursor()
    cur.execute("SELECT COUNT(*) FROM weekly_sales")
    n = cur.fetchone()[0]
    cur.close(); conn.close()
    return {"status": "ok", "weekly_sales_rows": n}


# ---------------------------------------------------------------------------
# Weeks
# ---------------------------------------------------------------------------

@app.get("/weeks")
def list_weeks(limit: int = 50, offset: int = 0):
    conn = db(); cur = conn.cursor()
    cur.execute(
        """SELECT id, start_date, end_date, year
           FROM weeks
           ORDER BY start_date DESC
           LIMIT %s OFFSET %s""",
        (limit, offset),
    )
    out = rows_as_dicts(cur)
    cur.close(); conn.close()
    return out


@app.get("/weeks/latest")
def latest_week():
    conn = db(); cur = conn.cursor()
    cur.execute(
        """SELECT id, start_date, end_date, year
           FROM weeks ORDER BY start_date DESC LIMIT 1"""
    )
    row = cur.fetchone()
    cur.close(); conn.close()
    if not row:
        raise HTTPException(404, "no weeks in database")
    return {"id": row[0], "start_date": row[1], "end_date": row[2], "year": row[3]}


@app.get("/weeks/{week_id}")
def get_week(week_id: int):
    """Full ranking for a week, plus prev/next week IDs."""
    conn = db(); cur = conn.cursor(dictionary=True)

    cur.execute(
        "SELECT id, start_date, end_date, year FROM weeks WHERE id = %s",
        (week_id,),
    )
    week = cur.fetchone()
    if not week:
        cur.close(); conn.close()
        raise HTTPException(404, "week not found")

    # Neighbours
    cur.execute(
        "SELECT id FROM weeks WHERE start_date < %s ORDER BY start_date DESC LIMIT 1",
        (week["start_date"],),
    )
    prev = cur.fetchone()
    cur.execute(
        "SELECT id FROM weeks WHERE start_date > %s ORDER BY start_date ASC LIMIT 1",
        (week["start_date"],),
    )
    nxt = cur.fetchone()
    week["prev_week_id"] = prev["id"] if prev else None
    week["next_week_id"] = nxt["id"] if nxt else None

    # Sales
    cur.execute(
        """
        SELECT  ws.rank,
                ws.weekly_copies,
                ws.raw_title,
                s.id   AS series_id,
                s.name AS series_name,
                v.id   AS volume_id,
                v.volume_number,
                e.label AS edition_label,
                (
                    SELECT SUM(ws2.weekly_copies)
                    FROM weekly_sales ws2
                    JOIN editions e2 ON e2.id = ws2.edition_id
                    JOIN weeks    w2 ON w2.id = ws2.week_id
                    WHERE e2.volume_id = v.id
                      AND w2.start_date <= w.start_date
                ) AS cumulative_copies
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN series   s ON s.id = v.series_id
            JOIN weeks    w ON w.id = ws.week_id
        WHERE ws.week_id = %s
        ORDER BY ws.rank
        """,
        (week_id,),
    )
    sales = cur.fetchall()
    cur.close(); conn.close()
    return {"week": week, "sales": sales}


# ---------------------------------------------------------------------------
# Series search + detail
# ---------------------------------------------------------------------------

@app.get("/series")
def search_series(q: str = Query(..., min_length=1), limit: int = 20):
    """Search series by name, ranked by relevance."""
    conn = db(); cur = conn.cursor(dictionary=True)

    norm = q.lower().strip()
    norm_nospace = norm.replace(" ", "")
    exact = norm
    starts = f"{norm}%"
    contains = f"%{norm}%"
    contains_nospace = f"%{norm_nospace}%"

    cur.execute(
        """
        SELECT  s.id,
                s.name,
                COUNT(DISTINCT v.id)         AS volume_count,
                MIN(w.start_date)            AS first_seen,
                MAX(w.end_date)              AS last_seen,
                CASE
                  WHEN s.name_normalized = %s                        THEN 1
                  WHEN s.name_normalized LIKE %s                     THEN 2
                  WHEN REPLACE(s.name_normalized, ' ', '') LIKE %s   THEN 3
                  WHEN s.name_normalized LIKE %s                     THEN 4
                  ELSE 5
                END                          AS relevance,
                LENGTH(s.name)               AS name_len
        FROM series s
        LEFT JOIN volumes      v ON v.series_id = s.id
        LEFT JOIN editions     e ON e.volume_id = v.id
        LEFT JOIN weekly_sales ws ON ws.edition_id = e.id
        LEFT JOIN weeks        w ON w.id = ws.week_id
        WHERE s.name_normalized LIKE %s
           OR REPLACE(s.name_normalized, ' ', '') LIKE %s
        GROUP BY s.id, s.name, s.name_normalized
        ORDER BY relevance, name_len, s.name
        LIMIT %s
        """,
        (exact, starts, contains_nospace, contains, contains, contains_nospace, limit),
    )
    out = cur.fetchall()
    cur.close(); conn.close()
    return out


@app.get("/series/{series_id}")
def get_series(series_id: int):
    conn = db(); cur = conn.cursor(dictionary=True)

    cur.execute("SELECT id, name FROM series WHERE id = %s", (series_id,))
    series = cur.fetchone()
    if not series:
        cur.close(); conn.close()
        raise HTTPException(404, "series not found")

    cur.execute(
        """
        SELECT  v.id           AS volume_id,
                v.volume_number,
                COUNT(DISTINCT ws.week_id) AS weeks_tracked,
                SUM(ws.weekly_copies)      AS total_recorded,
                MIN(ws.rank)               AS peak_rank,
                MIN(w.start_date)          AS first_week,
                MAX(w.end_date)            AS last_week
        FROM volumes v
        LEFT JOIN editions     e  ON e.volume_id  = v.id
        LEFT JOIN weekly_sales ws ON ws.edition_id = e.id
        LEFT JOIN weeks        w  ON w.id = ws.week_id
        WHERE v.series_id = %s
        GROUP BY v.id, v.volume_number
        ORDER BY v.volume_number DESC
        """,
        (series_id,),
    )
    volumes = cur.fetchall()

    # Series-level summary
    cur.execute(
        """
        SELECT  COUNT(DISTINCT v.id)         AS volume_count,
                COUNT(DISTINCT ws.week_id)   AS weeks_tracked,
                SUM(ws.weekly_copies)        AS total_recorded,
                MIN(w.start_date)            AS first_week,
                MAX(w.end_date)              AS last_week,
                MIN(ws.rank)                 AS peak_rank
        FROM volumes v
        LEFT JOIN editions     e  ON e.volume_id  = v.id
        LEFT JOIN weekly_sales ws ON ws.edition_id = e.id
        LEFT JOIN weeks        w  ON w.id = ws.week_id
        WHERE v.series_id = %s
        """,
        (series_id,),
    )
    summary = cur.fetchone()

    # Fetch metadata (may not exist)
    cur.execute(
        """
        SELECT mal_id, title, title_english, title_japanese, type,
               genres, themes, demographics, authors, serializations,
               synopsis, image_url, score, members, match_score
        FROM series_metadata
        WHERE series_id = %s
        """,
        (series_id,),
    )
    metadata = cur.fetchone()

    cur.close(); conn.close()
    return {
        "series": series,
        "summary": summary,
        "volumes": volumes,
        "metadata": metadata,
    }


@app.get("/series/{series_id}/adaptations")
def get_series_adaptations(series_id: int):
    """Anime adaptations linked to a series."""
    conn = db(); cur = conn.cursor(dictionary=True)

    cur.execute("SELECT id FROM series WHERE id = %s", (series_id,))
    if not cur.fetchone():
        cur.close(); conn.close()
        raise HTTPException(404, "series not found")

    cur.execute(
        """
        SELECT  id,
                mal_id,
                title,
                title_english,
                type,
                aired_from,
                aired_to,
                year,
                season,
                episodes,
                studios,
                score,
                members,
                match_score
        FROM series_adaptations
        WHERE series_id = %s
        ORDER BY aired_from IS NULL, aired_from, year, title
        """,
        (series_id,),
    )
    out = cur.fetchall()
    cur.close(); conn.close()
    return out


@app.get("/series/{series_id}/impact")
def get_series_impact(series_id: int):
    """Compare eight complete sales weeks before and after the first adaptation."""
    conn = db(); cur = conn.cursor(dictionary=True)

    cur.execute("SELECT id FROM series WHERE id = %s", (series_id,))
    if not cur.fetchone():
        cur.close(); conn.close()
        raise HTTPException(404, "series not found")

    cur.execute(
        """
        SELECT id, title, title_english, type, aired_from, year, season
        FROM series_adaptations
        WHERE series_id = %s AND aired_from IS NOT NULL
        ORDER BY aired_from, id
        LIMIT 1
        """,
        (series_id,),
    )
    adaptation = cur.fetchone()
    if not adaptation:
        cur.close(); conn.close()
        return None

    cur.execute(
        """
        SELECT  w.start_date,
                SUM(ws.weekly_copies) AS total_copies
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN weeks    w ON w.id = ws.week_id
        WHERE v.series_id = %s
        GROUP BY w.id, w.start_date
        ORDER BY w.start_date
        """,
        (series_id,),
    )
    weekly = cur.fetchall()
    cur.close(); conn.close()

    event_date = adaptation["aired_from"]
    pre = [
        row for row in weekly
        if event_date - timedelta(days=56) <= row["start_date"] < event_date
    ]
    post = [
        row for row in weekly
        if event_date <= row["start_date"] < event_date + timedelta(days=56)
    ]

    def average(rows):
        if len(rows) < 8:
            return None
        return sum(row["total_copies"] for row in rows) / len(rows)

    pre_avg = average(pre)
    post_avg = average(post)
    absolute_boom = post_avg - pre_avg if pre_avg is not None and post_avg is not None else None
    percentage_boom = (
        absolute_boom / pre_avg * 100
        if absolute_boom is not None and pre_avg > 0
        else None
    )

    return {
        "adaptation": adaptation,
        "pre_avg": pre_avg,
        "post_avg": post_avg,
        "absolute_boom": absolute_boom,
        "percentage_boom": percentage_boom,
        "pre_weeks": len(pre),
        "post_weeks": len(post),
    }


@app.get("/series/{series_id}/sales")
def get_series_sales(series_id: int):
    """Aggregate weekly sales for a series across all its volumes."""
    conn = db(); cur = conn.cursor(dictionary=True)

    # Verify the series exists
    cur.execute("SELECT id FROM series WHERE id = %s", (series_id,))
    if not cur.fetchone():
        cur.close(); conn.close()
        raise HTTPException(404, "series not found")

    cur.execute(
        """
        SELECT  w.id              AS week_id,
                w.start_date,
                w.end_date,
                SUM(ws.weekly_copies) AS total_copies
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN weeks    w ON w.id = ws.week_id
        WHERE v.series_id = %s
        GROUP BY w.id, w.start_date, w.end_date
        ORDER BY w.start_date
        """,
        (series_id,),
    )
    out = cur.fetchall()
    cur.close(); conn.close()
    return out


@app.get("/series/{series_id}/sales-yearly")
def get_series_sales_yearly(series_id: int):
    """Yearly totals for a series — for series-vs-series comparison."""
    conn = db(); cur = conn.cursor(dictionary=True)
    cur.execute(
        """
        SELECT  YEAR(w.start_date) AS year,
                SUM(ws.weekly_copies) AS total_copies
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN weeks    w ON w.id = ws.week_id
        WHERE v.series_id = %s
        GROUP BY YEAR(w.start_date)
        ORDER BY year
        """,
        (series_id,),
    )
    out = cur.fetchall()
    cur.close(); conn.close()
    return out


# ---------------------------------------------------------------------------
# Volume search + detail
# ---------------------------------------------------------------------------

@app.get("/volumes/search")
def search_volumes(q: str = Query(..., min_length=1), limit: int = 20):
    """Search volumes. Query can be a series name, a volume number,
    or both ('one piece 113')."""
    conn = db(); cur = conn.cursor(dictionary=True)

    # Extract optional trailing number
    parts = q.strip().rsplit(" ", 1)
    if len(parts) == 2 and parts[1].isdigit():
        series_q = parts[0].lower()
        volume_q = int(parts[1])
        series_pattern = f"%{series_q}%"
        volume_clause = "AND v.volume_number = %s"
        params = [series_pattern, volume_q, limit]
    else:
        series_q = q.lower()
        series_pattern = f"%{series_q}%"
        volume_clause = ""
        params = [series_pattern, limit]

    sql = f"""
        SELECT  v.id   AS volume_id,
                v.volume_number,
                s.id   AS series_id,
                s.name AS series_name,
                SUM(ws.weekly_copies) AS total_recorded,
                MIN(w.start_date)     AS first_week
        FROM volumes v
        JOIN series s ON s.id = v.series_id
        LEFT JOIN editions     e  ON e.volume_id  = v.id
        LEFT JOIN weekly_sales ws ON ws.edition_id = e.id
        LEFT JOIN weeks        w  ON w.id = ws.week_id
        WHERE s.name_normalized LIKE %s
        {volume_clause}
        GROUP BY v.id, v.volume_number, s.id, s.name
        ORDER BY s.name, v.volume_number DESC
        LIMIT %s
    """
    cur.execute(sql, tuple(params))
    out = cur.fetchall()
    cur.close(); conn.close()
    return out


@app.get("/volumes/{volume_id}")
def get_volume(volume_id: int):
    conn = db(); cur = conn.cursor(dictionary=True)

    cur.execute(
        """
        SELECT v.id, v.volume_number, s.id AS series_id, s.name AS series_name
        FROM volumes v
        JOIN series s ON s.id = v.series_id
        WHERE v.id = %s
        """,
        (volume_id,),
    )
    volume = cur.fetchone()
    if not volume:
        cur.close(); conn.close()
        raise HTTPException(404, "volume not found")

    # Prev/next volume within the same series
    cur.execute(
        """
        SELECT id FROM volumes
        WHERE series_id = %s AND volume_number < %s
        ORDER BY volume_number DESC
        LIMIT 1
        """,
        (volume["series_id"], volume["volume_number"]),
    )
    prev_row = cur.fetchone()
    volume["prev_volume_id"] = prev_row["id"] if prev_row else None

    cur.execute(
        """
        SELECT id FROM volumes
        WHERE series_id = %s AND volume_number > %s
        ORDER BY volume_number ASC
        LIMIT 1
        """,
        (volume["series_id"], volume["volume_number"]),
    )
    next_row = cur.fetchone()
    volume["next_volume_id"] = next_row["id"] if next_row else None

    # Weekly totals across all editions
    cur.execute(
        """
        SELECT  w.id           AS week_id,
                w.start_date,
                w.end_date,
                SUM(ws.weekly_copies) AS weekly_copies,
                MIN(ws.rank)          AS best_rank
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN weeks    w ON w.id = ws.week_id
        WHERE e.volume_id = %s
        GROUP BY w.id, w.start_date, w.end_date
        ORDER BY w.start_date
        """,
        (volume_id,),
    )
    weekly_sales = cur.fetchall()

    # Editions breakdown
    cur.execute(
        """
        SELECT  e.id AS edition_id,
                e.label,
                COUNT(DISTINCT ws.week_id) AS weeks_tracked,
                SUM(ws.weekly_copies)      AS total_recorded,
                MIN(w.start_date)          AS first_week,
                MAX(w.end_date)            AS last_week
        FROM editions e
        LEFT JOIN weekly_sales ws ON ws.edition_id = e.id
        LEFT JOIN weeks        w  ON w.id = ws.week_id
        WHERE e.volume_id = %s
        GROUP BY e.id, e.label
        """,
        (volume_id,),
    )
    editions = cur.fetchall()

    # Summary
    cur.execute(
        """
        SELECT  SUM(ws.weekly_copies)      AS total_recorded,
                COUNT(DISTINCT ws.week_id) AS weeks_tracked,
                MIN(ws.rank)               AS peak_rank,
                MIN(w.start_date)          AS first_week,
                MAX(w.end_date)            AS last_week
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN weeks    w ON w.id = ws.week_id
        WHERE e.volume_id = %s
        """,
        (volume_id,),
    )
    summary = cur.fetchone()

    cur.close(); conn.close()
    return {
        "volume": volume,
        "summary": summary,
        "weekly_sales": weekly_sales,
        "editions": editions,
    }


@app.get("/stats")
def get_stats():
    """Site-wide statistics, yearly totals, and all-time records."""
    conn = db(); cur = conn.cursor(dictionary=True)

    # ---- Totals ----
    cur.execute("SELECT COUNT(*) AS n FROM weekly_sales")
    sales_rows = cur.fetchone()["n"]

    cur.execute("SELECT COUNT(*) AS n FROM volumes")
    volume_count = cur.fetchone()["n"]

    cur.execute("SELECT COUNT(*) AS n FROM series")
    series_count = cur.fetchone()["n"]

    cur.execute("SELECT COUNT(*) AS n FROM weeks")
    week_count = cur.fetchone()["n"]

    cur.execute("SELECT SUM(weekly_copies) AS n FROM weekly_sales")
    total_copies = cur.fetchone()["n"] or 0

    cur.execute("SELECT MIN(start_date) AS lo, MAX(end_date) AS hi FROM weeks")
    rng = cur.fetchone()

    totals = {
        "sales_rows": sales_rows,
        "volumes": volume_count,
        "series": series_count,
        "weeks": week_count,
        "total_copies": total_copies,
        "first_week": str(rng["lo"]) if rng["lo"] else None,
        "last_week": str(rng["hi"]) if rng["hi"] else None,
    }

    # ---- Yearly ----
    cur.execute(
        """
        SELECT  YEAR(w.start_date) AS year,
                SUM(ws.weekly_copies) AS total_copies,
                COUNT(DISTINCT v.series_id) AS series_count,
                COUNT(DISTINCT w.id) AS weeks
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN weeks    w ON w.id = ws.week_id
        GROUP BY YEAR(w.start_date)
        ORDER BY year
        """
    )
    yearly = cur.fetchall()

    # ---- Records ----

    # Biggest debut (highest first-week sales of any volume)
    cur.execute(
        """
        WITH first_weeks AS (
            SELECT e.volume_id, MIN(w.start_date) AS first_date
            FROM weekly_sales ws
            JOIN editions e ON e.id = ws.edition_id
            JOIN weeks    w ON w.id = ws.week_id
            GROUP BY e.volume_id
        )
        SELECT  s.id   AS series_id,
                s.name AS series_name,
                v.id   AS volume_id,
                v.volume_number,
                w.start_date,
                SUM(ws.weekly_copies) AS first_week_copies
        FROM first_weeks fw
        JOIN volumes  v  ON v.id = fw.volume_id
        JOIN series   s  ON s.id = v.series_id
        JOIN editions e  ON e.volume_id = v.id
        JOIN weekly_sales ws ON ws.edition_id = e.id
        JOIN weeks    w  ON w.id = ws.week_id
        WHERE w.start_date = fw.first_date
        GROUP BY s.id, s.name, v.id, v.volume_number, w.start_date
        ORDER BY first_week_copies DESC
        LIMIT 1
        """
    )
    biggest_debut = cur.fetchone()

    # Biggest single week
    cur.execute(
        """
        SELECT  s.id   AS series_id,
                s.name AS series_name,
                v.id   AS volume_id,
                v.volume_number,
                w.start_date,
                ws.weekly_copies
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN series   s ON s.id = v.series_id
        JOIN weeks    w ON w.id = ws.week_id
        ORDER BY ws.weekly_copies DESC
        LIMIT 1
        """
    )
    biggest_week = cur.fetchone()

    # Biggest series by total copies
    cur.execute(
        """
        SELECT  s.id AS series_id,
                s.name AS series_name,
                COUNT(DISTINCT v.id) AS volume_count,
                SUM(ws.weekly_copies) AS total_copies
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN series   s ON s.id = v.series_id
        GROUP BY s.id, s.name
        ORDER BY total_copies DESC
        LIMIT 1
        """
    )
    biggest_series = cur.fetchone()

    # Longest charting volume
    cur.execute(
        """
        SELECT  s.id AS series_id,
                s.name AS series_name,
                v.id AS volume_id,
                v.volume_number,
                COUNT(DISTINCT ws.week_id) AS weeks_tracked
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN series   s ON s.id = v.series_id
        GROUP BY s.id, s.name, v.id, v.volume_number
        ORDER BY weeks_tracked DESC
        LIMIT 1
        """
    )
    longest_charting = cur.fetchone()

    # Biggest year
    biggest_year = max(yearly, key=lambda y: y["total_copies"]) if yearly else None

    records = {
        "biggest_debut": biggest_debut,
        "biggest_week": biggest_week,
        "biggest_series": biggest_series,
        "longest_charting": longest_charting,
        "biggest_year": biggest_year,
    }

    cur.close(); conn.close()
    return {"totals": totals, "yearly": yearly, "records": records}


# ---------------------------------------------------------------------------
# Leaderboards
# ---------------------------------------------------------------------------

@app.get("/leaderboards/top-volumes")
def top_volumes(limit: int = 50, year: Optional[int] = None):
    """Top volumes by total recorded sales."""
    conn = db(); cur = conn.cursor(dictionary=True)
    where = ""
    params = []
    if year is not None:
        where = "AND YEAR(w.start_date) = %s"
        params.append(year)
    params.append(limit)

    cur.execute(
        f"""
        SELECT  s.name AS series_name,
                v.volume_number,
                s.id   AS series_id,
                v.id   AS volume_id,
                SUM(ws.weekly_copies) AS total_recorded
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN series   s ON s.id = v.series_id
        JOIN weeks    w ON w.id = ws.week_id
        WHERE 1=1 {where}
        GROUP BY s.id, s.name, v.id, v.volume_number
        ORDER BY total_recorded DESC
        LIMIT %s
        """,
        tuple(params),
    )
    out = cur.fetchall()
    cur.close(); conn.close()
    return out


@app.get("/leaderboards/biggest-weeks")
def biggest_weeks(limit: int = 50, year: Optional[int] = None):
    """Highest single-week sales ever (or in a given calendar year)."""
    conn = db(); cur = conn.cursor(dictionary=True)
    where = ""
    params = []
    if year is not None:
        where = "AND YEAR(w.start_date) = %s"
        params.append(year)
    params.append(limit)

    cur.execute(
        f"""
        SELECT  ws.weekly_copies,
                ws.rank,
                w.start_date,
                s.name AS series_name,
                v.volume_number,
                v.id   AS volume_id,
                s.id   AS series_id
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN series   s ON s.id = v.series_id
        JOIN weeks    w ON w.id = ws.week_id
        WHERE 1=1 {where}
        ORDER BY ws.weekly_copies DESC
        LIMIT %s
        """,
        tuple(params),
    )
    out = cur.fetchall()
    cur.close(); conn.close()
    return out


@app.get("/leaderboards/longest-charting")
def longest_charting(limit: int = 50, year: Optional[int] = None):
    """Volumes with the most weeks tracked."""
    conn = db(); cur = conn.cursor(dictionary=True)
    where = ""
    params = []
    if year is not None:
        where = "AND YEAR(w.start_date) = %s"
        params.append(year)
    params.append(limit)

    cur.execute(
        f"""
        SELECT  s.name AS series_name,
                v.volume_number,
                s.id   AS series_id,
                v.id   AS volume_id,
                COUNT(DISTINCT ws.week_id) AS weeks_tracked,
                SUM(ws.weekly_copies)      AS total_recorded
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN series   s ON s.id = v.series_id
        JOIN weeks    w ON w.id = ws.week_id
        WHERE 1=1 {where}
        GROUP BY s.id, s.name, v.id, v.volume_number
        ORDER BY weeks_tracked DESC, total_recorded DESC
        LIMIT %s
        """,
        tuple(params),
    )
    out = cur.fetchall()
    cur.close(); conn.close()
    return out


@app.get("/leaderboards/first-weeks")
def first_weeks(limit: int = 50, year: Optional[int] = None):
    """Biggest first-week sales per volume (debut week)."""
    conn = db(); cur = conn.cursor(dictionary=True)
    where = ""
    params = []
    if year is not None:
        where = "AND YEAR(w.start_date) = %s"
        params.append(year)
    params.append(limit)

    cur.execute(
        f"""
        WITH first_weeks AS (
            SELECT  e.volume_id,
                    MIN(w.start_date) AS first_week_date
            FROM weekly_sales ws
            JOIN editions e ON e.id = ws.edition_id
            JOIN weeks    w ON w.id = ws.week_id
            GROUP BY e.volume_id
        )
        SELECT  s.name AS series_name,
                v.volume_number,
                s.id   AS series_id,
                v.id   AS volume_id,
                w.start_date,
                w.end_date,
                SUM(ws.weekly_copies) AS first_week_copies,
                MIN(ws.rank)          AS first_week_rank
        FROM first_weeks fw
        JOIN volumes  v  ON v.id = fw.volume_id
        JOIN series   s  ON s.id = v.series_id
        JOIN editions e  ON e.volume_id = v.id
        JOIN weekly_sales ws ON ws.edition_id = e.id
        JOIN weeks    w  ON w.id = ws.week_id
        WHERE w.start_date = fw.first_week_date {where}
        GROUP BY s.id, s.name, v.id, v.volume_number, w.id, w.start_date, w.end_date
        ORDER BY first_week_copies DESC
        LIMIT %s
        """,
        tuple(params),
    )
    out = cur.fetchall()
    cur.close(); conn.close()
    return out


@app.get("/leaderboards/top-series")
def top_series(limit: int = 50, year: Optional[int] = None, sort: str = "total"):
    """
    Top series by total or average sales.
    sort='total'   -> order by SUM(weekly_copies)
    sort='average' -> order by SUM(weekly_copies) / COUNT(DISTINCT volume)
    """
    if sort not in ("total", "average"):
        sort = "total"

    conn = db(); cur = conn.cursor(dictionary=True)
    where = ""
    params = []
    if year is not None:
        where = "AND YEAR(w.start_date) = %s"
        params.append(year)
    params.append(limit)

    order_clause = (
        "total_recorded DESC"
        if sort == "total"
        else "average_per_volume DESC"
    )

    cur.execute(
        f"""
        SELECT  s.id              AS series_id,
                s.name            AS series_name,
                COUNT(DISTINCT v.id) AS volume_count,
                SUM(ws.weekly_copies) AS total_recorded,
                ROUND(SUM(ws.weekly_copies) / COUNT(DISTINCT v.id)) AS average_per_volume
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN series   s ON s.id = v.series_id
        JOIN weeks    w ON w.id = ws.week_id
        WHERE 1=1 {where}
        GROUP BY s.id, s.name
        ORDER BY {order_clause}
        LIMIT %s
        """,
        tuple(params),
    )
    out = cur.fetchall()
    cur.close(); conn.close()
    return out


# ---------------------------------------------------------------------------
# Run
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)