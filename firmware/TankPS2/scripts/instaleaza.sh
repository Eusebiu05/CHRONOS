#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
arduino-cli --config-file .arduino-cli.yaml core update-index
arduino-cli --config-file .arduino-cli.yaml core install arduino:avr@1.8.8
