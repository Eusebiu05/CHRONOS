# CHRONOS robot protocol

Contractul dintre aplicația web și robot. Sursa de adevăr: `protocol.json`.
Firmware-ul citește acest document și nu modifică numele sau unitățile.

## Flux inițial (istoric)

Diagrama de mai jos descrie proiectarea inițială. Implementarea UART curentă este documentată în [firmware/README.md](firmware/README.md): laptop → C5 → ESP32 punte → Uno/Nano.

```
telefon / laptop (browser)
        │  WebSocket, envelope JSON
        ▼
ESP#1 (WiFi bridge)
        │  JSON pe linie, 115200 baud, fără câmpul `v`
        ▼
Arduino Uno (motoare, servo, difuzor, senzori)

ESP#1 ── ESP-NOW ──► ESP#2: { "name": "ask", "args": { "text": "..." } }
ESP#2 ── ESP-NOW ──► ESP#1: { "name": "answer", "args": { "text": "..." } }
```

## Envelope (browser ↔ ESP#1)

```json
{ "v": 1, "id": "c-17", "type": "cmd", "name": "move", "args": { "dir": "fwd", "speed": 200, "ms": 400 } }
```

`id` e generat de browser; ESP#1 îl copiază în `ack`.

## Comenzi

| Comandă    | args                                       | Unități |
|------------|--------------------------------------------|---------|
| `move`     | `dir`: fwd \| back \| left \| right, `speed`: 0-255, `ms`: 0-60000 | ms = durata |
| `spin`     | `deg`: -3600..3600, `speed`: 0-255          | grade, semn = sens |
| `stop`     | `{}`                                        | oprește imediat |
| `speak`    | `text`: string, max 200                     | ESP#1 trimite textul la difuzor |
| `setSpeed` | `value`: 0-255                              | viteza implicită |
| `beat`     | `index`: 0-255                              | momentul poveștii pentru modelul local; 255 = oprit |

## Evenimente (ESP#1 → browser)

| Eveniment   | args                                        |
|-------------|---------------------------------------------|
| `telemetry` | `distanceCm`: number, `state`: idle \| moving \| speaking |
| `ack`       | `id`: string                                |

## Reguli

- Orice comandă necunoscută se ignoră și se raportează doar în log-ul serial.
- `move` fără `ms` se tratează ca `ms: 400`.
- Comenzile `move` înlocuiesc comanda anterioară; nu se pun în coadă.
- `speak` nu blochează motoarele.

## Model local (ESP32-C5)

`beat` ajunge la C5 prin puntea serială. C5 alege mișcarea cu o rețea MLP
int8 antrenată offline și trimite către puntea ESP32:

```
MOVE,<stanga>,<dreapta>\n   valori -100..100
STOP\n
PING\n                      puntea răspunde PONG sau ACK
```

C5 ↔ ESP32: 115200 8N1. ESP32 ↔ Uno: 9600 8N1, conversia o face puntea.
Dacă nu vine `beat` timp de 12 s, C5 trimite `STOP`.

Momentele (index): 0 drumul oștii, 1 Valea Albă, 2 zidurile, 3 tabăra,
4 tunurile, 5 noaptea, 6 foametea, 7 cetatea rămâne.

## Controlerul Uno/Nano

Firmware-ul `firmware/uno` primește aceleași linii MOVE/STOP/PING la 9600 baud, cu LF sau CRLF. Răspunde ACK/PONG/ERR. Limita locală de mișcare este 1500 ms de la ultimul MOVE; PING nu o prelungește. Configurația implicită dezactivează ieșirile de motor până la confirmarea shield-ului. Detalii și pini propuși: [ghid firmware](firmware/README.md).
