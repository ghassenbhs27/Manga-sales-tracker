import csv
import difflib
import os
import re
from datetime import date
from typing import Optional

import mysql.connector


DB_CONFIG = {
    "host": "localhost",
    "port": 3306,
    "user": "root",
    "password": "",
    "database": "manga_sales",
    "charset": "utf8mb4",
    "use_unicode": True,
}

CSV_FILE = "anime_dataset.csv"
PUNCTUATION_RE = re.compile(r"[.,:;'\"!?\-–—]")
WHITESPACE_RE = re.compile(r"\s+")

CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS series_adaptations (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    series_id       INT NOT NULL,
    mal_id          INT,
    title           VARCHAR(512),
    title_english   VARCHAR(512),
    type            VARCHAR(64),
    aired_from      DATE,
    aired_to        DATE,
    year            INT,
    season          VARCHAR(16),
    episodes        INT,
    studios         VARCHAR(512),
    image_url       VARCHAR(512),
    score           DECIMAL(4,2),
    members         INT,
    match_score     DECIMAL(4,3),
    fetched_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sa_series FOREIGN KEY (series_id)
        REFERENCES series(id) ON DELETE CASCADE,
    INDEX idx_sa_series (series_id),
    INDEX idx_sa_year (year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
"""

INSERT_SQL = """
INSERT INTO series_adaptations (
    series_id, mal_id, title, title_english, type, aired_from, aired_to,
    year, season, episodes, studios, image_url, score, members, match_score
) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
"""


def normalize_title(value: Optional[str]) -> str:
    value = (value or "").lower().strip()
    value = PUNCTUATION_RE.sub(" ", value)
    return WHITESPACE_RE.sub(" ", value).strip()


def similarity(left: str, right: str) -> float:
    if not left or not right:
        return 0.0
    if left == right:
        return 1.0
    if left.startswith(right) or right.startswith(left):
        return 0.85
    return difflib.SequenceMatcher(None, left, right).ratio()


def starts_with_title_boundary(left: str, right: str) -> bool:
    if not left.startswith(right):
        return False
    return len(left) == len(right) or not left[len(right)].isalnum()


def parse_int(value: str):
    value = (value or "").strip()
    if not value:
        return None
    try:
        return int(value)
    except ValueError:
        return None


def parse_float(value: str):
    value = (value or "").strip()
    if not value:
        return None
    try:
        return float(value)
    except ValueError:
        return None


def parse_date(value: str):
    value = (value or "").strip()
    if not value or value.startswith("0000"):
        return None
    try:
        return date.fromisoformat(value[:10])
    except ValueError:
        return None


def load_anime_rows(path):
    with open(path, "r", encoding="utf-8-sig", newline="") as csv_file:
        reader = csv.DictReader(csv_file)
        rows = []
        seen_mal_ids = set()
        for row in reader:
            if row.get("source", "").strip().lower() != "manga":
                continue
            mal_id = parse_int(row.get("mal_id", ""))
            if mal_id is not None and mal_id in seen_mal_ids:
                continue
            if mal_id is not None:
                seen_mal_ids.add(mal_id)
            row["_forms"] = [
                normalize_title(row.get("title")),
                normalize_title(row.get("title_english")),
                normalize_title(row.get("title_japanese")),
            ]
            rows.append(row)
        return rows


def find_matches(series_name, anime_by_form):
    normalized_name = normalize_title(series_name)
    if not normalized_name:
        return []
    matches = []
    seen_mal_ids = set()
    for row in anime_by_form.get(normalized_name, []):
        mal_id = row.get("mal_id")
        if mal_id in seen_mal_ids:
            continue
        seen_mal_ids.add(mal_id)
        matches.append((row, 1.0))
    return matches


def row_values(series_id, row, match_score):
    studios = []
    seen_studios = set()
    for studio in (row.get("studios") or "").split("|"):
        studio = WHITESPACE_RE.sub(" ", studio).strip()
        key = studio.casefold()
        if studio and key not in seen_studios:
            studios.append(studio)
            seen_studios.add(key)
    return (
        series_id,
        parse_int(row.get("mal_id", "")),
        row.get("title") or None,
        row.get("title_english") or None,
        row.get("type") or None,
        parse_date(row.get("aired_from", "")),
        parse_date(row.get("aired_to", "")),
        parse_int(row.get("year", "")),
        row.get("season") or None,
        parse_int(row.get("episodes", "")),
        "|".join(studios) or None,
        row.get("image_url") or None,
        parse_float(row.get("score", "")),
        parse_int(row.get("members", "")),
        round(match_score, 3),
    )


def insert_pending(cur, conn, pending):
    if not pending:
        return 0
    inserted = 0
    try:
        cur.executemany(INSERT_SQL, pending)
        conn.commit()
        return len(pending)
    except mysql.connector.Error as exc:
        conn.rollback()
        print(f"Batch insert failed: {exc}")
        for values in pending:
            try:
                cur.execute(INSERT_SQL, values)
                conn.commit()
                inserted += 1
            except mysql.connector.Error as row_exc:
                conn.rollback()
                print(f"Insert failed for series {values[0]}: {row_exc}")
        return inserted


def main():
    csv_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), CSV_FILE)
    anime_rows = load_anime_rows(csv_path)
    anime_by_form = {}
    for row in anime_rows:
        for form in row["_forms"]:
            if form:
                anime_by_form.setdefault(form, []).append(row)

    conn = mysql.connector.connect(**DB_CONFIG)
    cur = conn.cursor(dictionary=True)
    try:
        cur.execute(CREATE_TABLE_SQL)
        try:
            cur.execute("ALTER TABLE series_adaptations ADD COLUMN image_url VARCHAR(512)")
        except mysql.connector.Error as exc:
            if exc.errno != 1060:
                raise
        conn.commit()

        cur.execute("SELECT id, name FROM series")
        series_rows = cur.fetchall()
        if os.environ.get("REBUILD_ANIME_ASSOCIATIONS") == "1":
            cur.execute("DELETE FROM series_adaptations")
            conn.commit()
        cur.execute("SELECT DISTINCT series_id FROM series_adaptations")
        existing_ids = {row["series_id"] for row in cur.fetchall()}

        total_series = len(series_rows)
        processed = 0
        total_inserted = 0
        with_adaptation = 0
        without_adaptation = 0
        pending = []

        for series in series_rows:
            if series["id"] in existing_ids:
                continue

            processed += 1
            matches = find_matches(series["name"], anime_by_form)
            if matches:
                with_adaptation += 1
                for row, score in matches:
                    pending.append(row_values(series["id"], row, score))
            else:
                without_adaptation += 1

            while len(pending) >= 200:
                batch = pending[:200]
                del pending[:200]
                total_inserted += insert_pending(cur, conn, batch)

            if processed % 200 == 0:
                print(
                    f"Series {processed}/{total_series} — {series['name']}: "
                    f"{len(matches)} adaptations found"
                )

        total_inserted += insert_pending(cur, conn, pending)

        print(f"Total series processed: {processed}")
        print(f"Total adaptations inserted: {total_inserted}")
        print(f"Number of series with at least 1 adaptation: {with_adaptation}")
        print(f"Number of series with 0 adaptations: {without_adaptation}")
    finally:
        cur.close()
        conn.close()


if __name__ == "__main__":
    main()
