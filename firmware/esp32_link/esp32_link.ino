/*
 * CHRONOS LINK · ESP32 DevKit
 * ---------------------------
 * The network and AI hub of the robot:
 *   - WiFi AP "CHRONOS" + optional STA uplink to the venue network
 *   - serves the CHRONOS WORLD web app from LittleFS
 *   - WebSocket telemetry / manual control on :81
 *   - HTTP API on :80 (chat, robot, status, intent, config)
 *   - UART bridge to the Arduino UNO (AltSoftSerial, checksummed frames)
 *   - UDP link to the ESP32-C5 "EAR" intent classifier
 *   - LLM proxy with an offline local-brain fallback
 *
 * The LLM request runs in a FreeRTOS task so the 20 Hz UART watchdog and the
 * WebSocket telemetry keep running while the cloud is thinking.
 */

#include <Arduino.h>
#include <ArduinoJson.h>
#include <DNSServer.h>
#include <ESPmDNS.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <WebServer.h>
#include <WebSocketsServer.h>
#include <WiFi.h>
#include <WiFiUdp.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>

#include "config.h"
#include "link_protocol.h"
#include "llm_client.h"
#include "local_brain.h"

// ------------------------------------------------------------------ globals

WebServer server(80);
WebSocketsServer webSocket(81);
HardwareSerial unoSerial(2);
WiFiUDP udp;
DNSServer dns;
Preferences prefs;

LlmConfig llm;
UnoTelemetry uno;

uint32_t sequence = 0;
uint32_t c5RequestSequence = 0;
uint32_t chatSequence = 0;

int16_t targetVx = 0;
int16_t targetVy = 0;
int16_t targetW = 0;
uint32_t targetUntil = 0;
bool targetActive = false;
uint32_t lastUnoTx = 0;
uint32_t lastUnoPing = 0;

bool fsReady = false;
bool c5Online = false;
bool c5Welcomed = false;
String c5Ip;
uint16_t c5Port = C5_UDP_PORT;
int c5Rssi = 0;
uint32_t c5LastSeen = 0;
String c5LastIntent = "none";
float c5LastConfidence = 0.0f;
uint32_t c5Inferences = 0;
uint32_t c5LatencyUs = 0;

uint32_t lastTelemetryBroadcast = 0;
uint32_t lastStatusBroadcast = 0;
uint32_t lastStaRetry = 0;

QueueHandle_t chatQueue = nullptr;
QueueHandle_t resultQueue = nullptr;

struct ChatJob {
  uint32_t id = 0;
  String message;
  String epoch;
  String hotspot;
  String history;
  String intentName;
  uint8_t intent = INTENT_UNKNOWN;
  float confidence = 0.0f;
  bool fromC5 = false;
  uint32_t createdAt = 0;
};

struct ChatResult {
  uint32_t id = 0;
  String json;
  uint32_t createdAt = 0;
};

struct RecentResult {
  uint32_t id = 0;
  String json;
  uint32_t createdAt = 0;
};
RecentResult recentResults[8];

struct C5IntentResult {
  bool ok = false;
  uint8_t intent = INTENT_UNKNOWN;
  float confidence = 0.0f;
};

// ------------------------------------------------------------------ helpers

bool staConfigured() { return strlen(STA_SSID) > 0; }

bool unoOnline() { return uno.online && (millis() - uno.lastSeenMs < 2000); }

bool llmReady() {
  return llm.enabled && !llm.baseUrl.isEmpty() &&
         (!llm.apiKey.isEmpty() || llm.baseUrl.startsWith("http://"));
}

void addCors() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type, X-Chronos-Token");
  server.sendHeader("Access-Control-Max-Age", "86400");
}

void sendJson(int code, const String& body) {
  addCors();
  server.sendHeader("Cache-Control", "no-store");
  server.send(code, "application/json; charset=utf-8", body);
}

void sendJsonError(int code, const String& message) {
  JsonDocument doc;
  doc["ok"] = false;
  doc["error"] = message;
  String out;
  serializeJson(doc, out);
  sendJson(code, out);
}

String statusJson() {
  JsonDocument doc;
  doc["ok"] = true;
  doc["type"] = "status";
  doc["version"] = CHRONOS_VERSION;
  doc["uptime_ms"] = millis();
  doc["free_heap"] = ESP.getFreeHeap();
  doc["clients"] = webSocket.connectedClients();

  JsonObject wifi = doc["wifi"].to<JsonObject>();
  wifi["ap_ssid"] = AP_SSID;
  wifi["ap_ip"] = WiFi.softAPIP().toString();
  wifi["sta_configured"] = staConfigured();
  wifi["sta_connected"] = WiFi.status() == WL_CONNECTED;
  wifi["sta_ip"] = WiFi.status() == WL_CONNECTED ? WiFi.localIP().toString() : "";
  wifi["rssi"] = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;

  JsonObject llmJson = doc["llm"].to<JsonObject>();
  llmJson["configured"] = llmReady();
  llmJson["model"] = llm.model;
  llmJson["base_url"] = llm.baseUrl;
  llmJson["has_key"] = !llm.apiKey.isEmpty();

  JsonObject unoJson = doc["uno"].to<JsonObject>();
  unoJson["online"] = unoOnline();
  unoJson["mode"] = uno.mode;
  unoJson["status"] = uno.status;
  unoJson["ps2"] = uno.ps2;
  unoJson["armed"] = uno.armed;
  unoJson["estop"] = uno.estop;
  unoJson["vx"] = uno.vx;
  unoJson["vy"] = uno.vy;
  unoJson["w"] = uno.w;
  unoJson["battery_mv"] = uno.batteryMv;
  unoJson["seq"] = uno.seq;
  unoJson["age_ms"] = uno.online ? millis() - uno.lastSeenMs : 0;

  JsonObject c5 = doc["c5"].to<JsonObject>();
  c5["online"] = c5Online;
  c5["ip"] = c5Ip;
  c5["rssi"] = c5Rssi;
  c5["last_intent"] = c5LastIntent;
  c5["confidence"] = serialized(String(c5LastConfidence, 3));
  c5["inferences"] = c5Inferences;
  c5["latency_us"] = c5LatencyUs;

  doc["chat_queue"] = chatQueue != nullptr ? uxQueueMessagesWaiting(chatQueue) : 0;
  String out;
  serializeJson(doc, out);
  return out;
}

