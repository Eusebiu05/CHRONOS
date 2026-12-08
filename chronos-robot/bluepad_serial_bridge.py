#!/usr/bin/env python3
"""Punte locala USB pentru firmware-ul CHRONOS ESP32 Bluepad32."""

from __future__ import annotations

import glob
import json
import os
import select
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

HOST = "127.0.0.1"
PORT = 8765
BAUD = 115200
MAX_DRIVE_MS = 500
ACK_TIMEOUT_S = 1.0
HEARTBEAT_S = 0.2
MOVES = {"F", "B", "L", "R"}


class SerialBridge:
    def __init__(self) -> None:
        self.lock = threading.RLock()
        self.ack_condition = threading.Condition(self.lock)
        self.fd: int | None = None
        self.port: str | None = None
        self.reader_stop = threading.Event()
        self.mode = "MANUAL"
        self.firmware_online = False
        self.controller_connected = False
        self.r1_held = False
        self.armed = False
        self.last_state_at = 0.0
        self.last_ack: dict[str, object] | None = None
        self.last_done: dict[str, object] | None = None
        self.pending: dict[str, dict[str, object] | None] = {}
        self.sequence = 0
        threading.Thread(target=self._heartbeat_loop, daemon=True).start()

    def snapshot(self) -> dict[str, object]:
        with self.lock:
            fresh = self.fd is not None and self.last_state_at > 0 and time.monotonic() - self.last_state_at < 1.5
            return {
                "serialConnected": self.fd is not None,
                "firmwareOnline": fresh and self.firmware_online,
                "port": self.port,
                "mode": self.mode if fresh else "MANUAL",
                "controllerConnected": fresh and self.controller_connected,
                "r1Held": fresh and self.r1_held,
                "armed": fresh and self.armed,
                "lastAck": self.last_ack,
                "lastDone": self.last_done,
                "baud": BAUD,
                "maxDriveMs": MAX_DRIVE_MS,
            }

    def ports(self) -> list[str]:
        return [path for path in sorted(glob.glob("/dev/cu.*")) if "Bluetooth-Incoming" not in path]

    def connect(self, port: str) -> None:
        if port not in self.ports():
            raise ValueError("port is not an available macOS callout device")
        self.disconnect()
        import termios

        fd = os.open(port, os.O_RDWR | os.O_NOCTTY | os.O_NONBLOCK)
        attrs = termios.tcgetattr(fd)
        attrs[0] = 0
        attrs[1] = 0
        attrs[2] = termios.CS8 | termios.CLOCAL | termios.CREAD
        attrs[3] = 0
        attrs[4] = termios.B115200
        attrs[5] = termios.B115200
        attrs[6][termios.VMIN] = 0
        attrs[6][termios.VTIME] = 0
        termios.tcsetattr(fd, termios.TCSANOW, attrs)
        termios.tcflush(fd, termios.TCIOFLUSH)
        with self.lock:
            self.fd = fd
            self.port = port
            self.firmware_online = False
            self.controller_connected = False
            self.r1_held = False
            self.armed = False
            self.reader_stop = threading.Event()
            stop_event = self.reader_stop
        threading.Thread(target=self._reader_loop, args=(fd, stop_event), daemon=True).start()

    def disconnect(self) -> None:
        with self.lock:
            fd = self.fd
            self.fd = None
            self.port = None
            self.firmware_online = False
            self.controller_connected = False
            self.r1_held = False
            self.armed = False
            self.last_state_at = 0.0
            self.reader_stop.set()
            for event in self.pending.values():
                if event is not None:
                    event["signal"].set()  # type: ignore[union-attr]
            self.pending.clear()
        if fd is not None:
            try:
                os.close(fd)
            except OSError:
                pass

    def _write(self, line: str) -> None:
        raw = (line + "\n").encode("ascii")
        if len(raw) > 96:
            raise ValueError("serial frame too long")
        with self.lock:
            fd = self.fd
            if fd is None:
                raise ConnectionError("serial device is not connected")
            os.write(fd, raw)

    def _await_ack(self, command: str, suffix: str = "", timeout: float = ACK_TIMEOUT_S) -> dict[str, object]:
        command_id = uuid.uuid4().hex[:12]
        event = threading.Event()
        with self.lock:
            self.pending[command_id] = {"signal": event}
        try:
            self._write(f"{command} {command_id}{(' ' + suffix) if suffix else ''}")
            if not event.wait(timeout):
                raise TimeoutError("firmware did not acknowledge command")
            with self.lock:
                result = self.pending.get(command_id)
                if not result or "result" not in result:
                    raise ConnectionError("serial connection lost before acknowledgement")
                response = result["result"]
                if not isinstance(response, dict) or not response.get("ok"):
                    raise ValueError(str(response.get("message", "firmware rejected command")) if isinstance(response, dict) else "firmware rejected command")
                return response
        finally:
            with self.lock:
                self.pending.pop(command_id, None)

    def set_mode(self, mode: str) -> dict[str, object]:
        if mode not in {"MANUAL", "AI"}:
            raise ValueError("mode must be MANUAL or AI")
        state = self.snapshot()
        if mode == "AI" and not (state["firmwareOnline"] and state["controllerConnected"] and state["r1Held"]):
            raise PermissionError("connect the PS5 controller and hold R1 before enabling AI mode")
        self._await_ack("STOP")
        result = self._await_ack("MODE", mode)
        return result

    def command(self, command: str, duration: int) -> dict[str, object]:
        if command == "S":
            return self._await_ack("STOP")
        if command not in MOVES:
            raise ValueError("only F, B, L, R, S are accepted")
        if isinstance(duration, bool) or not isinstance(duration, int) or not 100 <= duration <= MAX_DRIVE_MS:
            raise ValueError(f"duration must be 100-{MAX_DRIVE_MS} ms")
        state = self.snapshot()
        if state["mode"] != "AI" or not state["firmwareOnline"] or not state["controllerConnected"] or not state["r1Held"] or not state["armed"]:
            raise PermissionError("AI motion requires AI mode, a connected controller, and R1 authorization")
        return self._await_ack("CMD", f"{command} {duration}")

    def stop(self) -> dict[str, object]:
        return self._await_ack("STOP")

    def _reader_loop(self, fd: int, stop_event: threading.Event) -> None:
        buffer = bytearray()
        while not stop_event.is_set():
            try:
                ready, _, _ = select.select([fd], [], [], 0.15)
                if not ready:
                    continue
                data = os.read(fd, 512)
                if not data:
                    continue
                buffer.extend(data)
                if len(buffer) > 2048:
                    buffer.clear()
                    continue
                while b"\n" in buffer:
                    raw, _, remainder = buffer.partition(b"\n")
                    buffer = bytearray(remainder)
                    self._parse_line(raw.decode("ascii", errors="ignore").strip())
            except (OSError, ValueError):
                self.disconnect()
                return

    def _parse_line(self, line: str) -> None:
        parts = line.split()
        if not parts:
            return
        with self.lock:
            if parts[0] == "STATE" and len(parts) == 5:
                mode, controller, r1, armed = parts[1:]
                if mode not in {"MANUAL", "AI"} or any(value not in {"0", "1"} for value in (controller, r1, armed)):
                    return
                self.last_state_at = time.monotonic()
                self.mode = mode
                self.controller_connected = controller == "1"
                self.r1_held = r1 == "1"
                self.armed = armed == "1"
                self.firmware_online = True
            elif parts[0] == "READY":
                return
            elif parts[0] in {"ACK", "ERR"} and len(parts) >= 3:
                command_id = parts[1]
                result = {"ok": parts[0] == "ACK" and parts[2] == "OK", "message": " ".join(parts[2:])}
                self.last_ack = {"id": command_id, **result, "at": time.time()}
                pending = self.pending.get(command_id)
                if pending is not None:
                    pending["result"] = result
                    pending["signal"].set()  # type: ignore[union-attr]
            elif parts[0] == "DONE" and len(parts) >= 2:
                self.last_done = {"id": parts[1], "message": " ".join(parts[2:]), "at": time.time()}

    def _heartbeat_loop(self) -> None:
        while True:
            time.sleep(HEARTBEAT_S)
            try:
                with self.lock:
                    active = self.fd is not None
                    self.sequence += 1
                    sequence = self.sequence
                if active:
                    self._write(f"HB {sequence}")
            except (OSError, ConnectionError, ValueError):
                self.disconnect()


