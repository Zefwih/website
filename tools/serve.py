"""Local preview server for the static site.

Like `python3 -m http.server`, but it tells the browser to check for a fresh copy on every
request, so an edited page never shows up stale from the browser cache.

    python3 tools/serve.py [port] [folder]

The folder defaults to the project itself; `python3 tools/serve.py 8788 dist` serves the
published build from tools/dist.py.
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


class PreviewServer(ThreadingHTTPServer):
    request_queue_size = 128  # the default of 5 drops connections when a page loads many files at once


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8787
    folder = ROOT / sys.argv[2] if len(sys.argv) > 2 else ROOT
    handler = partial(NoCacheHandler, directory=str(folder))
    with PreviewServer(("127.0.0.1", port), handler) as httpd:
        print(f"Serving {folder} at http://localhost:{port}/")
        httpd.serve_forever()
