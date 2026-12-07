"""Serve the game with a single leaderboard shared by all browsers."""

import argparse
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sqlite3
from unicodedata import normalize
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
GAME = (ROOT / "index.html").read_text(encoding="utf-8").replace(
    'name="score-endpoint" content=""',
    'name="score-endpoint" content="/api/scores"',
    1,
).encode("utf-8")


def open_database(path):
    connection = sqlite3.connect(path, timeout=5)
    connection.row_factory = sqlite3.Row
    return connection


class GameHandler(BaseHTTPRequestHandler):
    def send_content(self, status, content_type, body):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_json(self, status, value):
        body = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_content(status, "application/json; charset=utf-8", body)

    def send_scores(self, connection):
        rows = connection.execute(
            "SELECT name, milliseconds, attempts FROM scores "
            "ORDER BY milliseconds, attempts, player_key LIMIT 100"
        )
        self.send_json(200, [dict(row) for row in rows])

    def do_GET(self):
        path = urlsplit(self.path).path
        if path in ("/", "/index.html"):
            self.send_content(200, "text/html; charset=utf-8", GAME)
        elif path == "/api/scores":
            with closing(open_database(self.server.database)) as connection:
                self.send_scores(connection)
        else:
            self.send_error(404)

    def do_POST(self):
        if urlsplit(self.path).path != "/api/scores":
            self.send_error(404)
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 1024 or self.headers.get_content_type() != "application/json":
                raise ValueError
            score = json.loads(self.rfile.read(length))
            name = normalize("NFC", " ".join(score["name"].split()))
            milliseconds, attempts = score["milliseconds"], score["attempts"]
            if not (
                1 <= len(name) <= 32
                and type(milliseconds) is int and 0 <= milliseconds <= 86_400_000
                and type(attempts) is int and 1 <= attempts <= 100_000
            ):
                raise ValueError
        except (AttributeError, KeyError, TypeError, ValueError):
            self.send_json(400, {"error": "Resultado inválido."})
            return

        with closing(open_database(self.server.database)) as connection:
            with connection:
                connection.execute(
                    """
                    INSERT INTO scores (player_key, name, milliseconds, attempts)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(player_key) DO UPDATE SET
                        name = excluded.name,
                        milliseconds = excluded.milliseconds,
                        attempts = excluded.attempts
                    WHERE (excluded.milliseconds, excluded.attempts)
                          < (scores.milliseconds, scores.attempts)
                    """,
                    (name.casefold(), name, milliseconds, attempts),
                )
            self.send_scores(connection)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", default=8000, type=int)
    parser.add_argument("--database", default=ROOT / "ranking.sqlite3", type=Path)
    options = parser.parse_args()

    with closing(open_database(options.database)) as connection:
        connection.execute(
            "CREATE TABLE IF NOT EXISTS scores ("
            "player_key TEXT PRIMARY KEY, name TEXT NOT NULL, "
            "milliseconds INTEGER NOT NULL, attempts INTEGER NOT NULL)"
        )
        connection.commit()

    with ThreadingHTTPServer((options.host, options.port), GameHandler) as server:
        server.database = options.database
        print(f"Enigma do rio em http://{options.host}:{server.server_port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
