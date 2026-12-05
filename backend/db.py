"""PostgreSQL connection management for the PulseDB backend."""

import os
from contextlib import contextmanager

import psycopg
from psycopg.rows import dict_row

DEFAULT_DSN = {
    "host": "localhost",
    "port": 5432,
    "user": "postgres",
    "password": "huzaifa",
    "dbname": "pulsedb",
}


def dsn():
    """Build keyword arguments for ``psycopg.connect``.

    A full ``DATABASE_URL`` wins when present; otherwise the standard
    libpq environment variables (PGHOST, PGPORT, PGUSER, PGPASSWORD,
    PGDATABASE) are honoured, falling back to sensible local defaults.
    """
    url = os.environ.get("DATABASE_URL")
    if url:
        return {"conninfo": url}

    return {
        "host": os.environ.get("PGHOST", DEFAULT_DSN["host"]),
        "port": int(os.environ.get("PGPORT", DEFAULT_DSN["port"])),
        "user": os.environ.get("PGUSER", DEFAULT_DSN["user"]),
        "password": os.environ.get("PGPASSWORD", DEFAULT_DSN["password"]),
        "dbname": os.environ.get("PGDATABASE", DEFAULT_DSN["dbname"]),
    }


@contextmanager
def get_db():
    """Yield a psycopg connection, committing on success, rolling back on error."""
    conn = psycopg.connect(**dsn(), row_factory=dict_row)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
