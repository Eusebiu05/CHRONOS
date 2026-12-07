#pragma once
// Leave false until the actual shield, bypass and wiring are confirmed.
constexpr bool MOTOR_OUTPUTS_ENABLED = false;
// PROPOSED pins only, for a two-direction-input + PWM-enable driver.
constexpr uint8_t LEFT_PWM = 5;
constexpr uint8_t LEFT_IN1 = 7;
constexpr uint8_t LEFT_IN2 = 8;
constexpr uint8_t RIGHT_PWM = 6;
constexpr uint8_t RIGHT_IN1 = 9;
constexpr uint8_t RIGHT_IN2 = 10;
constexpr bool INVERT_LEFT = false;
constexpr bool INVERT_RIGHT = false;