// ------------------------------------------------------------------- motion

void sendStopNow() {
  sendUnoStop(unoSerial, ++sequence);
  targetActive = false;
  targetVx = targetVy = targetW = 0;
  targetUntil = 0;
}

void setTarget(int16_t vx, int16_t vy, int16_t w, uint16_t durationMs) {
  if (uno.estop) return;
  targetVx = constrain(vx, static_cast<int16_t>(-1000), static_cast<int16_t>(1000));
  targetVy = constrain(vy, static_cast<int16_t>(-1000), static_cast<int16_t>(1000));
  targetW = constrain(w, static_cast<int16_t>(-1000), static_cast<int16_t>(1000));
  if (targetVx == 0 && targetVy == 0 && targetW == 0) {
    sendStopNow();
    return;
  }
  const uint16_t capped = constrain(durationMs, static_cast<uint16_t>(100),
                                    static_cast<uint16_t>(UNO_MAX_MOTION_MS));
  targetUntil = millis() + capped;
  targetActive = true;
}

void resetEstop() {
  sendUnoReset(unoSerial, ++sequence);
  uno.estop = false;
  sendStopNow();
  JsonDocument doc;
  doc["type"] = "event";
  doc["event"] = "estop_reset";
  String out;
  serializeJson(doc, out);
  webSocket.broadcastTXT(out);
}

void serviceUno() {
  const uint32_t now = millis();
  const uint32_t interval = 1000 / UNO_COMMAND_HZ;
  if (now - lastUnoTx < interval) return;
  lastUnoTx = now;

  if (uno.estop) {
    if (targetActive) sendStopNow();
    return;
  }

  if (targetActive) {
    if (now < targetUntil) {
      sendUnoCommand(unoSerial, ++sequence, targetVx, targetVy, targetW,
                     UNO_COMMAND_TTL_MS);
    } else {
      sendStopNow();
    }
    return;
  }

  if (now - lastUnoPing >= 1000) {
    lastUnoPing = now;
    sendUnoPing(unoSerial, ++sequence);
  }
}

void pollUno() {
  static char line[128];
  static uint8_t length = 0;
  static bool overflow = false;

  while (unoSerial.available() > 0) {
    const char c = static_cast<char>(unoSerial.read());
    if (c == '\r') continue;
    if (c == '\n') {
      if (!overflow && length > 0) {
        line[length] = '\0';
        if (parseUnoLine(line, uno) && uno.estop) {
          targetActive = false;
          targetVx = targetVy = targetW = 0;
        }
      }
      length = 0;
      overflow = false;
      continue;
    }
    if (length < sizeof(line) - 1) {
      line[length++] = c;
    } else {
      overflow = true;
    }
  }
}

// --------------------------------------------------------------------- UDP

void broadcastC5Status(const char* event) {
  JsonDocument doc;
  doc["type"] = "event";
  doc["event"] = event;
  doc["online"] = c5Online;
  doc["ip"] = c5Ip;
  doc["rssi"] = c5Rssi;
  doc["last_intent"] = c5LastIntent;
  doc["confidence"] = serialized(String(c5LastConfidence, 3));
  String out;
  serializeJson(doc, out);
  webSocket.broadcastTXT(out);
}

void sendC5Welcome(IPAddress remote, uint16_t port) {
  JsonDocument doc;
  doc["type"] = "welcome";
  doc["hub"] = "chronos";
  doc["hub_ip"] = WiFi.softAPIP().toString();
  doc["udp_port"] = C5_UDP_PORT;
  char payload[192];
  const size_t length = serializeJson(doc, payload, sizeof(payload));
  udp.beginPacket(remote, port);
  udp.write(reinterpret_cast<const uint8_t*>(payload), length);
  udp.endPacket();
}

