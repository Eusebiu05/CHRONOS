// esp2-local - creierul local al robotului CHRONOS pentru Asediul Sucevei.
//
// Arhitectura:
//   laptop (site) --USB 460800--> ESP32-C5
//   ESP32-C5 --UART 115200--> ESP32 (punte) --UART 9600--> Arduino Uno
//
// C5 primeste "beat N" de la site si alege miscarea cu reteaua MLP int8
// antrenata offline (train/train_policy.py). Catre punte trimite protocolul
// agreat: MOVE,<stanga>,<dreapta> cu valori -100..100, STOP, PING.
// Puntea raspunde cu ACK / PONG / ERR si face conversia catre Uno la 9600.
//
// Placa: ESP32-C5 (esp32:esp32:esp32c5). GPIO4/5 = TX/RX catre punte.

#include <Arduino.h>
#include <math.h>

#include "policy.h"

namespace {

constexpr long kHostBaud = 460800;  // CH340 -> serial_bridge.py
constexpr long kLinkBaud = 115200;  // C5 -> ESP32 punte
constexpr int kLinkTx = 4;
constexpr int kLinkRx = 5;

constexpr uint8_t kBeats = POLICY_IN - 3;  // 8 momente ale asediului
constexpr uint32_t kBeatWindowMs = 12000;  // fara beat nou: robotul se opreste
constexpr uint32_t kPolicyPeriodMs = 1200;
constexpr uint32_t kManualHoldMs = 2500;
constexpr uint32_t kPingPeriodMs = 3000;
constexpr uint32_t kLinkTimeoutMs = 8000;

// (stanga, dreapta) pentru fiecare comportament, in -100..100.
// Ordinea e cea din kPolicyActions.
constexpr int8_t kActionLeft[POLICY_OUT] = {0, 45, 100, -50, 60, -60, 35};
constexpr int8_t kActionRight[POLICY_OUT] = {0, 45, 100, -50, -60, 60, -35};
constexpr int kActionMs[POLICY_OUT] = {0, 900, 900, 800, 500, 500, 1100};

HardwareSerial bridgeSerial(1);

String hostLine;
String linkLine;
size_t skipBytes = 0;
uint32_t stopAt = 0;

uint8_t beat = 255;
uint32_t beatAt = 0;
uint32_t lastBeatAt = 0;
uint32_t lastPolicyAt = 0;
uint32_t manualUntil = 0;
float distNorm = 0.9f;
uint32_t lastPingAt = 0;
uint32_t lastLinkAt = 0;
bool linkAlive = false;

void sendLink(const char* text) {
  bridgeSerial.print(text);
  bridgeSerial.print('\n');
  Serial.printf("LINK -> %s\n", text);
}

void move(int left, int right) {
  char buf[40];
  snprintf(buf, sizeof(buf), "MOVE,%d,%d", left, right);
  sendLink(buf);
  stopAt = millis() + 1500;  // siguranta; firePolicy seteaza durata exacta
}

void stopMoving() {
  stopAt = 0;
  sendLink("STOP");
}

int8_t toQ(float v) {
  long q = lrintf(v * 127.0f);
  if (q < 0) q = 0;
  if (q > 127) q = 127;
  return (int8_t)q;
}

int decide(const float* x) {
  int32_t a1[POLICY_HID];
  int8_t z[POLICY_HID];
  for (int i = 0; i < POLICY_HID; i++) {
    int32_t acc = kPolicyB1[i];
    const int8_t* row = kPolicyW1 + i * POLICY_IN;
    for (int j = 0; j < POLICY_IN; j++) acc += (int32_t)toQ(x[j]) * row[j];
    a1[i] = acc;
  }
  for (int i = 0; i < POLICY_HID; i++) {
    long v = lrintf((float)a1[i] * 127.0f / POLICY_K1);
    if (v < 0) v = 0;
    if (v > 127) v = 127;
    z[i] = (int8_t)v;
  }
  int best = 0;
  int32_t bestScore = INT32_MIN;
  for (int k = 0; k < POLICY_OUT; k++) {
    int32_t acc = kPolicyB2[k];
    const int8_t* row = kPolicyW2 + k * POLICY_HID;
    for (int i = 0; i < POLICY_HID; i++) acc += (int32_t)z[i] * row[i];
    if (acc > bestScore) {
      bestScore = acc;
      best = k;
    }
  }
  return best;
}

void firePolicy() {
  float x[POLICY_IN] = {0};
  if (beat < kBeats) x[beat] = 1.0f;
  float phase = beat < kBeats ? (float)((millis() - beatAt) % 3000) / 3000.0f : 0.0f;
  x[POLICY_IN - 3] = phase;
  x[POLICY_IN - 2] = 0.5f;  // energie voce; site-ul poate trimite "energy 0.8"
  x[POLICY_IN - 1] = distNorm;

  int action = decide(x);
  if (distNorm < 0.15f && (action == 1 || action == 2)) action = 3;

  Serial.printf("POLICY beat=%u phase=%.2f dist=%.2f -> %s [%d,%d]\n", beat,
                phase, distNorm, kPolicyActions[action], kActionLeft[action],
                kActionRight[action]);
  if (kActionMs[action] == 0) {
    stopMoving();
  } else {
    char buf[40];
    snprintf(buf, sizeof(buf), "MOVE,%d,%d", kActionLeft[action],
             kActionRight[action]);
    sendLink(buf);
    stopAt = millis() + (uint32_t)kActionMs[action];
  }
}

void setBeat(int value) {
  if (value >= 0 && value < kBeats) {
    // Acelasi beat repetat = heartbeat de la site: nu reseteaza faza.
    if (beat != (uint8_t)value) {
      beat = (uint8_t)value;
      beatAt = millis();
      lastPolicyAt = millis();
      firePolicy();
    }
    lastBeatAt = millis();
  } else {
    beat = 255;
    lastBeatAt = millis();
    stopMoving();
    Serial.println("BEAT idle");
  }
}

void handleLinkLine(String& incoming) {
  incoming.trim();
  if (incoming.length() == 0) return;
  Serial.printf("LINK <- %s\n", incoming.c_str());
  lastLinkAt = millis();
  if (incoming == "PING") {
    sendLink("PONG");
  } else if (incoming == "PONG" || incoming == "ACK") {
    if (!linkAlive) Serial.println("LINK viata");
    linkAlive = true;
  } else if (incoming == "ERR" || incoming.startsWith("ERR")) {
    Serial.printf("LINK eroare de la punte: %s\n", incoming.c_str());
  } else {
    Serial.printf("LINK necunoscut: %s\n", incoming.c_str());
  }
}

void handleHostLine(String& raw) {
  raw.trim();
  if (raw.length() == 0) return;
  int space = raw.indexOf(' ');
  String cmd = space < 0 ? raw : raw.substring(0, space);
  String arg = space < 0 ? String() : raw.substring(space + 1);
  arg.trim();

  if (cmd == "beat") {
    setBeat(arg.toInt());
  } else if (cmd == "move") {
    int sp = arg.indexOf(' ');
    String dir = sp < 0 ? arg : arg.substring(0, sp);
    int ms = sp < 0 ? 400 : arg.substring(sp + 1).toInt();
    int8_t left = 0;
    int8_t right = 0;
    if (dir == "fwd") {
      left = right = 70;
    } else if (dir == "back") {
      left = right = -70;
    } else if (dir == "left") {
      left = -60;
      right = 60;
    } else if (dir == "right") {
      left = 60;
      right = -60;
    } else {
      Serial.printf("MOVE directie necunoscuta: %s\n", dir.c_str());
      return;
    }
    manualUntil = millis() + kManualHoldMs;
    char buf[40];
    snprintf(buf, sizeof(buf), "MOVE,%d,%d", left, right);
    sendLink(buf);
    stopAt = millis() + (uint32_t)(ms > 0 ? ms : 400);
    Serial.printf("MOVE %s %d\n", dir.c_str(), ms);
  } else if (cmd == "spin") {
    int deg = arg.toInt();
    int8_t speed = deg < 0 ? -60 : 60;
    manualUntil = millis() + kManualHoldMs;
    char buf[40];
    snprintf(buf, sizeof(buf), "MOVE,%d,%d", -speed, speed);
    sendLink(buf);
    stopAt = millis() + (uint32_t)((long)(deg < 0 ? -deg : deg) * 400L / 180L);
    Serial.printf("SPIN %d\n", deg);
  } else if (cmd == "stop") {
    beat = 255;
    manualUntil = millis() + kManualHoldMs;
    stopMoving();
    Serial.println("STOP");
  } else if (cmd == "dist") {
    float cm = arg.toFloat();
    distNorm = constrain(cm / 200.0f, 0.0f, 1.0f);
    Serial.printf("DIST %.0f cm\n", cm);
  } else if (cmd == "policy") {
    Serial.printf("POLICY net %dx%dx%d, %d parametri, beat %u\n", POLICY_IN,
                  POLICY_HID, POLICY_OUT,
                  POLICY_IN * POLICY_HID + POLICY_HID + POLICY_HID * POLICY_OUT +
                      POLICY_OUT,
                  beat);
  } else if (cmd == "#M" || cmd == "#A") {
    skipBytes = (size_t)arg.toInt();
    Serial.printf("AUDIO ignorat %u bytes (C5 nu are difuzor)\n",
                  (unsigned)skipBytes);
  } else if (cmd == "speak" || cmd == "say") {
    Serial.println("AUDIO nu e disponibil pe ESP32-C5; vocea ramane pe laptop");
  } else {
    Serial.printf("necunoscut: %s\n", raw.c_str());
  }
}

void serviceMotion() {
  if (stopAt != 0 && (int32_t)(millis() - stopAt) >= 0) {
    stopAt = 0;
    sendLink("STOP");
  }
}

void servicePolicy() {
  if (beat >= kBeats) return;
  if (millis() - lastBeatAt > kBeatWindowMs) {
    Serial.println("BEAT expirat, stop");
    beat = 255;
    stopMoving();
    return;
  }
  if ((int32_t)(millis() - manualUntil) < 0) return;
  if (millis() - lastPolicyAt < kPolicyPeriodMs) return;
  lastPolicyAt = millis();
  firePolicy();
}

void serviceLink() {
  if (millis() - lastPingAt >= kPingPeriodMs) {
    lastPingAt = millis();
    sendLink("PING");
  }
  if (linkAlive && millis() - lastLinkAt > kLinkTimeoutMs) {
    linkAlive = false;
    Serial.println("LINK tacut, puntea nu raspunde");
  }
}

}  // namespace

