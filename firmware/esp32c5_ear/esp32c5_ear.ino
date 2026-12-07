/*
 * CHRONOS EAR · ESP32-C5
 * ----------------------
 * A small, offline intent classifier that lives on the robot.
 *
 * The C5 joins the CHRONOS access point and sends UDP heartbeats to the
 * ESP32 LINK. The LINK can ask it to classify a phrase; the C5 answers in
 * a few milliseconds with an intent + confidence. It can also be used
 * standalone: type a phrase in the USB serial console and the intent is
 * forwarded to the robot.
 *
 * The model is a 96 -> 32 -> 12 MLP trained by ai/train_intent.py. Features
 * are hashed word unigrams, bigrams and character trigrams. No cloud, no
 * vocabulary file, no dynamic allocation in the inference path.
 */

#include <WiFi.h>
#include <WiFiUdp.h>
#include <ArduinoJson.h>

#include "config.h"
#include "intent_model.h"

namespace {

WiFiUDP udp;
char serialLine[192];
uint8_t serialLength = 0;
uint32_t lastHelloMs = 0;
uint32_t lastTelemetryMs = 0;
uint32_t lastWifiAttemptMs = 0;
uint32_t intentCounter = 0;
uint32_t inferenceCount = 0;
uint32_t lastInferenceUs = 0;
char lastIntent[24] = "none";
float lastConfidence = 0.0f;
char hubIp[32] = CHRONOS_HUB_IP;
uint16_t hubPort = CHRONOS_HUB_PORT;
bool welcomed = false;

// --------------------------------------------------------------- tiny model

uint32_t fnv1a(const char* text) {
  uint32_t value = 2166136261u;
  while (*text != '\0') {
    value ^= static_cast<uint8_t>(*text++);
    value *= 16777619u;
  }
  return value;
}

uint32_t fnv1aCat(const char* a, const char* b) {
  uint32_t value = 2166136261u;
  while (*a != '\0') {
    value ^= static_cast<uint8_t>(*a++);
    value *= 16777619u;
  }
  value ^= static_cast<uint8_t>('_');
  value *= 16777619u;
  while (*b != '\0') {
    value ^= static_cast<uint8_t>(*b++);
    value *= 16777619u;
  }
  return value;
}

// Lowercase + strip Romanian diacritics. The input is UTF-8; the output is
// plain ASCII, matching Python's NFD + Mn removal for the Romanian alphabet.
void normalizeTo(const char* input, char* output, size_t capacity) {
  size_t out = 0;
  const uint8_t* p = reinterpret_cast<const uint8_t*>(input);
  while (*p != 0 && out + 1 < capacity) {
    const uint8_t c = *p;
    if (c < 0x80) {
      if (c >= 'A' && c <= 'Z') {
        output[out++] = static_cast<char>(c - 'A' + 'a');
      } else if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')) {
        output[out++] = static_cast<char>(c);
      } else {
        output[out++] = ' ';
      }
      ++p;
      continue;
    }

    // Two-byte UTF-8 sequences used by Romanian.
    if ((c == 0xC3 || c == 0xC4 || c == 0xC5 || c == 0xC8) && p[1] != 0) {
      const uint8_t d = p[1];
      char replacement = 0;
      if (c == 0xC3 && (d == 0xA2 || d == 0x82)) replacement = 'a';        // â Â
      else if (c == 0xC3 && (d == 0xAE || d == 0x8E)) replacement = 'i';   // î Î
      else if (c == 0xC4 && (d == 0x83 || d == 0x82)) replacement = 'a';   // ă Ă
      else if (c == 0xC8 && (d == 0x99 || d == 0x98)) replacement = 's';   // ș Ș
      else if (c == 0xC8 && (d == 0x9B || d == 0x9A)) replacement = 't';   // ț Ț
      else if (c == 0xC5 && (d == 0x9F || d == 0x9E)) replacement = 's';   // ş Ş
      else if (c == 0xC5 && (d == 0x9B || d == 0x9A)) replacement = 't';   // ţ Ţ
      if (replacement != 0) {
        output[out++] = replacement;
      } else {
        output[out++] = ' ';
      }
      p += 2;
      continue;
    }

    // Skip any other multi-byte sequence.
    ++p;
    while ((*p & 0xC0) == 0x80) ++p;
  }
  output[out] = '\0';
}

void addFeature(float* vector, uint32_t hash, float weight) {
  vector[hash % INTENT_FEATURES] += weight;
}

