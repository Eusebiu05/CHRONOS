# CHRONOS — wiring și punere în funcțiune

## 1. UNO + QGPMaker Motor Shield V5.3

- Arduino UNO R3 pe shield-ul QGPMaker; PCA9685 la `0x60` pe I2C (`A4` SDA,
  `A5` SCL).
- Baterie 11.1–12 V pe borna shield-ului. Nu alimenta motoarele din USB.
- Motoare mecanum:
  - `M1` = față stânga
  - `M2` = față dreapta
  - `M3` = spate stânga
  - `M4` = spate dreapta
- PS2: `D13` CLK, `D11` CMD, `D10` ATT, `D12` DAT; 3.3 V și GND după
  receptor.
- Servourile opționale stau pe PCA9685 (nu pe pinii UNO).
- Prima probă: **roți ridicate**. Dacă o roată merge invers, schimbă semnul în
  `firmware/ChronosUno/config.h` (`MOTOR_POLARITY`, `MECANUM_VY_SIGN`,
  `MECANUM_W_SIGN`), nu re-cablează.

## 2. UNO ↔ ESP32 DevKit

UNO-ul folosește `AltSoftSerial` pe `D8` (RX) și `D9` (TX), 115200 baud.
PS2 folosește `D10–D13`, deci nu se suprapun.

| UNO | ESP32 | Observații |
| --- | --- | --- |
| `D8` RX | `GPIO17` TX | direct 3.3 V, acceptat de UNO |
| `D9` TX | `GPIO16` RX | **divizor 1k / 2k la GND** (5 V → 3.3 V) |
| GND | GND | obligatoriu comun |

Divizor: `D9 — 1k — GPIO16 — 2k — GND`. Fără el riști să arzi pinul ESP32.

Alimentare:

- ESP32 pe un **buck 5 V / 2 A** din bateria de 12 V, cu condensator 470 µF;
- nu alimenta ESP32 din pinul 5 V al UNO-ului când motoarele sunt în sarcină;
- GND comun între UNO, ESP32, buck și baterie.

## 3. ESP32-C5 (CHRONOS EAR)

- Alimentare USB sau 5 V stable; GND comun opțional (comunicarea e WiFi).
- Se conectează la AP-ul `CHRONOS` și trimite UDP la `192.168.4.1:4210`.
- LED RGB pe `GPIO8` (dacă placa îl are): albastru = connecting, verde = online,
  portocaliu = inferență.
- Consolă serială 115200: scrie „mergi înainte” și C5-ul trimite intenția la
  hub.

## 4. Rețea

### Varianta offline (demo)

1. Pornește ESP32-ul; creează AP-ul `CHRONOS` / `chronos25h`.
2. Conectează Mac-ul la `CHRONOS`; rulează serverul AR cu proxy:
   ```bash
   python3 tools/serve_ar.py --https --port 8443 --robot-url http://192.168.4.1
   ```
3. Conectează iPhone-ul la `CHRONOS`; deschide
   `https://<ip-mac>:8443/ar/track.html`.
4. Quick Look nu are nevoie de proxy; controlul robotului cere track/preview.

### Varianta online

- Setează `STA_SSID` / `STA_PASSWORD` în
  `firmware/esp32_link/config.local.h`.
- ESP32-ul stă în WiFi-ul sălii; Mac-ul și iPhone-ul în aceeași rețea.
- Află IP-ul STA din serial sau `/api/status`.
- Pornește `serve_ar.py --robot-url http://<ip-esp32-sta>` + `cloudflared`.

## 5. Flash

```bash
# UNO
arduino-cli compile --fqbn arduino:avr:uno \
  --libraries firmware/libraries firmware/ChronosUno
arduino-cli upload --fqbn arduino:avr:uno --port /dev/cu.usbmodem... \
  firmware/ChronosUno

# ESP32 LINK (4 MB, partiție custom)
arduino-cli compile --fqbn esp32:esp32:esp32 \
  --board-options PartitionScheme=custom \
  --libraries firmware/libraries firmware/esp32_link
arduino-cli upload --fqbn esp32:esp32:esp32 \
  --board-options PartitionScheme=custom --port /dev/cu.usbserial... \
  firmware/esp32_link

# ESP32-C5 EAR
arduino-cli compile --fqbn esp32:esp32:esp32c5 \
  --libraries firmware/libraries firmware/esp32c5_ear
arduino-cli upload --fqbn esp32:esp32:esp32c5 --port /dev/cu.usbmodem... \
  firmware/esp32c5_ear
```

LittleFS cu aplicația web pe ESP32 LINK (opțional; pentru AR folosim Mac-ul):

```bash
# imagine LittleFS + flash la 0x1B0000 (partiția custom)
# vezi tools/build_fs.sh (dacă există) sau folosește meniul Arduino IDE
```

## 6. Verificare rapidă

1. Roți ridicate; pornește UNO + ESP32.
2. `curl http://<esp32>/api/status` → `uno.online: true`.
3. `curl -X POST http://<esp32>/api/robot -d '{"vx":400,"vy":0,"w":0,"ms":600}'`
   → roțile înainte 0.6 s, apoi stop automat.
4. Prin proxy: `curl http://127.0.0.1:8123/robot/status`.
5. Deschide AR, panoul Robot, apasă **STOP** imediat după prima mișcare.
