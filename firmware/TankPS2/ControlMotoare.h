#pragma once

#include <Arduino.h>
#include <QGPMaker_MotorShield.h>
#include "InterfataComanda.h"

class ControlMotoare {
 public:
  void incepe();
  void seteazaTinte(const TinteMotoare& tinte);
  void actualizeazaRampa(uint16_t timpMs);
  void oprireImediata();
  int16_t vitezaActuala(uint8_t canal) const;
  int16_t vitezaTinta(uint8_t canal) const;
  char directieActuala(uint8_t canal) const;

 private:
  QGPMaker_MotorShield shield_;
  QGPMaker_DCMotor* motoare_[4] = {nullptr, nullptr, nullptr, nullptr};
  int16_t actual_[4] = {0, 0, 0, 0};
  int16_t tinta_[4] = {0, 0, 0, 0};
  uint8_t directieBiblioteca_[4] = {RELEASE, RELEASE, RELEASE, RELEASE};

  void elibereazaMotor(uint8_t index);
  void scrieMotor(uint8_t index);
};
