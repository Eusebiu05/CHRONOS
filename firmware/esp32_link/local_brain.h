#pragma once

#include <Arduino.h>

// Intent ids match the ESP32-C5 model (ai/train_intent.py).
enum ChronosIntent : uint8_t {
  INTENT_FORWARD = 0,
  INTENT_BACKWARD,
  INTENT_STRAFE_LEFT,
  INTENT_STRAFE_RIGHT,
  INTENT_TURN_LEFT,
  INTENT_TURN_RIGHT,
  INTENT_STOP,
  INTENT_SCENE_DACIA,
  INTENT_SCENE_MEDIEVAL,
  INTENT_EXPLAIN,
  INTENT_GREET,
  INTENT_UNKNOWN,
  INTENT_COUNT
};

enum BrainActionType : uint8_t {
  BRAIN_MOVE = 0,
  BRAIN_STOP,
  BRAIN_SCENE,
  BRAIN_HIGHLIGHT
};

struct BrainAction {
  uint8_t type = BRAIN_STOP;
  int16_t vx = 0;
  int16_t vy = 0;
  int16_t w = 0;
  uint16_t ms = 0;
  char id[24] = "";
};

struct BrainReply {
  String spoken;
  String mood;
  BrainAction actions[3];
  uint8_t actionCount = 0;
  uint8_t intent = INTENT_UNKNOWN;
  bool fromC5 = false;
  float confidence = 0.0f;
};

const char* chronosIntentName(uint8_t intent);
bool chronosIntentFromName(const String& name, uint8_t& intent);

String normalizeRomanian(const String& input);
uint8_t localClassify(const String& text);
BrainReply localBrainAnswer(const String& text, const String& epoch,
                            const String& hotspot, uint8_t intent,
                            bool fromC5, float confidence);
