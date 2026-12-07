# CHRONOS Web — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Interfața web a companionului CHRONOS: scenă despre patrimoniul din Bucovina medievală, chat vocal/text și panou de control pentru robot (mock), cu contractul de comenzi scris separat pentru firmware.

**Architecture:** Next.js App Router cu TypeScript, o singură pagină care compune trei zone (scenă, chat, robot). Conținutul istoric stă în JSON, nu în cod. Transportul către robot e un mock client-side care respectă contractul din `chronos-robot/protocol.json`; mai târziu se înlocuiește doar implementarea clientului.

**Tech Stack:** Next.js (App Router), TypeScript strict, Tailwind CSS, Vitest, Web Speech API.

**Spec:** `docs/superpowers/specs/2026-12-07-chronos-web-design.md`

## Global Constraints

- Timp: o zi. O singură pagină. Fără 3D, fără backend, fără LLM real.
- Doar date reale în UI; fără servicii externe obligatorii (fără CDN, fără API keys).
- Voce: doar Web Speech API, cu fallback pe text. Fără fișiere audio.
- Comenzi robot: `move`, `spin`, `stop`, `speak`, `setSpeed`, exact ca în `chronos-robot/protocol.json`.
- `speed` și `value` sunt `0-255`. `move.dir` ∈ `fwd | back | left | right`.
- Textul istoric se marchează `needsReview: true` până e verificat pe surse.
- Limba UI: română. Cod și identificatori: engleză.
- Fiecare task se termină cu un commit.

## Review Focus

- Telemetrie falsă care sosește înainte de montarea componentelor sau fără capitol selectat nu are voie să arunce eroare.
- Browser fără `SpeechRecognition` (Firefox, Safari) trebuie să rămână utilizabil: butonul de microfon ascuns, chat pe text funcțional.
- Permisiune de microfon refuzată: mesaj clar, fără stare „ascult” blocată.
- Răspuns lung sau transcriere lungă: zona de chat scrollează, nu rupe layout-ul.
- Telefon 390×844 cu tastatura deschisă: inputul de chat rămâne vizibil.
- Comenzi repetate rapid (apăsare lungă pe D-pad): ultima comandă câștigă, fără coadă care crește.

---

### Task 1: Schelet repo + contract robot

**Files:**
- Create: `.gitignore`
- Create: `chronos-robot/protocol.json`
- Create: `chronos-robot/PROTOCOL.md`
- Create: `chronos-robot/firmware/README.md`
- Create: `chronos-app/` (scaffold)
- Create: `chronos-app/src/lib/robot/protocol.ts`
- Test: `chronos-app/src/lib/robot/protocol.test.ts`

**Interfaces:**
- Produces: `COMMAND_NAMES: readonly string[]`, `EVENT_NAMES: readonly string[]`, `SPEED_MIN = 0`, `SPEED_MAX = 255`, `type CommandName`, `type Command = { name: CommandName; args: Record<string, unknown> }`.

- [ ] **Step 1: Init git și scaffold Next.js**

Run:
```powershell
git init
npx create-next-app@latest chronos-app --ts --tailwind --eslint --app --src-dir --use-npm --yes
```
Expected: `chronos-app/` creat, `npm run dev` pornește fără erori.

- [ ] **Step 2: Scrie `.gitignore` la rădăcină**

```gitignore
node_modules/
.next/
out/
*.log
.env*
```

- [ ] **Step 3: Scrie contractul**

`chronos-robot/protocol.json`:
```json
{
  "version": 1,
  "link": "browser --ws--> esp#1 --usb-serial(115200)--> arduino uno",
  "commands": {
    "move": { "args": { "dir": ["fwd", "back", "left", "right"], "speed": [0, 255], "ms": [0, 60000] } },
    "spin": { "args": { "deg": [-3600, 3600], "speed": [0, 255] } },
    "stop": { "args": {} },
    "speak": { "args": { "text": "string, max 200" } },
    "setSpeed": { "args": { "value": [0, 255] } }
  },
  "events": {
    "telemetry": { "args": { "distanceCm": "number", "state": "idle|moving|speaking" } },
    "ack": { "args": { "id": "string" } }
  },
  "envelope": { "v": 1, "id": "string", "type": "cmd|event", "name": "string", "args": "object" }
}
```

`chronos-robot/PROTOCOL.md`: tabel cu comenzile de mai sus, unități (`speed` 0-255, `deg` grade, `ms` milisecunde), direcția fluxului și nota că puntea ESP#1 convertește envelope-ul WS în JSON pe linie la 115200 baud, iar ESP#2 primește `ask`/`answer` prin ESP-NOW.

