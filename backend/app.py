import os
import pathlib

from flask import Flask, jsonify, render_template, request
from flask_cors import CORS

try:
    from .db import get_db
except ImportError:  # executed as a script: python app.py
    from db import get_db

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
FRONTEND_DIR = pathlib.Path(os.environ.get("FRONTEND_DIR", REPO_ROOT / "frontend"))

app = Flask(
    __name__,
    template_folder=str(FRONTEND_DIR / "templates"),
    static_folder=str(FRONTEND_DIR / "static"),
    static_url_path="/static",
)
CORS(
    app,
    origins=["*"],
    supports_credentials=False,
    methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)


# ─── GET /api/health  —  database connectivity probe ────────────────
@app.route("/api/health")
def health():
    try:
        with get_db() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT version() AS v")
                version = cur.fetchone()["v"].split(" on ")[0]
        return jsonify({"status": "ok", "database": "postgresql", "version": version})
    except Exception as exc:
        return jsonify({"status": "error", "database": "postgresql", "error": str(exc)}), 503


# ─── GET /api/songs  —  Browse Library ──────────────────────────────
@app.route("/api/songs")
def get_songs():
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT s.song_id, s.title, a.stage_name AS artist, a.genre
                FROM songs s
                JOIN artists a ON s.artist_id = a.artist_id
                ORDER BY a.stage_name, s.title
                """
            )
            rows = cur.fetchall()
    return jsonify([{"id": r["song_id"], "title": r["title"], "artist": r["artist"], "genre": r["genre"]} for r in rows])


# ─── GET /api/trending  —  Top 5 Songs ─────────────────────────────
@app.route("/api/trending")
def get_trending():
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT s.title, a.stage_name AS artist, a.genre, COUNT(*) AS total_streams
                FROM stream_history sh
                JOIN songs s   ON sh.song_id = s.song_id
                JOIN artists a ON s.artist_id = a.artist_id
                GROUP BY s.song_id, s.title, a.stage_name, a.genre
                ORDER BY total_streams DESC, s.title
                LIMIT 5
                """
            )
            rows = cur.fetchall()
    return jsonify(
        [{"title": r["title"], "artist": r["artist"], "genre": r["genre"], "streams": r["total_streams"]} for r in rows]
    )


# ─── GET /api/fans  —  Power Listeners (3+ streams) ─────────────────
@app.route("/api/fans")
def get_fans():
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT u.username, u.email, u.country, u.plan_type, COUNT(*) AS stream_count
                FROM stream_history sh
                JOIN users u ON sh.user_id = u.user_id
                GROUP BY u.user_id, u.username, u.email, u.country, u.plan_type
                HAVING COUNT(*) >= 3
                ORDER BY stream_count DESC
                """
            )
            rows = cur.fetchall()
    return jsonify(
        [
            {
                "username": r["username"],
                "email": r["email"],
                "country": r["country"],
                "plan": r["plan_type"],
                "streams": r["stream_count"],
            }
            for r in rows
        ]
    )


# ─── GET /api/users  —  full list ───────────────────────────────────
@app.route("/api/users")
def get_users():
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT user_id, username, email, country, plan_type FROM users ORDER BY user_id")
            rows = cur.fetchall()
    return jsonify(
        [
            {
                "id": r["user_id"],
                "name": r["username"],
                "email": r["email"],
                "country": r["country"],
                "plan": r["plan_type"],
            }
            for r in rows
        ]
    )


# ─── POST /api/users  —  add a new user ─────────────────────────────
@app.route("/api/users", methods=["POST"])
def add_user():
    data = request.get_json(force=True) or {}
    username = data["username"]
    email = data["email"]
    country = data["country"]
    plan = data.get("plan", "Free")
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO users (username, email, country, plan_type)
                VALUES (%s, %s, %s, %s)
                RETURNING user_id
                """,
                (username, email, country, plan),
            )
            next_id = cur.fetchone()["user_id"]
    return jsonify({"status": "ok", "id": next_id}), 201


