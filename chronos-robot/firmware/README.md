# Firmware

Aici intră sketch-urile, câte un folder fiecare:

- `uno/` — Arduino Uno: motoare, servo, difuzor, citire senzori, JSON pe linie la 115200.
- `esp1-bridge/` — ESP32 punte: primește `MOVE,<stânga>,<dreapta>` / `STOP` / `PING` de la C5 și le traduce la Uno la 9600.
- `esp2-local/` — ESP32-C5: model MLP int8 antrenat offline, alege mișcarea pentru fiecare moment al Asediului Sucevei.

Contractul e `../protocol.json`, descris în `../PROTOCOL.md`.

## esp2-local (ESP32-C5)

Build și flash (Arduino core 3.x, board ESP32C5 Dev Module):

```bash
arduino-cli compile -b esp32:esp32:esp32c5 firmware/esp2-local
arduino-cli upload -p COM4 -b esp32:esp32:esp32c5 firmware/esp2-local
```

Wiring către puntea ESP32: GPIO4 (TX) → RX punte, GPIO5 (RX) → TX punte, GND comun. 115200 8N1.

Reteaua se antrenează cu `python train/train_policy.py` și scrie `src/policy.h`
(615 parametri, acuratețe 97% față de tabelul de comportamente).