`chronos-robot/firmware/README.md`: o frază — sketch-urile ESP#1, ESP#2 și Arduino Uno intră aici; contractul e `../protocol.json` și nu se modifică din firmware.

- [ ] **Step 4: Scrie testul care pică**

`chronos-app/src/lib/robot/protocol.test.ts`:
```ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COMMAND_NAMES, EVENT_NAMES } from "./protocol";

const contract = JSON.parse(
  readFileSync(new URL("../../../../chronos-robot/protocol.json", import.meta.url), "utf8"),
);

describe("robot protocol", () => {
  it("app and contract expose the same commands", () => {
    expect([...COMMAND_NAMES].sort()).toEqual(Object.keys(contract.commands).sort());
  });

  it("app and contract expose the same events", () => {
    expect([...EVENT_NAMES].sort()).toEqual(Object.keys(contract.events).sort());
  });
});
```

- [ ] **Step 5: Rulează testul, verifică eșecul**

Run: `npm run test -- src/lib/robot/protocol.test.ts` (adaugă `"test": "vitest run"` în `chronos-app/package.json` și `vitest` ca devDependency).
Expected: FAIL — `Cannot find module './protocol'`.

- [ ] **Step 6: Implementează `protocol.ts`**

```ts
export const COMMAND_NAMES = ["move", "spin", "stop", "speak", "setSpeed"] as const;
export const EVENT_NAMES = ["telemetry", "ack"] as const;
export const SPEED_MIN = 0;
export const SPEED_MAX = 255;

export type CommandName = (typeof COMMAND_NAMES)[number];
export type Command = { name: CommandName; args: Record<string, unknown> };
```

- [ ] **Step 7: Rulează testul, verifică succesul**

Run: `npm run test`
Expected: 2 passed.

- [ ] **Step 8: Commit**

```bash
git add .gitignore chronos-robot chronos-app
git commit -m "chore: scaffold app and pin robot protocol"
```

---

### Task 2: Model de conținut + epoca seed

**Files:**
- Create: `chronos-app/src/lib/content.ts`
- Create: `chronos-app/src/content/epochs/bucovina-medievala.json`
- Test: `chronos-app/src/lib/content.test.ts`

**Interfaces:**
- Produces: `type Chapter`, `type Epoch`, `getEpoch(id: string): Epoch`, `getChapters(epoch: Epoch): Chapter[]`.
- `Chapter = { id: string; titlu: string; an: string; media: { type: "video" | "image"; src: string; poster: string }; personaj: { nume: string; rol: string; descriere: string }; replici: string[]; fapte: string[]; needsReview: boolean }`

- [ ] **Step 1: Scrie epoca seed**

`chronos-app/src/content/epochs/bucovina-medievala.json` cu structura:
```json
{
  "id": "bucovina-medievala",
  "titlu": "Bucovina medievală",
  "perioada": "sec. XV–XVI",
  "capitole": [
    {
      "id": "manastirile-pictate",
      "titlu": "Mănăstirile pictate",
      "an": "1488–1585",
      "media": { "type": "image", "src": "", "poster": "" },
      "personaj": { "nume": "Cronicarul", "rol": "călugăr cronicar", "descriere": "Martor al zidirii mănăstirilor" },
      "replici": ["Bine ai venit în Bucovina medievală.", "Pereții mănăstirilor spun povestea în fresce."],
      "fapte": [
        "Mănăstirea Voroneț a fost zidită în 1488, în timpul lui Ștefan cel Mare.",
        "Voronețul este numit „Capela Sixtină a Estului” pentru fresca de pe peretele de vest.",
        "Mănăstirile pictate din Bucovina sunt monumente UNESCO."
      ],
      "needsReview": true
    },
    {
      "id": "curtea-lui-stefan",
      "titlu": "Curtea lui Ștefan cel Mare",
      "an": "1457–1504",
      "media": { "type": "image", "src": "", "poster": "" },
      "personaj": { "nume": "Curteanul", "rol": "dregător al curții", "descriere": "Povestește despre domnie și zidiri" },
      "replici": ["Sala domnească primește solii.", "Domnul ține sfat cu boierii."],
      "fapte": [
        "Ștefan cel Mare a domnit în Moldova între 1457 și 1504.",
        "În timpul domniei sale au fost ridicate și întărite numeroase mănăstiri."
      ],
      "needsReview": true
    }
  ]
}
```

- [ ] **Step 2: Scrie testul care pică**

