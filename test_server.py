#!/usr/bin/env python3
import http.server
import socketserver
import sys

PORT = 9999

class MyHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        super().end_headers()

# Guarded so that test discovery (`manage.py test`), which imports every
# test*.py file, does not start a server that never returns.
if __name__ == "__main__":
    print(f"Starting test server on port {PORT}...")
    print(f"Try accessing: http://127.0.0.1:{PORT}")
    print(f"Also try: http://localhost:{PORT}")
    print(f"And: http://0.0.0.0:{PORT}")

    with socketserver.TCPServer(("", PORT), MyHTTPRequestHandler) as httpd:
        print(f"Server started successfully on port {PORT}")
        httpd.serve_forever()