void extractFeatures(const char* text, float* vector) {
  for (uint16_t i = 0; i < INTENT_FEATURES; ++i) vector[i] = 0.0f;

  char normalized[192];
  normalizeTo(text, normalized, sizeof(normalized));

  char previous[32] = "<s>";
  char* save = nullptr;
  char* word = strtok_r(normalized, " ", &save);
  while (word != nullptr) {
    char key[48];
    snprintf(key, sizeof(key), "w:%s", word);
    addFeature(vector, fnv1a(key), 1.0f);

    char bigram[64];
    snprintf(bigram, sizeof(bigram), "b:%s", previous);
    addFeature(vector, fnv1aCat(bigram, word), 0.65f);

    char padded[40];
    snprintf(padded, sizeof(padded), "<%s>", word);
    const size_t length = strlen(padded);
    for (size_t i = 0; i + 2 < length; ++i) {
      char trigram[8] = {'c', ':', padded[i], padded[i + 1], padded[i + 2], '\0'};
      addFeature(vector, fnv1a(trigram), 0.28f);
    }

    strncpy(previous, word, sizeof(previous) - 1);
    previous[sizeof(previous) - 1] = '\0';
    word = strtok_r(nullptr, " ", &save);
  }

  float norm = 0.0f;
  for (uint16_t i = 0; i < INTENT_FEATURES; ++i) norm += vector[i] * vector[i];
  norm = sqrtf(norm);
  if (norm > 0.0001f) {
    for (uint16_t i = 0; i < INTENT_FEATURES; ++i) vector[i] /= norm;
  }
}

struct IntentResult {
  uint8_t index;
  float confidence;
};

IntentResult classify(const char* text) {
  const uint32_t started = micros();
  float features[INTENT_FEATURES];
  extractFeatures(text, features);

  float hidden[INTENT_HIDDEN];
  for (uint8_t h = 0; h < INTENT_HIDDEN; ++h) {
    float sum = INTENT_B1[h];
    for (uint8_t f = 0; f < INTENT_FEATURES; ++f) {
      sum += features[f] * INTENT_W1[f * INTENT_HIDDEN + h];
    }
    hidden[h] = sum > 0.0f ? sum : 0.0f;
  }

  float logits[INTENT_CLASSES];
  float maxLogit = -1e9f;
  for (uint8_t c = 0; c < INTENT_CLASSES; ++c) {
    float sum = INTENT_B2[c];
    for (uint8_t h = 0; h < INTENT_HIDDEN; ++h) {
      sum += hidden[h] * INTENT_W2[h * INTENT_CLASSES + c];
    }
    logits[c] = sum;
    if (sum > maxLogit) maxLogit = sum;
  }

  float total = 0.0f;
  for (uint8_t c = 0; c < INTENT_CLASSES; ++c) {
    logits[c] = expf(logits[c] - maxLogit);
    total += logits[c];
  }

  uint8_t best = 0;
  float bestProbability = 0.0f;
  for (uint8_t c = 0; c < INTENT_CLASSES; ++c) {
    const float probability = logits[c] / total;
    if (probability > bestProbability) {
      bestProbability = probability;
      best = c;
    }
  }

  if (bestProbability < INTENT_MIN_CONFIDENCE) {
    best = INTENT_CLASSES - 1;  // unknown
    bestProbability = 1.0f - bestProbability;
  }

  lastInferenceUs = micros() - started;
  ++inferenceCount;
  strncpy(lastIntent, INTENT_NAMES[best], sizeof(lastIntent) - 1);
  lastIntent[sizeof(lastIntent) - 1] = '\0';
  lastConfidence = bestProbability;
  return {best, bestProbability};
}

// ------------------------------------------------------------------- status

void setLed(uint8_t red, uint8_t green, uint8_t blue) {
#if STATUS_LED_ENABLED
  neopixelWrite(STATUS_LED_PIN, red, green, blue);
#else
  (void)red;
  (void)green;
  (void)blue;
#endif
}

// --------------------------------------------------------------------- UDP

void sendJson(JsonDocument& doc, const char* source) {
  doc["id"] = CHRONOS_DEVICE_ID;
  doc["source"] = source;
  doc["uptime"] = millis();
  doc["rssi"] = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
  doc["heap"] = ESP.getFreeHeap();

  char payload[512];
  const size_t length = serializeJson(doc, payload, sizeof(payload));
  udp.beginPacket(hubIp, hubPort);
  udp.write(reinterpret_cast<const uint8_t*>(payload), length);
  udp.endPacket();
}

void sendHello() {
  JsonDocument doc;
  doc["type"] = "hello";
  doc["fw"] = CHRONOS_FW_VERSION;
  doc["ip"] = WiFi.localIP().toString();
  doc["model"] = "mlp-96-32-12";
  doc["intents"] = INTENT_CLASSES;
  sendJson(doc, "boot");
  lastHelloMs = millis();
}