void setup() {
  Serial.begin(kHostBaud);
  delay(300);
  bridgeSerial.begin(kLinkBaud, SERIAL_8N1, kLinkRx, kLinkTx);
  Serial.setRxBufferSize(4096);
  Serial.printf(
      "\nCHRONOS esp2-local | ESP32-C5 | net %dx%dx%d | punte tx=%d rx=%d "
      "%ld baud\n",
      POLICY_IN, POLICY_HID, POLICY_OUT, kLinkTx, kLinkRx, kLinkBaud);
}

void loop() {
  while (Serial.available()) {
    if (skipBytes > 0) {
      Serial.read();
      skipBytes--;
      continue;
    }
    char c = (char)Serial.read();
    if (c == '\n' || c == '\r') {
      handleHostLine(hostLine);
      hostLine = "";
    } else if (hostLine.length() < 96) {
      hostLine += c;
    }
  }

  while (bridgeSerial.available()) {
    char c = (char)bridgeSerial.read();
    if (c == '\n' || c == '\r') {
      if (linkLine.length() > 0) {
        String incoming = linkLine;
        linkLine = "";
        handleLinkLine(incoming);
      }
      linkLine = "";
    } else if (linkLine.length() < 96) {
      linkLine += c;
    }
  }

  serviceMotion();
  servicePolicy();
  serviceLink();
}