void actOnC5Intent(uint8_t intent, float confidence, const String& text) {
  if (!C5_AUTO_ACT || confidence < 0.65f) return;

  switch (intent) {
    case INTENT_FORWARD:
      setTarget(600, 0, 0, C5_AUTO_ACT_MS);
      break;
    case INTENT_BACKWARD:
      setTarget(-450, 0, 0, C5_AUTO_ACT_MS);
      break;
    case INTENT_STRAFE_LEFT:
      setTarget(0, -520, 0, C5_AUTO_ACT_MS);
      break;
    case INTENT_STRAFE_RIGHT:
      setTarget(0, 520, 0, C5_AUTO_ACT_MS);
      break;
    case INTENT_TURN_LEFT:
      setTarget(0, 0, -560, C5_AUTO_ACT_MS);
      break;
    case INTENT_TURN_RIGHT:
      setTarget(0, 0, 560, C5_AUTO_ACT_MS);
      break;
    case INTENT_STOP:
      sendStopNow();
      break;
    case INTENT_SCENE_DACIA:
    case INTENT_SCENE_MEDIEVAL: {
      JsonDocument doc;
      doc["type"] = "scene_request";
      doc["id"] = intent == INTENT_SCENE_DACIA ? "dacia" : "medieval";
      doc["reason"] = "c5-voice";
      String out;
      serializeJson(doc, out);
      webSocket.broadcastTXT(out);
      break;
    }
    default:
      break;
  }

  JsonDocument doc;
  doc["type"] = "event";
  doc["event"] = "c5_action";
  doc["text"] = text;
  doc["intent"] = chronosIntentName(intent);
  doc["confidence"] = serialized(String(confidence, 3));
  String out;
  serializeJson(doc, out);
  webSocket.broadcastTXT(out);
}

void handleUdpPacket(char* payload, IPAddress remote, uint16_t port) {
  JsonDocument doc;
  const DeserializationError error = deserializeJson(doc, payload);
  if (error) return;

  c5Ip = remote.toString();
  c5Port = port;
  c5LastSeen = millis();
  if (!c5Online) {
    c5Online = true;
    broadcastC5Status("c5_online");
  }

  const char* type = doc["type"] | "";
  if (strcmp(type, "hello") == 0) {
    c5Rssi = doc["rssi"] | 0;
    c5Welcomed = true;
    sendC5Welcome(remote, port);
    broadcastC5Status("c5_hello");
    return;
  }

  if (strcmp(type, "telemetry") == 0) {
    c5Rssi = doc["rssi"] | c5Rssi;
    c5Inferences = doc["inferences"] | c5Inferences;
    if (doc["last_intent"].is<const char*>()) {
      c5LastIntent = doc["last_intent"].as<const char*>();
    }
    c5LastConfidence = doc["last_confidence"] | c5LastConfidence;
    c5LatencyUs = doc["last_latency_us"] | c5LatencyUs;
    if (!c5Welcomed) {
      c5Welcomed = true;
      sendC5Welcome(remote, port);
    }
    return;
  }

  if (strcmp(type, "intent") == 0) {
    const char* intentName = doc["intent"] | "unknown";
    const float confidence = doc["confidence"] | 0.0f;
    const char* text = doc["text"] | "";
    const char* source = doc["source"] | "udp";
    c5LastIntent = intentName;
    c5LastConfidence = confidence;
    c5Inferences = doc["inferences"] | (c5Inferences + 1);
    c5LatencyUs = doc["latency_us"] | c5LatencyUs;

    uint8_t intent = INTENT_UNKNOWN;
    chronosIntentFromName(String(intentName), intent);

    JsonDocument event;
    event["type"] = "c5_intent";
    event["text"] = text;
    event["intent"] = intentName;
    event["confidence"] = serialized(String(confidence, 3));
    event["actionable"] = doc["actionable"] | (confidence >= 0.65f);
    event["source"] = source;
    String out;
    serializeJson(event, out);
    webSocket.broadcastTXT(out);

    if (strcmp(source, "serial") == 0 || strcmp(source, "local") == 0) {
      actOnC5Intent(intent, confidence, String(text));
    }
    return;
  }

  if (strcmp(type, "pong") == 0) return;
}

void pollUdp() {
  while (true) {
    const int size = udp.parsePacket();
    if (size <= 0) return;
    char payload[512];
    const int read = udp.read(payload, sizeof(payload) - 1);
    if (read <= 0) continue;
    payload[read] = '\0';
    handleUdpPacket(payload, udp.remoteIP(), udp.remotePort());
  }
}

C5IntentResult requestC5Intent(const String& text, uint16_t timeoutMs) {
  C5IntentResult result;
  if (!c5Online || c5Ip.isEmpty()) return result;

  const uint32_t requestId = ++c5RequestSequence;
  JsonDocument doc;
  doc["type"] = "classify";
  doc["request"] = requestId;
  doc["text"] = text.substring(0, 180);

  char payload[320];
  const size_t length = serializeJson(doc, payload, sizeof(payload));
  udp.beginPacket(c5Ip.c_str(), c5Port);
  udp.write(reinterpret_cast<const uint8_t*>(payload), length);
  udp.endPacket();

  const uint32_t started = millis();
  while (millis() - started < timeoutMs) {
    const int size = udp.parsePacket();
    if (size > 0) {
      char incoming[512];
      const int read = udp.read(incoming, sizeof(incoming) - 1);
      if (read > 0) {
        incoming[read] = '\0';
        JsonDocument reply;
        if (!deserializeJson(reply, incoming)) {
          const char* type = reply["type"] | "";
          if (strcmp(type, "intent") == 0 &&
              (reply["request"] | 0UL) == requestId) {
            const char* intentName = reply["intent"] | "unknown";
            result.confidence = reply["confidence"] | 0.0f;
            result.ok = chronosIntentFromName(String(intentName), result.intent);
            c5LastIntent = intentName;
            c5LastConfidence = result.confidence;
            c5LatencyUs = reply["latency_us"] | c5LatencyUs;
            c5Inferences = reply["inferences"] | (c5Inferences + 1);
            c5LastSeen = millis();
            return result;
          }
          handleUdpPacket(incoming, udp.remoteIP(), udp.remotePort());
        }
      }
    }
    delay(2);
  }
  return result;
}

