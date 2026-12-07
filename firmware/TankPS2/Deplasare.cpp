#include "Deplasare.h"
#include "Configurare.h"

namespace {
int16_t limiteazaComanda(int32_t valoare) {
  if (valoare > COMANDA_MAXIMA) return COMANDA_MAXIMA;
  if (valoare < -COMANDA_MAXIMA) return -COMANDA_MAXIMA;
  return static_cast<int16_t>(valoare);
}

int16_t valoareAbsoluta(int16_t valoare) {
  return valoare < 0 ? -valoare : valoare;
}
}

int16_t convertesteAxaPS2(uint8_t valoare, bool axaY) {
  int16_t diferenta = axaY
                          ? 128 - static_cast<int16_t>(valoare)
                          : static_cast<int16_t>(valoare) - 128;
  const int16_t modul = valoareAbsoluta(diferenta);
  if (modul <= ZONA_MOARTA_PS2) return 0;

  int32_t normalizat =
      (static_cast<int32_t>(modul - ZONA_MOARTA_PS2) * COMANDA_MAXIMA) /
      (127 - ZONA_MOARTA_PS2);
  if (normalizat > COMANDA_MAXIMA) normalizat = COMANDA_MAXIMA;
  if (diferenta < 0) normalizat = -normalizat;
  return static_cast<int16_t>(normalizat);
}

bool joystickuriNeutre(uint8_t lx, uint8_t ly, uint8_t rx, uint8_t ry) {
  return convertesteAxaPS2(lx, false) == 0 &&
         convertesteAxaPS2(ly, true) == 0 &&
         convertesteAxaPS2(rx, false) == 0 &&
         convertesteAxaPS2(ry, true) == 0;
}

void comandaTankPS2(uint8_t lx, uint8_t ly, uint8_t ry,
                    ComandaDeplasare& comanda) {
  const int16_t stanga = convertesteAxaPS2(ly, true);
  const int16_t dreapta = convertesteAxaPS2(ry, true);
  comanda.inainte = (stanga + dreapta) / 2;
  comanda.rotatie = (stanga - dreapta) / 2;
  comanda.lateral = convertesteAxaPS2(lx, false);
}

void amestecaMecanum(const ComandaDeplasare& comanda,
                     TinteMotoare& tinte) {
  // Ordinea si semnele reproduc deplasarea din exemplul Mecanum4WD.
  int32_t roti[4] = {
      static_cast<int32_t>(comanda.inainte) + comanda.lateral + comanda.rotatie,
      static_cast<int32_t>(comanda.inainte) - comanda.lateral + comanda.rotatie,
      static_cast<int32_t>(comanda.inainte) + comanda.lateral - comanda.rotatie,
      static_cast<int32_t>(comanda.inainte) - comanda.lateral - comanda.rotatie};

  int32_t maxim = 0;
  for (uint8_t i = 0; i < 4; ++i) {
    const int32_t modul = roti[i] < 0 ? -roti[i] : roti[i];
    if (modul > maxim) maxim = modul;
  }

  if (maxim > COMANDA_MAXIMA) {
    for (uint8_t i = 0; i < 4; ++i) {
      roti[i] = roti[i] * COMANDA_MAXIMA / maxim;
    }
  }

  for (uint8_t i = 0; i < 4; ++i) {
    tinte.viteza[i] = limiteazaComanda(roti[i]);
  }
}
