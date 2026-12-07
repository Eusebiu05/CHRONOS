# Vocea robotului (ESP32 → boxă Bluetooth) — Plan de implementare

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Robotul rosteşte replica fiecărei secţiuni din epoca `asediul-sucevei` prin boxa Bluetooth, cu audio stocat local pe ESP32, în timp ce comenzile de mişcare merg mai departe la Arduino Uno.

**Architecture:** Un ESP32-D0WD-V3 (4 MB flash, BT Classic) este sursă A2DP către boxă şi client WebSocket către aplicaţie. MP3-urile sunt generate o singură dată pe laptop (`edge-tts` → `ffmpeg`) şi incluse în firmware ca `PROGMEM`. La `speak {id}` ESP32 decodifică local (Helix) şi trimite PCM în A2DP; `move/spin/stop` sunt traduse în caractere WASD pe UART2 către Uno.

**Tech Stack:** PlatformIO (espressif32, Arduino framework), `pschatzmann/arduino-audio-tools`, `pschatzmann/ESP32-A2DP`, `pschatzmann/codec-helix`, `links2004/WebSockets`, Python 3.13 (`edge-tts`, stdlib `unittest`), Next.js app existent.

**Spec:** `docs/superpowers/specs/2026-12-07-robot-voice-esp32-design.md`

## Global Constraints

- Placă: ESP32-D0WD-V3, 4 MB flash, **fără PSRAM**; partiţie `no_ota.csv` (aplicaţie ~3 MB).
- Audio: MP3 mono **44100 Hz** (Helix decodează la frecvenţa fişierului, A2DP vrea 44100).
- Buget audio total în flash: **sub 2.5 MB**. Peste asta, coboară la 48 kbps.
- Voce: `ro-RO-EmilNeural`, ritm `-5%`.
- Speaker A2DP se numeşte în firmware `CHRONOS-ROBOT`.
- Protocolul din `chronos-robot/protocol.json` nu se schimbă: comanda `speak` primeşte `args.id` (câmp adăugat, opţional) şi rămâne compatibilă cu `args.text`.
- `speak` nu blochează motoarele; `move` fără `ms` = 400 ms; comanda nouă de mişcare o înlocuieşte pe cea anterioară.
- Două depozite: firmware în `D:\FIESC\Olipiade\25h-robot-fw` (branch `embedded/tank-ps2`), aplicaţia în `D:\FIESC\Olipiade\25h - 2026\chronos-app` (branch `feat/web-ui`).

## Review Focus

- `speak` cu un `id` necunoscut: tăcere şi log, fără crash şi fără să rămână blocat pe ultima replică.
- `speak` nou în timpul unei replici: vechea replică se opreşte imediat, cea nouă porneşte de la început.
- WebSocket căzut sau `NEXT_PUBLIC_ROBOT_WS` lipsă: aplicaţia nu aruncă erori, vocea locală din browser rămâne funcţională.
- Boxa oprită sau neîmperecheată la boot: ESP32 nu intră în reboot loop şi nu blochează comenzile de mişcare.
- Două `move` suprapuse: timerul vechi se anulează, motoarele nu continuă după `ms`-ul comenzii curente.

---

### Task 1: Spike A2DP — un MP3 din flash ajunge în boxă

Scop: dovedeşte riscul principal (RAM + decodor MP3 + A2DP pe ESP32 fără PSRAM) **înainte** de restul firmware-ului.

**Files:**
- Create: `firmware/Esp32Voice/platformio.ini`
- Create: `firmware/Esp32Voice/src/main.cpp`
- Create: `firmware/Esp32Voice/src/Config.h`
- Create: `firmware/Esp32Voice/src/spike_clip.h` (array generat, temporar)
- Create: `firmware/Esp32Voice/partitions/no_ota.csv`

**Interfaces:**
- Produces: `Config.h` cu `kSpeakerName`, `kWifiSsid`, `kWifiPass`, `kWsUrl`; proiectul PlatformIO pe care se construiesc tasks 3-5.

- [ ] **Step 1: Creează proiectul PlatformIO**

`platformio.ini`:
```ini
[env:esp32dev]
platform = espressif32
board = esp32dev
framework = arduino
monitor_speed = 115200
board_build.partitions = partitions/no_ota.csv
lib_deps =
  pschatzmann/arduino-audio-tools
  pschatzmann/ESP32-A2DP
  pschatzmann/codec-helix
  links2004/WebSockets
```

