#include "Siguranta.h"

void Siguranta::incepe() {
  armata_ = false;
  asteaptaNeutral_ = true;
  conexiuneAnterioara_ = false;
  startAnterior_ = false;
  selectAnterior_ = false;
  r2Anterior_ = false;
}

DecizieSiguranta Siguranta::actualizeaza(const IntrareSiguranta& intrare) {
  DecizieSiguranta decizie = {false, false, armata_};

  if (!intrare.conectat) {
    decizie.oprireImediata = conexiuneAnterioara_ || armata_;
    armata_ = false;
    asteaptaNeutral_ = true;
    conexiuneAnterioara_ = false;
    startAnterior_ = false;
    selectAnterior_ = false;
    r2Anterior_ = false;
    decizie.armata = false;
    return decizie;
  }

  if (!conexiuneAnterioara_) {
    conexiuneAnterioara_ = true;
    asteaptaNeutral_ = true;
    startAnterior_ = intrare.start;
    selectAnterior_ = intrare.select;
    r2Anterior_ = intrare.r2;
  }

  if (!intrare.dateValide) return decizie;

  if (asteaptaNeutral_) {
    if (intrare.joystickuriNeutre && !intrare.start &&
        !intrare.select && !intrare.r2) {
      asteaptaNeutral_ = false;
      startAnterior_ = false;
      selectAnterior_ = false;
      r2Anterior_ = false;
    } else {
      startAnterior_ = intrare.start;
      selectAnterior_ = intrare.select;
      r2Anterior_ = intrare.r2;
    }
    return decizie;
  }

  const bool startNou = intrare.start && !startAnterior_;
  const bool selectNou = intrare.select && !selectAnterior_;
  const bool deadmanEliberat = r2Anterior_ && !intrare.r2;

  if (selectNou) {
    armata_ = false;
    asteaptaNeutral_ = true;
    decizie.oprireImediata = true;
  } else if (startNou) {
    if (armata_) {
      armata_ = false;
      decizie.oprireImediata = true;
    } else if (intrare.joystickuriNeutre && !intrare.r2) {
      armata_ = true;
    }
  }

  if (deadmanEliberat) decizie.oprireImediata = true;
  startAnterior_ = intrare.start;
  selectAnterior_ = intrare.select;
  r2Anterior_ = intrare.r2;
  decizie.armata = armata_;
  decizie.miscarePermisa = armata_ && intrare.r2 && !asteaptaNeutral_;
  return decizie;
}