// --------------------------------------------------------------- chat task

void storeRecentResult(const ChatResult& result) {
  RecentResult* slot = &recentResults[0];
  for (RecentResult& candidate : recentResults) {
    if (candidate.id == 0) {
      slot = &candidate;
      break;
    }
    if (candidate.createdAt < slot->createdAt) slot = &candidate;
  }
  slot->id = result.id;
  slot->json = result.json;
  slot->createdAt = result.createdAt;
}

void appendBrainActions(JsonArray actions, const BrainReply& reply) {
  for (uint8_t i = 0; i < reply.actionCount; ++i) {
    const BrainAction& source = reply.actions[i];
    JsonObject action = actions.add<JsonObject>();
    switch (source.type) {
      case BRAIN_MOVE:
        action["type"] = "move";
        action["vx"] = source.vx;
        action["vy"] = source.vy;
        action["w"] = source.w;
        action["ms"] = source.ms;
        break;
      case BRAIN_SCENE:
        action["type"] = "scene";
        action["id"] = source.id;
        break;
      case BRAIN_HIGHLIGHT:
        action["type"] = "highlight";
        action["id"] = source.id;
        break;
      default:
        action["type"] = "stop";
        break;
    }
  }
}

void appendLlmActions(JsonArray actions, const String& raw) {
  JsonDocument parsed;
  if (deserializeJson(parsed, raw) || !parsed.is<JsonArray>()) return;

  for (JsonVariant item : parsed.as<JsonArray>()) {
    if (!item.is<JsonObject>()) continue;
    const char* type = item["type"] | "";
    if (strcmp(type, "move") == 0) {
      JsonObject action = actions.add<JsonObject>();
      action["type"] = "move";
      action["vx"] = constrain(item["vx"] | 0, -1000, 1000);
      action["vy"] = constrain(item["vy"] | 0, -1000, 1000);
      action["w"] = constrain(item["w"] | 0, -1000, 1000);
      action["ms"] = constrain(item["ms"] | 600, 300, 1500);
    } else if (strcmp(type, "stop") == 0) {
      JsonObject action = actions.add<JsonObject>();
      action["type"] = "stop";
    } else if (strcmp(type, "scene") == 0) {
      const char* id = item["id"] | "";
      if (strcmp(id, "dacia") == 0 || strcmp(id, "medieval") == 0) {
        JsonObject action = actions.add<JsonObject>();
        action["type"] = "scene";
        action["id"] = id;
      }
    } else if (strcmp(type, "highlight") == 0) {
      const char* id = item["id"] | "";
      static const char* const allowed[] = {
          "sanctuary", "tower", "gate", "black_church", "council_square",
          "clock_tower", "catherine_gate"};
      bool ok = false;
      for (const char* candidate : allowed) {
        if (strcmp(id, candidate) == 0) ok = true;
      }
      if (ok) {
        JsonObject action = actions.add<JsonObject>();
        action["type"] = "highlight";
        action["id"] = id;
      }
    }
  }
}

void llmTask(void*) {
  for (;;) {
    ChatJob* job = nullptr;
    if (xQueueReceive(chatQueue, &job, portMAX_DELAY) != pdTRUE || job == nullptr) {
      continue;
    }

    const uint32_t started = millis();
    LlmResult llmResult;
    if (llmReady()) {
      llmResult = llmChat(llm, job->message, job->epoch, job->hotspot, job->history,
                          job->intentName, job->confidence);
    } else {
      llmResult.error = "LLM neconfigurat";
    }

    BrainReply brain;
    const bool usedLlm = llmResult.ok;
    if (!usedLlm) {
      brain = localBrainAnswer(job->message, job->epoch, job->hotspot,
                               job->intent, job->fromC5, job->confidence);
    }

    JsonDocument doc;
    doc["type"] = "chat_result";
    doc["job"] = job->id;
    doc["ok"] = true;
    doc["source"] = usedLlm ? "llm" : "local";
    doc["reply"] = usedLlm ? llmResult.reply : brain.spoken;
    doc["mood"] = usedLlm ? llmResult.mood : brain.mood;
    doc["intent"] = usedLlm ? job->intentName : chronosIntentName(brain.intent);
    doc["confidence"] = serialized(String(job->confidence, 3));
    doc["intent_source"] = job->fromC5 ? "c5" : "local";
    doc["latency_ms"] = millis() - started;
    doc["llm_latency_ms"] = llmResult.latencyMs;
    if (!usedLlm && !llmResult.error.isEmpty()) {
      doc["fallback_reason"] = llmResult.error;
    }

    JsonArray actions = doc["actions"].to<JsonArray>();
    if (usedLlm) {
      appendLlmActions(actions, llmResult.actionsJson);
    } else {
      appendBrainActions(actions, brain);
    }

    String out;
    serializeJson(doc, out);

    ChatResult* result = new ChatResult();
    result->id = job->id;
    result->json = out;
    result->createdAt = millis();
    if (xQueueSend(resultQueue, &result, pdMS_TO_TICKS(2000)) != pdTRUE) {
      delete result;
    }
    delete job;
  }
}

