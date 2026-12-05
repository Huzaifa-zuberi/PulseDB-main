import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.app import app  # noqa: E402
from backend.db import get_db  # noqa: E402


def database_available():
    try:
        with get_db() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT to_regclass('public.songs') AS t")
                if cur.fetchone()["t"] is None:
                    return False
        return True
    except Exception:
        return False


requires_db = pytest.mark.skipif(
    not database_available(),
    reason="PostgreSQL is not reachable or database/project.sql has not been loaded",
)


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as test_client:
        yield test_client
