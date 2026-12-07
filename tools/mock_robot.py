#!/usr/bin/env python3
"""Mock CHRONOS ESP32 for developing the AR robot panel without hardware.

It implements the same /api/status, /api/robot, /api/stop, /api/reset,
/api/intent and /api/servo endpoints as firmware/esp32_link, so the
serve_ar.py bridge can point at it:

    python3 tools/mock_robot.py --port 8090
    python3 tools/serve_ar.py --port 8123 --robot-url http://127.0.0.1:8090

The status JSON contains "mock": true, and the AR panel shows "demo (mock)".
"""

from __future__ import annotations

import argparse
import json
import math
import re
import unicodedata
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def normalize(text: str) -> str:
    text = text.lower()
    text = unicodedata.normalize("NFD", text)
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9 ]+", " ", text).strip()


class State:
    def __init__(self) -> None:
        self.vx = 0
        self.vy = 0
        self.w = 0
        self.ms = 0
        self.mode = 0
        self.estop = False
        self.battery_mv = 12100
        self.last_intent = "none"
        self.confidence = 0.0
        self.commands = 0

    def status(self) -> dict:
        return {
            "ok": True,
            "type": "status",
            "version": "mock-1.0",
            "mock": True,
            "uptime_ms": 0,
            "free_heap": 240000,
            "wifi": {
                "ap_ssid": "CHRONOS",
                "ap_ip": "192.168.4.1",
                "sta_configured": True,
                "sta_connected": True,
                "sta_ip": "192.168.1.50",
                "rssi": -48,
            },
            "llm": {"configured": False, "model": "mock", "base_url": "", "has_key": False},
            "uno": {
                "online": True,
                "mode": self.mode,
                "status": 1 if self.estop else 0,
                "ps2": False,
                "armed": False,
                "estop": self.estop,
                "vx": self.vx,
                "vy": self.vy,
                "w": self.w,
                "battery_mv": self.battery_mv,
                "seq": self.commands,
                "age_ms": 40,
            },
            "c5": {
                "online": True,
                "ip": "192.168.1.51",
                "rssi": -52,
                "last_intent": self.last_intent,
                "confidence": round(self.confidence, 3),
                "inferences": self.commands,
                "latency_us": 740,
            },
            "chat_queue": 0,
        }


STATE = State()


def classify(text: str) -> tuple[str, float]:
    t = normalize(text)
    rules = [
        ("stop", ["opreste", "stop", "stai", "halt", "frana"]),
        ("scene_dacia", ["dacia", "sarmizegetusa", "dacii", "dacilor"]),
        ("scene_medieval", ["brasov", "medieval", "biserica neagra", "evul mediu"]),
        ("turn_left", ["intoarce-te la stanga", "roteste la stanga", "vireaza la stanga"]),
        ("turn_right", ["intoarce-te la dreapta", "roteste la dreapta", "vireaza la dreapta"]),
        ("strafe_left", ["la stanga", "strafe left", "laterala stanga"]),
        ("strafe_right", ["la dreapta", "strafe right", "laterala dreapta"]),
        ("backward", ["inapoi", "spate", "reculeaza", "back", "reverse"]),
        ("forward", ["inainte", "fata", "drept", "avanseaza", "forward", "mergi"]),
        ("explain", ["ce este", "explica", "spune-mi", "ce vad", "detalii"]),
        ("greet", ["salut", "buna", "hei", "hello", "cine esti"]),
    ]
    for intent, words in rules:
        if any(word in t for word in words):
            return intent, 0.94
    return "unknown", 0.41


class Handler(BaseHTTPRequestHandler):
    def send_json(self, status: int, data: dict) -> None:
        payload = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return {}
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            return {}

    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/api/status":
            self.send_json(200, STATE.status())
        else:
            self.send_json(404, {"ok": False, "error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        body = self.read_json()
        stamp = datetime.now().strftime("%H:%M:%S")

        if self.path == "/api/robot":
            if STATE.estop:
                self.send_json(409, {"ok": False, "error": "e-stop"})
                return
            STATE.vx = int(body.get("vx", 0))
            STATE.vy = int(body.get("vy", 0))
            STATE.w = int(body.get("w", 0))
            STATE.ms = int(body.get("ms", 0))
            STATE.mode = 2
            STATE.commands += 1
            print(
                f"[{stamp}] MOVE vx={STATE.vx:5d} vy={STATE.vy:5d} w={STATE.w:5d} ms={STATE.ms}",
                flush=True,
            )
            self.send_json(200, {"ok": True, "vx": STATE.vx, "vy": STATE.vy, "w": STATE.w, "ms": STATE.ms})
            return

        if self.path == "/api/stop":
            STATE.vx = STATE.vy = STATE.w = STATE.ms = 0
            STATE.mode = 0
            print(f"[{stamp}] STOP", flush=True)
            self.send_json(200, {"ok": True, "stopped": True})
            return

        if self.path == "/api/reset":
            STATE.estop = False
            STATE.vx = STATE.vy = STATE.w = 0
            STATE.mode = 0
            print(f"[{stamp}] RESET E-STOP", flush=True)
            self.send_json(200, {"ok": True, "estop": False})
            return

        if self.path == "/api/intent":
            text = str(body.get("text", ""))
            intent, confidence = classify(text)
            STATE.last_intent = intent
            STATE.confidence = confidence
            print(f"[{stamp}] INTENT {intent} {confidence:.2f} · {text}", flush=True)
            self.send_json(200, {"ok": True, "intent": intent, "confidence": confidence, "source": "mock-c5"})
            return

        if self.path == "/api/servo":
            servo = int(body.get("servo", 0))
            angle = int(body.get("angle", 90))
            print(f"[{stamp}] SERVO {servo} -> {angle}", flush=True)
            self.send_json(200, {"ok": True, "servo": servo, "angle": angle})
            return

        self.send_json(404, {"ok": False, "error": "not found"})

    def log_message(self, fmt: str, *args) -> None:
        pass


def main() -> None:
    parser = argparse.ArgumentParser(description="Mock CHRONOS ESP32 robot")
    parser.add_argument("--port", type=int, default=8090)
    parser.add_argument("--bind", default="127.0.0.1")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.bind, args.port), Handler)
    print(f"CHRONOS mock robot on http://127.0.0.1:{args.port}")
    print("Endpoints: /api/status, /api/robot, /api/stop, /api/reset, /api/intent, /api/servo")
    print("Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
