# Local server for OjaBook. Sends the two headers browsers need before they let the
# speech model use several CPU threads (much faster). Run:  python3 serve.py  -> http://localhost:8000
import http.server, socketserver, sys

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        super().end_headers()

Handler.extensions_map.update({".mjs": "text/javascript", ".wasm": "application/wasm"})
socketserver.ThreadingTCPServer.allow_reuse_address = True
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
with socketserver.ThreadingTCPServer(("", port), Handler) as s:
    print(f"OjaBook on http://localhost:{port}")
    s.serve_forever()
