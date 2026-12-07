#pragma once

// ---------------------------------------------------------------------------
// CHRONOS UNO · build configuration
// ---------------------------------------------------------------------------
// Verify every value on the real chassis with the wheels lifted before the
// first drive. The QGPMaker documentation is inconsistent between V5.2
// (library) and V5.3 (schematic), so the pin map below is the one used by the
// vendor's Mecanum4WD example.

// ----------------------------- ESP32 link ---------------------------------
// AltSoftSerial is fixed to D8 (RX) / D9 (TX) on the UNO. It uses Timer1 and
// does not collide with the PS2 polling library or the PCA9685 I2C bus.
constexpr uint32_t LINK_BAUD = 115200;
constexpr uint8_t LINK_RX_BUFFER = 96;
constexpr uint16_t LINK_TIMEOUT_MS = 600;
constexpr uint16_t TELEMETRY_INTERVAL_MS = 100;

// ----------------------------- motor shield -------------------------------
constexpr uint16_t PCA9685_FREQUENCY_HZ = 50;
constexpr uint8_t MAX_PWM = 180;                 // ~70% of 255
constexpr uint16_t RAMP_UP_PWM_PER_S = 700;
constexpr uint16_t RAMP_DOWN_PWM_PER_S = 1300;

// M1 front-left, M2 front-right, M3 rear-left, M4 rear-right.
// Flip an entry only after a lifted-wheel direction check.
constexpr int8_t MOTOR_POLARITY[4] = {1, 1, 1, 1};

// Mecanum mixing signs. If a strafe/rotation goes the wrong way, flip one of
// these instead of rewiring motors.
constexpr int8_t MECANUM_VY_SIGN = 1;  // +vy = strafe right
constexpr int8_t MECANUM_W_SIGN = 1;   // +w  = rotate clockwise

// ----------------------------- PS2 gamepad --------------------------------
constexpr bool PS2_ENABLED = true;
constexpr uint8_t PS2_CLOCK_PIN = 13;
constexpr uint8_t PS2_COMMAND_PIN = 11;
constexpr uint8_t PS2_ATTENTION_PIN = 10;
constexpr uint8_t PS2_DATA_PIN = 12;
constexpr bool PS2_PRESSURE = true;
constexpr bool PS2_RUMBLE = false;
constexpr uint8_t STICK_DEADZONE = 18;
constexpr uint16_t PS2_RETRY_MS = 1500;

// ----------------------------- battery monitor ----------------------------
// Optional divider on A0. Keep disabled until the divider is actually wired,
// otherwise telemetry reports a meaningless value.
constexpr bool BATTERY_ENABLED = false;
constexpr uint8_t BATTERY_PIN = A0;
constexpr uint16_t BATTERY_DIVIDER_X100 = 403;  // 10k / 3.3k -> 4.03