# ─── DELETE /api/users/<id>  —  delete a user ───────────────────────
@app.route("/api/users/<int:uid>", methods=["DELETE"])
def delete_user(uid):
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM stream_history WHERE user_id = %s", (uid,))
            cur.execute("DELETE FROM playlists WHERE user_id = %s", (uid,))
            cur.execute("DELETE FROM users WHERE user_id = %s", (uid,))
    return jsonify({"status": "ok"})


# ─── PUT /api/users/<id>  —  update a user ──────────────────────────
@app.route("/api/users/<int:uid>", methods=["PUT"])
def update_user(uid):
    data = request.get_json(force=True) or {}
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE users
                SET username = %s, email = %s, country = %s, plan_type = %s
                WHERE user_id = %s
                """,
                (data["username"], data["email"], data["country"], data.get("plan", "Free"), uid),
            )
    return jsonify({"status": "ok"})


# ─── GET /api/artists  —  full list ─────────────────────────────────
@app.route("/api/artists")
def get_artists():
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT artist_id, stage_name, genre, country, monthly_listeners FROM artists ORDER BY artist_id")
            rows = cur.fetchall()
    return jsonify(
        [
            {
                "id": r["artist_id"],
                "name": r["stage_name"],
                "genre": r["genre"],
                "country": r["country"],
                "listeners": r["monthly_listeners"],
            }
            for r in rows
        ]
    )


# ─── POST /api/artists  —  add an artist ────────────────────────────
@app.route("/api/artists", methods=["POST"])
def add_artist():
    data = request.get_json(force=True) or {}
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO artists (stage_name, genre, country, monthly_listeners)
                VALUES (%s, %s, %s, %s)
                RETURNING artist_id
                """,
                (data["name"], data["genre"], data["country"], data.get("listeners", 0)),
            )
            next_id = cur.fetchone()["artist_id"]
    return jsonify({"status": "ok", "id": next_id}), 201


# ─── PUT /api/artists/<id>  —  update an artist ─────────────────────
@app.route("/api/artists/<int:aid>", methods=["PUT"])
def update_artist(aid):
    data = request.get_json(force=True) or {}
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE artists
                SET stage_name = %s, genre = %s, country = %s, monthly_listeners = %s
                WHERE artist_id = %s
                """,
                (data["name"], data["genre"], data["country"], data.get("listeners", 0), aid),
            )
    return jsonify({"status": "ok"})


# ─── DELETE /api/artists/<id>  —  delete an artist ──────────────────
@app.route("/api/artists/<int:aid>", methods=["DELETE"])
def delete_artist(aid):
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM stream_history WHERE song_id IN (SELECT song_id FROM songs WHERE artist_id = %s)", (aid,))
            cur.execute("DELETE FROM songs WHERE artist_id = %s", (aid,))
            cur.execute("DELETE FROM artists WHERE artist_id = %s", (aid,))
    return jsonify({"status": "ok"})


# ─── GET /api/songs/list  —  dropdown list ──────────────────────────
@app.route("/api/songs/list")
def get_song_list():
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT s.song_id, s.title, a.stage_name
                FROM songs s
                JOIN artists a ON s.artist_id = a.artist_id
                ORDER BY s.title
                """
            )
            rows = cur.fetchall()
    return jsonify([{"id": r["song_id"], "title": r["title"], "artist": r["stage_name"]} for r in rows])


# ─── POST /api/stream  —  record a stream ────────────────────────────
@app.route("/api/stream", methods=["POST"])
def record_stream():
    data = request.get_json(force=True) or {}
    uid = data["userId"]
    sid = data["songId"]
    device = data["deviceType"]
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO stream_history (user_id, song_id, device_type)
                VALUES (%s, %s, %s)
                RETURNING stream_id
                """,
                (uid, sid, device),
            )
            next_id = cur.fetchone()["stream_id"]
    return jsonify({"status": "ok", "streamId": next_id}), 201


# ─── Web frontend ───────────────────────────────────────────────────
@app.route("/")
def index():
    return render_template("index.html", api_base="/api")


@app.errorhandler(404)
def handle_404(e):
    return jsonify({"error": "Not found"}), 404


@app.errorhandler(500)
def handle_500(e):
    return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    debug = os.environ.get("FLASK_DEBUG", "1") == "1"
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=debug)
