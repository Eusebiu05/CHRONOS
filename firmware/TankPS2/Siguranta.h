#pragma once

#include <Arduino.h>

struct IntrareSiguranta {
  bool conectat;
  bool dateValide;
  bool joystickuriNeutre;
  bool start;
  bool select;
  bool r2;
};

struct DecizieSiguranta {
  bool miscarePermisa;
  bool oprireImediata;
  bool armata;
};

class Siguranta {
 public:
  void incepe();
  DecizieSiguranta actualizeaza(const IntrareSiguranta& intrare);

 private:
  bool armata_ = false;
  bool asteaptaNeutral_ = true;
  bool conexiuneAnterioara_ = false;
  bool startAnterior_ = false;
  bool selectAnterior_ = false;
  bool r2Anterior_ = false;
};