void sendIntent(uint32_t requestId, const char* text, IntentResult result,
                const char* source) {
  JsonDocument doc;
  doc["type"] = "intent";
  doc["request"] = requestId;
  doc["text"] = text;
  doc["intent"] = INTENT_NAMES[result.index];
  doc["confidence"] = serialized(String(result.confidence, 3));
  doc["latency_us"] = lastInferenceUs;
  doc["actionable"] = result.confidence >= INTENT_ACTION_CONFIDENCE;
  sendJson(doc, source);
}

void sendTelemetry() {
  JsonDocument doc;
  doc["type"] = "telemetry";
  doc["model"] = "mlp-96-32-12";
  doc["inferences"] = inferenceCount;
  doc["last_intent"] = lastIntent;
  doc["last_confidence"] = serialized(String(lastConfidence, 3));
  doc["last_latency_us"] = lastInferenceUs;
  sendJson(doc, "heartbeat");
  lastTelemetryMs = millis();
}

void handlePacket(char* payload) {
  JsonDocument doc;
  const DeserializationError error = deserializeJson(doc, payload);
  if (error) return;

  const char* type = doc["type"] | "";
  if (strcmp(type, "classify") == 0) {
    const char* text = doc["text"] | "";
    const uint32_t requestId = doc["request"] | 0UL;
    const IntentResult result = classify(text);
    sendIntent(requestId, text, result, "udp");
    setLed(255, 180, 0);
    return;
  }

  if (strcmp(type, "welcome") == 0) {
    const char* ip = doc["hub_ip"] | "";
    if (strlen(ip) > 0) {
      strncpy(hubIp, ip, sizeof(hubIp) - 1);
      hubIp[sizeof(hubIp) - 1] = '\0';
    }
    welcomed = true;
    setLed(0, 255, 120);
    return;
  }

  if (strcmp(type, "ping") == 0) {
    JsonDocument reply;
    reply["type"] = "pong";
    reply["request"] = doc["request"] | 0UL;
    sendJson(reply, "udp");
  }
}

void pollUdp() {
  const int size = udp.parsePacket();
  if (size <= 0) return;
  char payload[512];
  const int read = udp.read(payload, sizeof(payload) - 1);
  if (read <= 0) return;
  payload[read] = '\0';
  const IPAddress remote = udp.remoteIP();
  if (remote[0] != 0) {
    snprintf(hubIp, sizeof(hubIp), "%u.%u.%u.%u", remote[0], remote[1], remote[2], remote[3]);
    hubPort = static_cast<uint16_t>(udp.remotePort());
  }
  handlePacket(payload);
}

// ---------------------------------------------------------------- serial UI

void handleSerialLine(char* line) {
  if (strlen(line) == 0) return;
  const IntentResult result = classify(line);
  sendIntent(++intentCounter, line, result, "serial");
  Serial.printf("[%s] %.2f  (%lu us)\n", INTENT_NAMES[result.index],
                result.confidence, static_cast<unsigned long>(lastInferenceUs));
  setLed(0, 120, 255);
}

void pollSerial() {
  while (Serial.available() > 0) {
    const char c = static_cast<char>(Serial.read());
    if (c == '\r') continue;
    if (c == '\n') {
      serialLine[serialLength] = '\0';
      handleSerialLine(serialLine);
      serialLength = 0;
      continue;
    }
    if (serialLength < sizeof(serialLine) - 1) serialLine[serialLength++] = c;
  }
}

// -------------------------------------------------------------------- WiFi

void connectWiFi() {
  lastWifiAttemptMs = millis();
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(true);
  WiFi.begin(CHRONOS_WIFI_SSID, CHRONOS_WIFI_PASSWORD);
  setLed(0, 0, 255);
  Serial.printf("CHRONOS EAR: connecting to %s\n", CHRONOS_WIFI_SSID);
}

}  // namespace

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println();
  Serial.println("CHRONOS EAR · ESP32-C5 · mlp-96-32-12");
  connectWiFi();
  udp.begin(0);
  setLed(0, 0, 255);
}

void loop() {
  const uint32_t now = millis();

  if (WiFi.status() != WL_CONNECTED) {
    if (now - lastWifiAttemptMs > 8000) connectWiFi();
    setLed(30, 0, 30);
    delay(20);
    return;
  }

  if (!welcomed && now - lastHelloMs > 1000) sendHello();
  if (now - lastTelemetryMs > 2500) sendTelemetry();

  pollUdp();
  pollSerial();

  if (lastConfidence > 0.0f) {
    // Keep a subtle amber pulse after an inference; green when idle online.
    setLed(0, 180, 90);
  }

  delay(2);
}