bridge = SerialBridge()


class Handler(BaseHTTPRequestHandler):
    server_version = "CHRONOS-Serial-Bridge/1"

    def log_message(self, _format: str, *_args: object) -> None:
        return

    def _origin(self) -> str | None:
        origin = self.headers.get("Origin", "")
        parsed = urlparse(origin)
        if parsed.scheme in {"http", "https"} and parsed.hostname in {"localhost", "127.0.0.1"}:
            return origin
        return None

    def _send(self, status: int, payload: dict[str, object]) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        origin = self._origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        if not self._origin():
            self.send_error(403)
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", self._origin() or "")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    def _body(self) -> dict[str, object]:
        size = int(self.headers.get("Content-Length", "0"))
        if size < 0 or size > 2048:
            raise ValueError("request body too large")
        value = json.loads(self.rfile.read(size) or b"{}")
        if not isinstance(value, dict):
            raise ValueError("request must be an object")
        return value

    def do_GET(self) -> None:
        if self.path == "/api/status":
            self._send(200, bridge.snapshot())
        elif self.path == "/api/ports":
            self._send(200, {"ports": bridge.ports()})
        else:
            self._send(404, {"error": "not found"})

    def do_POST(self) -> None:
        try:
            body = self._body()
            if self.path == "/api/connect":
                port = body.get("port")
                if not isinstance(port, str):
                    raise ValueError("port is required")
                bridge.connect(port)
                result: dict[str, object] = {"connected": True, "port": port}
            elif self.path == "/api/disconnect":
                bridge.disconnect()
                result = {"connected": False}
            elif self.path == "/api/mode":
                mode = body.get("mode")
                if not isinstance(mode, str):
                    raise ValueError("mode is required")
                result = bridge.set_mode(mode)
            elif self.path == "/api/command":
                command = body.get("command")
                duration = body.get("durationMs", 0)
                if not isinstance(command, str):
                    raise ValueError("command is required")
                result = bridge.command(command, duration)  # type: ignore[arg-type]
            elif self.path == "/api/stop":
                result = bridge.stop()
            else:
                self._send(404, {"error": "not found"})
                return
            self._send(200, {"ok": True, **result, "status": bridge.snapshot()})
        except PermissionError as error:
            self._send(409, {"ok": False, "error": str(error), "status": bridge.snapshot()})
        except TimeoutError as error:
            self._send(504, {"ok": False, "error": str(error), "status": bridge.snapshot()})
        except (ValueError, json.JSONDecodeError) as error:
            self._send(400, {"ok": False, "error": str(error), "status": bridge.snapshot()})
        except (OSError, ConnectionError) as error:
            self._send(503, {"ok": False, "error": str(error), "status": bridge.snapshot()})


class LocalServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    print(f"CHRONOS serial bridge listening on http://{HOST}:{PORT} (115200 baud)")
    try:
        LocalServer((HOST, PORT), Handler).serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        bridge.disconnect()