// --------------------------------------------------------------- HTTP API

void handleOptions() {
  addCors();
  server.send(204);
}

void handleStatus() {
  sendJson(200, statusJson());
}

void handleChat() {
  if (!server.hasArg("plain")) {
    sendJsonError(400, "Corp JSON lipsă");
    return;
  }

  JsonDocument doc;
  const DeserializationError error = deserializeJson(doc, server.arg("plain"));
  if (error) {
    sendJsonError(400, "JSON invalid");
    return;
  }

  String message = doc["message"] | "";
  message.trim();
  if (message.isEmpty()) {
    sendJsonError(400, "Mesaj gol");
    return;
  }
  if (message.length() > 500) message = message.substring(0, 500);

  String epoch = doc["epoch"] | "dacia";
  if (epoch != "dacia" && epoch != "medieval") epoch = "dacia";
  String hotspot = doc["hotspot"] | "";
  if (hotspot.length() > 32) hotspot = hotspot.substring(0, 32);

  String history;
  if (doc["history"].is<JsonArray>()) serializeJson(doc["history"], history);

  uint8_t intent = localClassify(message);
  bool fromC5 = false;
  float confidence = 0.0f;
  const C5IntentResult c5 = requestC5Intent(message, C5_CLASSIFY_TIMEOUT_MS);
  if (c5.ok) {
    intent = c5.intent;
    confidence = c5.confidence;
    fromC5 = true;
  }

  ChatJob* job = new ChatJob();
  job->id = ++chatSequence;
  job->message = message;
  job->epoch = epoch;
  job->hotspot = hotspot;
  job->history = history;
  job->intentName = chronosIntentName(intent);
  job->intent = intent;
  job->confidence = confidence;
  job->fromC5 = fromC5;
  job->createdAt = millis();

  if (chatQueue == nullptr || xQueueSend(chatQueue, &job, 0) != pdTRUE) {
    delete job;
    sendJsonError(503, "AI-ul este ocupat. Încearcă din nou.");
    return;
  }

  JsonDocument reply;
  reply["ok"] = true;
  reply["job"] = job->id;
  reply["intent"] = job->intentName;
  reply["confidence"] = serialized(String(confidence, 3));
  reply["intent_source"] = fromC5 ? "c5" : "local";
  String out;
  serializeJson(reply, out);
  sendJson(202, out);
}

void handleChatResult() {
  const uint32_t id = strtoul(server.arg("id").c_str(), nullptr, 10);
  if (id == 0) {
    sendJsonError(400, "id lipsă");
    return;
  }
  for (const RecentResult& result : recentResults) {
    if (result.id == id) {
      sendJson(200, result.json);
      return;
    }
  }
  JsonDocument doc;
  doc["ok"] = true;
  doc["status"] = "pending";
  doc["job"] = id;
  String out;
  serializeJson(doc, out);
  sendJson(202, out);
}

void handleRobot() {
  if (!server.hasArg("plain")) {
    sendJsonError(400, "Corp JSON lipsă");
    return;
  }
  JsonDocument doc;
  if (deserializeJson(doc, server.arg("plain"))) {
    sendJsonError(400, "JSON invalid");
    return;
  }
  if (uno.estop) {
    sendJsonError(409, "E-stop activ. Apasă RESET pe robot sau trimite /api/reset.");
    return;
  }

  const int16_t vx = doc["vx"] | 0;
  const int16_t vy = doc["vy"] | 0;
  const int16_t w = doc["w"] | 0;
  const uint16_t ms = doc["ms"] | 700;
  setTarget(vx, vy, w, ms);

  JsonDocument reply;
  reply["ok"] = true;
  reply["vx"] = targetVx;
  reply["vy"] = targetVy;
  reply["w"] = targetW;
  reply["ms"] = ms;
  String out;
  serializeJson(reply, out);
  sendJson(200, out);
}

void handleStop() {
  sendStopNow();
  JsonDocument doc;
  doc["ok"] = true;
  doc["stopped"] = true;
  String out;
  serializeJson(doc, out);
  sendJson(200, out);
}

void handleReset() {
  resetEstop();
  JsonDocument doc;
  doc["ok"] = true;
  doc["estop"] = false;
  String out;
  serializeJson(doc, out);
  sendJson(200, out);
}

void handleServo() {
  if (!server.hasArg("plain")) {
    sendJsonError(400, "Corp JSON lipsă");
    return;
  }
  JsonDocument doc;
  if (deserializeJson(doc, server.arg("plain"))) {
    sendJsonError(400, "JSON invalid");
    return;
  }
  const uint8_t servo = constrain(doc["servo"] | 0, 0, 7);
  const uint8_t angle = constrain(doc["angle"] | 90, 0, 180);
  sendUnoServo(unoSerial, ++sequence, servo, angle);
  JsonDocument reply;
  reply["ok"] = true;
  reply["servo"] = servo;
  reply["angle"] = angle;
  String out;
  serializeJson(reply, out);
  sendJson(200, out);
}

