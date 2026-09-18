"""
Importer: Google Sheet -> MySQL (XAMPP)
Reads every yearly tab from the manga sales sheet and loads it into a
normalised MySQL database.
"""

import re
from datetime import date

import gspread
import mysql.connector
from google.oauth2.service_account import Credentials
from mysql.connector import errorcode


# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

CREDENTIALS_FILE = "credentials.json"
SPREADSHEET_ID   = "1nI9ZjH8RcBvLrpkpyEJPp69Z0IAqEYsJnXbhkkGi_vE"

DB_CONFIG = {
    "host":        "localhost",
    "port":        3306,
    "user":        "root",
    "password":    "",                # XAMPP default: empty
    "database":    "manga_sales",
    "charset":     "utf8mb4",
    "use_unicode": True,
}

SCOPES = [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive",
]

TITLE_RE = re.compile(r"^(.+?)\s*#\s*(\d+)\s*(.*)$", re.UNICODE)

EDITIONS = {
    "limited edition": "Limited Edition",
    "special edition": "Special Edition",
}

MONTHS = {
    "january": 1, "february": 2, "march": 3, "april": 4,
    "may": 5, "june": 6, "july": 7, "august": 8,
    "september": 9, "october": 10, "november": 11, "december": 12,
}


# ---------------------------------------------------------------------------
# Schema
# ---------------------------------------------------------------------------

