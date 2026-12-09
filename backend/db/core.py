"""SQLite connection, migration runner and the per-request dependency.

Connections run in autocommit mode (isolation_level=None) so every transaction is explicit: use `transaction(conn)`.
"""
import json
import logging
import os
import sqlite3
import threading
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from backend import config

log = logging.getLogger("data.db")

MIGRATIONS_DIR = Path(__file__).parent / "migrations"

_init_lock = threading.Lock()
_initialised: set[str] = set()


def connect(path: Path | str) -> sqlite3.Connection:
    conn = sqlite3.connect(path, isolation_level=None, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 5000")
    if str(path) != ":memory:":
        conn.execute("PRAGMA journal_mode = WAL")
    return conn


@contextmanager
def transaction(conn: sqlite3.Connection) -> Iterator[sqlite3.Connection]:
    conn.execute("BEGIN")
    try:
        yield conn
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    conn.execute("COMMIT")


def migrate(conn: sqlite3.Connection, directory: Path = MIGRATIONS_DIR) -> list[str]:
    """Apply every NNNN_name.sql not yet recorded in schema_version, one transaction each. Returns the names applied."""
    conn.execute(
        "CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY, name TEXT NOT NULL, "
        "applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')))"
    )
    done = {r["version"] for r in conn.execute("SELECT version FROM schema_version")}
    applied = []
    for sql_file in sorted(directory.glob("[0-9][0-9][0-9][0-9]_*.sql")):
        version = int(sql_file.name[:4])
        if version in done:
            continue
        script = (f"BEGIN;\n{sql_file.read_text(encoding='utf-8')}\n"
                  f"INSERT INTO schema_version (version, name) VALUES ({version}, '{sql_file.stem}');\nCOMMIT;")
        try:
            conn.executescript(script)
        except BaseException:
            if conn.in_transaction:
                conn.execute("ROLLBACK")
            raise
        applied.append(sql_file.stem)
        log.info("applied migration %s", sql_file.stem)
    return applied


def init_db() -> Path:
    """Create the data dir, migrate, and load the sample dataset into an empty database (SURAKSHA_SEED_SAMPLE=0 skips it)."""
    path = config.db_path()
    key = str(path)
    with _init_lock:
        if key in _initialised and path.exists():
            return path
        path.parent.mkdir(parents=True, exist_ok=True)
        if config.in_onedrive(path):
            log.warning("data dir %s is inside OneDrive: family records will sync to the cloud. Set SURAKSHA_DATA_DIR.", path.parent)
        conn = connect(path)
        try:
            migrate(conn)
            if os.environ.get("SURAKSHA_SEED_SAMPLE") != "0" and conn.execute("SELECT count(*) FROM users").fetchone()[0] == 0:
                # Imported here, not at the top: seed imports this module (circular otherwise).
                from backend.db.seed import seed_sample

                seed_sample(conn, config.files_dir())
                log.info("loaded the sample dataset into an empty database")
        finally:
            conn.close()
        _initialised.add(key)
    return path


def open_db() -> sqlite3.Connection:
    return connect(init_db())


def get_db() -> Iterator[sqlite3.Connection]:
    """FastAPI dependency: one connection per request."""
    conn = open_db()
    try:
        yield conn
    finally:
        conn.close()


def audit(conn: sqlite3.Connection, actor_user_id: int, action: str, resource_type: str, resource_id: int,
          outcome: str = "success", detail: dict | None = None) -> None:
    conn.execute(
        "INSERT INTO audit_logs (actor_user_id, action, resource_type, resource_id, outcome, detail) VALUES (?, ?, ?, ?, ?, ?)",
        (actor_user_id, action, resource_type, resource_id, outcome, json.dumps(detail) if detail is not None else None),
    )
