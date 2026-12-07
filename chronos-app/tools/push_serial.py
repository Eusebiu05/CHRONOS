"""Trimite audio ADPCM pe portul serial catre ESP32.

Citeste bytes din stdin si ii trimite dupa headerul `#A <lungime>`, in ritm de
8.5 KB/s ca sa nu depaseasca bufferul de recepție al placii.
"""

from __future__ import annotations

import argparse
import sys
import time

import serial

CHUNK = 850


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", default="COM4")
    parser.add_argument("--baud", type=int, default=115200)
    args = parser.parse_args()

    data = sys.stdin.buffer.read()
    if not data:
        print("fara audio", file=sys.stderr)
        return 1

    port = serial.Serial(args.port, args.baud, timeout=1, dsrdtr=False)
    port.dtr = False
    port.rts = False
    time.sleep(0.2)
    port.write(f"#A {len(data)}\n".encode())
    port.flush()

    for start in range(0, len(data), CHUNK):
        port.write(data[start : start + CHUNK])
        port.flush()
        time.sleep(0.1)

    time.sleep(1.5)
    port.close()
    print(f"trimis {len(data)} bytes", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