`partitions/no_ota.csv`:
```csv
# Name,   Type, SubType, Offset,  Size
nvs,      data, nvs,     0x9000,  0x5000
otadata,  data, ota,     0xe000,  0x2000
app0,     app,  factory, 0x10000, 0x300000
spiffs,   data, spiffs,  0x310000,0xF0000
```

`Config.h`:
```cpp
#pragma once
static const char* kSpeakerName = "CHRONOS-ROBOT";  // de completat cu numele real al boxei
static const char* kWifiSsid    = "";               // de completat
static const char* kWifiPass    = "";
static const char* kWsUrl       = "ws://192.168.0.10:8787";
```

- [ ] **Step 2: Generează un MP3 de test şi un array C**

Rulează (Python 3.13, `edge-tts` şi `ffmpeg` deja instalate):
```bash
cd "D:/FIESC/Olipiade/25h-robot-fw/firmware/Esp32Voice"
python -m edge_tts --voice ro-RO-EmilNeural --rate=-5% --text "Atacam, ostasii mei." --write-media spike.mp3
ffmpeg -y -i spike.mp3 -ac 1 -ar 44100 -b:a 64k spike44.mp3
python -c "d=open('spike44.mp3','rb').read(); print(','.join(str(b) for b in d))" > spike_clip.txt
```
Apoi scrie `src/spike_clip.h`:
```cpp
#pragma once
#include <stdint.h>
static const uint8_t kSpikeClip[] = { /* conţinutul din spike_clip.txt */ };
static const size_t kSpikeClipLen = sizeof(kSpikeClip);
```

- [ ] **Step 3: Scrie sketch-ul spike**

`src/main.cpp` foloseşte API-ul audio-tools: `A2DPStream::instance()`, config `TX_MODE` cu `cfg.name = kSpeakerName`, `MemoryStream` alimentat din `kSpikeClip`, `MP3DecoderHelix`, `AudioPlayer player(source, out, decoder)`. `setup()` porneşte A2DP cu `set_auto_reconnect(true)`, `loop()` cheamă `player.copy()`.

Loghează la `Serial` (115200): adresa MAC a plăcii, starea conexiunii A2DP, numele dispozitivelor găsite la scanare.

- [ ] **Step 4: Compilează**

Run: `cd "D:/FIESC/Olipiade/25h-robot-fw/firmware/Esp32Voice" && python -m platformio run`
Expected: `SUCCESS`, flash usage sub 3 MB.

- [ ] **Step 5: Flash şi verifică pe boxă**

Run: `python -m platformio run -t upload --upload-port COM4`, apoi `python -m platformio device monitor --port COM4 --baud 115200`.
Expected: monitorul afişează numele boxei descoperite, A2DP se conectează, boxa rosteşte „Atacăm, ostaşii mei.”.

Notează numele exact al boxei din log şi pune-l în `kSpeakerName`.

- [ ] **Step 6: Commit**

```bash
cd "D:/FIESC/Olipiade/25h-robot-fw"
git add firmware/Esp32Voice
git commit -m "Adauga spike A2DP: MP3 din flash catre boxa Bluetooth"
```

---

### Task 2: Generatorul de replici

**Files:**
- Create: `tools/voice/generate.py`
- Create: `tools/voice/test_generate.py`
- Create: `tools/voice/README.md`

**Interfaces:**
- Produces: `build_clips(epoch_path: Path, out_dir: Path) -> list[Clip]`, unde `Clip` are `id: str`, `text: str`, `path: Path`. `clip_id(epoch_id: str, cap: int, sec: int) -> str`. Fişierul generat `out_dir/voice_index.h` conţine `static const ClipEntry kClips[]` cu `const char* id`, `const uint8_t* data`, `size_t len` şi `static const size_t kClipCount`.

- [ ] **Step 1: Scrie testele care pică**

`tools/voice/test_generate.py` (stdlib `unittest`):
```python
import tempfile, json, unittest
from pathlib import Path
from generate import clip_id, build_clips

class TestClipId(unittest.TestCase):
    def test_format(self):
        self.assertEqual(clip_id("asediul-sucevei", 0, 2), "asediul-sucevei/0/2")

class TestBuildClips(unittest.TestCase):
    def test_only_sections_with_actions(self):
        epoch = {"id": "e", "capitole": [{"sectiuni": [
            {"text": "unu", "actiuni": [{"name": "stop", "args": {}}]},
            {"text": "doi"},
        ]}]}
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "e.json"; p.write_text(json.dumps(epoch), encoding="utf-8")
            clips = build_clips(p, Path(d) / "out", tts=fake_tts, to_mp3=fake_mp3)
            self.assertEqual([c.id for c in clips], ["e/0/0"])
```
`fake_tts(text, path)` scrie bytes arbitrari; `fake_mp3(src, dst)` copiază. Testele nu ating reţeaua.

