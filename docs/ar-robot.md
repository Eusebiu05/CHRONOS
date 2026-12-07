# CHRONOS AR ↔ robot

Cum leagă aplicația AR de robotul fizic, fără mixed-content și fără să expui
ESP32-ul direct pe internet.

## Arhitectură

```
iPhone 13 / Safari
  AR (MindAR / Quick Look / preview) + panou robot
        │  HTTPS, same-origin
        ▼
Mac — tools/serve_ar.py
  servește ar/  +  proxy /robot/*  ->  ESP32 /api/*
        │  HTTP în LAN
        ▼
ESP32 DevKit — CHRONOS LINK
  /api/robot, /api/stop, /api/reset, /api/intent, /api/status
        │  UART 115200, frame-uri cu checksum
        ▼
Arduino UNO + QGPMaker shield
  mecanum, rampă, watchdog 600 ms, PS2, e-stop
        ▲
        │ UDP 4210
ESP32-C5 — CHRONOS EAR
  clasificator mic de intenții (MLP 96-32-12)
```

De ce proxy:

- pagina AR rulează pe **HTTPS** (camera + WebXR + MindAR);
- ESP32-ul expune **HTTP** în LAN;
- un fetch direct `http://192.168.4.1` din pagina HTTPS este blocat ca
  mixed-content;
- `serve_ar.py` servește pagina și proxy-ează `/robot/*` către ESP32, deci
  browserul vede o singură origine HTTPS.

## Două moduri de rețea

### A. Offline, recomandat pentru demo

Mac-ul și iPhone-ul intră în AP-ul **CHRONOS**; ESP32-ul rămâne la
`192.168.4.1`. Nu ai nevoie de internet.

```bash
# o singură dată: certificat local + instalarea CA pe iPhone
brew install mkcert
mkcert -install
./tools/make_ar_cert.sh
# AirDrop ar/certs/rootCA.pem pe iPhone, instalează profilul și activează
# încrederea în Certificate Trust Settings

python3 tools/serve_ar.py --https --port 8443 \
  --robot-url http://192.168.4.1
```

Pe iPhone, în Safari:

```
https://<ip-mac>:8443/ar/track.html
```

Quick Look nu are nevoie de proxy, dar nu poate controla robotul.

### B. Online, cu tunel HTTPS

ESP32-ul se conectează la WiFi-ul sălii ca **STA**; Mac-ul și iPhone-ul sunt în
aceeași rețea. Pune în `firmware/esp32_link/config.local.h`:

```cpp
#define STA_SSID "wifi-sala"
#define STA_PASSWORD "..."
```

Găsește IP-ul STA din serial monitor sau din `/api/status`, apoi:

```bash
python3 tools/serve_ar.py --port 8123 \
  --robot-url http://<ip-esp32-sta>
cloudflared tunnel --url http://127.0.0.1:8123
```

Deschide URL-ul HTTPS afișat, cu `/ar/track.html`.

> Dacă Mac-ul stă pe AP-ul CHRONOS, nu are internet și tunelul moare. Pentru
> modul online, folosește STA-ul ESP32-ului în WiFi-ul sălii (sau Ethernet pe
> Mac).

## Endpoint-uri expuse de bridge

| AR cheamă | ESP32 primește |
| --- | --- |
| `GET /robot/status` | `GET /api/status` |
| `POST /robot/robot` | `POST /api/robot` |
| `POST /robot/stop` | `POST /api/stop` |
| `POST /robot/reset` | `POST /api/reset` |
| `POST /robot/intent` | `POST /api/intent` |
| `POST /robot/servo` | `POST /api/servo` |

Exemplu:

```bash
curl http://127.0.0.1:8123/robot/status
curl -X POST http://127.0.0.1:8123/robot/robot \
  -H 'Content-Type: application/json' \
  -d '{"vx":600,"vy":0,"w":0,"ms":800}'
```

## Panoul robot din AR

Butonul flotant **Robot** (stânga jos) deschide panoul:

- status ESP32 / UNO / baterie / C5;
- D-pad: înainte, înapoi, stânga, dreapta, rotire;
- **STOP** și **Reset e-stop**;
- **Privește** — sweep stânga-dreapta;
- **Călătorește** — înainte/înapoi + rotire;
- comandă vocală (Web Speech API, `ro-RO`) sau text;
- textul este trimis la `/robot/intent`; C5-ul îl clasifică local, iar panoul
  execută intenția.

Reacții automate:

- la detectarea cardului: un mic „privește” de bun venit;
- la atingerea unui hotspot: robotul face un sweep, ca să „privească” obiectul;
- la schimbarea epocii: gestul „călătorește”;
- la pierderea cardului, ieșire sau `visibilitychange`: **stop**;
- watchdog-ul UNO oprește oricum motoarele după 600 ms fără comenzi.

## Siguranță

- Comenzile sunt one-shot (100–850 ms), nu „hold”; nu rămâne motorul pornit.
- ESP32-ul repetă comanda la 20 Hz și trimite stop la expirarea duratei.
- UNO-ul are rampă de accelerație, limită PWM, watchdog și e-stop latch.
- SELECT de pe PS2 este e-stop fizic; START re-armează.
- Panoul trimite stop la pierderea targetului, ieșire și ascunderea paginii.
- Prima probă: roți ridicate, apoi masă liberă.

## Demo în 5 pași

1. Pornește robotul; așază cardul pe masă.
2. Deschide `track.html`, începe AR, confirmă camera.
3. Deschide panoul **Robot**; verifică „Robot online” și bateria.
4. Atinge sanctuarul: card + voce + robot sweep.
5. Spune „mergi înainte”, apoi „du-mă în Brașov”: robotul mișcă, AR-ul schimbă
   epoca, robotul face gestul de călătorie. La final, **STOP**.

## Fără hardware: mock

```bash
python3 tools/mock_robot.py --port 8090
python3 tools/serve_ar.py --port 8123 \
  --robot-url http://127.0.0.1:8090
```

Statusul conține `"mock": true`, iar panoul afișează **Robot demo (mock)**.
Comenzile apar în terminalul mock-ului.

## Troubleshooting

| Simptom | Verifică |
| --- | --- |
| „Robot deconectat” | `--robot-url`, IP-ul ESP32, aceeași rețea; `curl /robot/status` |
| „Bridge dezactivat” | pornește `serve_ar.py` cu `--robot-url` |
| ESP32 online, UNO offline | UART D8/D9 ↔ GPIO16/17, divizor pe TX UNO, GND comun |
| C5 offline | ESP32 și C5 în același AP; UDP 4210; LED C5 |
| Mișcarea nu e dreaptă | verifică `MOTOR_POLARITY`, `MECANUM_VY_SIGN`, `MECANUM_W_SIGN` cu roți ridicate |
| iOS 27 nu pornește MindAR | folosește Quick Look pentru AR nativ sau `index.html?fallback=camera` pentru cameră + panou robot |
| Panoul nu apare | `#robot-mount` există în pagină; `robot-panel.js` încărcat |