void handleIntent() {
  if (!server.hasArg("plain")) {
    sendJsonError(400, "Corp JSON lipsă");
    return;
  }
  JsonDocument doc;
  if (deserializeJson(doc, server.arg("plain"))) {
    sendJsonError(400, "JSON invalid");
    return;
  }
  String text = doc["text"] | "";
  if (text.isEmpty()) {
    sendJsonError(400, "text lipsă");
    return;
  }

  uint8_t intent = localClassify(text);
  bool fromC5 = false;
  float confidence = 0.0f;
  const C5IntentResult c5 = requestC5Intent(text, C5_CLASSIFY_TIMEOUT_MS);
  if (c5.ok) {
    intent = c5.intent;
    confidence = c5.confidence;
    fromC5 = true;
  }

  JsonDocument reply;
  reply["ok"] = true;
  reply["intent"] = chronosIntentName(intent);
  reply["confidence"] = serialized(String(confidence, 3));
  reply["source"] = fromC5 ? "c5" : "local";
  String out;
  serializeJson(reply, out);
  sendJson(200, out);
}

void handleConfigGet() {
  JsonDocument doc;
  doc["ok"] = true;
  JsonObject llmJson = doc["llm"].to<JsonObject>();
  llmJson["configured"] = llmReady();
  llmJson["base_url"] = llm.baseUrl;
  llmJson["model"] = llm.model;
  llmJson["has_key"] = !llm.apiKey.isEmpty();
  doc["ap_ssid"] = AP_SSID;
  doc["config_token_required"] = strlen(CONFIG_TOKEN) > 0;
  String out;
  serializeJson(doc, out);
  sendJson(200, out);
}

void handleConfigPost() {
  if (strlen(CONFIG_TOKEN) > 0 &&
      server.header("X-Chronos-Token") != String(CONFIG_TOKEN)) {
    sendJsonError(401, "Token de configurare invalid");
    return;
  }
  if (!server.hasArg("plain")) {
    sendJsonError(400, "Corp JSON lipsă");
    return;
  }
  JsonDocument doc;
  if (deserializeJson(doc, server.arg("plain"))) {
    sendJsonError(400, "JSON invalid");
    return;
  }

  prefs.begin("chronos", false);
  if (doc["llm_key"].is<const char*>()) {
    llm.apiKey = String(doc["llm_key"].as<const char*>());
    prefs.putString("llm_key", llm.apiKey);
  }
  if (doc["llm_base"].is<const char*>()) {
    llm.baseUrl = String(doc["llm_base"].as<const char*>());
    prefs.putString("llm_base", llm.baseUrl);
  }
  if (doc["llm_model"].is<const char*>()) {
    llm.model = String(doc["llm_model"].as<const char*>());
    prefs.putString("llm_model", llm.model);
  }
  if (doc["clear_key"] | false) {
    llm.apiKey = "";
    prefs.remove("llm_key");
  }
  prefs.end();
  llm.enabled = LLM_ENABLED;

  JsonDocument reply;
  reply["ok"] = true;
  reply["configured"] = llmReady();
  reply["model"] = llm.model;
  String out;
  serializeJson(reply, out);
  sendJson(200, out);
}

void handleNotFound();

bool serveFile(const String& requested) {
  String path = requested;
  if (path == "/" || path.isEmpty()) path = "/index.html";
  if (!fsReady || !LittleFS.exists(path)) return false;

  File file = LittleFS.open(path, "r");
  if (!file) return false;

  String type = "application/octet-stream";
  if (path.endsWith(".html")) type = "text/html; charset=utf-8";
  else if (path.endsWith(".css")) type = "text/css; charset=utf-8";
  else if (path.endsWith(".js")) type = "application/javascript; charset=utf-8";
  else if (path.endsWith(".json")) type = "application/json; charset=utf-8";
  else if (path.endsWith(".svg")) type = "image/svg+xml";
  else if (path.endsWith(".png")) type = "image/png";
  else if (path.endsWith(".jpg") || path.endsWith(".jpeg")) type = "image/jpeg";
  else if (path.endsWith(".ico")) type = "image/x-icon";
  else if (path.endsWith(".woff2")) type = "font/woff2";

  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Cache-Control",
                    path.startsWith("/vendor/") ? "public, max-age=86400" : "no-cache");
  server.streamFile(file, type);
  file.close();
  return true;
}

void handleStatic() {
  if (server.method() == HTTP_OPTIONS) {
    handleOptions();
    return;
  }
  if (serveFile(server.uri())) return;

  if (server.uri().startsWith("/api/")) {
    sendJsonError(404, "Endpoint inexistent");
    return;
  }

  // Single-page app fallback.
  if (serveFile("/index.html")) return;

  addCors();
  server.send(200, "text/html; charset=utf-8",
              "<!doctype html><meta charset='utf-8'><title>CHRONOS</title>"
              "<body style='background:#0b0e14;color:#e8dcc0;font-family:Georgia,serif;"
              "padding:3rem;max-width:44rem;margin:auto'><h1>CHRONOS LINK</h1>"
              "<p>Firmware-ul rulează, dar interfața nu este încărcată în LittleFS.</p>"
              "<p>Rulează <code>tools/build_fs.sh</code> și reîncarcă ESP32-ul.</p>"
              "<p>API: <code>/api/status</code> · WebSocket: <code>:81</code></p></body>");
}

