# CHRONOS Web — design

Data: 2026-12-07
Context: 25h@USV 2026, tema „Patrimoniu cultural și tehnologii digitale avansate”.

## 1. Intent

Construim interfața web a companionului CHRONOS: utilizatorul vorbește (microfonul
laptopului/telefonului) sau scrie, iar aplicația arată o scenă despre patrimoniul
cultural din Bucovina, transcrie conversația și controlează robotul fizic.

Etapa aceasta: **doar interfața**. Fără firmware, fără hardware conectat, fără LLM real.
Robotul este simulat în aplicație, dar contractul de comenzi este definit acum ca
firmware-ul să nu fie scris de două ori.

De ce contează: la concurs funcționalitatea e 50% din punctaj, iar prezentarea live
durează 5 minute. Interfața trebuie să arate bine și să nu depindă de rețea.

## 2. Goals

- O aplicație web care se pornește local, pe laptop, în câteva secunde.
- O singură epocă completă la început: **Bucovina medievală**, cu capitole gata pregătite
  (video/imagine + personaj + replici + documentație). Structura de date permite adăugarea
  oricăror altor epoci fără modificări de cod.
- Chat vocal și text: utilizatorul întreabă, aplicația afișează întrebarea și răspunsul,
  cu opțiune de citire cu voce (Web Speech API).
- Panou de control robot: mișcare, rotație, viteză, „vorbește”, plus consolă care arată
  exact ce JSON ar primi robotul.
- Contract de comenzi scris o singură dată, în afara aplicației, ca firmware-ul să îl
  implementeze fără să recitească codul UI.

## 3. Non-goals (acum)

- Firmware ESP32, WebSocket real, hotspot, ESP-NOW, wake word.
- LLM real (Ollama / OmniRoute), RAG, TTS/STT de calitate studio.
- Modele 3D, AR, autentificare, bază de date, deploy public.
- Conținut istoric verificat pentru toate epocile — doar scheletul plus o epocă.

## 4. Constraints

- Laptop + telefon: laptopul afișează (proiector 16:9), telefonul e microfonul. Deci
  layout responsive real și build de producție servit pe LAN.
- La demo există internet (hotspot de pe telefon), iar laptopul face hotspot separat
  pentru ESP. Web Speech STT poate fi folosit; rămâne fallback pe text.
- Microfonul și difuzorul sunt ale browserului, nu ale robotului.
- Robotul: Arduino Uno conduce motoarele, ESP#1 face puntea WiFi→Serial, ESP#2 rulează
  un model mic local. Fără microfon pe robot, fără display.
- Materialele video/imagine pentru Bucovina: încă neconfirmate, deci aplicația trebuie
  să arate bine și cu placeholder-e.
- Timp pentru interfață: o zi. O singură pagină completă; restul se amână.

## 5. Approaches

**A. Next.js App Router + TypeScript + Tailwind, un singur proiect pentru UI și un
folder separat pentru contractul robotului.** (ales)
Trage: un singur `npm run dev`, randare bună pentru scene, structură clară, ușor de
extins la WebSocket și LLM fără rescriere.

**B. Vite + React SPA.**
Mai puțin de configurat, dar fără avantaj real aici și fără cale naturală spre API
routes pentru LLM mai târziu. Respins.

**C. HTML/CSS/JS simplu, fără framework.**
Rapid la început, dureros la starea complexă (chat, capitole, consolă robot). Respins.

## 6. Structura pe disc

```
25h - 2026/
├── CHRONOS_rezumat_tema_25h_USV.md
├── chronos-app/                # aplicația web (Next.js)
│   ├── src/app/                # pagini
│   ├── src/components/         # UI
│   ├── src/lib/                # conținut, voce, robot client
│   └── src/content/epochs/     # JSON: o epocă = capitole
└── chronos-robot/              # zona pentru robot
    ├── PROTOCOL.md             # contractul de comenzi, citibil
    ├── protocol.json           # sursa de adevăr, versionată
    └── firmware/               # gol acum; aici intră sketch-urile ESP32
```

## 7. Decizii (asumate de mine)

- Next.js cu App Router, TypeScript strict, Tailwind. Fără librărie de componente;
  componente mici proprii.
- Fără backend acum. Starea trăiește în client; „robotul” e un mock care înregistrează
  comenzile.
- Conținutul e date, nu cod: `src/content/epochs/<epoca>.json` cu
  `{ id, titlu, perioada, capitole[] }`, iar capitolul are
  `{ id, titlu, an, media, personaj, replici[], documentatie }`.
- Prima epocă seed: `bucovina-medievala` cu 2 capitole (Mănăstirile pictate,
  Curtea lui Ștefan cel Mare). Textele sunt marcate `needsReview: true` până sunt
  verificate pe surse.
- Răspunsul la întrebări: documentația completă a capitolului este singura sursă.
  Stub-ul actual selectează propozițiile relevante din `documentatie`; LLM-ul va primi
  aceeași documentație drept context. Semnătura rămâne
  `answer(question, chapter) => Promise<string>`.
- Voce: Web Speech API prin `useSpeech` (STT + TTS), cu butoane „Ascultă”/„Citește”.
  Dacă browserul nu suportă, rămâne doar text. Fără servicii externe.
- Robot: `sendCommand(cmd)` scrie în consolă și în log. Comenzile vin din
  `protocol.json`: `move`, `spin`, `stop`, `speak`, `setSpeed`.
- Un test mic verifică faptul că lista de comenzi din aplicație coincide cu
  `chronos-robot/protocol.json`. Altfel contractul se desincronizează în tăcere.

## 8. Transport și contract (deciziile mele)

```
telefon / laptop  ──WS──►  ESP#1 (WiFi)  ──USB serial──►  Arduino Uno (motoare)
                                  │
                                  └──ESP-NOW──►  ESP#2 (model mic local)
```

- App ↔ ESP#1: WebSocket, JSON `{ v: 1, id, type: "cmd" | "event", name, args }`.
- ESP#1 → Uno: JSON pe linie, 115200 baud, același `name` + `args`, fără `v`.
  Puntea face conversia, deci UI-ul nu știe de serial.
- ESP#1 ↔ ESP#2: ESP-NOW, `{ name: "ask", args: { text } }` /
  `{ name: "answer", args: { text } }`.
- Comenzi: `move { dir: "fwd" | "back" | "left" | "right", speed: 0-255, ms }`,
  `spin { deg: number, speed: 0-255 }`, `stop {}`, `speak { text: string }`,
  `setSpeed { value: 0-255 }`.
- Evenimente primite: `telemetry { distanceCm, state }` (~2/s), `ack { id }`.
- Aplicația implementează acum doar transportul mock: `sendCommand` scrie în consolă,
  iar mock-ul emite telemetrie falsă ca să existe calea de recepție de la început.

## 9. Ce rămâne de decis de constructor

- Lista finală a comenzilor (probabil crește cu `led`, `look`).
- Media concretă pentru cele două capitole.
- Cum arată personajul în scenă (ilustrație, video, siluetă animată).
- Textul istoric final, cu surse.
