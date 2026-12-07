#pragma once

#include <Arduino.h>
#include <PS2X_lib.h>
#include "InterfataComanda.h"

class ControllerPS2 {
 public:
  void incepe(uint32_t acum);
  void actualizeaza(uint32_t acum, CadruPS2& cadru);

 private:
  PS2X ps2_;
  bool conectat_ = false;
  bool primaIncercare_ = true;
  uint32_t ultimaIncercare_ = 0;
  uint8_t ultimaEroare_ = 0;

  void golesteCadru(CadruPS2& cadru) const;
  void incearcaConectarea(uint32_t acum, CadruPS2& cadru);
};
