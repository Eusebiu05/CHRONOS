#include "link_protocol.h"

uint8_t chronosXor(const char* text) {
  uint8_t value = 0;
  while (*text != '\0') value ^= static_cast<uint8_t>(*text++);
  return value;
}

static void writeFrame(Stream& out, const char* body) {
  out.print('$');
  out.print(body);
  out.print('*');
  const uint8_t checksum = chronosXor(body);
  if (checksum < 0x10) out.print('0');
  out.print(checksum, HEX);
  out.print('\n');
}

bool parseUnoLine(char* line, UnoTelemetry& out) {
  if (line == nullptr || line[0] != '$') return false;
  char* star = strrchr(line, '*');
  if (star == nullptr) return false;
  *star = '\0';
  const uint8_t expected = static_cast<uint8_t>(strtoul(star + 1, nullptr, 16));
  const char* body = line + 1;
  if (chronosXor(body) != expected) return false;

  char* save = nullptr;
  char* kind = strtok_r(const_cast<char*>(body), ",", &save);
  if (kind == nullptr || strcmp(kind, "T") != 0) return false;

  char* fields[11];
  for (uint8_t i = 0; i < 11; ++i) {
    fields[i] = strtok_r(nullptr, ",", &save);
    if (fields[i] == nullptr) return false;
  }

  out.uptimeMs = strtoul(fields[0], nullptr, 10);
  out.mode = static_cast<uint8_t>(strtoul(fields[1], nullptr, 10));
  out.status = static_cast<uint8_t>(strtoul(fields[2], nullptr, 10));
  out.ps2 = strtoul(fields[3], nullptr, 10) != 0;
  out.armed = strtoul(fields[4], nullptr, 10) != 0;
  out.estop = strtoul(fields[5], nullptr, 10) != 0;
  out.vx = static_cast<int16_t>(strtol(fields[6], nullptr, 10));
  out.vy = static_cast<int16_t>(strtol(fields[7], nullptr, 10));
  out.w = static_cast<int16_t>(strtol(fields[8], nullptr, 10));
  out.batteryMv = static_cast<uint16_t>(strtoul(fields[9], nullptr, 10));
  out.seq = strtoul(fields[10], nullptr, 10);
  out.online = true;
  out.lastSeenMs = millis();
  return true;
}

void sendUnoCommand(Stream& out, uint32_t seq, int16_t vx, int16_t vy, int16_t w,
                    uint16_t ttlMs) {
  char body[64];
  snprintf(body, sizeof(body), "C,%lu,%d,%d,%d,%u",
           static_cast<unsigned long>(seq), vx, vy, w, ttlMs);
  writeFrame(out, body);
}

void sendUnoStop(Stream& out, uint32_t seq) {
  char body[32];
  snprintf(body, sizeof(body), "S,%lu", static_cast<unsigned long>(seq));
  writeFrame(out, body);
}

void sendUnoReset(Stream& out, uint32_t seq) {
  char body[32];
  snprintf(body, sizeof(body), "R,%lu", static_cast<unsigned long>(seq));
  writeFrame(out, body);
}

void sendUnoPing(Stream& out, uint32_t seq) {
  char body[32];
  snprintf(body, sizeof(body), "P,%lu", static_cast<unsigned long>(seq));
  writeFrame(out, body);
}

void sendUnoServo(Stream& out, uint32_t seq, uint8_t servo, uint8_t angle) {
  char body[40];
  snprintf(body, sizeof(body), "G,%lu,%u,%u", static_cast<unsigned long>(seq),
           servo, angle);
  writeFrame(out, body);
}