- [ ] **Step 2: Rulează testele, confirmă eşecul**

Run: `cd "D:/FIESC/Olipiade/25h-robot-fw/tools/voice" && python -m unittest -v`
Expected: FAIL `ModuleNotFoundError: generate`.

- [ ] **Step 3: Implementează `generate.py`**

Semnături: `clip_id(epoch_id, cap, sec) -> str`; `build_clips(epoch_path, out_dir, tts=edge_tts, to_mp3=ffmpeg_to_mp3, max_bytes=2_500_000) -> list[Clip]`.
Responsabilităţi: citeşte JSON-ul, ia doar secţiunile cu `actiuni` nevid, generează `<out>/<slug>.mp3` (slug = id cu `/` → `_`), scrie `voice_index.h`, numără bytes totali şi ridică `RuntimeError` peste `max_bytes`.
`tts(text, out_path)` cheamă `edge_tts` cu `ro-RO-EmilNeural`, `rate="-5%"`; `to_mp3(src, dst)` cheamă `ffmpeg -ac 1 -ar 44100 -b:a 64k` şi ridică `RuntimeError` dacă ffmpeg lipseşte.

- [ ] **Step 4: Rulează testele, confirmă trecerea**

Run: `python -m unittest -v`
Expected: OK, 2 teste.

- [ ] **Step 5: Generează replicile reale**

Run:
```bash
cd "D:/FIESC/Olipiade/25h-robot-fw/tools/voice"
python generate.py --epoch "../../../25h - 2026/chronos-app/src/content/epochs/asediul-sucevei.json" --out "../../firmware/Esp32Voice/src"
```
Expected: `voice_index.h` cu 7 intrări, total sub 2.5 MB (se afişează la final). Dacă depăşeşte, schimbă `-b:a 64k` în `48k` şi rulează din nou.

- [ ] **Step 6: Commit**

```bash
cd "D:/FIESC/Olipiade/25h-robot-fw"
git add tools/voice firmware/Esp32Voice/src/voice_index.h firmware/Esp32Voice/src/voice
git commit -m "Adauga generator de replici TTS pentru robot"
```

---

### Task 3: Componenta de voce (înlocuieşte spike-ul)

**Files:**
- Create: `firmware/Esp32Voice/src/Voice.h`
- Create: `firmware/Esp32Voice/src/Voice.cpp`
- Modify: `firmware/Esp32Voice/src/main.cpp`
- Delete: `firmware/Esp32Voice/src/spike_clip.h`

**Interfaces:**
- Consumes: `kClips[]`, `ClipEntry{id, data, len}`, `kClipCount` din `voice_index.h`.
- Produces: `class Voice { void begin(); void play(const char* id); bool isPlaying(); }` şi `Voice voice;`.

- [ ] **Step 1: Defineşte comportamentul în teste de firmware (serial)**

Nu există framework de test pe device; verificarea e pe monitorul serial. Scrie în `Voice.cpp` un log `VOICE play <id>` / `VOICE unknown <id>` / `VOICE done <id>`, folosit ca verdict în paşii următori.

- [ ] **Step 2: Implementează `Voice`**

`play(id)`: caută id în `kClips`; dacă nu-l găseşte → `VOICE unknown`, nu atinge redarea curentă. Dacă îl găseşte → opreşte player-ul curent, remontează `MemoryStream` pe noul buffer, porneşte. `isPlaying()` întoarce `player.isActive()`.
Când nu e nimic de redat, callback-ul A2DP primeşte tăcere (zerouri), nu zero bytes — altfel boxa se deconectează.

- [ ] **Step 3: Leagă comanda de test în `main.cpp`**

Citeşte linii de pe `Serial`: `speak <id>` cheamă `voice.play(id)`. Fără WiFi încă.

- [ ] **Step 4: Verifică pe device**

Run: compilează, flash, deschide monitorul, scrie `speak asediul-sucevei/0/0`.
Expected: boxa rosteşte prima replică; log `VOICE play` apoi `VOICE done`.
Scrie `speak nu-exista` → log `VOICE unknown`, boxa tace.
Scrie `speak asediul-sucevei/0/1` imediat după `speak asediul-sucevei/0/0` → a doua replică începe de la capăt, fără suprapunere.
Porneşte placa cu boxa oprită → serialul răspunde, fără reboot loop; aprinde boxa → A2DP se reconectează şi `speak` funcţionează.

