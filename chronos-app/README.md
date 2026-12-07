# CHRONOS Web

Interfața companionului CHRONOS: scenă despre patrimoniul din Bucovina medievală,
conversație vocală/text și control pentru robot. Etapa actuală e doar interfața;
robotul e simulat, iar contractul de comenzi e în `../chronos-robot/protocol.json`.

## Rulare

```bash
npm install
npm run dev
```

Deschide `http://localhost:3000`.

## Teste și verificări

```bash
npm run test    # vitest
npm run lint    # eslint
npm run build   # build de producție
```

## Demo cu telefonul ca microfon

Microfonul merge doar pe `localhost` sau pe HTTPS. Pe un IP de rețea în HTTP,
Chrome blochează microfonul, deci pentru demo:

```bash
npm run dev:https
# sau, pe build-ul de producție:
npm run build
npm run start:https
```

Telefonul deschide `https://<ip-laptop>:3000` și acceptă certificatul self-signed.
Alternativ, microfonul laptopului merge direct pe `http://localhost:3000`.

## Ce e simulat

- `src/lib/robot/mock.ts` — clientul robot: loghează comenzile și emite telemetrie
  falsă la 2 secunde. Înlocuiește-l cu un client WebSocket fără să schimbi UI-ul.
- Robotul fizic nu e conectat în faza asta.

## Răspunsuri (LLM local)

Răspunsurile sunt formulate de un model local prin Ollama, folosind documentația
capitolului ca singură sursă. Fără model, `src/lib/answer.ts` cade pe extragerea
propozițiilor relevante, ca aplicația să rămână utilizabilă.

```bash
ollama pull qwen2.5:7b
ollama serve
```

Variabile opționale: `OLLAMA_BASE_URL` (implicit `http://127.0.0.1:11434`),
`OLLAMA_MODEL` (implicit `qwen2.5:7b`).

## Imagini

Imaginile din `public/media` vin de pe Wikimedia Commons, cu licențe libere.
Atribuirea e în `public/media/CREDITS.md`.

## Conținut

`src/content/epochs/bucovina-medievala.json`. Capitolele au `needsReview: true`
până când textele sunt verificate pe surse.
