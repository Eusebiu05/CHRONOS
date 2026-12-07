/*
 * CHRONOS · UNO motor controller
 * -----------------------------
 * Arduino UNO R3 + QGPMaker Motor Shield V5.3 (PCA9685 @ 0x60)
 * 4x mecanum wheels + optional servos + PS2 gamepad.
 *
 * The UNO is a deterministic real-time actuator. It never talks to the
 * internet. It accepts compact, checksummed commands from the ESP32 over
 * AltSoftSerial (D8/D9) and reports telemetry 10 times per second.
 *
 * Safety model:
 *   - link watchdog: no valid command for LINK_TIMEOUT_MS -> motors released
 *   - PS2 R2 is a dead-man switch; START arms, SELECT is a hard e-stop
 *   - e-stop is latched until an explicit R (reset) frame arrives
 *   - every direction reversal releases the H-bridge first
 *   - PWM is ramped and capped, protecting the plastic gearboxes
 *
 * Protocol: docs/protocol.md
 */

#include <Wire.h>
#include <AltSoftSerial.h>
#include <PS2X_lib.h>
#include <QGPMaker_MotorShield.h>

#include "config.h"

namespace {

QGPMaker_MotorShield shield;
PS2X ps2;
AltSoftSerial link;  // UNO: RX = D8, TX = D9 (fixed by AltSoftSerial)

QGPMaker_DCMotor* motors[4] = {nullptr, nullptr, nullptr, nullptr};  // M1..M4
uint8_t lastDirection[4] = {RELEASE, RELEASE, RELEASE, RELEASE};
int16_t currentPwm[4] = {0, 0, 0, 0};

bool ps2Connected = false;
bool ps2Armed = false;
bool previousStart = false;
bool previousSelect = false;
bool eStopLatched = false;

bool linkSeen = false;
uint32_t linkLastCommandMs = 0;
uint32_t linkLastTelemetryMs = 0;
uint32_t linkLastConnectAttemptMs = 0;
uint32_t lastRampMs = 0;

int16_t cmdVx = 0;
int16_t cmdVy = 0;
int16_t cmdW = 0;
uint16_t cmdTtlMs = 0;
uint32_t cmdSeq = 0;

char rxBuffer[LINK_RX_BUFFER];
uint8_t rxLength = 0;
bool rxOverflow = false;

// ---------------------------------------------------------------- utilities

uint8_t xorChecksum(const char* text) {
  uint8_t value = 0;
  while (*text != '\0') value ^= static_cast<uint8_t>(*text++);
  return value;
}

int32_t clampLong(int32_t value, int32_t low, int32_t high) {
  if (value < low) return low;
  if (value > high) return high;
  return value;
}

int32_t abs32(int32_t value) { return value < 0 ? -value : value; }

uint16_t readBatteryMillivolts();

void releaseMotor(uint8_t index) {
  if (index >= 4 || motors[index] == nullptr) return;
  motors[index]->run(RELEASE);
  motors[index]->setSpeed(0);
  motors[index]->run(RELEASE);
  lastDirection[index] = RELEASE;
  currentPwm[index] = 0;
}

void stopMotors() {
  for (uint8_t i = 0; i < 4; ++i) releaseMotor(i);
}

void writeMotor(uint8_t index, int16_t signedPwm) {
  if (index >= 4 || motors[index] == nullptr) return;

  if (MOTOR_POLARITY[index] < 0) signedPwm = -signedPwm;
  if (signedPwm == 0) {
    releaseMotor(index);
    return;
  }

  const uint8_t direction = signedPwm > 0 ? FORWARD : BACKWARD;
  const uint8_t pwm = static_cast<uint8_t>(signedPwm > 0 ? signedPwm : -signedPwm);

  if (lastDirection[index] != direction) {
    // The vendor setSpeed() remembers the previous direction. Release first so
    // a reversal never applies the new PWM in the old direction.
    motors[index]->run(RELEASE);
    motors[index]->setSpeed(pwm);
    motors[index]->run(direction);
  } else {
    motors[index]->setSpeed(pwm);
  }
  lastDirection[index] = direction;
}

int16_t approach(int16_t current, int16_t target, uint32_t elapsedMs) {
  if (current == target) return current;

  const bool reversing = current != 0 && target != 0 &&
                         ((current < 0) != (target < 0));
  const uint16_t rate = (target == 0 || reversing) ? RAMP_DOWN_PWM_PER_S
                                                   : RAMP_UP_PWM_PER_S;
  int32_t step = (static_cast<int32_t>(rate) * elapsedMs) / 1000;
  if (step < 1) step = 1;

  const int16_t effectiveTarget = reversing ? 0 : target;
  if (current < effectiveTarget) {
    const int16_t next = current + static_cast<int16_t>(step);
    return next > effectiveTarget ? effectiveTarget : next;
  }
  const int16_t next = current - static_cast<int16_t>(step);
  return next < effectiveTarget ? effectiveTarget : next;
}

// Convert a -1000..1000 body vector into four wheel setpoints.
// vx = forward, vy = right, w = clockwise (when W_SIGN = +1).
void mecanumTargets(int16_t vx, int16_t vy, int16_t w, int16_t out[4]) {
  int32_t fl = static_cast<int32_t>(vx) - vy * MECANUM_VY_SIGN - w * MECANUM_W_SIGN;
  int32_t fr = static_cast<int32_t>(vx) + vy * MECANUM_VY_SIGN + w * MECANUM_W_SIGN;
  int32_t rl = static_cast<int32_t>(vx) + vy * MECANUM_VY_SIGN - w * MECANUM_W_SIGN;
  int32_t rr = static_cast<int32_t>(vx) - vy * MECANUM_VY_SIGN + w * MECANUM_W_SIGN;

  // Normalise so no wheel exceeds 1000 (keeps the requested direction).
  const int32_t peak = max(max(abs32(fl), abs32(fr)), max(abs32(rl), abs32(rr)));
  if (peak > 1000) {
    fl = fl * 1000 / peak;
    fr = fr * 1000 / peak;
    rl = rl * 1000 / peak;
    rr = rr * 1000 / peak;
  }

  const int16_t values[4] = {static_cast<int16_t>(fl), static_cast<int16_t>(fr),
                             static_cast<int16_t>(rl), static_cast<int16_t>(rr)};
  for (uint8_t i = 0; i < 4; ++i) {
    out[i] = static_cast<int16_t>((static_cast<int32_t>(values[i]) * MAX_PWM) / 1000);
  }
}

// ------------------------------------------------------------------- PS2 pad

bool sticksNeutral() {
  const int16_t left = 128 - static_cast<int16_t>(ps2.Analog(PSS_LY));
  const int16_t right = 128 - static_cast<int16_t>(ps2.Analog(PSS_RY));
  return left >= -STICK_DEADZONE && left <= STICK_DEADZONE &&
         right >= -STICK_DEADZONE && right <= STICK_DEADZONE;
}

int16_t readTankAxis(uint8_t raw) {
  const int16_t delta = 128 - static_cast<int16_t>(raw);  // stick up = forward
  const int16_t magnitude = delta < 0 ? -delta : delta;
  if (magnitude <= STICK_DEADZONE) return 0;

  int16_t value = static_cast<int16_t>(
      (static_cast<int32_t>(magnitude - STICK_DEADZONE) * 1000) /
      (127 - STICK_DEADZONE));
  if (value > 1000) value = 1000;
  return delta < 0 ? -value : value;
}

bool connectPS2(uint32_t now) {
  linkLastConnectAttemptMs = now;
  const uint8_t error = ps2.config_gamepad(
      PS2_CLOCK_PIN, PS2_COMMAND_PIN, PS2_ATTENTION_PIN, PS2_DATA_PIN,
      PS2_PRESSURE, PS2_RUMBLE);
  ps2Connected = error == 0;
  previousStart = false;
  previousSelect = false;
  if (!ps2Connected) {
    ps2Armed = false;
    stopMotors();
  }
  return ps2Connected;
}

// ------------------------------------------------------------------ telemetry

void sendTelemetry(uint32_t now) {
  const uint8_t mode = eStopLatched ? 3 : (ps2Armed ? 1 : (linkSeen ? 2 : 0));
  const uint8_t status = eStopLatched ? 1 : (ps2Connected ? 0 : 2);
  char body[96];
  snprintf(body, sizeof(body), "T,%lu,%u,%u,%u,%u,%d,%d,%d,%u,%lu",
           static_cast<unsigned long>(now), mode, status, ps2Connected ? 1 : 0,
           ps2Armed ? 1 : 0, eStopLatched ? 1 : 0, cmdVx, cmdVy, cmdW,
           readBatteryMillivolts(), static_cast<unsigned long>(cmdSeq));
  link.print('$');
  link.print(body);
  link.print('*');
  const uint8_t checksum = xorChecksum(body);
  if (checksum < 0x10) link.print('0');
  link.print(checksum, HEX);
  link.print('\n');
}

uint16_t readBatteryMillivolts() {
#if BATTERY_ENABLED
  const uint32_t raw = analogRead(BATTERY_PIN);
  const uint32_t millivolts = (raw * 5000UL * BATTERY_DIVIDER_X100) / (1023UL * 100UL);
  return static_cast<uint16_t>(millivolts);
#else
  return 0;
#endif
}

// ---------------------------------------------------------------- link parser

void handleFrame(char* frame) {
  char* star = strrchr(frame, '*');
  if (star == nullptr) return;
  *star = '\0';
  const uint8_t expected = static_cast<uint8_t>(strtoul(star + 1, nullptr, 16));
  if (xorChecksum(frame) != expected) return;

  char* save = nullptr;
  char* kind = strtok_r(frame, ",", &save);
  if (kind == nullptr) return;

  if (strcmp(kind, "C") == 0) {
    char* seq = strtok_r(nullptr, ",", &save);
    char* vx = strtok_r(nullptr, ",", &save);
    char* vy = strtok_r(nullptr, ",", &save);
    char* w = strtok_r(nullptr, ",", &save);
    char* ttl = strtok_r(nullptr, ",", &save);
    if (!seq || !vx || !vy || !w || !ttl) return;

    cmdSeq = strtoul(seq, nullptr, 10);
    cmdVx = static_cast<int16_t>(clampLong(strtol(vx, nullptr, 10), -1000, 1000));
    cmdVy = static_cast<int16_t>(clampLong(strtol(vy, nullptr, 10), -1000, 1000));
    cmdW = static_cast<int16_t>(clampLong(strtol(w, nullptr, 10), -1000, 1000));
    cmdTtlMs = static_cast<uint16_t>(clampLong(strtol(ttl, nullptr, 10), 100, 2000));

    if (!eStopLatched) {
      linkSeen = true;
      linkLastCommandMs = millis();
    }
    return;
  }

  if (strcmp(kind, "S") == 0) {
    cmdSeq = strtoul(strtok_r(nullptr, ",", &save), nullptr, 10);
    cmdVx = cmdVy = cmdW = 0;
    linkSeen = true;
    linkLastCommandMs = millis();
    stopMotors();
    return;
  }

  if (strcmp(kind, "R") == 0) {
    cmdSeq = strtoul(strtok_r(nullptr, ",", &save), nullptr, 10);
    eStopLatched = false;
    linkSeen = true;
    linkLastCommandMs = millis();
    return;
  }

  if (strcmp(kind, "P") == 0) {
    cmdSeq = strtoul(strtok_r(nullptr, ",", &save), nullptr, 10);
    linkSeen = true;
    linkLastCommandMs = millis();
    return;
  }

  if (strcmp(kind, "G") == 0) {  // G,seq,index,angle  (PCA9685 servo 0..7)
    cmdSeq = strtoul(strtok_r(nullptr, ",", &save), nullptr, 10);
    char* index = strtok_r(nullptr, ",", &save);
    char* angle = strtok_r(nullptr, ",", &save);
    if (index && angle) {
      const int servo = clampLong(strtol(index, nullptr, 10), 0, 7);
      const int degrees = clampLong(strtol(angle, nullptr, 10), 0, 180);
      QGPMaker_Servo* output = shield.getServo(static_cast<uint8_t>(servo));
      if (output != nullptr) output->writeServo(static_cast<uint8_t>(degrees));
    }
    return;
  }
}

void pollLink() {
  while (link.available() > 0) {
    const char c = static_cast<char>(link.read());
    if (c == '\r') continue;
    if (c == '\n') {
      if (!rxOverflow && rxLength > 0) {
        rxBuffer[rxLength] = '\0';
        handleFrame(rxBuffer);
      }
      rxLength = 0;
      rxOverflow = false;
      continue;
    }
    if (rxLength < LINK_RX_BUFFER - 1) {
      rxBuffer[rxLength++] = c;
    } else {
      rxOverflow = true;
    }
  }
}

// ---------------------------------------------------------------------- loop

void applyDrive(uint32_t now) {
  uint32_t elapsed = now - lastRampMs;
  if (elapsed > 100) elapsed = 100;
  lastRampMs = now;

  int16_t targets[4] = {0, 0, 0, 0};
  if (ps2Armed && ps2Connected && ps2.Button(PSB_R2)) {
    const int16_t left = static_cast<int16_t>(
        (static_cast<int32_t>(readTankAxis(ps2.Analog(PSS_LY))) * MAX_PWM) / 1000);
    const int16_t right = static_cast<int16_t>(
        (static_cast<int32_t>(readTankAxis(ps2.Analog(PSS_RY))) * MAX_PWM) / 1000);
    targets[0] = targets[2] = left;
    targets[1] = targets[3] = right;
  } else if (linkSeen && !eStopLatched && (now - linkLastCommandMs) <= cmdTtlMs) {
    int16_t wheels[4];
    mecanumTargets(cmdVx, cmdVy, cmdW, wheels);
    for (uint8_t i = 0; i < 4; ++i) targets[i] = wheels[i];
  } else {
    if (linkSeen && (now - linkLastCommandMs) > cmdTtlMs) linkSeen = false;
    cmdVx = cmdVy = cmdW = 0;
  }

  for (uint8_t i = 0; i < 4; ++i) {
    currentPwm[i] = approach(currentPwm[i], targets[i], elapsed);
    writeMotor(i, currentPwm[i]);
  }
}

void handlePs2(uint32_t now) {
  if (!PS2_ENABLED) return;

  if (!ps2Connected) {
    if (now - linkLastConnectAttemptMs >= PS2_RETRY_MS) connectPS2(now);
    return;
  }

  if (!ps2.read_gamepad(false, 0)) {
    ps2Connected = false;
    ps2Armed = false;
    previousStart = false;
    previousSelect = false;
    stopMotors();
    linkLastConnectAttemptMs = now;
    return;
  }

  const bool selectPressed = ps2.Button(PSB_SELECT);
  const bool startPressed = ps2.Button(PSB_START);
  const bool selectEdge = selectPressed && !previousSelect;
  const bool startEdge = startPressed && !previousStart;
  previousSelect = selectPressed;
  previousStart = startPressed;

  if (selectEdge) {
    eStopLatched = true;
    ps2Armed = false;
    stopMotors();
  } else if (startEdge) {
    if (eStopLatched) {
      eStopLatched = false;
    } else if (ps2Armed) {
      ps2Armed = false;
      stopMotors();
    } else if (sticksNeutral() && !ps2.Button(PSB_R2)) {
      ps2Armed = true;
    }
  }
}

}  // namespace

void setup() {
  shield.begin(PCA9685_FREQUENCY_HZ);
  motors[0] = shield.getMotor(1);
  motors[1] = shield.getMotor(2);
  motors[2] = shield.getMotor(3);
  motors[3] = shield.getMotor(4);
  stopMotors();

  link.begin(LINK_BAUD);
  lastRampMs = millis();
  linkLastConnectAttemptMs = millis();
  if (PS2_ENABLED) connectPS2(linkLastConnectAttemptMs);
}

void loop() {
  const uint32_t now = millis();

  pollLink();
  handlePs2(now);
  applyDrive(now);

  if (now - linkLastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
    linkLastTelemetryMs = now;
    sendTelemetry(now);
  }
}
