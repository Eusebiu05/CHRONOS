#!/usr/bin/env python3
"""Detecteaza un UNO unic; optional citeste semnatura ATmega328P fara scriere."""

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / ".arduino-cli.yaml"
FQBN = "arduino:avr:uno"


def gaseste_port():
    rezultat = subprocess.run(
        ["arduino-cli", "--config-file", str(CONFIG), "board", "list", "--format", "json"],
        capture_output=True, text=True, check=True,
    )
    document = json.loads(rezultat.stdout)
    porturi = []
    for element in document.get("detected_ports", []):
        potriviri = element.get("matching_boards", [])
        if any(placa.get("fqbn") == FQBN for placa in potriviri):
            porturi.append(element["port"]["address"])
    if len(porturi) != 1:
        if not porturi:
            print("Nu a fost detectat un Arduino Uno R3 pe USB.", file=sys.stderr)
        else:
            print("Au fost detectate mai multe placi Uno; lasa conectata una singura.", file=sys.stderr)
        raise SystemExit(2)
    return porturi[0]


def verifica_atmega(port):
    directoare = ROOT / ".arduino/data/packages/arduino/tools/avrdude"
    executabile = list(directoare.glob("*/bin/avrdude"))
    if len(executabile) != 1:
        print("Nu gasesc un singur avrdude in toolchain-ul local Arduino.", file=sys.stderr)
        raise SystemExit(2)
    comanda = [str(executabile[0]), "-p", "atmega328p", "-c", "arduino",
               "-P", port, "-b", "115200", "-n", "-U", "signature:r:-:h"]
    rezultat = subprocess.run(comanda, capture_output=True, text=True, check=False, timeout=12)
    detalii = rezultat.stdout + "\n" + rezultat.stderr
    compact = re.sub(r"[^0-9a-f]", "", detalii.lower())
    if rezultat.returncode != 0 or "1e950f" not in compact:
        print("Semnatura ATmega328P 1E950F nu a fost confirmata; upload anulat.", file=sys.stderr)
        print(detalii, file=sys.stderr)
        raise SystemExit(3)
    print("Semnatura ATmega328P 1E950F confirmata prin citire read-only.", file=sys.stderr)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify-atmega328p", action="store_true")
    args = parser.parse_args()
    port = gaseste_port()
    if args.verify_atmega328p:
        verifica_atmega(port)
    print(port)


if __name__ == "__main__":
    main()
