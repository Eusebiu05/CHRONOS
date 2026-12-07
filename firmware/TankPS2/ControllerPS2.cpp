#include "ControllerPS2.h"
#include "Configurare.h"

void ControllerPS2::golesteCadru(CadruPS2& cadru) const {
  cadru.conectat = conectat_;
  cadru.dateValide = false;
  cadru.incercareConectare = false;
  cadru.conectatAcum = false;
  cadru.pierdutAcum = false;
  cadru.eroareConfigurare = ultimaEroare_;
  cadru.lx = 128;
  cadru.ly = 128;
  cadru.rx = 128;
  cadru.ry = 128;
  cadru.start = false;
  cadru.select = false;
  cadru.r2 = false;
}

void ControllerPS2::incepe(uint32_t acum) {
  conectat_ = false;
  primaIncercare_ = true;
  ultimaIncercare_ = acum;
  ultimaEroare_ = 0;
}

void ControllerPS2::incearcaConectarea(uint32_t acum, CadruPS2& cadru) {
  primaIncercare_ = false;
  ultimaIncercare_ = acum;
  cadru.incercareConectare = true;
  ultimaEroare_ = ps2_.config_gamepad(
      PIN_PS2_CLK, PIN_PS2_CMD, PIN_PS2_ATT, PIN_PS2_DAT, true, true);
  conectat_ = ultimaEroare_ == 0;
  cadru.conectat = conectat_;
  cadru.conectatAcum = conectat_;
  cadru.eroareConfigurare = ultimaEroare_;
}

void ControllerPS2::actualizeaza(uint32_t acum, CadruPS2& cadru) {
  golesteCadru(cadru);

  if (!conectat_) {
    if (primaIncercare_ ||
        static_cast<uint32_t>(acum - ultimaIncercare_) >=
            INTERVAL_REINCERCARE_PS2_MS) {
      incearcaConectarea(acum, cadru);
    }
    return;
  }

  // Biblioteca originala intoarce true numai pentru un cadru analog valid.
  if (!ps2_.read_gamepad(false, 0)) {
    conectat_ = false;
    cadru.conectat = false;
    cadru.pierdutAcum = true;
    return;
  }

  cadru.dateValide = true;
  cadru.lx = ps2_.Analog(PSS_LX);
  cadru.ly = ps2_.Analog(PSS_LY);
  cadru.rx = ps2_.Analog(PSS_RX);
  cadru.ry = ps2_.Analog(PSS_RY);
  cadru.start = ps2_.Button(PSB_START);
  cadru.select = ps2_.Button(PSB_SELECT);
  cadru.r2 = ps2_.Button(PSB_R2);
}
