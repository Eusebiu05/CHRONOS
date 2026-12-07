#pragma once

#include <Arduino.h>

struct LlmConfig {
  bool enabled = false;
  String apiKey;
  String baseUrl;
  String model;
};

struct LlmResult {
  bool ok = false;
  String reply;
  String mood;
  String actionsJson = "[]";
  String error;
  int httpCode = 0;
  uint32_t latencyMs = 0;
};

LlmResult llmChat(const LlmConfig& config, const String& message, const String& epoch,
                  const String& hotspot, const String& historyJson,
                  const String& intentName, float confidence);
