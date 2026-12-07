#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
PYTHON="${PYTHON:-/usr/bin/python3}"
if [[ ! -x .venv/bin/python ]]; then
  "$PYTHON" -m venv .venv
fi
.venv/bin/python -m pip install 'pyserial==3.5'
.venv/bin/python -c 'import tkinter, serial; print("Tk", tkinter.TkVersion, "pySerial", serial.VERSION)'