```ts
import { describe, expect, it } from "vitest";
import { getEpoch, getChapters } from "./content";

describe("content", () => {
  it("loads the bucovina epoch", () => {
    expect(getEpoch("bucovina-medievala").titlu).toBe("Bucovina medievală");
  });

  it("returns chapters with required fields", () => {
    for (const chapter of getChapters(getEpoch("bucovina-medievala"))) {
      expect(chapter.id).toBeTruthy();
      expect(chapter.fapte.length).toBeGreaterThan(0);
      expect(Array.isArray(chapter.replici)).toBe(true);
    }
  });

  it("throws a readable error for an unknown epoch", () => {
    expect(() => getEpoch("nu-exista")).toThrow(/unknown epoch/i);
  });
});
```

- [ ] **Step 3: Rulează testul, verifică eșecul**

Run: `npm run test -- src/lib/content.test.ts`
Expected: FAIL — `Cannot find module './content'`.

- [ ] **Step 4: Implementează `content.ts`**

```ts
import bucovina from "../content/epochs/bucovina-medievala.json";

export type Chapter = {
  id: string;
  titlu: string;
  an: string;
  media: { type: "video" | "image"; src: string; poster: string };
  personaj: { nume: string; rol: string; descriere: string };
  replici: string[];
  fapte: string[];
  needsReview: boolean;
};

export type Epoch = { id: string; titlu: string; perioada: string; capitole: Chapter[] };

const EPOCHS: Record<string, Epoch> = { [bucovina.id]: bucovina as Epoch };

export function getEpoch(id: string): Epoch {
  const epoch = EPOCHS[id];
  if (!epoch) throw new Error(`unknown epoch: ${id}`);
  return epoch;
}

export function getChapters(epoch: Epoch): Chapter[] {
  return epoch.capitole;
}
```

- [ ] **Step 5: Rulează testul, verifică succesul**

Run: `npm run test`
Expected: toate trec.

- [ ] **Step 6: Commit**

```bash
git add chronos-app/src/lib/content.ts chronos-app/src/lib/content.test.ts chronos-app/src/content
git commit -m "feat: add epoch content model with bucovina seed"
```

---

### Task 3: Răspunsuri grounded (stub pentru LLM)

**Files:**
- Create: `chronos-app/src/lib/answer.ts`
- Test: `chronos-app/src/lib/answer.test.ts`

**Interfaces:**
- Consumes: `Chapter` din `./content`.
- Produces: `answer(question: string, chapter: Chapter): Promise<string>` — semnătura pe care o va implementa LLM-ul mai târziu.

- [ ] **Step 1: Scrie testul care pică**

```ts
import { describe, expect, it } from "vitest";
import { getChapters, getEpoch } from "./content";
import { answer } from "./answer";

const chapter = getChapters(getEpoch("bucovina-medievala"))[0];

describe("answer", () => {
  it("returns facts relevant to the question", async () => {
    const reply = await answer("Când a fost zidit Voronețul?", chapter);
    expect(reply).toMatch(/1488/);
  });

  it("falls back to the chapter facts when nothing matches", async () => {
    const reply = await answer("zzz qqq", chapter);
    expect(reply).toBe(chapter.fapte[0]);
  });

  it("never invents text outside the chapter", async () => {
    const reply = await answer("Cine a pictat Colosseumul?", chapter);
    expect(chapter.fapte.some((fact) => reply.includes(fact))).toBe(true);
  });
});
```

- [ ] **Step 2: Rulează testul, verifică eșecul**

Run: `npm run test -- src/lib/answer.test.ts`
Expected: FAIL — `Cannot find module './answer'`.

- [ ] **Step 3: Implementează `answer.ts`**

Scor Lexical simplu: împarte întrebarea în cuvinte de minim 3 litere, normalizează diacriticele cu `toLowerCase()` + `normalize("NFD").replace(/[\u0300-\u036f]/g, "")`, alege faptul cu cele mai multe potriviri; la egalitate sau zero, primul fapt. Răspuns = faptul ales, fără text adăugat.

- [ ] **Step 4: Rulează testul, verifică succesul**

Run: `npm run test`
Expected: toate trec.

- [ ] **Step 5: Commit**

```bash
git add chronos-app/src/lib/answer.ts chronos-app/src/lib/answer.test.ts
git commit -m "feat: add grounded answer stub for chapter facts"
```

---

### Task 4: Client robot mock + telemetrie

**Files:**
- Create: `chronos-app/src/lib/robot/client.ts`
- Create: `chronos-app/src/lib/robot/mock.ts`
- Test: `chronos-app/src/lib/robot/mock.test.ts`

