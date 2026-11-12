"""
Read-only API for the manga sales database.
Run:  python api.py
Docs: http://localhost:8000/docs
"""

from datetime import timedelta
from math import log10
import re
from statistics import median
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

_schema_ready = False

def sum_recorded(values):
    present = [value for value in values if value is not None]
    return sum(present) if present else None


def normalize_studio(value):
    return re.sub(r"\s+", " ", (value or "").strip()).casefold()


def studio_tokens(value):
    seen = set()
    for token in (value or "").split("|"):
        display = re.sub(r"\s+", " ", token).strip()
        normalized = normalize_studio(display)
        if display and normalized not in seen:
            seen.add(normalized)
            yield display, normalized

app = FastAPI(title="Manga Sales API", version="1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def db():
    global _schema_ready
    conn = mysql.connector.connect(**DB_CONFIG)
    if not _schema_ready:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT COUNT(*)
            FROM information_schema.columns
            WHERE table_schema = %s
              AND table_name = 'series_metadata'
              AND column_name = 'image_url'
            """,
            (DB_CONFIG["database"],),
        )
        if cur.fetchone()[0] == 0:
            cur.execute(
                "ALTER TABLE series_metadata ADD COLUMN image_url VARCHAR(512)"
            )
            conn.commit()
        cur.close()
        _schema_ready = True
    return conn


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
                sm.image_url,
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
        LEFT JOIN series_metadata sm ON sm.series_id = s.id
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


@app.get("/series/{series_id}/percentiles")
def get_series_percentiles(series_id: int):
    """MAL and Oricon sales ranks for one series among comparable series."""
    conn = db(); cur = conn.cursor(dictionary=True)
    cur.execute(
        """
        SELECT  s.id AS series_id,
                sm.score AS mal_score,
                sm.members AS mal_members,
                COUNT(DISTINCT v.id) AS volume_count,
                SUM(ws.weekly_copies) AS total_copies
        FROM series s
        LEFT JOIN series_metadata sm ON sm.series_id = s.id
        LEFT JOIN volumes v ON v.series_id = s.id
        LEFT JOIN editions e ON e.volume_id = v.id
        LEFT JOIN weekly_sales ws ON ws.edition_id = e.id
        GROUP BY s.id, sm.score, sm.members
        HAVING sm.score IS NOT NULL AND total_copies > 0
        """
    )
    rows = cur.fetchall()
    cur.close(); conn.close()

    target = next((row for row in rows if row["series_id"] == series_id), None)
    if not target:
        return None

    total_series = len(rows)
    for row in rows:
        row["average_per_volume"] = float(row["total_copies"]) / row["volume_count"]
    mal_rank = 1 + sum(float(row["mal_score"]) > float(target["mal_score"]) for row in rows)
    sales_rank = 1 + sum(
        row["average_per_volume"] > target["average_per_volume"]
        for row in rows
    )
    target["mal_rank"] = mal_rank
    target["sales_rank"] = sales_rank
    target["total_series"] = total_series
    target["mal_top_percent"] = round(mal_rank / total_series * 100, 1)
    target["sales_top_percent"] = round(sales_rank / total_series * 100, 1)
    return target


@app.get("/series/{series_id}/similar")
def get_similar_series(series_id: int, limit: int = 5):
    """Find series with overlapping genres, themes, and demographics."""
    conn = db(); cur = conn.cursor(dictionary=True)
    cur.execute(
        """
        SELECT s.id, s.name, sm.score, sm.genres, sm.themes, sm.demographics
        FROM series s
        JOIN series_metadata sm ON sm.series_id = s.id
        WHERE s.id = %s
        """,
        (series_id,),
    )
    target = cur.fetchone()
    if not target:
        cur.close(); conn.close()
        return []

    cur.execute(
        """
        SELECT s.id, s.name, sm.score, sm.genres, sm.themes, sm.demographics
        FROM series s
        JOIN series_metadata sm ON sm.series_id = s.id
        WHERE s.id <> %s
        """,
        (series_id,),
    )
    candidates = cur.fetchall()
    cur.close(); conn.close()

    def tokens(value):
        return {part.strip().lower() for part in (value or "").split("|") if part.strip()}

    target_tags = set().union(
        tokens(target["genres"]),
        tokens(target["themes"]),
        tokens(target["demographics"]),
    )
    scored = []
    for candidate in candidates:
        candidate_tags = set().union(
            tokens(candidate["genres"]),
            tokens(candidate["themes"]),
            tokens(candidate["demographics"]),
        )
        overlap = len(target_tags & candidate_tags)
        union = len(target_tags | candidate_tags)
        similarity = overlap / union if union else 0
        score_gap = abs(float(candidate["score"] or 0) - float(target["score"] or 0))
        scored.append((similarity, -score_gap, overlap, candidate))

    scored.sort(key=lambda item: (item[0], item[1], item[2]), reverse=True)
    result = []
    for similarity, _, overlap, candidate in scored[:limit]:
        candidate["tag_overlap"] = overlap
        candidate["similarity"] = round(similarity, 3)
        result.append(candidate)
    return result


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
        SELECT v.id, v.volume_number, s.id AS series_id, s.name AS series_name,
               sm.image_url
        FROM volumes v
        JOIN series s ON s.id = v.series_id
        LEFT JOIN series_metadata sm ON sm.series_id = s.id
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

    cur.execute(
        """
        SELECT id, title, title_english, type, aired_from, aired_to, year, season
        FROM series_adaptations
        WHERE series_id = %s AND aired_from IS NOT NULL
        ORDER BY aired_from, id
        """,
        (volume["series_id"],),
    )
    adaptations = cur.fetchall()

    cur.close(); conn.close()
    return {
        "volume": volume,
        "summary": summary,
        "weekly_sales": weekly_sales,
        "editions": editions,
        "adaptations": adaptations,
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
        LEFT JOIN series_metadata sm ON sm.series_id = s.id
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


@app.get("/year/{year}")
def get_year_summary(year: int):
    """Top yearly manga sales for a calendar year."""
    conn = db(); cur = conn.cursor(dictionary=True)

    cur.execute(
        """
        SELECT  s.name AS series_name,
                v.volume_number,
                v.id AS volume_id,
                s.id AS series_id,
                SUM(ws.weekly_copies) AS total_recorded
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes v ON v.id = e.volume_id
        JOIN series s ON s.id = v.series_id
        JOIN weeks w ON w.id = ws.week_id
        WHERE YEAR(w.start_date) = %s
        GROUP BY s.id, s.name, v.id, v.volume_number
        ORDER BY total_recorded DESC
        LIMIT 20
        """,
        (year,),
    )
    top_volumes = cur.fetchall()

    cur.execute(
        """
        SELECT  s.id AS series_id,
                s.name AS series_name,
                COUNT(DISTINCT v.id) AS volume_count,
                SUM(ws.weekly_copies) AS total_recorded
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes v ON v.id = e.volume_id
        JOIN series s ON s.id = v.series_id
        JOIN weeks w ON w.id = ws.week_id
        WHERE YEAR(w.start_date) = %s
        GROUP BY s.id, s.name
        ORDER BY total_recorded DESC
        LIMIT 20
        """,
        (year,),
    )
    top_series = cur.fetchall()

    cur.execute(
        """
        SELECT  ws.weekly_copies,
                ws.rank,
                w.id AS week_id,
                w.start_date,
                w.end_date,
                s.name AS series_name,
                v.volume_number,
                v.id AS volume_id,
                s.id AS series_id
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes v ON v.id = e.volume_id
        JOIN series s ON s.id = v.series_id
        JOIN weeks w ON w.id = ws.week_id
        WHERE YEAR(w.start_date) = %s
        ORDER BY ws.weekly_copies DESC
        LIMIT 20
        """,
        (year,),
    )
    biggest_weeks = cur.fetchall()

    cur.close(); conn.close()
    return {
        "year": year,
        "top_volumes": top_volumes,
        "top_series": top_series,
        "biggest_weeks": biggest_weeks,
    }


@app.get("/leaderboards/mal-gap")
def mal_gap(limit: int = 20):
    """MAL score versus total Oricon sales, ranked by regression residual."""
    conn = db(); cur = conn.cursor(dictionary=True)
    cur.execute(
        """
        SELECT  s.id AS series_id,
                s.name AS series_name,
                sm.score AS mal_score,
                sm.members AS mal_members,
                sm.image_url,
                SUM(ws.weekly_copies) AS total_copies,
                COUNT(DISTINCT v.id) AS volume_count,
                MIN(w.start_date) AS first_week
        FROM series_metadata sm
        JOIN series s ON s.id = sm.series_id
        JOIN volumes v ON v.series_id = s.id
        JOIN editions e ON e.volume_id = v.id
        JOIN weekly_sales ws ON ws.edition_id = e.id
        JOIN weeks w ON w.id = ws.week_id
        WHERE sm.score IS NOT NULL
        GROUP BY s.id, s.name, sm.score, sm.members, sm.image_url
        HAVING total_copies > 0
        """
    )
    rows = cur.fetchall()
    cur.close(); conn.close()

    if len(rows) < 2:
        return {"scatter": rows, "acclaimed_ignored": [], "massive_meh": []}

    points = [(float(row["mal_score"]), log10(float(row["total_copies"]))) for row in rows]
    mean_x = sum(point[0] for point in points) / len(points)
    mean_y = sum(point[1] for point in points) / len(points)
    denominator = sum((x - mean_x) ** 2 for x, _ in points)
    slope = sum((x - mean_x) * (y - mean_y) for x, y in points) / denominator if denominator else 0
    intercept = mean_y - slope * mean_x

    for row in rows:
        actual = log10(float(row["total_copies"]))
        expected = intercept + slope * float(row["mal_score"])
        row["residual"] = round(actual - expected, 4)

    rows.sort(key=lambda row: row["residual"])
    acclaimed_ignored = rows[:limit]
    massive_meh = list(reversed(rows[-limit:]))
    return {
        "scatter": rows,
        "acclaimed_ignored": acclaimed_ignored,
        "massive_meh": massive_meh,
    }


@app.get("/insights/adaptation-boost")
def adaptation_boost(
    limit: int = 30,
    adaptation_type: Optional[str] = None,
    studio: Optional[str] = None,
    year_from: Optional[int] = None,
    year_to: Optional[int] = None,
    mal_min: Optional[float] = None,
    mal_max: Optional[float] = None,
    genre: Optional[str] = None,
):
    """Median weekly sales around the first anime adaptation event."""
    conn = db(); cur = conn.cursor(dictionary=True)
    clauses = ["sa.aired_from IS NOT NULL"]
    params = []
    if adaptation_type:
        clauses.append("sa.type = %s")
        params.append(adaptation_type)
    if studio:
        clauses.append("sa.studios LIKE %s")
        params.append(f"%{studio}%")
    if year_from is not None:
        clauses.append("YEAR(sa.aired_from) >= %s")
        params.append(year_from)
    if year_to is not None:
        clauses.append("YEAR(sa.aired_from) <= %s")
        params.append(year_to)
    if mal_min is not None:
        clauses.append("sm.score >= %s")
        params.append(mal_min)
    if mal_max is not None:
        clauses.append("sm.score <= %s")
        params.append(mal_max)
    if genre:
        clauses.append("sm.genres LIKE %s")
        params.append(f"%{genre}%")

    cur.execute(
        f"""
        SELECT  sa.series_id,
                s.name AS series_name,
                sa.title,
                sa.type,
                sa.studios,
                sa.aired_from,
                sm.score AS mal_score,
                sa.image_url AS adaptation_image_url
        FROM series_adaptations sa
        JOIN series s ON s.id = sa.series_id
        LEFT JOIN series_metadata sm ON sm.series_id = sa.series_id
        WHERE {' AND '.join(clauses)}
        ORDER BY sa.series_id, sa.aired_from, sa.id
        """,
        tuple(params),
    )
    adaptation_rows = cur.fetchall()
    series_ids = sorted({row["series_id"] for row in adaptation_rows})
    sales_by_series = {series_id: [] for series_id in series_ids}
    if series_ids:
        placeholders = ",".join(["%s"] * len(series_ids))
        cur.execute(
            f"""
            SELECT  v.series_id,
                    w.start_date,
                    SUM(ws.weekly_copies) AS total_copies
            FROM weekly_sales ws
            JOIN editions e ON e.id = ws.edition_id
            JOIN volumes v ON v.id = e.volume_id
            JOIN weeks w ON w.id = ws.week_id
            WHERE v.series_id IN ({placeholders})
            GROUP BY v.series_id, w.id, w.start_date
            ORDER BY v.series_id, w.start_date
            """,
            tuple(series_ids),
        )
        for row in cur.fetchall():
            sales_by_series[row["series_id"]].append(row)
    cur.close(); conn.close()

    first_events = {}
    for row in adaptation_rows:
        first_events.setdefault(row["series_id"], row)

    def median(values):
        values = sorted(values)
        if not values:
            return None
        middle = len(values) // 2
        if len(values) % 2:
            return values[middle]
        return (values[middle - 1] + values[middle]) / 2

    lifts = []
    curve_values = {offset: [] for offset in range(-12, 13)}
    for series_id, event in first_events.items():
        weekly = sales_by_series.get(series_id, [])
        event_date = event["aired_from"]
        split = next((i for i, row in enumerate(weekly) if row["start_date"] >= event_date), len(weekly))
        pre = weekly[max(0, split - 12):split]
        immediate_post = weekly[split:split + 12]
        post_candidates = [
            weekly[start:start + 12]
            for start in range(split, min(len(weekly) - 11, split + 53))
        ]
        if len(pre) < 12 or len(immediate_post) < 12 or not post_candidates:
            continue
        pre_avg = sum(row["total_copies"] for row in pre) / 12
        immediate_post_avg = sum(row["total_copies"] for row in immediate_post) / 12
        post = max(
            post_candidates,
            key=lambda rows: sum(row["total_copies"] for row in rows) / 12,
        )
        post_avg = sum(row["total_copies"] for row in post) / 12
        absolute_boom = post_avg - pre_avg
        percentage_boom = absolute_boom / pre_avg * 100 if pre_avg > 0 else None
        immediate_absolute_boom = immediate_post_avg - pre_avg
        immediate_percentage_boom = immediate_absolute_boom / pre_avg * 100 if pre_avg > 0 else None
        if percentage_boom is None:
            continue
        for index, row in enumerate(pre):
            curve_values[index - 12].append(row["total_copies"])
        for index, row in enumerate(post):
            curve_values[index].append(row["total_copies"])
        lifts.append({
            "series_id": series_id,
            "series_name": event["series_name"],
            "adaptation_title": event["title"],
            "adaptation_type": event["type"],
            "adaptation_image_url": event["adaptation_image_url"],
            "studios": event["studios"],
            "aired_from": event["aired_from"],
            "mal_score": event["mal_score"],
            "pre_avg": round(pre_avg, 2),
            "immediate_post_avg": round(immediate_post_avg, 2),
            "immediate_percentage_boom": round(immediate_percentage_boom, 2),
            "post_avg": round(post_avg, 2),
            "post_start": post[0]["start_date"],
            "absolute_boom": round(absolute_boom, 2),
            "percentage_boom": round(percentage_boom, 2),
        })

    lifts.sort(key=lambda row: row["percentage_boom"], reverse=True)
    curve = [
        {"offset": offset, "copies": median(curve_values[offset])}
        for offset in range(-12, 13)
        if curve_values[offset]
    ]
    return {
        "curve": curve,
        "top": lifts[:limit],
        "bottom": list(reversed(lifts[-limit:])),
        "series_count": len(lifts),
    }


@app.get("/leaderboards/adaptation-boost")
def leaderboard_adaptation_boost(limit: int = 50):
    """Series with the strongest peak sales lift after adaptation."""
    return adaptation_boost(limit=limit)["top"]


@app.get("/leaderboards/critics-vs-sales")
def leaderboard_critics_vs_sales(limit: int = 50):
    """MAL-versus-sales gap leaderboards."""
    result = mal_gap(limit=limit)
    massive_meh = [
        row for row in result["massive_meh"]
        if float(row["mal_score"]) < 7.5
    ]
    acclaimed_ignored = [
        row for row in result["acclaimed_ignored"]
        if row["first_week"] is None or str(row["first_week"]) > "2008-06-30"
    ]
    return {
        "acclaimed_ignored": acclaimed_ignored,
        "massive_meh": massive_meh,
    }


@app.get("/stats/genres")
def stats_genres():
    """Aggregate sales and adaptation coverage by metadata genre."""
    conn = db(); cur = conn.cursor(dictionary=True)
    cur.execute(
        """
        SELECT  s.id AS series_id,
                sm.genres,
                sm.score AS mal_score,
                w.start_date,
                SUM(ws.weekly_copies) AS weekly_copies,
                EXISTS(
                    SELECT 1 FROM series_adaptations sa
                    WHERE sa.series_id = s.id
                ) AS adapted
        FROM series s
        JOIN series_metadata sm ON sm.series_id = s.id
        LEFT JOIN volumes v ON v.series_id = s.id
        LEFT JOIN editions e ON e.volume_id = v.id
        LEFT JOIN weekly_sales ws ON ws.edition_id = e.id
        LEFT JOIN weeks w ON w.id = ws.week_id
        GROUP BY s.id, sm.genres, w.id, w.start_date
        """
    )
    rows = cur.fetchall()
    cur.close(); conn.close()
    series = {}
    for row in rows:
        item = series.setdefault(
            row["series_id"],
            {
                "genres": row["genres"],
                "mal_score": row["mal_score"],
                "adapted": int(row["adapted"] or 0),
                "weeks": [],
            },
        )
        item["weeks"].append((row["start_date"], row["weekly_copies"] or 0))

    series_rows = []
    for item in series.values():
        weeks = sorted(item["weeks"], key=lambda value: value[0])
        total = sum(value for _, value in weeks)
        series_rows.append(
            {
                "genres": item["genres"],
                "mal_score": item["mal_score"],
                "adapted": item["adapted"],
                "total_copies": total,
                "weeks_tracked": len(weeks),
                "debut_copies": weeks[0][1] if weeks else 0,
            }
        )

    all_totals = sorted(row["total_copies"] for row in series_rows)
    success_cutoff = (
        all_totals[max(0, int(len(all_totals) * 0.75) - 1)]
        if all_totals
        else 0
    )
    groups = {}
    for row in series_rows:
        genres = [g.strip() for g in (row["genres"] or "").split("|") if g.strip()]
        for genre in genres:
            group = groups.setdefault(genre, [])
            group.append(row)
    return [
        {
            "genre": genre,
            "series_count": len(group),
            "avg_mal_score": round(
                sum(r["mal_score"] for r in group if r["mal_score"] is not None)
                / len([r for r in group if r["mal_score"] is not None]),
                2,
            ) if any(r["mal_score"] is not None for r in group) else None,
            "median_copies": round(median([r["total_copies"] for r in group]), 2),
            "avg_debut": round(sum(r["debut_copies"] for r in group) / len(group), 2),
            "median_weeks": median([r["weeks_tracked"] for r in group]),
            "adapted_percent": round(sum(r["adapted"] for r in group) / len(group) * 100, 1),
            "success_percent": round(
                sum(r["total_copies"] >= success_cutoff for r in group) / len(group) * 100,
                1,
            ),
        }
        for genre, group in sorted(
            groups.items(),
            key=lambda item: median([r["total_copies"] for r in item[1]]),
            reverse=True,
        )
    ]


@app.get("/stats/studios")
def stats_studios():
    """Aggregate adaptation counts, MAL scores, and connected manga sales by studio."""
    conn = db(); cur = conn.cursor(dictionary=True)
    cur.execute(
        """
        SELECT sa.id AS adaptation_id, sa.mal_id, sa.studios, sa.series_id,
               sm.score AS mal_score, sm.genres, sales.total_copies
        FROM series_adaptations sa
        LEFT JOIN series_metadata sm ON sm.series_id = sa.series_id
        LEFT JOIN (
            SELECT v.series_id, SUM(ws.weekly_copies) AS total_copies
            FROM weekly_sales ws
            JOIN editions e ON e.id = ws.edition_id
            JOIN volumes v ON v.id = e.volume_id
            GROUP BY v.series_id
        ) sales ON sales.series_id = sa.series_id
        WHERE sa.studios IS NOT NULL AND sa.studios <> ''
        """
    )
    rows = cur.fetchall()
    cur.close(); conn.close()
    totals = sorted((row["total_copies"] or 0) for row in rows)
    success_cutoff = (
        totals[max(0, int(len(totals) * 0.75) - 1)]
        if totals
        else 0
    )
    groups = {}
    for row in rows:
        for studio, normalized in studio_tokens(row["studios"]):
            group = groups.setdefault(
                normalized,
                {"studio": studio, "rows": [], "mal_ids": set(), "series_ids": set()},
            )
            group["rows"].append(row)
            group["series_ids"].add(row["series_id"])
            group["mal_ids"].add(
                row["mal_id"] if row["mal_id"] is not None else f"id:{row['adaptation_id']}"
            )
    output = []
    for group in groups.values():
        studio_rows = group["rows"]
        series_rows = {}
        for row in studio_rows:
            series_rows.setdefault(row["series_id"], row)
        successful = [row for row in series_rows.values() if (row["total_copies"] or 0) >= success_cutoff]
        genre_counts = {}
        for row in successful:
            for genre in [g.strip() for g in (row["genres"] or "").split("|") if g.strip()]:
                genre_counts[genre] = genre_counts.get(genre, 0) + 1
        top_genres = [
            genre
            for genre, _ in sorted(
                genre_counts.items(), key=lambda item: item[1], reverse=True
            )[:3]
        ]
        scores = [float(row["mal_score"]) for row in series_rows.values() if row["mal_score"] is not None]
        output.append(
            {
                "studio": group["studio"],
                "adaptation_count": len(group["mal_ids"]),
                "series_count": len(group["series_ids"]),
                "successful_count": len(successful),
                "success_percent": round(len(successful) / len(series_rows) * 100, 1),
                "median_mal_score": round(float(median(scores)), 2) if scores else None,
                "total_copies": sum((row["total_copies"] or 0) for row in series_rows.values()),
                "successful_genres": ", ".join(top_genres) if top_genres else "—",
            }
        )
    return sorted(
        output,
        key=lambda row: (
            row["adaptation_count"],
            row["series_count"],
            row["total_copies"],
            row["studio"].lower(),
        ),
        reverse=True,
    )


@app.get("/stats/adaptation-rate")
def stats_adaptation_rate():
    """Anime adaptation rate by demographic."""
    conn = db(); cur = conn.cursor(dictionary=True)
    cur.execute(
        """
        SELECT sm.demographics,
               EXISTS(
                   SELECT 1 FROM series_adaptations sa
                   WHERE sa.series_id = sm.series_id
               ) AS adapted
        FROM series_metadata sm
        WHERE sm.demographics IS NOT NULL AND sm.demographics <> ''
        """
    )
    rows = cur.fetchall()
    cur.close(); conn.close()
    groups = {}
    for row in rows:
        for demographic in [d.strip() for d in row["demographics"].split("|") if d.strip()]:
            group = groups.setdefault(demographic, {"total": 0, "adapted": 0})
            group["total"] += 1
            group["adapted"] += int(row["adapted"] or 0)
    return [
        {
            "demographic": demographic,
            "series_count": group["total"],
            "adapted_count": group["adapted"],
            "adaptation_percent": round(group["adapted"] / group["total"] * 100, 1),
        }
        for demographic, group in groups.items()
    ]


@app.get("/genres")
def list_genres():
    return stats_genres()


@app.get("/genres/{genre}")
def get_genre(genre: str):
    conn = db(); cur = conn.cursor(dictionary=True)
    cur.execute(
        """
        SELECT s.id AS series_id, s.name AS series_name, sm.score AS mal_score,
               sm.image_url,
               SUM(ws.weekly_copies) AS total_copies,
               COUNT(DISTINCT w.id) AS weeks_tracked,
               COUNT(DISTINCT v.id) AS volume_count
        FROM series s
        JOIN series_metadata sm ON sm.series_id = s.id
        LEFT JOIN volumes v ON v.series_id = s.id
        LEFT JOIN editions e ON e.volume_id = v.id
        LEFT JOIN weekly_sales ws ON ws.edition_id = e.id
        LEFT JOIN weeks w ON w.id = ws.week_id
        WHERE CONCAT('|', sm.genres, '|') LIKE %s
        GROUP BY s.id, s.name, sm.score, sm.image_url
        ORDER BY total_copies DESC
        """,
        (f"%|{genre}|%",),
    )
    out = cur.fetchall()
    cur.close(); conn.close()
    genre_stats = next(
        (row for row in stats_genres() if row["genre"].lower() == genre.lower()),
        None,
    )
    return {"genre": genre, "stats": genre_stats, "series": out}


@app.get("/studios")
def list_studios():
    return stats_studios()


@app.get("/studios/{studio}")
def get_studio(studio: str):
    conn = db(); cur = conn.cursor(dictionary=True)
    cur.execute(
        """
        SELECT sa.id AS adaptation_id, sa.mal_id, sa.series_id, s.name AS series_name,
               sa.title AS adaptation_title, sa.title_english, sa.type,
               sa.aired_from, sa.aired_to, sa.year, sa.studios, sa.score AS adaptation_score,
               sa.members AS adaptation_members, sa.image_url AS adaptation_image_url,
               sm.score AS mal_score, sm.image_url, sm.genres,
               sales.volume_count, sales.total_copies
        FROM series_adaptations sa
        JOIN series s ON s.id = sa.series_id
        LEFT JOIN series_metadata sm ON sm.series_id = s.id
        LEFT JOIN (
            SELECT v.series_id,
                   COUNT(DISTINCT v.id) AS volume_count,
                   SUM(ws.weekly_copies) AS total_copies
            FROM volumes v
            LEFT JOIN editions e ON e.volume_id = v.id
            LEFT JOIN weekly_sales ws ON ws.edition_id = e.id
            GROUP BY v.series_id
        ) sales ON sales.series_id = s.id
        WHERE sa.studios IS NOT NULL AND sa.studios <> ''
        ORDER BY sa.aired_from DESC, s.name
        """,
    )
    raw_adaptations = cur.fetchall()
    requested_studio = normalize_studio(studio)
    adaptations_by_identity = {}
    matched_rows = []
    for row in raw_adaptations:
        if not any(normalized == requested_studio for _, normalized in studio_tokens(row["studios"])):
            continue
        matched_rows.append(row)
        identity = (
            requested_studio,
            row["mal_id"] if row["mal_id"] is not None else f"id:{row['adaptation_id']}",
        )
        item = adaptations_by_identity.get(identity)
        if item is None:
            row["related_series"] = [{
                "series_id": row["series_id"],
                "series_name": row["series_name"],
            }]
            adaptations_by_identity[identity] = row
        elif row["series_id"] not in {series["series_id"] for series in item["related_series"]}:
            item["related_series"].append({
                "series_id": row["series_id"],
                "series_name": row["series_name"],
            })
    adaptations = sorted(
        adaptations_by_identity.values(),
        key=lambda row: (row["aired_from"] is not None, row["aired_from"] or "", row["adaptation_title"] or ""),
        reverse=True,
    )
    cur.close(); conn.close()
    series = {}
    for row in matched_rows:
        row["avg_sales_per_volume"] = (
            round(row["total_copies"] / row["volume_count"], 2)
            if row["total_copies"] is not None and row["volume_count"]
            else None
        )
        item = series.setdefault(row["series_id"], {
            "series_id": row["series_id"],
            "series_name": row["series_name"],
            "mal_score": row["mal_score"],
            "image_url": row["image_url"],
            "genres": row["genres"],
            "volume_count": row["volume_count"],
            "total_copies": row["total_copies"],
            "avg_sales_per_volume": row["avg_sales_per_volume"],
        })
    associated_copies = sum_recorded(row["total_copies"] for row in series.values())
    tracked_volumes = sum(row["volume_count"] or 0 for row in series.values())
    return {
        "studio": studio,
        "adaptation_count": len(adaptations),
        "series_count": len(series),
        "total_copies": associated_copies,
        "tracked_volume_count": tracked_volumes,
        "avg_sales_per_volume": (
            round(associated_copies / tracked_volumes, 2)
            if associated_copies is not None and tracked_volumes
            else None
        ),
        "adaptations": adaptations,
        "series": list(series.values()),
    }


@app.get("/authors")
def list_authors():
    conn = db(); cur = conn.cursor(dictionary=True)
    cur.execute(
        """
        SELECT sm.authors, s.id AS series_id, s.name AS series_name,
               sm.score AS mal_score, COUNT(DISTINCT v.id) AS volume_count,
               SUM(ws.weekly_copies) AS total_copies
        FROM series_metadata sm
        JOIN series s ON s.id = sm.series_id
        LEFT JOIN volumes v ON v.series_id = s.id
        LEFT JOIN editions e ON e.volume_id = v.id
        LEFT JOIN weekly_sales ws ON ws.edition_id = e.id
        WHERE sm.authors IS NOT NULL AND sm.authors <> ''
        GROUP BY sm.series_id, sm.authors, s.id, s.name, sm.score
        """
    )
    rows = cur.fetchall()
    cur.close(); conn.close()
    groups = {}
    for row in rows:
        authors = {a.strip() for a in (row["authors"] or "").split("|") if a.strip()}
        for author in authors:
            group = groups.setdefault(author, {"series_count": 0, "total_copies": None, "volume_count": 0, "mal_scores": []})
            group["series_count"] += 1
            if row["total_copies"] is not None:
                group["total_copies"] = (group["total_copies"] or 0) + row["total_copies"]
            group["volume_count"] += row["volume_count"] or 0
            if row["mal_score"] is not None:
                group["mal_scores"].append(float(row["mal_score"]))
    return [
        {
            "author": author,
            "series_count": value["series_count"],
            "total_copies": value["total_copies"],
            "avg_sales_per_volume": (
                round(value["total_copies"] / value["volume_count"], 2)
                if value["total_copies"] is not None and value["volume_count"]
                else None
            ),
            "avg_mal_score": round(sum(value["mal_scores"]) / len(value["mal_scores"]), 2) if value["mal_scores"] else None,
        }
        for author, value in sorted(groups.items(), key=lambda item: item[1]["total_copies"], reverse=True)
    ]


@app.get("/authors/{author}")
def get_author(author: str):
    conn = db(); cur = conn.cursor(dictionary=True)
    cur.execute(
        """
        SELECT s.id AS series_id, s.name AS series_name,
               sm.score AS mal_score, sm.members AS mal_members,
               sm.image_url, sm.genres,
               COUNT(DISTINCT v.id) AS volume_count,
               SUM(ws.weekly_copies) AS total_copies,
               MIN(w.start_date) AS first_week
        FROM series_metadata sm
        JOIN series s ON s.id = sm.series_id
        LEFT JOIN volumes v ON v.series_id = s.id
        LEFT JOIN editions e ON e.volume_id = v.id
        LEFT JOIN weekly_sales ws ON ws.edition_id = e.id
        LEFT JOIN weeks w ON w.id = ws.week_id
        WHERE CONCAT('|', sm.authors, '|') LIKE %s
        GROUP BY s.id, s.name, sm.score, sm.members, sm.image_url, sm.genres
        ORDER BY sm.members DESC, first_week ASC, s.name
        """,
        (f"%|{author}|%",),
    )
    out = cur.fetchall()
    cur.close(); conn.close()
    for row in out:
        row["avg_sales_per_volume"] = (
            round(row["total_copies"] / row["volume_count"], 2)
            if row["total_copies"] is not None and row["volume_count"]
            else None
        )
    scores = [float(row["mal_score"]) for row in out if row["mal_score"] is not None]
    return {
        "author": author,
        "series_count": len(out),
        "total_copies": sum_recorded(row["total_copies"] for row in out),
        "avg_sales_per_volume": (
            round(
                sum_recorded(row["total_copies"] for row in out)
                / sum(row["volume_count"] or 0 for row in out),
                2,
            )
            if sum_recorded(row["total_copies"] for row in out) is not None
            and sum(row["volume_count"] or 0 for row in out)
            else None
        ),
        "avg_mal_score": round(sum(scores) / len(scores), 2) if scores else None,
        "series": out,
    }


@app.get("/adaptations")
def list_adaptations(
    limit: int = 200,
    year: Optional[int] = None,
    adaptation_type: Optional[str] = None,
    studio: Optional[str] = None,
):
    conn = db(); cur = conn.cursor(dictionary=True)
    clauses = ["1=1"]
    params = []
    if year is not None:
        clauses.append("sa.year = %s")
        params.append(year)
    if adaptation_type:
        clauses.append("sa.type = %s")
        params.append(adaptation_type)
    if studio:
        clauses.append("FIND_IN_SET(%s, REPLACE(sa.studios, ', ', ','))")
        params.append(studio)
    params.append(limit)
    cur.execute(
        f"""
        SELECT sa.id, sa.series_id, s.name AS series_name, sa.title,
               sa.title_english, sa.type, sa.aired_from, sa.aired_to,
               sa.year, sa.season, sa.episodes, sa.studios, sa.score
        FROM series_adaptations sa
        JOIN series s ON s.id = sa.series_id
        WHERE {' AND '.join(clauses)}
        ORDER BY sa.aired_from DESC, sa.title
        LIMIT %s
        """,
        tuple(params),
    )
    out = cur.fetchall()
    cur.close(); conn.close()
    return out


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
                sm.image_url,
                SUM(ws.weekly_copies) AS total_recorded
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN series   s ON s.id = v.series_id
        LEFT JOIN series_metadata sm ON sm.series_id = s.id
        JOIN weeks    w ON w.id = ws.week_id
        WHERE 1=1 {where}
        GROUP BY s.id, s.name, v.id, v.volume_number, sm.image_url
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
                s.id   AS series_id,
                sm.image_url
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN series   s ON s.id = v.series_id
        LEFT JOIN series_metadata sm ON sm.series_id = s.id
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
                sm.image_url,
                COUNT(DISTINCT ws.week_id) AS weeks_tracked,
                SUM(ws.weekly_copies)      AS total_recorded
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN series   s ON s.id = v.series_id
        LEFT JOIN series_metadata sm ON sm.series_id = s.id
        JOIN weeks    w ON w.id = ws.week_id
        WHERE 1=1 {where}
        GROUP BY s.id, s.name, v.id, v.volume_number, sm.image_url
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
                sm.image_url,
                w.start_date,
                w.end_date,
                SUM(ws.weekly_copies) AS first_week_copies,
                MIN(ws.rank)          AS first_week_rank
        FROM first_weeks fw
        JOIN volumes  v  ON v.id = fw.volume_id
        JOIN series   s  ON s.id = v.series_id
        JOIN editions e  ON e.volume_id = v.id
        JOIN weekly_sales ws ON ws.edition_id = e.id
        LEFT JOIN series_metadata sm ON sm.series_id = s.id
        JOIN weeks    w  ON w.id = ws.week_id
        WHERE w.start_date = fw.first_week_date {where}
        GROUP BY s.id, s.name, v.id, v.volume_number, sm.image_url, w.id, w.start_date, w.end_date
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
                sm.image_url,
                COUNT(DISTINCT v.id) AS volume_count,
                SUM(ws.weekly_copies) AS total_recorded,
                ROUND(SUM(ws.weekly_copies) / COUNT(DISTINCT v.id)) AS average_per_volume
        FROM weekly_sales ws
        JOIN editions e ON e.id = ws.edition_id
        JOIN volumes  v ON v.id = e.volume_id
        JOIN series   s ON s.id = v.series_id
        LEFT JOIN series_metadata sm ON sm.series_id = s.id
        JOIN weeks    w ON w.id = ws.week_id
        WHERE 1=1 {where}
        GROUP BY s.id, s.name, sm.image_url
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