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
import json
import socket
import ssl
import urllib.error
import urllib.request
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


ROBOT_PATHS = {
    "/robot/status": "/api/status",
    "/robot/health": "/api/status",
    "/robot/robot": "/api/robot",
    "/robot/stop": "/api/stop",
    "/robot/reset": "/api/reset",
    "/robot/intent": "/api/intent",
    "/robot/servo": "/api/servo",
}


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".usdz": "model/vnd.usdz+zip",
        ".mind": "application/octet-stream",
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".wasm": "application/wasm",
    }

    def __init__(self, *args, robot_url: str = "", robot_timeout: float = 4.0, **kwargs) -> None:
        self.robot_url = robot_url.rstrip("/")
        self.robot_timeout = robot_timeout
        super().__init__(*args, **kwargs)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def do_GET(self) -> None:  # noqa: N802 (http.server API)
        if self.path.startswith("/robot/"):
            self.forward_robot("GET")
            return
        if self.path in ("", "/"):
            self.send_response(302)
            self.send_header("Location", "/ar/")
            self.end_headers()
            return
        super().do_GET()

    def do_POST(self) -> None:  # noqa: N802 (http.server API)
        if self.path.startswith("/robot/"):
            self.forward_robot("POST")
            return
        self.send_error(404)

    def do_OPTIONS(self) -> None:  # noqa: N802 (http.server API)
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Chronos-Token")
        self.end_headers()

    def forward_robot(self, method: str) -> None:
        if not self.robot_url:
            self.send_json(503, {"ok": False, "error": "Robot bridge disabled. Start with --robot-url."})
            return

        api_path = ROBOT_PATHS.get(self.path)
        if api_path is None:
            self.send_json(404, {"ok": False, "error": "Unknown robot endpoint"})
            return

        body = None
        if method == "POST":
            length = int(self.headers.get("Content-Length", "0") or 0)
            body = self.rfile.read(length) if length else b"{}"

        request = urllib.request.Request(self.robot_url + api_path, data=body, method=method)
        request.add_header("Content-Type", "application/json")
        token = self.headers.get("X-Chronos-Token")
        if token:
            request.add_header("X-Chronos-Token", token)

        try:
            with urllib.request.urlopen(request, timeout=self.robot_timeout) as response:
                payload = response.read()
                self.send_response(response.status)
                self.send_header("Content-Type", response.headers.get("Content-Type", "application/json"))
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(payload)
        except urllib.error.HTTPError as error:
            payload = error.read()
            self.send_response(error.code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(payload)
        except Exception as error:  # noqa: BLE001 - bridge must report any LAN failure
            self.send_json(502, {"ok": False, "error": f"Robot bridge error: {error}"})

    def send_json(self, status: int, data: dict) -> None:
        payload = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, fmt: str, *args) -> None:
        print(f"[ar] {self.address_string()} {fmt % args}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve CHRONOS AR")
    parser.add_argument("--port", type=int, default=8123)
    parser.add_argument("--bind", default="0.0.0.0")
    parser.add_argument("--https", action="store_true")
    parser.add_argument("--cert", type=Path, default=DEFAULT_CERT)
    parser.add_argument("--key", type=Path, default=DEFAULT_KEY)
    parser.add_argument("--robot-url", default="", help="ESP32 base URL, e.g. http://192.168.4.1")
    parser.add_argument("--robot-timeout", type=float, default=4.0)
    args = parser.parse_args()

    server = http.server.ThreadingHTTPServer(
        (args.bind, args.port),
        partial(
            Handler,
            directory=str(ROOT),
            robot_url=args.robot_url,
            robot_timeout=args.robot_timeout,
        ),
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
    if args.robot_url:
        print(f"Robot bridge: /robot/* -> {args.robot_url}/api/*")
    else:
        print("Robot bridge disabled. Use --robot-url http://<esp32-ip> to enable it.")
    if not args.https:
        print("Camera/WebXR need HTTPS: use cloudflared, ngrok, GitHub Pages or --https.")
    print("Ctrl+C to stop.")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
