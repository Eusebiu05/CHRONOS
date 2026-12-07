"""Bridge intre aplicatie si ESP32 pe portul serial.

Tine COM4 deschis permanent (deschiderea portului reseteaza placa) si primeste
audio ADPCM de la ruta /api/robot/say pe 127.0.0.1:8788.

Protocol: 4 octeti lungime (big endian) + datele ADPCM. Raspuns: "ok".
"""

from __future__ import annotations

import socket
import struct
import sys
import threading
import time

import serial

SERIAL_PORT = "COM4"
BAUD = 460800
HOST = "127.0.0.1"
PORT = 8788
CHUNK = 400
PACING = 1.0 / 30.0


def pump(connection: socket.socket, device: serial.Serial, lock: threading.Lock) -> None:
    try:
        opcode = connection.recv(1)
        if not opcode:
            return

        if opcode == b"C":
            line = b""
            while not line.endswith(b"\n"):
                part = connection.recv(1)
                if not part:
                    break
                line += part
            with lock:
                device.write(line)
                device.flush()
            connection.sendall(b"ok")
            print(f"comanda {line.decode('utf-8', 'replace').strip()}", flush=True)
            return

        header = b""
        while len(header) < 4:
            part = connection.recv(4 - len(header))
            if not part:
                return
            header += part
        size = struct.unpack(">I", header)[0]
        if size <= 0 or size > 400_000:
            connection.sendall(b"bad size")
            return

        data = b""
        while len(data) < size:
            part = connection.recv(min(8192, size - len(data)))
            if not part:
                break
            data += part
        if len(data) != size:
            connection.sendall(b"short")
            return

        device.write(f"#M {size}\n".encode())
        device.flush()
        for start in range(0, size, CHUNK):
            with lock:
                device.write(data[start : start + CHUNK])
                device.flush()
            time.sleep(PACING)
        connection.sendall(b"ok")
        print(f"trimis {size} bytes", flush=True)
    except Exception as error:  # noqa: BLE001 - bridge stays alive
        print(f"eroare: {error}", flush=True)
        try:
            connection.sendall(b"error")
        except OSError:
            pass
    finally:
        connection.close()


def main() -> int:
    device = serial.Serial(SERIAL_PORT, BAUD, timeout=0.2, dsrdtr=False)
    device.dtr = False
    device.rts = False
    print(f"bridge pe {SERIAL_PORT}, ascult pe {HOST}:{PORT}", flush=True)

    server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    server.bind((HOST, PORT))
    server.listen(4)
    lock = threading.Lock()

    def reader() -> None:
        while True:
            try:
                line = device.readline()
                if line:
                    sys.stdout.write(line.decode("utf-8", "replace"))
                    sys.stdout.flush()
            except Exception:  # noqa: BLE001
                time.sleep(0.5)

    threading.Thread(target=reader, daemon=True).start()

    while True:
        connection, _ = server.accept()
        threading.Thread(
            target=pump, args=(connection, device, lock), daemon=True
        ).start()


if __name__ == "__main__":
    sys.exit(main())
