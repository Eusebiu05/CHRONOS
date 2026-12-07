#!/usr/bin/env python3
"""Serve the CHRONOS repo for the AR module.

Examples:
    python3 tools/serve_ar.py --port 8123
    python3 tools/serve_ar.py --https --port 8443

HTTPS is required by Safari for camera access and by WebXR.  Use a trusted
certificate (mkcert) for a clean iPhone experience; a self-signed certificate
works only after manually trusting it.
"""

from __future__ import annotations

import argparse
import http.server
import socket
import ssl
from functools import partial
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CERT = ROOT / "ar" / "certs" / "cert.pem"
DEFAULT_KEY = ROOT / "ar" / "certs" / "key.pem"


def local_ips() -> list[str]:
    addresses: set[str] = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            address = info[4][0]
            if not address.startswith("127."):
                addresses.add(address)
    except OSError:
        pass
    # macOS Wi-Fi is usually en0; en1 can be Ethernet or a second interface.
    for interface in ("en0", "en1"):
        try:
            output = __import__("subprocess").check_output(
                ["ipconfig", "getifaddr", interface], text=True
            ).strip()
            if output:
                addresses.add(output)
        except Exception:
            pass
    return sorted(addresses)


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".usdz": "model/vnd.usdz+zip",
        ".mind": "application/octet-stream",
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".wasm": "application/wasm",
    }

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def do_GET(self) -> None:  # noqa: N802 (http.server API)
        if self.path in ("", "/"):
            self.send_response(302)
            self.send_header("Location", "/ar/")
            self.end_headers()
            return
        super().do_GET()

    def log_message(self, fmt: str, *args) -> None:
        print(f"[ar] {self.address_string()} {fmt % args}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve CHRONOS AR")
    parser.add_argument("--port", type=int, default=8123)
    parser.add_argument("--bind", default="0.0.0.0")
    parser.add_argument("--https", action="store_true")
    parser.add_argument("--cert", type=Path, default=DEFAULT_CERT)
    parser.add_argument("--key", type=Path, default=DEFAULT_KEY)
    args = parser.parse_args()

    server = http.server.ThreadingHTTPServer(
        (args.bind, args.port), partial(Handler, directory=str(ROOT))
    )

    if args.https:
        if not args.cert.exists() or not args.key.exists():
            raise SystemExit(
                "Certificate missing. Run tools/make_ar_cert.sh first, or pass "
                "--cert/--key."
            )
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(certfile=str(args.cert), keyfile=str(args.key))
        server.socket = context.wrap_socket(server.socket, server_side=True)

    scheme = "https" if args.https else "http"
    print(f"CHRONOS AR server: {scheme}://127.0.0.1:{args.port}/ar/")
    for ip in local_ips():
        print(f"  LAN: {scheme}://{ip}:{args.port}/ar/")
    if not args.https:
        print("Camera/WebXR need HTTPS: use cloudflared, ngrok, GitHub Pages or --https.")
    print("Ctrl+C to stop.")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