**Interfaces:**
- Consumes: `Command`, `CommandName` din `./protocol`, `SPEED_MIN`, `SPEED_MAX`.
- Produces: `type RobotEvent = { name: "telemetry"; args: { distanceCm: number; state: "idle" | "moving" | "speaking" } } | { name: "ack"; args: { id: string } }`; `type RobotClient = { send(name: CommandName, args?: Record<string, unknown>): void; onEvent(listener: (event: RobotEvent) => void): () => void; lastCommand: Command | null }`; `createMockRobot(): RobotClient`; `clampSpeed(value: number): number`.

- [ ] **Step 1: Scrie testul care pică**

```ts
import { describe, expect, it, vi } from "vitest";
import { createMockRobot } from "./mock";

describe("mock robot", () => {
  it("records the last command", () => {
    const robot = createMockRobot();
    robot.send("move", { dir: "fwd", speed: 200, ms: 400 });
    expect(robot.lastCommand).toEqual({ name: "move", args: { dir: "fwd", speed: 200, ms: 400 } });
  });

  it("keeps only the last command when pressed repeatedly", () => {
    const robot = createMockRobot();
    robot.send("move", { dir: "fwd", speed: 200, ms: 400 });
    robot.send("stop");
    expect(robot.lastCommand?.name).toBe("stop");
  });

  it("clamps speed into 0-255", () => {
    const robot = createMockRobot();
    robot.send("setSpeed", { value: 900 });
    expect(robot.lastCommand?.args.value).toBe(255);
  });

  it("delivers telemetry to subscribers and stops after unsubscribe", () => {
    vi.useFakeTimers();
    const robot = createMockRobot();
    const listener = vi.fn();
    const unsubscribe = robot.onEvent(listener);
    vi.advanceTimersByTime(2500);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ name: "telemetry" }));
    unsubscribe();
    const calls = listener.mock.calls.length;
    vi.advanceTimersByTime(2500);
    expect(listener).toHaveBeenCalledTimes(calls);
    vi.useRealTimers();
  });
});
```

- [ ] **Step 2: Rulează testul, verifică eșecul**

Run: `npm run test -- src/lib/robot/mock.test.ts`
Expected: FAIL — `Cannot find module './mock'`.

- [ ] **Step 3: Implementează `client.ts` și `mock.ts`**

`client.ts` doar tipurile. `mock.ts`: `clampSpeed` limitează la `SPEED_MIN`–`SPEED_MAX` și rotunjește; `createMockRobot` ține `lastCommand`, un `Set` de listeners și un `setInterval` de 2000 ms care emite `telemetry` cu `distanceCm` între 20 și 200 și `state` derivat din ultima comandă. Interval-ul pornește la primul abonat și se oprește când nu mai există niciunul. `move` și `setSpeed` trec prin `clampSpeed`.

- [ ] **Step 4: Rulează testul, verifică succesul**

Run: `npm run test`
Expected: toate trec.

- [ ] **Step 5: Commit**

```bash
git add chronos-app/src/lib/robot
git commit -m "feat: add mock robot client with telemetry"
```

---

### Task 5: Voce (Web Speech API)

**Files:**
- Create: `chronos-app/src/lib/voice/useSpeech.ts`

**Interfaces:**
- Produces: `useSpeech(): { supported: { stt: boolean; tts: boolean }; listening: boolean; error: string | null; start(): void; stop(): void; speak(text: string): void }`.

- [ ] **Step 1: Implementează hook-ul**

Detectează `window.SpeechRecognition ?? window.webkitSpeechRecognition` cu `lang = "ro-RO"`, `interimResults = false`, `continuous = false`. `supported.stt` = existența constructorului. `supported.tts` = existența `speechSynthesis`. `start()` ignoră apelul dacă nu e suportat; `onresult` cheamă callback-ul setat prin al doilea parametru opțional `useSpeech({ onTranscript })`. `onerror` setează `error` (inclusiv `not-allowed`) și `listening = false`. `speak()` folosește `SpeechSynthesisUtterance` cu `lang = "ro-RO"` și `cancel()` înainte.

- [ ] **Step 2: Verificare manuală în Chrome**

Run: `npm run dev`, deschide `http://localhost:3000`.
Expected: după montare în pagină, `supported.stt` e `true` în Chrome; în Firefox `false` și niciun crash în consolă. Refuzul permisiunii afișează `error`, butonul revine la starea normală.

- [ ] **Step 3: Commit**

```bash
git add chronos-app/src/lib/voice
git commit -m "feat: add web speech voice hook"
```

---

### Task 6: UI — scenă, chat, robot

