# CHRONOS robot protocol

Contractul dintre aplicația web și robot. Sursa de adevăr: `protocol.json`.
Firmware-ul citește acest document și nu modifică numele sau unitățile.

## Flux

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