void handleNotFound() {
  if (server.method() == HTTP_OPTIONS) {
    handleOptions();
    return;
  }
  handleStatic();
}

void handleCaptive() {
  server.sendHeader("Location", String("http://") + WiFi.softAPIP().toString() + "/", true);
  server.send(302, "text/plain", "");
}

// ---------------------------------------------------------------- WebSocket

void handleWsCommand(uint8_t num, JsonDocument& doc) {
  const char* type = doc["type"] | "";
  if (strcmp(type, "robot") == 0) {
    if (uno.estop) {
      webSocket.sendTXT(num, "{\"type\":\"ack\",\"ok\":false,\"error\":\"estop\"}");
      return;
    }
    setTarget(doc["vx"] | 0, doc["vy"] | 0, doc["w"] | 0, doc["ms"] | 700);
    webSocket.sendTXT(num, "{\"type\":\"ack\",\"ok\":true}");
    return;
  }
  if (strcmp(type, "stop") == 0) {
    sendStopNow();
    webSocket.sendTXT(num, "{\"type\":\"ack\",\"ok\":true,\"stopped\":true}");
    return;
  }
  if (strcmp(type, "reset") == 0) {
    resetEstop();
    webSocket.sendTXT(num, "{\"type\":\"ack\",\"ok\":true,\"estop\":false}");
    return;
  }
  if (strcmp(type, "ping") == 0) {
    JsonDocument reply;
    reply["type"] = "pong";
    reply["t"] = doc["t"] | 0UL;
    reply["server_ms"] = millis();
    String out;
    serializeJson(reply, out);
    webSocket.sendTXT(num, out);
    return;
  }
  if (strcmp(type, "intent") == 0) {
    const String text = String(doc["text"] | "");
    uint8_t intent = localClassify(text);
    float confidence = 0.0f;
    bool fromC5 = false;
    const C5IntentResult c5 = requestC5Intent(text, C5_CLASSIFY_TIMEOUT_MS);
    if (c5.ok) {
      intent = c5.intent;
      confidence = c5.confidence;
      fromC5 = true;
    }
    JsonDocument reply;
    reply["type"] = "intent_result";
    reply["text"] = text;
    reply["intent"] = chronosIntentName(intent);
    reply["confidence"] = serialized(String(confidence, 3));
    reply["source"] = fromC5 ? "c5" : "local";
    String out;
    serializeJson(reply, out);
    webSocket.sendTXT(num, out);
    return;
  }
  if (strcmp(type, "hello") == 0) {
    String status = statusJson();
    webSocket.sendTXT(num, status);
    return;
  }
}

void webSocketEvent(uint8_t num, WStype_t type, uint8_t* payload, size_t length) {
  if (type == WStype_CONNECTED) {
    String status = statusJson();
    webSocket.sendTXT(num, status);
    return;
  }
  if (type == WStype_DISCONNECTED) return;
  if (type != WStype_TEXT) return;

  JsonDocument doc;
  if (deserializeJson(doc, payload, length)) return;
  handleWsCommand(num, doc);
}

void broadcastTelemetry() {
  if (webSocket.connectedClients() == 0) return;

  JsonDocument doc;
  doc["type"] = "telemetry";
  doc["t"] = millis();
  doc["free_heap"] = ESP.getFreeHeap();
  doc["clients"] = webSocket.connectedClients();

  JsonObject u = doc["uno"].to<JsonObject>();
  u["online"] = unoOnline();
  u["mode"] = uno.mode;
  u["status"] = uno.status;
  u["ps2"] = uno.ps2;
  u["armed"] = uno.armed;
  u["estop"] = uno.estop;
  u["vx"] = uno.vx;
  u["vy"] = uno.vy;
  u["w"] = uno.w;
  u["battery_mv"] = uno.batteryMv;
  u["age_ms"] = uno.online ? millis() - uno.lastSeenMs : 0;

  JsonObject c = doc["c5"].to<JsonObject>();
  c["online"] = c5Online;
  c["rssi"] = c5Rssi;
  c["last_intent"] = c5LastIntent;
  c["confidence"] = serialized(String(c5LastConfidence, 3));
  c["inferences"] = c5Inferences;
  c["latency_us"] = c5LatencyUs;

  JsonObject w = doc["wifi"].to<JsonObject>();
  w["sta"] = WiFi.status() == WL_CONNECTED;
  w["rssi"] = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
  w["ip"] = WiFi.status() == WL_CONNECTED ? WiFi.localIP().toString() : "";

  String out;
  serializeJson(doc, out);
  webSocket.broadcastTXT(out);
}

// -------------------------------------------------------------------- setup

void loadConfig() {
  prefs.begin("chronos", true);
  llm.apiKey = prefs.getString("llm_key", LLM_API_KEY);
  llm.baseUrl = prefs.getString("llm_base", LLM_BASE_URL);
  llm.model = prefs.getString("llm_model", LLM_MODEL);
  prefs.end();
  llm.enabled = LLM_ENABLED;
}

