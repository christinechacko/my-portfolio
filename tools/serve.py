# Local preview server that never caches, so edits always show up on refresh.
# Run from the Projects folder:  python3 ispy-prototype/tools/serve.py
import functools, http.server, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

http.server.ThreadingHTTPServer(("127.0.0.1", 8123), functools.partial(NoCache, directory=ROOT)).serve_forever()
