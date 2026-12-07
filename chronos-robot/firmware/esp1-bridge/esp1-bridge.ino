#include <Arduino.h>
#include <ChronosLink.h>

// Proposed mapping for a classic ESP32 Dev Module; confirm board pin availability.
constexpr int C5_RX = 26, C5_TX = 27;
constexpr int MOTOR_RX = 32, MOTOR_TX = 33;
HardwareSerial c5(1), motors(2);
chronos::Line fromC5, fromMotors;
chronos::Lease lease;

void halt() { motors.println("STOP"); lease.stop(); }
void setup() {
  Serial.begin(115200);
  c5.begin(115200, SERIAL_8N1, C5_RX, C5_TX);
  motors.begin(9600, SERIAL_8N1, MOTOR_RX, MOTOR_TX);
  halt();
  Serial.println("CHRONOS serial bridge ready");
}
void loop() {
  for (uint8_t n = 0; n < 32 && c5.available(); ++n) {
    int result = fromC5.feed(char(c5.read()));
    if (!result) continue;
    chronos::Command command = result > 0 ? chronos::parse(fromC5.text) : chronos::Command{chronos::Invalid, 0, 0};
    if (command.kind == chronos::Invalid) { halt(); c5.println("ERR command"); continue; }
    if (command.kind == chronos::Stop) halt();
    else {
      motors.println(fromC5.text);
      if (command.kind == chronos::Move) lease.move(millis(), command.left, command.right);
    }
    // ACK and PONG come from Arduino, not an optimistic local acknowledgement.
  }
  for (uint8_t n = 0; n < 32 && motors.available(); ++n) {
    int result = fromMotors.feed(char(motors.read()));
    if (!result) continue;
    if (result < 0) { halt(); c5.println("ERR motor-frame"); continue; }
    const char* response = fromMotors.text;
    if (!strcmp(response, "ACK") || !strcmp(response, "PONG")) c5.println(response);
    else if (!strncmp(response, "ERR", 3)) { halt(); c5.println(response); }
    else { halt(); c5.println("ERR motor-response"); }
  }
  if (lease.expired(millis())) { halt(); c5.println("ERR motion-timeout"); }
}
