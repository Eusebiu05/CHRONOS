#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
CLI="$(command -v arduino-cli)"
CONFIG="$ROOT/.arduino-cli.yaml"

case "${1:-build}" in
  build)
    "$CLI" --config-file "$CONFIG" compile --fqbn arduino:avr:uno --libraries "$ROOT/../libraries" "$ROOT"
    ;;
  detect)
    python3 scripts/uno_port.py
    ;;
  upload)
    PORT="$(python3 scripts/uno_port.py --verify-atmega328p)"
    "$CLI" --config-file "$CONFIG" compile --fqbn arduino:avr:uno --libraries "$ROOT/../libraries" "$ROOT"
    "$CLI" --config-file "$CONFIG" upload --fqbn arduino:avr:uno --port "$PORT" --verify "$ROOT"
    ;;
  monitor)
    PORT="$(python3 scripts/uno_port.py --verify-atmega328p)"
    "$CLI" monitor --port "$PORT" --config baudrate=115200
    ;;
  *)
    print -u2 "Comenzi: detect | build | upload | monitor"
    exit 2
    ;;
esac
