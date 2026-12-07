#include "ControlMotoare.h"
#include "Configurare.h"

namespace {
int16_t limiteaza(int16_t valoare) {
  if (valoare > COMANDA_MAXIMA) return COMANDA_MAXIMA;
  if (valoare < -COMANDA_MAXIMA) return -COMANDA_MAXIMA;
  return valoare;
}

int16_t pwmDinComanda(int16_t comanda) {
  const int16_t modul = comanda < 0 ? -comanda : comanda;
  return static_cast<int16_t>(
      (static_cast<int32_t>(modul) * VITEZA_PWM_MAXIMA) / COMANDA_MAXIMA);
}

int16_t apropie(int16_t actual, int16_t tinta, uint16_t timpMs) {
  if (actual == tinta) return actual;
  const bool inversare = actual != 0 && tinta != 0 &&
                         ((actual < 0) != (tinta < 0));
  const uint16_t rata = (tinta == 0 || inversare)
                            ? DECELERARE_PWM_PE_SECUNDA
                            : ACCELERARE_PWM_PE_SECUNDA;
  uint16_t pas = static_cast<uint16_t>(
      (static_cast<uint32_t>(rata) * timpMs) / 1000UL);
  if (pas == 0) pas = 1;

  const int16_t tintaEfectiva = inversare ? 0 : tinta;
  if (actual < tintaEfectiva) {
    const int16_t urmator = actual + static_cast<int16_t>(pas);
    return urmator > tintaEfectiva ? tintaEfectiva : urmator;
  }
  const int16_t urmator = actual - static_cast<int16_t>(pas);
  return urmator < tintaEfectiva ? tintaEfectiva : urmator;
}
}

void ControlMotoare::incepe() {
  shield_.begin(50);
  for (uint8_t i = 0; i < 4; ++i) {
    motoare_[i] = shield_.getMotor(i + 1);
  }
  oprireImediata();
}

void ControlMotoare::seteazaTinte(const TinteMotoare& tinte) {
  for (uint8_t i = 0; i < 4; ++i) {
    tinta_[i] = limiteaza(tinte.viteza[i]);
  }
}

void ControlMotoare::actualizeazaRampa(uint16_t timpMs) {
  if (timpMs > PAS_MAXIM_RAMPA_MS) timpMs = PAS_MAXIM_RAMPA_MS;
  for (uint8_t i = 0; i < 4; ++i) {
    const int16_t pwm = pwmDinComanda(tinta_[i]);
    const int16_t tintaPWM = tinta_[i] < 0 ? -pwm : pwm;
    actual_[i] = apropie(actual_[i], tintaPWM, timpMs);
    scrieMotor(i);
  }
}

void ControlMotoare::oprireImediata() {
  for (uint8_t i = 0; i < 4; ++i) {
    tinta_[i] = 0;
    actual_[i] = 0;
    elibereazaMotor(i);
  }
}

void ControlMotoare::elibereazaMotor(uint8_t index) {
  if (index >= 4 || motoare_[index] == nullptr) return;
  motoare_[index]->run(RELEASE);
  motoare_[index]->setSpeed(0);
  motoare_[index]->run(RELEASE);
  directieBiblioteca_[index] = RELEASE;
}

void ControlMotoare::scrieMotor(uint8_t index) {
  if (index >= 4 || motoare_[index] == nullptr) return;
  const int16_t comanda = actual_[index] * POLARITATE_MOTOARE[index];
  if (comanda == 0) {
    elibereazaMotor(index);
    return;
  }

  const uint8_t directie = comanda > 0 ? FORWARD : BACKWARD;
  const uint8_t pwm = static_cast<uint8_t>(
      comanda > 0 ? comanda : -comanda);
  if (directieBiblioteca_[index] != directie) {
    // Elibereaza puntea inainte de schimbarea sensului.
    motoare_[index]->run(RELEASE);
    motoare_[index]->setSpeed(pwm);
    motoare_[index]->run(directie);
  } else {
    motoare_[index]->setSpeed(pwm);
  }
  directieBiblioteca_[index] = directie;
}

int16_t ControlMotoare::vitezaActuala(uint8_t canal) const {
  if (canal >= 4) return 0;
  return actual_[canal] < 0 ? -actual_[canal] : actual_[canal];
}

int16_t ControlMotoare::vitezaTinta(uint8_t canal) const {
  if (canal >= 4) return 0;
  return pwmDinComanda(tinta_[canal]);
}

char ControlMotoare::directieActuala(uint8_t canal) const {
  if (canal >= 4 || actual_[canal] == 0) return '-';
  const int16_t comanda = actual_[canal] * POLARITATE_MOTOARE[canal];
  return comanda > 0 ? 'F' : 'B';
}