- [ ] **Step 5: Commit**

```bash
git add firmware/Esp32Voice/src
git commit -m "Inlocuieste spike-ul cu componenta Voice cu mai multe replici"
```

---

### Task 4: Puntea UART către Arduino Uno

**Files:**
- Create: `firmware/Esp32Voice/src/UnoBridge.h`
- Create: `firmware/Esp32Voice/src/UnoBridge.cpp`
- Modify: `firmware/Esp32Voice/src/Config.h` (pini `kUnoTxPin = 17`, `kUnoRxPin = 16`)
- Modify: `firmware/Esp32Voice/src/main.cpp`

**Interfaces:**
- Produces: `class UnoBridge { void begin(); void move(const char* dir, int ms); void spin(int deg, int speed); void stop(); }`; `move` acceptă `"fwd"|"back"|"left"|"right"`.

- [ ] **Step 1: Implementează `UnoBridge`**

`HardwareSerial` pe UART2 (TX 17 → RX Uno, GND comun). Mapare: `fwd`→`w`, `back`→`s`, `left`→`a`, `right`→`d`, `stop`→`x`. Timer intern (variabila `stopAtMs`) oprit de fiecare comandă nouă; `stop()` trimite `x` şi anulează timerul. `spin(deg, speed)` trimite `a` sau `d` în funcţie de semn pentru `abs(deg)/180 * 400` ms.

- [ ] **Step 2: Verifică fără Uno**

Run: flash, monitor, scrie `move fwd 700`.
Expected: log `UNO -> w`, apoi `UNO -> x` după ~700 ms. Verifică pe osciloscop sau LED pe pinul 17 dacă ai; altfel e suficient logul.

- [ ] **Step 3: Verifică cu Uno (dacă upload-ul e deblocat)**

Leagă TX 17 la RX Uno, GND comun. Cu firmware-ul WASD de pe Uno pornit:
Run: scrie `move fwd 700` în monitor.
Expected: robotul merge înainte 700 ms şi se opreşte.

- [ ] **Step 4: Commit**

```bash
git add firmware/Esp32Voice/src
git commit -m "Adauga puntea UART ESP32-Uno cu protocol WASD"
```

---

### Task 5: RobotLink — WebSocket + dispatch

**Files:**
- Create: `firmware/Esp32Voice/src/RobotLink.h`
- Create: `firmware/Esp32Voice/src/RobotLink.cpp`
- Modify: `firmware/Esp32Voice/src/main.cpp`

**Interfaces:**
- Consumes: `voice.play(id)`, `bridge.move(dir, ms)`, `bridge.spin(deg, speed)`, `bridge.stop()`.
- Produces: `class RobotLink { void begin(); void loop(); }` care se conectează la `kWsUrl`, acceptă envelope `{v,id,type:"cmd",name,args}` şi trimite înapoi `{v,type:"event",name:"ack",args:{id}}` cu `id`-ul primit.

- [ ] **Step 1: Implementează `RobotLink`**

WiFi STA cu `kWifiSsid`/`kWifiPass`, reconectare la 5 s. `WebSocketsClient`, reconectare la 2 s. Dispatch: `speak` → `voice.play(args.id)` dacă `args.id` e string, altfel log şi ignoră; `move` → `bridge.move(args.dir, args.ms ?: 400)`; `spin` → `bridge.spin`; `stop` → `bridge.stop()`; `setSpeed` → log (Uno îl ignoră azi); orice altceva → log.

- [ ] **Step 2: Verifică fără aplicaţie**

Run: flash, monitor, apoi dintr-un terminal:
```bash
python -c "
import asyncio, websockets
async def main():
    async with websockets.connect('ws://192.168.0.10:8787') as ws:
        await ws.send('{\"v\":1,\"id\":\"t1\",\"type\":\"cmd\",\"name\":\"speak\",\"args\":{\"id\":\"asediul-sucevei/0/0\"}}')
        print(await ws.recv())
asyncio.run(main())
"
```
Expected: boxa vorbeşte, răspunsul conţine `"ack"` şi `"t1"`.

- [ ] **Step 3: Verifică degradarea fără WiFi**

Opreşte routerul (sau pune SSID greşit), rebootează placa.
Expected: log de reconectare la fiecare 5 s, fără reboot loop, `Serial` răspunde în continuare la comenzi.

