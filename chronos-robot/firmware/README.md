# Firmware

Aici intră sketch-urile, câte un folder fiecare:

- `uno/` — Arduino Uno: motoare, servo, difuzor, citire senzori, JSON pe linie la 115200.
- `esp1-bridge/` — ESP#1: WebSocket către browser, conversie envelope → JSON pe linie către Uno, ESP-NOW către ESP#2.
- `esp2-local/` — ESP#2: model mic local, primește `ask`, răspunde cu `answer`.

Contractul e `../protocol.json`, descris în `../PROTOCOL.md`. Nu se schimbă din firmware.