SCHEMA_STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS series (
        id              INT AUTO_INCREMENT PRIMARY KEY,
        name            VARCHAR(512) NOT NULL,
        name_normalized VARCHAR(512) NOT NULL UNIQUE,
        INDEX idx_series_name_norm (name_normalized)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    """,
    """
    CREATE TABLE IF NOT EXISTS volumes (
        id            INT AUTO_INCREMENT PRIMARY KEY,
        series_id     INT NOT NULL,
        volume_number INT NOT NULL,
        UNIQUE KEY uq_volume (series_id, volume_number),
        INDEX idx_volumes_series (series_id),
        CONSTRAINT fk_vol_series FOREIGN KEY (series_id)
            REFERENCES series(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    """,
    """
    CREATE TABLE IF NOT EXISTS editions (
        id        INT AUTO_INCREMENT PRIMARY KEY,
        volume_id INT NOT NULL,
        label     VARCHAR(255) NULL,
        UNIQUE KEY uq_edition (volume_id, label),
        INDEX idx_editions_volume (volume_id),
        CONSTRAINT fk_ed_volume FOREIGN KEY (volume_id)
            REFERENCES volumes(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    """,
    """
    CREATE TABLE IF NOT EXISTS weeks (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        start_date DATE NOT NULL,
        end_date   DATE NOT NULL,
        year       INT  NOT NULL,
        UNIQUE KEY uq_week (start_date, end_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    """,
    """
    CREATE TABLE IF NOT EXISTS weekly_sales (
        id            BIGINT AUTO_INCREMENT PRIMARY KEY,
        week_id       INT NOT NULL,
        edition_id    INT NOT NULL,
        rank          INT NOT NULL,
        weekly_copies INT NOT NULL,
        raw_title     VARCHAR(512) NOT NULL,
        UNIQUE KEY uq_sale (week_id, edition_id),
        INDEX idx_ws_week (week_id),
        INDEX idx_ws_edition (edition_id),
        CONSTRAINT fk_ws_week FOREIGN KEY (week_id)
            REFERENCES weeks(id) ON DELETE CASCADE,
        CONSTRAINT fk_ws_edition FOREIGN KEY (edition_id)
            REFERENCES editions(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    """,
    """
    CREATE TABLE IF NOT EXISTS volume_flags (
        volume_id          INT PRIMARY KEY,
        is_partial_history TINYINT(1) NOT NULL DEFAULT 0,
        CONSTRAINT fk_flag_volume FOREIGN KEY (volume_id)
            REFERENCES volumes(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    """,
    """
    CREATE TABLE IF NOT EXISTS parse_failures (
        id     BIGINT AUTO_INCREMENT PRIMARY KEY,
        year   INT,
        raw    TEXT,
        reason TEXT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    """,
]


# ---------------------------------------------------------------------------
# Pure parsers
# ---------------------------------------------------------------------------

def normalize_name(name: str) -> str:
    return re.sub(r"\s+", " ", name.lower()).strip()


def parse_copies(raw: str):
    s = raw.strip()
    partial = s.startswith("*")
    if partial:
        s = s[1:]
    # Keep only digits — this handles commas, semicolons, periods,
    # spaces, stray parentheses, and any other separator the source uses.
    digits = re.sub(r"[^\d]", "", s)
    if not digits:
        raise ValueError(f"no digits in copies value: {raw!r}")
    return int(digits), partial


def parse_title(raw: str):
    t = raw.strip()
    m = TITLE_RE.match(t)
    if m:
        series = m.group(1).strip()
        volume = int(m.group(2))
        rest   = m.group(3).strip()
    else:
        series = t
        volume = 0
        rest   = ""
    series = series.rstrip("。、！？!? 　")
    edition = None
    if rest:
        key = rest.lower().strip("()（） ")
        edition = EDITIONS.get(key)
    return {"series": series, "volume_number": volume, "edition": edition}


def resolve_calendar_year(month: int, tab_year: int) -> int:
    """
    Oricon's "year" runs mid-November to mid-November.
    Exception: the 2008 tab starts in March 2008 and never wrapped.
    """
    if tab_year == 2008:
        return 2008
    if month >= 11:
        return tab_year - 1
    return tab_year


def parse_week_label(label: str, tab_year: int):
    label = label.strip()
    parts = re.split(r"\s*-\s*", label)
    if len(parts) != 2:
        raise ValueError(f"unexpected week label: {label!r}")

    def parse_part(part: str):
        m = re.match(r"([A-Za-z]+)\s+(\d+)", part.strip())
        if not m:
            raise ValueError(f"unexpected date part: {part!r}")
        month_name = m.group(1).lower()
        day        = int(m.group(2))
        if month_name not in MONTHS:
            raise ValueError(f"unknown month: {month_name!r}")
        return MONTHS[month_name], day

    start_month, start_day = parse_part(parts[0])
    end_month,   end_day   = parse_part(parts[1])

    start_year = resolve_calendar_year(start_month, tab_year)
    end_year   = resolve_calendar_year(end_month,   tab_year)

    start = date(start_year, start_month, start_day)
    end   = date(end_year,   end_month,   end_day)
    if end < start:
        end = end.replace(year=end.year + 1)

    return start, end


# ---------------------------------------------------------------------------
# Row classification
# ---------------------------------------------------------------------------

def is_blank(row):
    return all(not c.strip() for c in row)


def is_header(row):
    # Any row where one of the first 4 cells contains "weekly copies"
    # or "total copies" (case-insensitive) is a header row.
    for cell in row[:4]:
        c = cell.strip().lower()
        if c in ("weekly copies", "total copies"):
            return True
    # Also catch the classic case: first cell is "Rank"
    if row and row[0].strip().lower() == "rank":
        return True
    return False


def is_week_label(row):
    if not row or row[0].strip():
        return False
    cell = row[1].strip() if len(row) > 1 else ""
    return bool(re.match(r"^[A-Za-z]+\s+\d+\s*-\s*[A-Za-z]+\s+\d+", cell))


def is_sales_row(row):
    if not row or not row[0].strip():
        return False
    return row[0].strip().rstrip(".").isdigit()


# ---------------------------------------------------------------------------
# Database helpers
# ---------------------------------------------------------------------------

def get_or_create_series(cur, name):
    norm = normalize_name(name)
    cur.execute("SELECT id FROM series WHERE name_normalized = %s", (norm,))
    row = cur.fetchone()
    if row:
        return row[0]
    cur.execute(
        "INSERT INTO series (name, name_normalized) VALUES (%s, %s)",
        (name, norm),
    )
    return cur.lastrowid


def get_or_create_volume(cur, series_id, volume_number):
    cur.execute(
        "SELECT id FROM volumes WHERE series_id = %s AND volume_number = %s",
        (series_id, volume_number),
    )
    row = cur.fetchone()
    if row:
        return row[0]
    cur.execute(
        "INSERT INTO volumes (series_id, volume_number) VALUES (%s, %s)",
        (series_id, volume_number),
    )
    return cur.lastrowid


def get_or_create_edition(cur, volume_id, label):
    if label is None:
        cur.execute(
            "SELECT id FROM editions WHERE volume_id = %s AND label IS NULL",
            (volume_id,),
        )
    else:
        cur.execute(
            "SELECT id FROM editions WHERE volume_id = %s AND label = %s",
            (volume_id, label),
        )
    row = cur.fetchone()
    if row:
        return row[0]
    cur.execute(
        "INSERT INTO editions (volume_id, label) VALUES (%s, %s)",
        (volume_id, label),
    )
    return cur.lastrowid


def get_or_create_week(cur, start_date, end_date, year):
    cur.execute(
        "SELECT id FROM weeks WHERE start_date = %s AND end_date = %s",
        (start_date.isoformat(), end_date.isoformat()),
    )
    row = cur.fetchone()
    if row:
        return row[0]
    cur.execute(
        "INSERT INTO weeks (start_date, end_date, year) VALUES (%s, %s, %s)",
        (start_date.isoformat(), end_date.isoformat(), year),
    )
    return cur.lastrowid


def flag_partial(cur, volume_id):
    cur.execute(
        """INSERT INTO volume_flags (volume_id, is_partial_history)
           VALUES (%s, 1)
           ON DUPLICATE KEY UPDATE is_partial_history = 1""",
        (volume_id,),
    )


def record_failure(cur, year, raw, reason):
    cur.execute(
        "INSERT INTO parse_failures (year, raw, reason) VALUES (%s, %s, %s)",
        (year, raw, reason),
    )


# ---------------------------------------------------------------------------
# Main import
# ---------------------------------------------------------------------------

def import_year(cur, year, rows):
    current_week_id = None
    stats = {"weeks": 0, "sales": 0, "failures": 0}

    for row in rows:
        if is_blank(row) or is_header(row):
            continue

        if is_week_label(row):
            try:
                start, end = parse_week_label(row[1], year)
                current_week_id = get_or_create_week(cur, start, end, year)
                stats["weeks"] += 1
            except Exception as e:
                record_failure(cur, year, " | ".join(row), f"week: {e}")
                stats["failures"] += 1
            continue

        if is_sales_row(row):
            if current_week_id is None:
                record_failure(cur, year, " | ".join(row), "sales row before any week")
                stats["failures"] += 1
                continue

            try:
                rank  = int(row[0].strip().rstrip("."))
                title = row[1].strip() if len(row) > 1 else ""
                weekly, _ = parse_copies(row[2]) if len(row) > 2 else (0, False)
                _, partial = (
                    parse_copies(row[3])
                    if len(row) > 3 and row[3].strip()
                    else (weekly, False)
                )

                parsed = parse_title(title)
                series_id  = get_or_create_series(cur, parsed["series"])
                volume_id  = get_or_create_volume(cur, series_id, parsed["volume_number"])
                edition_id = get_or_create_edition(cur, volume_id, parsed["edition"])

                cur.execute(
                    """INSERT IGNORE INTO weekly_sales
                       (week_id, edition_id, rank, weekly_copies, raw_title)
                       VALUES (%s, %s, %s, %s, %s)""",
                    (current_week_id, edition_id, rank, weekly, title),
                )
                if partial:
                    flag_partial(cur, volume_id)

                stats["sales"] += 1
            except Exception as e:
                record_failure(cur, year, " | ".join(row), f"sales: {e}")
                stats["failures"] += 1
            continue

        record_failure(cur, year, " | ".join(row), "unrecognised row")

    return stats


def main():
    try:
        conn = mysql.connector.connect(**DB_CONFIG)
    except mysql.connector.Error as err:
        if err.errno == errorcode.ER_BAD_DB_ERROR:
            print(f"Database {DB_CONFIG['database']!r} does not exist. "
                  f"Create it in phpMyAdmin first.")
        elif err.errno == errorcode.ER_ACCESS_DENIED_ERROR:
            print("Access denied — check DB_CONFIG user/password.")
        else:
            print(err)
        return

    cur = conn.cursor()

    print("Creating schema ...")
    for stmt in SCHEMA_STATEMENTS:
        cur.execute(stmt)
    conn.commit()

    # Wipe (fresh import every run)
    for tbl in ["weekly_sales", "volume_flags", "parse_failures",
                "editions", "volumes", "series", "weeks"]:
        cur.execute(f"DELETE FROM {tbl}")
        cur.execute(f"ALTER TABLE {tbl} AUTO_INCREMENT = 1")
    conn.commit()

    creds  = Credentials.from_service_account_file(CREDENTIALS_FILE, scopes=SCOPES)
    client = gspread.authorize(creds)
    sheet  = client.open_by_key(SPREADSHEET_ID)

    total = {"weeks": 0, "sales": 0, "failures": 0}

    for worksheet in sheet.worksheets():
        try:
            year = int(worksheet.title.strip())
        except ValueError:
            print(f"[skip] tab {worksheet.title!r} is not a year")
            continue

        print(f"[import] {year} ...", end=" ", flush=True)
        rows  = worksheet.get_all_values()
        stats = import_year(cur, year, rows)
        conn.commit()

        for k in total:
            total[k] += stats[k]
        print(f"weeks={stats['weeks']} sales={stats['sales']} failures={stats['failures']}")

    print()
    print("=== totals ===")
    print(f"weeks added   : {total['weeks']}")
    print(f"sales rows    : {total['sales']}")
    print(f"parse failures: {total['failures']}")

    cur.execute("SELECT COUNT(*) FROM series")
    print(f"distinct series: {cur.fetchone()[0]}")
    cur.execute("SELECT COUNT(*) FROM volumes")
    print(f"distinct volumes: {cur.fetchone()[0]}")
    cur.execute("SELECT COUNT(*) FROM editions")
    print(f"distinct editions: {cur.fetchone()[0]}")
    cur.execute("SELECT COUNT(*) FROM weeks")
    print(f"distinct weeks: {cur.fetchone()[0]}")
    cur.execute("SELECT MIN(start_date), MAX(end_date) FROM weeks")
    lo, hi = cur.fetchone()
    print(f"date range: {lo} -> {hi}")

    print()
    print("--- sample parse failures (first 20) ---")
    cur.execute("SELECT year, raw, reason FROM parse_failures LIMIT 20")
    for year, raw, reason in cur.fetchall():
        print(f"[{year}] {reason}: {(raw or '')[:120]}")

    cur.close()
    conn.close()


if __name__ == "__main__":
    main()