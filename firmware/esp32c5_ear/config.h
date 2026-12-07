#pragma once

// CHRONOS EAR · ESP32-C5 configuration
// The C5 joins the CHRONOS access point and talks UDP to the ESP32 LINK.
// Change these to match firmware/esp32_link/config.h.

#define CHRONOS_WIFI_SSID "CHRONOS"
#define CHRONOS_WIFI_PASSWORD "chronos25h"
#define CHRONOS_HUB_IP "192.168.4.1"
#define CHRONOS_HUB_PORT 4210
#define CHRONOS_DEVICE_ID "c5-ear"
#define CHRONOS_FW_VERSION "1.0.0"

// Optional status LED. The ESP32-C5-DevKitC-1 exposes an addressable RGB LED
// on GPIO8. Set to 0 if your board does not have one.
#define STATUS_LED_ENABLED 1
#define STATUS_LED_PIN 8

// Only intents above this confidence are reported as actionable. Below the
// threshold the C5 says "unknown" instead of guessing.
#define INTENT_MIN_CONFIDENCE 0.45f
#define INTENT_ACTION_CONFIDENCE 0.65f