- [ ] **Step 4: Commit**

```bash
git add firmware/Esp32Voice/src
git commit -m "Adauga RobotLink WebSocket cu dispatch spre Voice si Uno"
```

---

### Task 6: Legarea în aplicaţie

**Files:**
- Modify: `chronos-app/src/components/EpochExperience.tsx` (în jurul lui `speakIfOn`, liniile 45-49)
- Modify: `chronos-app/src/lib/robot/client.ts` (tipul `CommandName` rămâne; nimic de schimbat dacă folosim `send("speak", { id })`)
- Test: `chronos-app/src/components/EpochExperience.test.tsx` (dacă există deja test pentru componentă, extinde-l; altfel creează-l)

**Interfaces:**
- Consumes: `RobotClient.send("speak", { id })` din `src/lib/robot/ws.ts`; id-ul secţiunii în formatul `clip_id` din Task 2.

- [ ] **Step 1: Scrie testul care pică**

În `EpochExperience.test.tsx`, urmând pattern-ul existent: `vi.mock("@/lib/robot/mock", ...)` care întoarce un client partajat (`send` = `vi.fn()`, `onEvent` = `vi.fn(() => () => {})`, `lastCommand: null`), plus `window.speechSynthesis` cu `speak` = `vi.fn()`.

Test nou `"trimite speak cu id-ul secţiunii pentru robot"`:
- randează `getEpoch("asediul-sucevei")`, click pe capitolul `Asediul din 1476`, click pe `Pornește scena cu robotul`;
- aşteaptă ca secţiunea curentă să fie pe ecran (ca la testul `shows the chosen chapter`);
- `expect(send).toHaveBeenCalledWith("speak", { id: "asediul-sucevei/0/0" })`;
- `expect(window.speechSynthesis.speak).not.toHaveBeenCalled()`.

- [ ] **Step 2: Rulează testul, confirmă eşecul**

Run: `cd "D:/FIESC/Olipiade/25h - 2026/chronos-app" && npm test -- EpochExperience`
Expected: FAIL, `send` chemat cu `("speak", {text})` sau deloc.

- [ ] **Step 3: Implementează**

Adaugă `speakSection(capIdx: number, secIdx: number, text: string)` lângă `speakIfOn`: dacă epoca are `actiuni`, trimite `robot.send("speak", { id: `${epoch.id}/${capIdx}/${secIdx}` })` şi nu cheamă `speechSynthesis`; altfel cade pe `speakIfOn(text)`.
Foloseşte-l la locurile care rostesc secţiuni (`EpochExperience.tsx:98` în secvenţa de acţiuni şi `:134` la schimbarea momentului). `onSpeak` din `ChatPanel` rămâne pe `speakIfOn`, pentru că textul din chat e dinamic.

- [ ] **Step 4: Rulează testele, confirmă trecerea**

Run: `npm test`
Expected: toate testele trec, inclusiv cele 50 existente.

- [ ] **Step 5: Verifică end-to-end**

Porneşte `npm run dev`, deschide epoca asediului, dă play.
Expected: boxa rosteşte replica, robotul execută acţiunea din secţiune, nimic nu iese din difuzoarele laptopului.

- [ ] **Step 6: Commit**

```bash
cd "D:/FIESC/Olipiade/25h - 2026/chronos-app"
git add src/components/EpochExperience.tsx src/components/EpochExperience.test.tsx
git commit -m "Trimite comanda speak cu id-ul secțiunii către robot"
```

---

## Note de execuţie

- Spec-ul prevedea adresa boxei salvată în NVS plus buton de re-împerechere. Planul foloseşte `start(kSpeakerName)` cu `set_auto_reconnect(true)`, care rezolvă acelaşi lucru cu mai puţin cod. Dacă boxa nu e găsită după nume, se adaugă NVS atunci.
- Prima compilare PlatformIO pentru `espressif32` descarcă toolchain-ul (~250 MB), durează câteva minute.
- Dacă Task 1 eşuează pe RAM (`decoder.begin()` întoarce false sau reset la redare), coboară la `-b:a 32k` mono şi `setMaxPCMSize`/`setMaxFrameSize` mai mici; dacă tot pică, varianta de rezervă e PCM µ-law 8 kHz cu decodor de tabel.
- Uno rămâne blocat pe upload (`stk500_getsync`); Task 4 Step 3 se sare până se rezolvă, restul nu depinde de el.
