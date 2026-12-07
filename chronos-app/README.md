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

Răspunsurile sunt formulate de un model local, folosind documentația capitolului ca
singură sursă. Serverul aplicației vorbește cu orice API compatibil OpenAI
(`/chat/completions`), deci merge cu `llama-server` sau cu Ollama.

```bash
# llama.cpp (recomandat, fără instalare)
llama-server.exe -m qwen2.5-3b-q4.gguf --port 8080 -c 4096 --threads 11

# sau Ollama
ollama serve
ollama pull qwen2.5:7b
```

Pe un laptop cu 12 fire CPU, răspunsurile vin în 4-8 secunde.

Variabile opționale: `LLM_BASE_URL` (implicit `http://127.0.0.1:8080/v1`),
`LLM_MODEL` (implicit `qwen2.5-3b-instruct-q4_k_m`). Pentru Ollama:
`LLM_BASE_URL=http://127.0.0.1:11434/v1`.

Fără model, `src/lib/answer.ts` cade pe extragerea propozițiilor relevante, ca
aplicația să rămână utilizabilă.

## Imagini

Imaginile din `public/media` vin de pe Wikimedia Commons, cu licențe libere.
Atribuirea e în `public/media/CREDITS.md`.

## Conținut

`src/content/epochs/bucovina-medievala.json`. Capitolele au `needsReview: true`
până când textele sunt verificate pe surse.

## Demo web — interfață nouă

Pagina de intrare prezintă cele trei epoci. Exploratorul oferă capitole, fragmente
istorice cu fotografii, hartă cu filtru temporal, obiect 3D și ghid conversațional.
Experiența principală nu inițializează și nu trimite comenzi către robot.
Codul și pagina de diagnostic `/robot` sunt păstrate separat pentru lucru ulterior.

Vocea este dezactivată implicit; lectura se pornește explicit. Recunoașterea vocală
și vocile românești depind de browser. Chatul folosește modelul configurat dacă este
disponibil și revine la extragerea din documentație după cel mult 8 secunde.
Fotografiile și modelul 3D sunt locale; fundalul hărții necesită internet.
Modelul 3D este ilustrativ, iar textele marcate `needsReview` necesită verificare editorială.
