from conftest import requires_db

import psycopg.conninfo

from backend.db import dsn


@requires_db
def test_health_endpoint(client):
    rv = client.get("/api/health")
    assert rv.status_code == 200
    assert rv.get_json()["database"] == "postgresql"


@requires_db
def test_users_endpoint(client):
    rv = client.get("/api/users")
    assert rv.status_code == 200
    assert isinstance(rv.get_json(), list)


@requires_db
def test_songs_endpoint(client):
    rv = client.get("/api/songs")
    assert rv.status_code == 200
    assert len(rv.get_json()) > 0


@requires_db
def test_trending_endpoint(client):
    rv = client.get("/api/trending")
    assert rv.status_code == 200
    assert len(rv.get_json()) <= 5


@requires_db
def test_fans_endpoint(client):
    rv = client.get("/api/fans")
    assert rv.status_code == 200
    assert all(f["streams"] >= 3 for f in rv.get_json())


@requires_db
def test_stream_roundtrip(client):
    payload = {"userId": 1, "songId": 1, "deviceType": "Web"}
    rv = client.post("/api/stream", json=payload)
    assert rv.status_code == 201
    assert rv.get_json()["streamId"] > 0


def test_index_page_served(client):
    rv = client.get("/")
    assert rv.status_code == 200
    assert b"PulseDB" in rv.data


def test_dsn_returns_connect_kwargs(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    params = dsn()
    assert isinstance(params, dict)
    resolved = psycopg.conninfo.conninfo_to_dict(**params)
    assert resolved["dbname"] == params["dbname"]


def test_dsn_prefers_database_url(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@localhost:5432/other")
    assert dsn() == {"conninfo": "postgresql://u:p@localhost:5432/other"}
