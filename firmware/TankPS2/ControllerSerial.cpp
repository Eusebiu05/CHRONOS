#include "ControllerSerial.h"
#include "Configurare.h"

void ControllerSerial::incepe(uint32_t acum) {
  sursaActiva_ = false;
  timeout_ = false;
  ultimaComandaMs_ = acum;
  comanda_ = {0, 0, 0};
}

void ControllerSerial::actualizeaza(uint32_t acum, CadruSerial& cadru) {
  cadru = {sursaActiva_, false, false, false, false, {0, 0, 0}};

  while (Serial.available() > 0) {
    proceseazaTasta(static_cast<char>(Serial.read()), acum, cadru);
  }

  if (sursaActiva_ && !timeout_ &&
      static_cast<uint32_t>(acum - ultimaComandaMs_) >= TIMEOUT_SERIAL_WASD_MS) {
    timeout_ = true;
    comanda_ = {0, 0, 0};
    cadru.oprireImediata = true;
    cadru.timeoutNou = true;
  }

  cadru.sursaActiva = sursaActiva_;
  cadru.comandaPermisa = sursaActiva_ && !timeout_;
  cadru.comanda = comanda_;
}

void ControllerSerial::proceseazaTasta(char tasta, uint32_t acum,
                                       CadruSerial& cadru) {
  ComandaDeplasare urmatoare = {0, 0, 0};
  switch (tasta) {
    case 'w': case 'W': urmatoare.inainte = COMANDA_MAXIMA; break;
    case 's': case 'S': urmatoare.inainte = -COMANDA_MAXIMA; break;
    case 'a': case 'A': urmatoare.rotatie = -COMANDA_MAXIMA; break;
    case 'd': case 'D': urmatoare.rotatie = COMANDA_MAXIMA; break;
    case ' ': case 'x': case 'X':
      urmatoare = {0, 0, 0};
      cadru.oprireImediata = true;
      break;
    default:
      return;
  }

  ultimaComandaMs_ = acum;
  if (!sursaActiva_) {
    sursaActiva_ = true;
    comanda_ = {0, 0, 0};
    cadru.sursaNoua = true;
    cadru.oprireImediata = true;
  }

  if (tasta == ' ' || tasta == 'x' || tasta == 'X') {
    timeout_ = false;
    comanda_ = {0, 0, 0};
  } else if (!timeout_) {
    comanda_ = urmatoare;
  }
}
