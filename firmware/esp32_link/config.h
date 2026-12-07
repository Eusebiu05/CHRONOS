#pragma once

// ---------------------------------------------------------------------------
// CHRONOS LINK · ESP32 DevKit configuration
// ---------------------------------------------------------------------------
// Copy this file to config.local.h and edit the values there. config.local.h
// is git-ignored, so keys never end up in the repository.
//
// The ESP32 is an AP + STA at the same time:
//   phone / laptop -> "CHRONOS" AP -> http://192.168.4.1
//   ESP32 -> venue WiFi (STA) -> https://api.openai.com (or any compatible API)
// The phone does not need internet: the ESP32 proxies chat requests.

#if __has_include("config.local.h")
#include "config.local.h"
#endif

#ifndef CHRONOS_VERSION
#define CHRONOS_VERSION "1.0.0"
#endif

// ------------------------------- access point ------------------------------
#ifndef AP_SSID
#define AP_SSID "CHRONOS"
#endif
#ifndef AP_PASSWORD
#define AP_PASSWORD "chronos25h"
#endif
#ifndef AP_CHANNEL
#define AP_CHANNEL 6
#endif
#ifndef AP_HIDDEN
#define AP_HIDDEN false
#endif

// ------------------------------- venue WiFi --------------------------------
// Leave empty to run fully offline (local brain + C5 intents).
#ifndef STA_SSID
#define STA_SSID ""
#endif
#ifndef STA_PASSWORD
#define STA_PASSWORD ""
#endif
#ifndef STA_CONNECT_TIMEOUT_MS
#define STA_CONNECT_TIMEOUT_MS 15000
#endif

// --------------------------------- LLM -------------------------------------
// Any OpenAI-compatible chat-completions endpoint works. Examples:
//   OpenAI:  https://api.openai.com/v1/chat/completions
//   Gemini:  https://generativelanguage.googleapis.com/v1beta/openai/chat/completions
//   Groq:    https://api.groq.com/openai/v1/chat/completions
//   Ollama:  http://192.168.1.10:11434/v1/chat/completions
#ifndef LLM_ENABLED
#define LLM_ENABLED true
#endif
#ifndef LLM_BASE_URL
#define LLM_BASE_URL "https://api.openai.com/v1/chat/completions"
#endif
#ifndef LLM_API_KEY
#define LLM_API_KEY ""
#endif
#ifndef LLM_MODEL
#define LLM_MODEL "gpt-4o-mini"
#endif
#ifndef LLM_TIMEOUT_MS
#define LLM_TIMEOUT_MS 20000
#endif
#ifndef LLM_JSON_MODE
#define LLM_JSON_MODE true
#endif
#ifndef LLM_MAX_TOKENS
#define LLM_MAX_TOKENS 400
#endif
#ifndef LLM_TEMPERATURE
#define LLM_TEMPERATURE 0.7
#endif
#ifndef LLM_HISTORY_MESSAGES
#define LLM_HISTORY_MESSAGES 6
#endif

// ------------------------------ UNO UART -----------------------------------
// ESP32 DevKit -> UNO: GPIO17 (TX) -> D8 (RX), GPIO16 (RX) <- D9 (TX).
// The UNO TX is 5 V; use a 1k/2k divider before GPIO16 (see docs/wiring.md).
#ifndef UNO_RX_PIN
#define UNO_RX_PIN 16
#endif
#ifndef UNO_TX_PIN
#define UNO_TX_PIN 17
#endif
#ifndef UNO_BAUD
#define UNO_BAUD 115200
#endif
#ifndef UNO_COMMAND_HZ
#define UNO_COMMAND_HZ 20
#endif
#ifndef UNO_COMMAND_TTL_MS
#define UNO_COMMAND_TTL_MS 500
#endif
#ifndef UNO_MAX_MOTION_MS
#define UNO_MAX_MOTION_MS 2500
#endif

// ------------------------------- C5 EAR ------------------------------------
#ifndef C5_UDP_PORT
#define C5_UDP_PORT 4210
#endif
#ifndef C5_OFFLINE_MS
#define C5_OFFLINE_MS 6000
#endif
#ifndef C5_CLASSIFY_TIMEOUT_MS
#define C5_CLASSIFY_TIMEOUT_MS 350
#endif
#ifndef C5_AUTO_ACT
#define C5_AUTO_ACT true
#endif
#ifndef C5_AUTO_ACT_MS
#define C5_AUTO_ACT_MS 900
#endif

// ------------------------------ behaviour ----------------------------------
#ifndef CAPTIVE_PORTAL
#define CAPTIVE_PORTAL true
#endif
#ifndef CONFIG_TOKEN
#define CONFIG_TOKEN ""
#endif
#ifndef MAX_CHAT_QUEUE
#define MAX_CHAT_QUEUE 4
#endif
#ifndef MAX_WS_CLIENTS
#define MAX_WS_CLIENTS 8
#endif
#ifndef SERIAL_DEBUG
#define SERIAL_DEBUG true
#endif
