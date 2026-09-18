import csv
import difflib
import os
import re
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

CSV_FILE = "manga_dataset.csv"
ALLOWED_TYPES = {"Manga", "One-shot", "Manhwa", "Manhua"}
PUNCTUATION_RE = re.compile(r"[.,:;'\"!?\-–—]")
WHITESPACE_RE = re.compile(r"\s+")

CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS series_metadata (
    series_id       INT PRIMARY KEY,
    mal_id          INT,
    title           VARCHAR(512),
    title_english   VARCHAR(512),
    title_japanese  VARCHAR(512),
    type            VARCHAR(64),
    genres          TEXT,
    themes          TEXT,
    demographics    TEXT,
    authors         TEXT,
    serializations  TEXT,
    synopsis        TEXT,
    image_url       VARCHAR(512),
    score           DECIMAL(4,2),
    members         INT,
    match_score     DECIMAL(4,3),
    fetched_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sm_series FOREIGN KEY (series_id)
        REFERENCES series(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
"""

INSERT_SQL = """
INSERT INTO series_metadata (
    series_id, mal_id, title, title_english, title_japanese, type,
    genres, themes, demographics, authors, serializations, synopsis,
    image_url, score, members, match_score
) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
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


def load_manga_rows(path):
    with open(path, "r", encoding="utf-8-sig", newline="") as csv_file:
        reader = csv.DictReader(csv_file)
        rows = []
        for row in reader:
            if row.get("type", "").strip() not in ALLOWED_TYPES:
                continue
            row["_forms"] = [
                normalize_title(row.get("title")),
                normalize_title(row.get("title_english")),
                normalize_title(row.get("title_japanese")),
            ]
            row["_members"] = parse_int(row.get("members", "")) or 0
            rows.append(row)
        return rows


def choose_match(series_name, manga_rows, exact_index, fuzzy_index):
    normalized_name = normalize_title(series_name)
    exact_rows = exact_index.get(normalized_name, [])
    if exact_rows:
        exact_rows.sort(
            key=lambda row: (
                row["_members"],
                1 if row.get("type", "").strip() == "Manga" else 0,
            ),
            reverse=True,
        )
        return exact_rows[0], 1.0

    length_bucket = len(normalized_name) // 4
    by_length = fuzzy_index.get(normalized_name[:1], {})
    manga_rows = []
    for bucket in (length_bucket - 1, length_bucket, length_bucket + 1):
        manga_rows.extend(by_length.get(bucket, []))
    scored = []
    top_score = 0.0
    for row in manga_rows:
        score = 0.0
        if normalized_name:
            for candidate in row["_forms"]:
                if not candidate:
                    continue
                if normalized_name == candidate:
                    score = 1.0
                    break
                if normalized_name.startswith(candidate) or candidate.startswith(normalized_name):
                    score = max(score, 0.85)
                    continue
                matcher = difflib.SequenceMatcher(None, normalized_name, candidate)
                if matcher.quick_ratio() > top_score - 0.02:
                    score = max(score, matcher.ratio())
        if score >= top_score - 0.02:
            scored.append((score, row))
        if score > top_score:
            top_score = score
            scored = [item for item in scored if item[0] >= top_score - 0.02]

    if not scored:
        return None, 0.0

    top_score = max(score for score, _ in scored)
    close = [
        (score, row)
        for score, row in scored
        if top_score - score <= 0.02
    ]
    close.sort(
        key=lambda item: (
            item[1]["_members"],
            1 if item[1].get("type", "").strip() == "Manga" else 0,
            item[0],
        ),
        reverse=True,
    )
    score, row = close[0]
    return row, score


def row_values(series_id, row, match_score):
    return (
        series_id,
        parse_int(row.get("mal_id", "")),
        row.get("title") or None,
        row.get("title_english") or None,
        row.get("title_japanese") or None,
        row.get("type") or None,
        row.get("genres") or None,
        row.get("themes") or None,
        row.get("demographics") or None,
        row.get("authors") or None,
        row.get("serializations") or None,
        row.get("synopsis") or None,
        row.get("image_url") or None,
        parse_float(row.get("score", "")),
        parse_int(row.get("members", "")),
        round(match_score, 3),
    )


def main():
    csv_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), CSV_FILE)
    manga_rows = load_manga_rows(csv_path)
    exact_index = {}
    fuzzy_index = {}
    for row in manga_rows:
        for form in row["_forms"]:
            if not form:
                continue
            exact_index.setdefault(form, []).append(row)
            fuzzy_index.setdefault(form[:1], {}).setdefault(len(form) // 4, []).append(row)

    conn = mysql.connector.connect(**DB_CONFIG)
    cur = conn.cursor(dictionary=True)
    try:
        cur.execute(CREATE_TABLE_SQL)
        conn.commit()

        cur.execute("SELECT id, name FROM series")
        series_rows = cur.fetchall()
        cur.execute("SELECT series_id FROM series_metadata")
        existing_ids = {row["series_id"] for row in cur.fetchall()}

        total_series = len(series_rows)
        processed = 0
        matched_high = 0
        matched_medium = 0
        matched_low = 0
        no_match = 0
        pending = []

        for series in series_rows:
            if series["id"] in existing_ids:
                continue

            processed += 1
            match, score = choose_match(series["name"], manga_rows, exact_index, fuzzy_index)
            if score < 0.6 or match is None:
                no_match += 1
                matched_title = "(no match)"
            else:
                pending.append(row_values(series["id"], match, score))
                if score >= 0.9:
                    matched_high += 1
                elif score >= 0.7:
                    matched_medium += 1
                else:
                    matched_low += 1
                matched_title = match.get("title") or "(untitled)"

            if processed % 200 == 0:
                if pending:
                    try:
                        cur.executemany(INSERT_SQL, pending)
                        conn.commit()
                        pending.clear()
                    except mysql.connector.Error as exc:
                        conn.rollback()
                        print(f"Batch insert failed: {exc}")
                        for values in pending:
                            try:
                                cur.execute(INSERT_SQL, values)
                                conn.commit()
                            except mysql.connector.Error as row_exc:
                                conn.rollback()
                                print(f"Insert failed for series {values[0]}: {row_exc}")
                        pending.clear()
                print(
                    f"Matched {processed} / {total_series} — "
                    f"{series['name']} → {matched_title} ({score:.3f})"
                )

        if pending:
            try:
                cur.executemany(INSERT_SQL, pending)
                conn.commit()
            except mysql.connector.Error as exc:
                conn.rollback()
                print(f"Batch insert failed: {exc}")
                for values in pending:
                    try:
                        cur.execute(INSERT_SQL, values)
                        conn.commit()
                    except mysql.connector.Error as row_exc:
                        conn.rollback()
                        print(f"Insert failed for series {values[0]}: {row_exc}")

        print(f"Total series processed: {processed}")
        print(f"Number matched with score >= 0.9: {matched_high}")
        print(f"Number matched with score 0.7–0.9: {matched_medium}")
        print(f"Number matched with score 0.6–0.7: {matched_low}")
        print(f"Number of series with no match (score < 0.6): {no_match}")
    finally:
        cur.close()
        conn.close()


if __name__ == "__main__":
    main()
