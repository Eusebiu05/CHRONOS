#include <Wire.h>
#include <PS2X_lib.h>
#include <QGPMaker_MotorShield.h>

// Tank-only first drive test for the QGPMaker UNO R3 Motor Shield.
// Motor-port placement follows the manufacturer's Mecanum4WD example:
// M1 + M3 are one side, M2 + M4 the other. Confirm on the lifted chassis.
namespace {
constexpr uint8_t PS2_CLOCK_PIN = 13;
constexpr uint8_t PS2_COMMAND_PIN = 11;
constexpr uint8_t PS2_ATTENTION_PIN = 10;
constexpr uint8_t PS2_DATA_PIN = 12;
constexpr uint8_t STICK_DEADZONE = 18;  // raw PS2 counts, approximately 7%
constexpr uint8_t MAX_SPEED_PWM = 77;   // approximately 30% of 255
constexpr uint16_t RETRY_MS = 1500;
constexpr uint16_t MAX_RAMP_STEP_MS = 100;
constexpr uint16_t ACCEL_PWM_PER_SECOND = 250;
constexpr uint16_t DECEL_PWM_PER_SECOND = 400;

QGPMaker_MotorShield shield;
PS2X ps2;
QGPMaker_DCMotor* motors[4] = {nullptr, nullptr, nullptr, nullptr}; // M1..M4
int8_t motorPolarity[4] = {1, 1, 1, 1}; // flip an entry only after a lifted-wheel check
uint8_t lastDirection[4] = {RELEASE, RELEASE, RELEASE, RELEASE};
bool ps2Connected = false;
bool armed = false;
bool previousStart = false;
bool previousSelect = false;
int16_t leftPwm = 0;
int16_t rightPwm = 0;
uint32_t lastConnectAttempt = 0;
uint32_t lastRampUpdate = 0;

void releaseMotor(uint8_t index) {
  if (index >= 4 || motors[index] == nullptr) return;
  motors[index]->run(RELEASE); // prime the vendor library direction state
  motors[index]->setSpeed(0);
  motors[index]->run(RELEASE);
  lastDirection[index] = RELEASE;
}

void stopMotors() {
  for (uint8_t i = 0; i < 4; ++i) releaseMotor(i);
  leftPwm = 0;
  rightPwm = 0;
}

void writeMotor(uint8_t index, int16_t signedPwm) {
  if (index >= 4 || motors[index] == nullptr) return;
  signedPwm *= motorPolarity[index];
  if (signedPwm == 0) {
    releaseMotor(index);
    return;
  }

  const uint8_t direction = signedPwm > 0 ? FORWARD : BACKWARD;
  const uint8_t pwm = static_cast<uint8_t>(signedPwm > 0 ? signedPwm : -signedPwm);
  if (lastDirection[index] != direction) {
    // The vendor setSpeed() reuses its previous direction. Release first so
    // a reversal cannot briefly apply the new PWM in the old direction.
    motors[index]->run(RELEASE);
    motors[index]->setSpeed(pwm);
    motors[index]->run(direction);
  } else {
    motors[index]->setSpeed(pwm);
  }
  lastDirection[index] = direction;
}

void writeSides(int16_t left, int16_t right) {
  writeMotor(0, left);   // M1 front-left
  writeMotor(2, left);   // M3 rear-left
  writeMotor(1, right);  // M2 front-right
  writeMotor(3, right);  // M4 rear-right
}

int16_t readTankAxis(uint8_t raw) {
  const int16_t delta = 128 - static_cast<int16_t>(raw); // stick up = forward
  const int16_t magnitude = delta < 0 ? -delta : delta;
  if (magnitude <= STICK_DEADZONE) return 0;

  int16_t value = static_cast<int16_t>(
      (static_cast<int32_t>(magnitude - STICK_DEADZONE) * 1000) /
      (127 - STICK_DEADZONE));
  if (value > 1000) value = 1000;
  return delta < 0 ? -value : value;
}

int16_t targetPwm(int16_t axis) {
  return static_cast<int16_t>((static_cast<int32_t>(axis) * MAX_SPEED_PWM) / 1000);
}

int16_t approachPwm(int16_t current, int16_t target, uint16_t elapsedMs) {
  if (current == target) return current;
  const bool reversing = current != 0 && target != 0 &&
                         ((current < 0) != (target < 0));
  const uint16_t rate = (target == 0 || reversing)
                            ? DECEL_PWM_PER_SECOND : ACCEL_PWM_PER_SECOND;
  uint16_t step = static_cast<uint16_t>(
      (static_cast<uint32_t>(rate) * elapsedMs) / 1000U);
  if (step == 0) step = 1;

  const int16_t effectiveTarget = reversing ? 0 : target;
  if (current < effectiveTarget) {
    const int16_t next = current + static_cast<int16_t>(step);
    return next > effectiveTarget ? effectiveTarget : next;
  }
  const int16_t next = current - static_cast<int16_t>(step);
  return next < effectiveTarget ? effectiveTarget : next;
}

bool sticksNeutral() {
  const int16_t left = 128 - static_cast<int16_t>(ps2.Analog(PSS_LY));
  const int16_t right = 128 - static_cast<int16_t>(ps2.Analog(PSS_RY));
  return (left >= -STICK_DEADZONE && left <= STICK_DEADZONE &&
          right >= -STICK_DEADZONE && right <= STICK_DEADZONE);
}

bool connectPS2(uint32_t now) {
  lastConnectAttempt = now;
  const uint8_t error = ps2.config_gamepad(
      PS2_CLOCK_PIN, PS2_COMMAND_PIN, PS2_ATTENTION_PIN, PS2_DATA_PIN,
      true, false);
  ps2Connected = error == 0;
  previousStart = false;
  previousSelect = false;
  if (!ps2Connected) {
    armed = false;
    stopMotors();
  }
  return ps2Connected;
}
} // namespace

