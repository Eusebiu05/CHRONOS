#pragma once

#include <Arduino.h>
#include "InterfataComanda.h"

struct CadruSerial {
  bool sursaActiva;
  bool sursaNoua;
  bool comandaPermisa;
  bool oprireImediata;
  bool timeoutNou;
  ComandaDeplasare comanda;
};

class ControllerSerial {
 public:
  void incepe(uint32_t acum);
  void actualizeaza(uint32_t acum, CadruSerial& cadru);

 private:
  bool sursaActiva_ = false;
  bool timeout_ = false;
  uint32_t ultimaComandaMs_ = 0;
  ComandaDeplasare comanda_ = {0, 0, 0};

  void proceseazaTasta(char tasta, uint32_t acum, CadruSerial& cadru);
};
