#include <Arduino.h>
#include <SoftwareSerial.h>
#include <ChronosLink.h>
#include "config.h"

// Dedicated link leaves hardware UART available for upload and USB diagnostics.
SoftwareSerial link(2, 4); // RX, TX. TX is 5V: level-shift before ESP32 RX.
chronos::Line input;
chronos::Lease lease;

void motor(uint8_t pwm, uint8_t in1, uint8_t in2, int value, bool invert) {
  if (!MOTOR_OUTPUTS_ENABLED) return;
  if (invert) value = -value;
  analogWrite(pwm, 0); // disable before changing direction
  digitalWrite(in1, value > 0 ? HIGH : LOW);
  digitalWrite(in2, value < 0 ? HIGH : LOW);
  analogWrite(pwm, (abs(value) * 255L) / 100);
}
void halt() {
  lease.stop();
  motor(LEFT_PWM, LEFT_IN1, LEFT_IN2, 0, false);
  motor(RIGHT_PWM, RIGHT_IN1, RIGHT_IN2, 0, false);
}
void handle(const char* text) {
  chronos::Command c = chronos::parse(text);
  if (c.kind == chronos::Ping) { link.println(F("PONG")); return; }
  if (c.kind == chronos::Stop) { halt(); link.println(F("ACK")); return; }
  if (c.kind != chronos::Move) { halt(); link.println(F("ERR command")); return; }
  if (!MOTOR_OUTPUTS_ENABLED) { halt(); link.println(F("ERR motors-disabled")); return; }
  motor(LEFT_PWM, LEFT_IN1, LEFT_IN2, c.left, INVERT_LEFT);
  motor(RIGHT_PWM, RIGHT_IN1, RIGHT_IN2, c.right, INVERT_RIGHT);
  lease.move(millis(), c.left, c.right);
  link.println(F("ACK"));
}
void setup() {
  if (MOTOR_OUTPUTS_ENABLED) {
    const uint8_t pins[] = {LEFT_PWM, LEFT_IN1, LEFT_IN2, RIGHT_PWM, RIGHT_IN1, RIGHT_IN2};
    for (uint8_t pin : pins) { digitalWrite(pin, LOW); pinMode(pin, OUTPUT); }
  }
  halt();
  link.begin(9600);
  Serial.begin(115200);
  Serial.println(MOTOR_OUTPUTS_ENABLED ? F("CHRONOS motor outputs enabled") : F("CHRONOS serial-only mode"));
}
void loop() {
  // Bounded work per pass ensures continuous noise cannot starve the watchdog.
  for (uint8_t n = 0; n < 32 && link.available(); ++n) {
    int result = input.feed(char(link.read()));
    if (result > 0) handle(input.text);
    if (result < 0) { halt(); link.println(F("ERR frame")); }
  }
  if (lease.expired(millis())) { halt(); link.println(F("ERR motion-timeout")); }
}