**Files:**
- Create: `chronos-app/src/components/Scene.tsx`
- Create: `chronos-app/src/components/ChapterNav.tsx`
- Create: `chronos-app/src/components/ChatPanel.tsx`
- Create: `chronos-app/src/components/RobotPanel.tsx`
- Modify: `chronos-app/src/app/page.tsx`
- Modify: `chronos-app/src/app/globals.css`

**Interfaces:**
- Consumes: `getEpoch`, `getChapters`, `Chapter`, `answer`, `useSpeech`, `createMockRobot`.
- Produces: nimic pentru task-uri ulterioare.

- [ ] **Step 1: `Scene.tsx`**

Props `{ chapter: Chapter; speaking: boolean }`. Fundal cu gradient cald dacă `media.src` e gol; `<video>`/`<img>` dacă există. Titlu, `an`, personaj (nume + rol) suprapuse jos. Badge „material neconfirmat” dacă `needsReview`. Fără animații grele: doar un `transition-opacity`.

- [ ] **Step 2: `ChapterNav.tsx`**

Props `{ chapters: Chapter[]; activeId: string; onSelect(id: string): void }`. Listă orizontală derulabilă, buton activ evident. Numai capitole, fără selector de epoci încă.

- [ ] **Step 3: `ChatPanel.tsx`**

Props `{ chapter: Chapter; onSpeak(text: string): void; stt: { supported: boolean; listening: boolean; error: string | null; start(): void; stop(): void } }`. Stare locală `messages: { role: "user" | "bot"; text: string }[]`. Trimite la Enter sau buton: adaugă mesajul utilizatorului, cheamă `answer(text, chapter)`, adaugă răspunsul, cheamă `onSpeak`. Buton microfon doar dacă `stt.supported`. Zona de mesaje `overflow-y-auto`, input sticky jos.

- [ ] **Step 4: `RobotPanel.tsx`**

Props `{ robot: RobotClient }`. D-pad cu 4 butoane care trimit `move { dir, speed, ms: 400 }`, `Stop` trimite `stop`, butoane `±90°` trimit `spin { deg, speed }`, slider `setSpeed`, câmp text + buton `speak`. Consolă: `<pre>` cu ultimele 20 de intrări, text `→ {json}` la trimitere și `← telemetry {...}` la eveniment. Abonare cu cleanup în `useEffect`.

- [ ] **Step 5: `page.tsx` compune tot**

`"use client"`. Stare `activeChapterId`, instanță robot creată o dată cu `useMemo`, `useSpeech({ onTranscript })`. Grid pe desktop: scenă mare stânga, coloană dreapta cu `ChapterNav`, `ChatPanel`, `RobotPanel` (consola ascunsă sub un buton „Consolă robot”). Pe mobil: tab-uri `Scenă | Chat | Robot`.

- [ ] **Step 6: Verificare manuală**

Run: `npm run dev`
Expected: capitolul se schimbă, întrebarea primește răspuns din fapte, comenzile apar în consolă ca JSON, telemetria sosește la ~2 s, nicio eroare de hidratare în consolă.

- [ ] **Step 7: Commit**

```bash
git add chronos-app/src/components chronos-app/src/app
git commit -m "feat: add scene, chat and robot control UI"
```

---

### Task 7: Mobil, build de producție, verificare finală

**Files:**
- Modify: `chronos-app/src/app/page.tsx`
- Modify: `chronos-app/src/styles` sau `globals.css`

- [ ] **Step 1: Ajustează layout-ul pentru telefon**

Tab-urile devin sticky sus; inputul de chat rămâne vizibil cu tastatura deschisă (`dvh`, nu `vh`); D-pad-ul are ținte de minim 44 px.

- [ ] **Step 2: Build de producție**

Run: `npm run build`
Expected: build reușit, zero erori TypeScript.

- [ ] **Step 3: Servește pe LAN și testează de pe telefon**

Run: `npm run start -- -H 0.0.0.0`
Expected: pagina se încarcă pe `http://<ip-laptop>:3000` de pe telefon; microfonul cere permisiune (necesită HTTPS sau `localhost` — pe IP în HTTP, Chrome blochează microfonul; notează asta în README-ul aplicației).

- [ ] **Step 4: Commit**

```bash
git add chronos-app
git commit -m "fix: tune mobile layout for phone microphone demo"
```

---

## Note pentru rulare

- `npm run dev` în `chronos-app/`.
- Testele: `npm run test`.
- Microfonul merge doar pe `localhost` sau HTTPS. Pentru telefon pe LAN, fie demo cu telefonul pe `https://`, fie microfonul rămâne al laptopului — de decis la demo.
