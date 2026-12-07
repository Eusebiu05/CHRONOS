# Vocea robotului: ESP32 → boxă Bluetooth

Data: 2026-12-07
Stare: propus, în aşteptarea aprobării

## De ce

Robotul trebuie să vorbească singur, în sală, fără laptop în lanţul audio. Laptopul
rămâne doar sursa de comenzi. Boxa portabilă Bluetooth are amplificator şi baterie
proprie, deci robotul devine actor autonom sonor: zice replica, apoi execută mişcarea.

## Ce ştim sigur (verificat pe hardware)

- Placă conectată: ESP32-D0WD-V3, rev 3.1, MAC `f4:65:0b:d9:cb:f4`, 4 MB flash, CH340 pe COM4.
- Are Bluetooth Classic → poate fi sursă A2DP către boxă. (ESP32-C5/S3/C3 nu ar putea.)
- Nu are PSRAM. RAM internă ~320 KB, din care A2DP + decodor MP3 lasă puţin.
- Boxa: portabilă Bluetooth, mod sink A2DP.
- Naraţiunea epocii `asediul-sucevei` are 7 secţiuni cu acţiuni de robot, text total ~140 s.

## Obiective

1. Robotul redă replica secţiunii curente prin boxă, la comandă venită de la aplicaţie.
2. Audio local în flash: fără internet, fără descărcare, fără sacadare la demo.
3. Un singur ESP32 face ambele: voce (A2DP) şi punte de comenzi către Arduino Uno (UART).
4. Dacă Uno nu porneşte, vocea funcţionează oricum.

## Non-obiective

- Text liber din chat rostit de robot (rămâne pe vocea laptopului; se face după demo).
- Alte epoci decât `asediul-sucevei`.
- Card SD, upload de audio pe WiFi, TTS live.
- Împerecherea telefonului cu boxa.

## Anti-obiective

- Audio care iese din laptop în timpul demo-ului.
- Firmware care depinde de WiFi bun în sală ca să vorbească.
- Modificarea pipeline-ului de imagine sau a `TTS_PROVIDER` din alte proiecte.

## Constrângeri

- 4 MB flash, fără OTA → partiţie aplicaţie ~3 MB (`no_ota.csv`).
- Helix decodează MP3 la frecvenţa fişierului; A2DP vrea 44100 Hz → fişierele se
  produc la 44100 Hz mono, ca să nu fie nevoie de resampling pe ESP32.
- edge-tts livrează 24 kHz; conversia la 44100 se face o dată, pe laptop, cu ffmpeg.
- Voce românească: `ro-RO-EmilNeural` (masculin, potrivit pentru ostaş).

## Căile luate în calcul

**A. Audio îngheţat în flash (aleasă).** MP3-urile se generează o dată, se lipesc în
firmware ca `PROGMEM`, aplicaţia trimite doar `speak: "<id>"`. Redare instant, zero
dependenţă de reţea. Cost: text nou nu poate fi rostit.

**B. TTS live prin WiFi.** Aplicaţia generează MP3, ESP32 îl descarcă şi îl redă.
Orice text, dar adaugă 1–2 s, depinde de WiFi şi riskă sacadare când WiFi şi
Bluetooth merg simultan pe acelaşi radio. Rămâne pentru după demo.

**C. ESP32 cheamă direct Google TTS.** Cere cheie API pe robot şi tot internet.
Nu aduce nimic peste B. Respinsă.

## Design

### 1. Generare audio (o dată, pe laptop)

`chronos-robot/tools/voice/generate.py`:

- citeşte `chronos-app/src/content/epochs/asediul-sucevei.json`;
- pentru fiecare secţiune cu `actiuni`, ia `text` şi cheia `<epoch>-<cap>-<sec>`;
- `edge-tts` cu `ro-RO-EmilNeural`, ritm −5 %;
- `ffmpeg` → MP3 mono 44100 Hz, 64 kbps;
- scrie `chronos-robot/firmware/esp32-voice/src/voice/<id>.mp3` şi `voice_index.h`
  (tabel `id → {const uint8_t*, len}`), plus un `README` cu dimensiunea totală.

Buget estimat: 140 s × 8 KB/s ≈ 1.1 MB. Verificat la generare; dacă depăşeşte
2.5 MB, scade bitrate-ul la 48 kbps înainte de a urca în flash.

### 2. Firmware ESP32 (`chronos-robot/firmware/esp32-voice/`)

PlatformIO, `board = esp32dev`, `board_build.partitions = no_ota.csv`.

- `A2dpSpeaker` — `BluetoothA2DPSource`; numele dispozitivului `CHRONOS-ROBOT`;
  conectare la ultima boxă din NVS; dacă nu are adresă salvată, caută primul sink
  A2DP disponibil. Volum A2DP la maxim, volumul fin din boxă.
- `Voice` — `MP3DecoderHelix` citeşte din `PROGMEM` printr-un `Stream` mic; PCM-ul
  merge în callback-ul A2DP. O singură replică o dată; `speak` nou opreşte replicea
  curentă. Dacă nu e nimic de redat, callback-ul întoarce tăcere (nu zero bytes),
  altfel A2DP deconectează.
- `RobotLink` — WiFi STA + client WebSocket pe `NEXT_PUBLIC_ROBOT_WS`, formatul din
  `chronos-robot/protocol.json` (`{v,id,type,name,args}`). `speak` → redare locală;
  `move`, `spin`, `stop`, `setSpeed` → `UnoBridge`.
- `UnoBridge` — UART2 (TX GPIO17, RX GPIO16, 115200) către Arduino, protocolul WASD
  existent: `w/a/s/d` mişcare, `x` stop. Viteza nu se transmite (firmware-ul Uno o
  ignoră azi); `move.ms` se respectă local cu un timer de oprire.

Fişiere comune de configurare (pini, nume boxă, URL WS) într-un singur header.

### 3. Aplicaţia

- `EpochExperience`: unde azi se cheamă `speakIfOn(item.text)`, emite şi comanda
  `speak` cu id-ul secţiunii, dacă există robot conectat. Vocea locală din browser
  se opreşte pentru epoca cu robot, ca să nu se audă dublu.
- Clientul robot există deja (`src/lib/robot/*`); se adaugă doar trimiterea comenzii
  şi un fallback tăcut când `NEXT_PUBLIC_ROBOT_WS` lipseşte.

## Riscuri

| Risc | Mitigare |
|---|---|
| A2DP + decodor MP3 nu încap în RAM | Prima etapă e un spike: un singur MP3 din PROGMEM → boxă. Dacă pică, se scade la 32 kbps mono şi buffer mai mic; variantă de rezervă: PCM µ-law 8 kHz (decodor de 5 linii, 1.1 MB). |
| WiFi + Bluetooth pe acelaşi radio sacadează | Audio e local, nu se transmite nimic în timpul redării; comenzile sunt de câteva zeci de octeţi. |
| Boxa nu se reconectează | Adresa se salvează în NVS; buton de re-împerechere la boot (5 s apăsat pe BOOT). |
| Uno nu poate fi programat (problemă deschisă) | Vocea nu depinde de Uno. Mişcarea rămâne blocată până se rezolvă upload-ul sau se comandă shield-ul direct din ESP32. |

## Ce rămâne de decis la construcţie

- Schema exactă de partiţii şi măsurarea reală a dimensiunii după generare.
- Dacă `move.ms` se respectă pe ESP32 sau în firmware-ul Uno (acum: ESP32).
- Numele boxei, dacă e nevoie de filtrare la scanare.