void setupWiFi() {
  WiFi.persistent(false);
  WiFi.mode(WIFI_AP_STA);
  WiFi.setSleep(false);
  WiFi.setHostname("chronos");
  WiFi.softAP(AP_SSID, AP_PASSWORD, AP_CHANNEL, AP_HIDDEN, 4);
  delay(100);

  if (staConfigured()) {
    WiFi.setAutoReconnect(true);
    WiFi.begin(STA_SSID, STA_PASSWORD);
  }

  if (MDNS.begin("chronos")) {
    MDNS.addService("http", "tcp", 80);
  }
}

void setupWeb() {
  server.on("/", HTTP_GET, handleStatic);
  server.on("/api/status", HTTP_GET, handleStatus);
  server.on("/api/status", HTTP_OPTIONS, handleOptions);
  server.on("/api/chat", HTTP_POST, handleChat);
  server.on("/api/chat", HTTP_OPTIONS, handleOptions);
  server.on("/api/chat/result", HTTP_GET, handleChatResult);
  server.on("/api/robot", HTTP_POST, handleRobot);
  server.on("/api/robot", HTTP_OPTIONS, handleOptions);
  server.on("/api/stop", HTTP_POST, handleStop);
  server.on("/api/stop", HTTP_OPTIONS, handleOptions);
  server.on("/api/reset", HTTP_POST, handleReset);
  server.on("/api/reset", HTTP_OPTIONS, handleOptions);
  server.on("/api/servo", HTTP_POST, handleServo);
  server.on("/api/servo", HTTP_OPTIONS, handleOptions);
  server.on("/api/intent", HTTP_POST, handleIntent);
  server.on("/api/intent", HTTP_OPTIONS, handleOptions);
  server.on("/api/config", HTTP_GET, handleConfigGet);
  server.on("/api/config", HTTP_POST, handleConfigPost);
  server.on("/api/config", HTTP_OPTIONS, handleOptions);

  server.on("/generate_204", HTTP_GET, handleCaptive);
  server.on("/hotspot-detect.html", HTTP_GET, handleCaptive);
  server.on("/connecttest.txt", HTTP_GET, handleCaptive);
  server.on("/ncsi.txt", HTTP_GET, handleCaptive);

  server.onNotFound(handleNotFound);
  server.begin();
}

void setupUdp() {
  udp.begin(C5_UDP_PORT);
}

void setup() {
  Serial.begin(115200);
  delay(300);
  Serial.println();
  Serial.println("CHRONOS LINK · ESP32");
  Serial.printf("version %s\n", CHRONOS_VERSION);

  loadConfig();
  setupWiFi();

  fsReady = LittleFS.begin(true);
  if (!fsReady) Serial.println("LittleFS mount failed");

  unoSerial.begin(UNO_BAUD, SERIAL_8N1, UNO_RX_PIN, UNO_TX_PIN);
  sendUnoStop(unoSerial, ++sequence);

  chatQueue = xQueueCreate(MAX_CHAT_QUEUE, sizeof(ChatJob*));
  resultQueue = xQueueCreate(MAX_CHAT_QUEUE, sizeof(ChatResult*));
  if (chatQueue != nullptr && resultQueue != nullptr) {
    xTaskCreatePinnedToCore(llmTask, "chronos_llm", 16384, nullptr, 1, nullptr, 0);
  }

  webSocket.begin();
  webSocket.onEvent(webSocketEvent);
  webSocket.enableHeartbeat(15000, 3000, 2);

  setupWeb();
  setupUdp();

  if (CAPTIVE_PORTAL) {
    dns.start(53, "*", WiFi.softAPIP());
  }

  Serial.printf("AP: %s  http://%s\n", AP_SSID, WiFi.softAPIP().toString().c_str());
  Serial.printf("LLM: %s (%s)\n", llmReady() ? "ready" : "offline",
                llm.model.c_str());
  Serial.printf("UART: RX=%d TX=%d @ %d\n", UNO_RX_PIN, UNO_TX_PIN, UNO_BAUD);
}

void loop() {
  server.handleClient();
  webSocket.loop();
  pollUno();
  serviceUno();
  pollUdp();

  if (CAPTIVE_PORTAL) dns.processNextRequest();

  ChatResult* result = nullptr;
  while (resultQueue != nullptr &&
         xQueueReceive(resultQueue, &result, 0) == pdTRUE) {
    if (result != nullptr) {
      storeRecentResult(*result);
      webSocket.broadcastTXT(result->json);
      delete result;
    }
  }

  const uint32_t now = millis();
  if (now - lastTelemetryBroadcast >= 200) {
    lastTelemetryBroadcast = now;
    broadcastTelemetry();
  }

  if (c5Online && now - c5LastSeen > C5_OFFLINE_MS) {
    c5Online = false;
    c5Welcomed = false;
    broadcastC5Status("c5_offline");
  }

  if (staConfigured() && WiFi.status() != WL_CONNECTED && now - lastStaRetry > 12000) {
    lastStaRetry = now;
    WiFi.reconnect();
  }

  delay(2);
}
