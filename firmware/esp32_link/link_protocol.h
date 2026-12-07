#pragma once

#include <Arduino.h>

// Compact, checksummed ASCII protocol between the ESP32 LINK and the UNO.
// Every frame looks like:  $BODY*XX\n   where XX = XOR of the BODY bytes.
//
// ESP32 -> UNO:
//   C,<seq>,<vx>,<vy>,<w>,<ttl_ms>   body velocity -1000..1000, TTL 100..2000
//   S,<seq>                         immediate stop
//   R,<seq>                         clear a latched e-stop
//   P,<seq>                         ping / keep-alive
//   G,<seq>,<servo>,<angle>         PCA9685 servo 0..7, 0..180 degrees
//
// UNO -> ESP32:
//   T,<uptime>,<mode>,<status>,<ps2>,<armed>,<estop>,<vx>,<vy>,<w>,<battery>,<seq>

struct UnoTelemetry {
  bool online = false;
  uint32_t lastSeenMs = 0;
  uint32_t uptimeMs = 0;
  uint8_t mode = 0;      // 0 idle, 1 manual PS2, 2 network, 3 e-stop
  uint8_t status = 0;    // 0 ok, 1 e-stop, 2 PS2 missing
  bool ps2 = false;
  bool armed = false;
  bool estop = false;
  int16_t vx = 0;
  int16_t vy = 0;
  int16_t w = 0;
  uint16_t batteryMv = 0;
  uint32_t seq = 0;
};

uint8_t chronosXor(const char* text);
bool parseUnoLine(char* line, UnoTelemetry& out);
void sendUnoCommand(Stream& out, uint32_t seq, int16_t vx, int16_t vy, int16_t w,
                    uint16_t ttlMs);
void sendUnoStop(Stream& out, uint32_t seq);
void sendUnoReset(Stream& out, uint32_t seq);
void sendUnoPing(Stream& out, uint32_t seq);
void sendUnoServo(Stream& out, uint32_t seq, uint8_t servo, uint8_t angle);
