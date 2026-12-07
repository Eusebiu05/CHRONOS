# CHRONOS AR

Modul de realitate augmentată pentru patrimoniul cultural, gândit să ruleze
**pe iPhone 13, în Safari**, fără aplicație instalată.

Sunt două moduri reale de AR, plus previzualizarea 3D:

| Mod | Tehnologie | Tracking | Ce oferă |
| --- | --- | --- | --- |
| **AR Quick Look** | ARKit nativ, fișier USDZ | plan (masă/podea), lumină, umbre | cea mai stabilă variantă pe iPhone; macheta e plasată în cameră |
| **AR cu card** | MindAR image tracking + Three.js | imaginea cardului CHRONOS | macheta rămâne ancorată pe card, cu hotspot-uri, voce și explicații |
| **Previzualizare 3D** | Three.js | — | pregătire demo, desktop, fără cameră |
| WebXR | `immersive-ar` | hit-test | Android Chrome + ARCore |

> **iOS 27:** MindAR 1.2.5 poate întâmpina o regresie WebKit la compilarea
> shader-elor TensorFlow.js. Pagina detectează iOS 27 și mută **AR Quick Look**
> pe poziția principală. Quick Look folosește ARKit și nu depinde de WebGL.
> Pe iOS 26 sau mai vechi, AR cu card rămâne varianta principală.

## Test rapid pe iPhone 13

### 1. Server + HTTPS

Camera, AR și MindAR cer un context sigur. Din rădăcina repo-ului:

```bash
python3 tools/serve_ar.py --port 8123
```

În alt terminal:

```bash
brew install cloudflared
cloudflared tunnel --url http://127.0.0.1:8123
```

Deschide pe iPhone, **în Safari**, URL-ul HTTPS afișat, cu `/ar/` la final.

Alternative:

- **GitHub Pages** — push repo-ul, activează Pages, deschide
  `https://<user>.github.io/CHRONOS/ar/`.
- **mkcert + HTTPS local** — `brew install mkcert && mkcert -install`,
  apoi `./tools/make_ar_cert.sh` și
  `python3 tools/serve_ar.py --https --port 8443`. Instalează pe iPhone
  `ar/certs/rootCA.pem` și activează încrederea în CA.
- **ngrok** — `ngrok http 8123`.

### 2. Quick Look — fără card, cel mai stabil

Deschide:

```
https://<host>/ar/quicklook.html
```

Apasă pe **Dacia Antică** sau **Brașov Medieval**. Safari deschide vizualizatorul
AR nativ ARKit: miști telefonul, plasezi macheta pe masă/podea, o scalezi și o
rotesți. Nu ai nevoie de card, de MindAR sau de altă aplicație.

Modelele sunt în `ar/models/*.usdz`, exportate din aceleași diorame Three.js cu
`USDZExporter`.

### 3. AR cu card — tracking real de imagine

1. Deschide `ar/targets/chronos-target-print.html` și printează cardul la
   **100%**, pe hârtie mată (ideal A5 sau A4). Cardul are 148 × 148 mm.
2. Așază cardul pe masă, cu lumină uniformă, fără reflexii.
3. Deschide pe iPhone:

```
https://<host>/ar/track.html
```

4. Apasă **Începe AR cu cardul** și acceptă camera.
5. Îndreaptă camera spre card, de la 30–50 cm. Macheta apare ancorată pe card.
6. Atinge punctele luminoase pentru explicații și sinteză vocală.
7. Butoanele `↺/↻`, `−/+`, `Aa`, `◎`, `⌂` rotesc, scalează, arată etichetele,
   pornesc rotirea automată și resetează macheta.

Dacă nu ai printer, poți afișa cardul pe ecranul unui laptop/tabletă. Printul
mat rămâne mai stabil.

### 4. WebXR (Android)

Butonul **Începe AR imersiv** apare doar când browserul suportă
`immersive-ar` (Chrome + ARCore). Pe iPhone butonul este ascuns.

## Robot fizic

AR-ul poate controla robotul prin același server HTTPS. `serve_ar.py` servește
pagina și proxy-ează `/robot/*` către ESP32, evitând mixed-content:

```bash
# offline: Mac + iPhone în AP-ul CHRONOS, ESP32 la 192.168.4.1
python3 tools/serve_ar.py --https --port 8443 --robot-url http://192.168.4.1

# online: ESP32 în WiFi-ul sălii, Mac + iPhone în aceeași rețea
python3 tools/serve_ar.py --port 8123 --robot-url http://<ip-esp32-sta>
cloudflared tunnel --url http://127.0.0.1:8123
```

În AR, butonul flotant **Robot** deschide D-pad-ul, STOP, comenzile vocale,
gesturile „privește/călătorește” și telemetria (baterie, mod, C5).

Fără hardware:

```bash
python3 tools/mock_robot.py --port 8090
python3 tools/serve_ar.py --port 8123 --robot-url http://127.0.0.1:8090
```

Panoul afișează **Robot demo (mock)**, iar comenzile apar în terminal. Detalii
de rețea, wiring, siguranță și demo: **`docs/ar-robot.md`**.

## Regenerare assets

### Texturile PBR

Texturile sunt CC0, de la Poly Haven, descărcate la 256 px:

```bash
python3 tools/fetch_ar_textures.py
```

Sunt în `ar/assets/textures/<asset>/` (diffuse + normal; roughness-ul este constant pentru performanță).
`ar/js/texture-library.js` le încarcă și creează materialele.

### Cardul `.mind`

```bash
python3 tools/make_ar_target.py
```

Deschide `tools/mindar_compile.html` **în Chrome normal** (nu headless; TFJS are
nevoie de WebGL real), așteaptă descărcarea și copiază fișierul în:

```
ar/targets/chronos-target.mind
```

### Fișierele USDZ

Deschide `tools/export_usdz.html` în Chrome. Se descarcă `dacia.usdz` și
`medieval.usdz`; copiază-le în `ar/models/`. Exportul include texturile PBR
(aproximativ 2,5 MB / 3,7 MB).

### Postere Quick Look

Posterele `ar/models/dacia-poster.jpg` și `medieval-poster.jpg` sunt capturi din
previzualizarea 3D. Le poți înlocui cu randări proprii.

## Structură

```
ar/
├── index.html                 # landing + previzualizare 3D / WebXR
├── track.html                 # AR cu card (MindAR)
├── quicklook.html             # ARKit Quick Look (USDZ)
├── css/
│   ├── ar.css
│   └── track.css
├── js/
│   ├── ar-app.js              # preview + WebXR + fallback cameră
│   ├── track-app.js           # MindAR, hotspot-uri, voce
│   ├── ar-data.js             # facts, surse, ancore
│   └── models.js              # diorame procedurale
├── targets/
│   ├── chronos-target.png     # imaginea de tracking
│   ├── chronos-target.mind    # target compilat MindAR
│   └── chronos-target-print.html
├── assets/textures/          # PBR CC0 (Poly Haven)
├── models/
│   ├── dacia.usdz
│   ├── medieval.usdz
│   └── *-poster.jpg
└── vendor/
    ├── three.module.min.js    # r170 pentru preview/WebXR
    ├── three-160/             # r160 pentru MindAR
    ├── mindar/                # MindAR 1.2.5 + chunk-uri
    └── exporters/             # USDZExporter + fflate
```

## Limitări cunoscute

- **Quick Look**: ARKit real, dar fără hotspot-uri/voce în interiorul
  vizualizatorului; modelul are placa de bază și geometria dioramei.
- **MindAR**: tracking de imagine, nu SLAM; poate avea jitter la mișcări rapide.
  Fără ocluzie (mâna nu ascunde modelul). Pe iOS 27 poate eșua la shader-e;
  folosește Quick Look.
- **WebXR**: doar Android/Chrome+ARCore; nu există pe iPhone în 2026.
- **Modelele** sunt stilizate, nu reconstrucții la scară metrică.
- **Vocea** depinde de vocile românești din iOS.

## Integrare cu aplicația CHRONOS

Din aplicația principală:

```js
window.open("./ar/quicklook.html", "_blank", "noopener"); // iPhone, ARKit
window.open("./ar/track.html", "_blank", "noopener");     // card + hotspot-uri
```

Pentru cameră/AR linkul trebuie să fie HTTPS. Dacă aplicația principală e
servită de ESP32 pe HTTP, ține AR-ul pe un host HTTPS separat și afișează un
link/QR către el.