void setup() {
  shield.begin(50);
  motors[0] = shield.getMotor(1);
  motors[1] = shield.getMotor(2);
  motors[2] = shield.getMotor(3);
  motors[3] = shield.getMotor(4);
  stopMotors();
  lastRampUpdate = millis();
  connectPS2(lastRampUpdate);
}

void loop() {
  const uint32_t now = millis();
  if (!ps2Connected) {
    if (static_cast<uint32_t>(now - lastConnectAttempt) >= RETRY_MS) connectPS2(now);
    return;
  }

  if (!ps2.read_gamepad(false, 0)) {
    ps2Connected = false;
    armed = false;
    previousStart = false;
    previousSelect = false;
    stopMotors();
    lastConnectAttempt = now;
    return;
  }

  const bool selectPressed = ps2.Button(PSB_SELECT);
  const bool startPressed = ps2.Button(PSB_START);
  const bool r2Held = ps2.Button(PSB_R2);
  const bool selectEdge = selectPressed && !previousSelect;
  const bool startEdge = startPressed && !previousStart;
  previousSelect = selectPressed;
  previousStart = startPressed;

  if (selectEdge) {
    armed = false;
    stopMotors();
  } else if (startEdge) {
    if (armed) {
      armed = false;
      stopMotors();
    } else if (sticksNeutral() && !r2Held) {
      armed = true;
    }
  }

  // R2 is a dead-man switch. Releasing it removes motor power immediately.
  if (!armed || !r2Held) {
    if (leftPwm != 0 || rightPwm != 0) stopMotors();
    lastRampUpdate = now;
    return;
  }

  const uint16_t elapsed = static_cast<uint16_t>(
      min(static_cast<uint32_t>(MAX_RAMP_STEP_MS), now - lastRampUpdate));
  lastRampUpdate = now;
  const int16_t targetLeft = targetPwm(readTankAxis(ps2.Analog(PSS_LY)));
  const int16_t targetRight = targetPwm(readTankAxis(ps2.Analog(PSS_RY)));
  leftPwm = approachPwm(leftPwm, targetLeft, elapsed);
  rightPwm = approachPwm(rightPwm, targetRight, elapsed);
  writeSides(leftPwm, rightPwm);
}
