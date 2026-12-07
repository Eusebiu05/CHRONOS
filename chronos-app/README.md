# CHRONOS Web

Interfața companionului CHRONOS: atlas temporal, povești, hartă, studii 3D și ghid
vocal/text. Contractul de comenzi pentru robot este în `../chronos-robot/protocol.json`.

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

## Simulator și robot fizic

- Fără adresă configurată, aplicația folosește simulatorul local. Confirmă comenzile
  local și nu emite telemetrie simulată.
- Pentru bridge-ul fizic, setează `NEXT_PUBLIC_ROBOT_WS_URL=ws://<adresa-esp>:<port>`
  într-un `.env.local` local, apoi repornește serverul. HTTPS cere un endpoint `wss://`.
- Mesajele sunt validate conform contractului comun. Ecranul de patrimoniu permite
  doar STOP și, la cerere explicită, `speak`; conversația nu poate trimite comenzi
  arbitrare de mișcare. Controalele de mișcare rămân pe `/robot`.
- STOP-ul fizic este dezactivat cât timp WebSocket-ul nu este conectat. În caz de
  lipsă de confirmare, interfața semnalează asta operatorului.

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

## Experiență mobilă și offline

Pagina de intrare prezintă cele trei epoci. Exploratorul oferă capitole, fragmente
istorice cu fotografii, hartă cu filtru temporal, obiect 3D și ghid conversațional.
`src/app/manifest.ts`, iconurile din `public/icons` și `public/sw.js` configurează
instalarea și cache-ul local. Paginile vizitate și resursele solicitate sunt păstrate
pentru redeschidere offline; ruta `/offline` este fallback-ul pentru pagini noi.
Textul și progresul de lectură rămân locale. Harta de bază folosește tiles Esri;
când lipsesc, aplicația afișează punctele într-o hartă schematică offline.

Pe iPhone/iPad, instalează manual din Safari: Partajează → Adaugă la ecranul principal.

## Spațial și AR

Catalogul folosește numai `public/models/biserica.glb` și `public/models/manastire.glb`;
creditele sunt în `public/models/CREDITS.md`. Nu au fost găsite noduri sau mesh-uri
numite pentru ancore hotspot, iar textele capitolelor nu conțin poziții 3D. Din acest
motiv, viewerul nu inventează adnotări istorice. AR pornește numai când
`model-viewer` raportează suport pe dispozitiv; Quick Look poate genera USDZ din GLB
la cerere. Testarea efectivă a plasării cere un iPhone compatibil.

Vocea este dezactivată implicit; lectura se pornește explicit. Recunoașterea vocală
și vocile românești depind de browser. Chatul folosește modelul configurat dacă este
disponibil și revine la extragerea din documentație după cel mult 8 secunde.
Fotografiile și modelele 3D sunt locale. Modelul de biserică este generic, iar
modelele 3D nu sunt reconstrucții istorice. Textele marcate `needsReview` necesită
verificare editorială.
