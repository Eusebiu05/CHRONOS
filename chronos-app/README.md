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
npm run build
npm run start -- -H 0.0.0.0
```

și fie folosești microfonul laptopului, fie expui aplicația prin HTTPS
(tunel securizat) ca telefonul să poată trimite voce.

## Ce e simulat

- `src/lib/robot/mock.ts` — clientul robot: loghează comenzile și emite telemetrie
  falsă la 2 secunde. Înlocuiește-l cu un client WebSocket fără să schimbi UI-ul.
- `src/lib/answer.ts` — răspunsuri compuse din propozițiile relevante ale
  documentației capitolului activ, cu aceeași semnătură pe care o va avea apelul
  către LLM.

## Conținut

`src/content/epochs/bucovina-medievala.json`. Capitolele au `needsReview: true`
până când textele sunt verificate pe surse.
