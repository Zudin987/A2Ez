"""Serve a local A2Tools-shaped fixture for the installed Windows app."""

import http.server
import json
import sys
from pathlib import Path

KEY = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
SNAPSHOT = json.dumps({
    "v": 1, "target": "Ludra", "timeMs": 20000, "hp": 70,
    "rows": [{"name": "Windows Smoke", "cls": "ranger", "stat": "240k",
              "dps": 28750, "dmg": 575000, "hps": 0, "you": True}],
}).encode()


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == f"/overlay/snapshot?key={KEY}":
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(SNAPSHOT)))
            self.end_headers()
            self.wfile.write(SNAPSHOT)
        else:
            self.send_error(404)


if __name__ == "__main__":
    path = Path(sys.argv[1])
    path.parent.mkdir(parents=True, exist_ok=True)
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        settings = path.with_suffix(".tmp")
        settings.write_text(json.dumps({
            "dpsMeter.streamOverlay": "true",
            "dpsMeter.streamOverlayPort": str(server.server_port),
            "dpsMeter.streamOverlayKey": KEY,
        }), encoding="utf-8")
        settings.replace(path)
        server.serve_forever()
