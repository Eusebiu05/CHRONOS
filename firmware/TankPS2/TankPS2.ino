#include "Configurare.h"
#include "ControlMotoare.h"
#include "ControllerPS2.h"
#include "ControllerSerial.h"
#include "Deplasare.h"
#include "Siguranta.h"

namespace {
ControlMotoare controlMotoare;
ControllerPS2 controller;
ControllerSerial controllerSerial;
Siguranta siguranta;
uint32_t ultimaActualizareRampa = 0;
uint32_t ultimaLinieDebug = 0;

void afiseazaEvenimente(const CadruPS2& cadru) {
  if (cadru.incercareConectare) {
    if (cadru.conectatAcum) {
      Serial.println(F("PS2 conectat"));
    } else {
      Serial.print(F("PS2 indisponibil, eroare configurare="));
      Serial.println(cadru.eroareConfigurare);
    }
  }
  if (cadru.pierdutAcum) Serial.println(F("PS2 pierdut: oprire motoare"));
}

void afiseazaMotor(uint8_t canal) {
  Serial.print(F(" M"));
  Serial.print(canal + 1);
  Serial.print('=');
  Serial.print(controlMotoare.directieActuala(canal));
  Serial.print(controlMotoare.vitezaActuala(canal));
  Serial.print('/');
  Serial.print(controlMotoare.vitezaTinta(canal));
}

void afiseazaDiagnostic(uint32_t acum, const CadruPS2& cadru,
                        const DecizieSiguranta& stare) {
  if (static_cast<uint32_t>(acum - ultimaLinieDebug) < INTERVAL_DEBUG_MS) {
    return;
  }
  ultimaLinieDebug = acum;

  Serial.print(F("PS2="));
  Serial.print(cadru.conectat ? F("OK") : F("LIPSIT"));
  Serial.print(F(" LX=")); Serial.print(cadru.lx);
  Serial.print(F(" LY=")); Serial.print(cadru.ly);
  Serial.print(F(" RX=")); Serial.print(cadru.rx);
  Serial.print(F(" RY=")); Serial.print(cadru.ry);
  Serial.print(F(" SAFE="));
  Serial.print(stare.armata ? F("ARMAT") : F("OPRIT"));
  Serial.print(F(" R2=")); Serial.print(cadru.r2 ? 1 : 0);
  afiseazaMotor(0); afiseazaMotor(1);
  afiseazaMotor(2); afiseazaMotor(3);
  Serial.println();
}

void actualizeazaDiagnosticSerial(uint32_t acum, const CadruSerial& cadru) {
  if (static_cast<uint32_t>(acum - ultimaLinieDebug) < INTERVAL_DEBUG_MS) {
    return;
  }
  ultimaLinieDebug = acum;

  Serial.print(F("CONTROL=WASD link="));
  Serial.print(cadru.comandaPermisa ? F("OK") : F("OPRIT"));
  if (cadru.timeoutNou) Serial.print(F(" timeout=300ms"));
  for (uint8_t i = 0; i < 4; ++i) afiseazaMotor(i);
  Serial.println();
}
}

void setup() {
  Serial.begin(115200);
  Serial.println(F("CHRONOS Tank PS2; pornire oprita"));

  // Driverul este eliberat inainte ca programul sa poata cere miscare.
  controlMotoare.incepe();
  siguranta.incepe();
  controller.incepe(millis());
  controllerSerial.incepe(millis());
  ultimaActualizareRampa = millis();
}

void loop() {
  const uint32_t acum = millis();
  CadruSerial cadruSerial;
  controllerSerial.actualizeaza(acum, cadruSerial);

  if (cadruSerial.sursaNoua) {
    siguranta.incepe();
    controlMotoare.oprireImediata();
    Serial.println(F("Control WASD activ; PS2 blocat pana la reset"));
  }

  if (cadruSerial.sursaActiva) {
    if (cadruSerial.oprireImediata) controlMotoare.oprireImediata();

    TinteMotoare tinte = {{0, 0, 0, 0}};
    if (cadruSerial.comandaPermisa) amestecaMecanum(cadruSerial.comanda, tinte);
    controlMotoare.seteazaTinte(tinte);
    const uint16_t timp = static_cast<uint16_t>(
        min(static_cast<uint32_t>(PAS_MAXIM_RAMPA_MS), acum - ultimaActualizareRampa));
    controlMotoare.actualizeazaRampa(timp);
    ultimaActualizareRampa = acum;
    actualizeazaDiagnosticSerial(acum, cadruSerial);
    return;
  }

  CadruPS2 cadru;
  controller.actualizeaza(acum, cadru);
  afiseazaEvenimente(cadru);

  IntrareSiguranta intrare = {
      cadru.conectat,
      cadru.dateValide,
      joystickuriNeutre(cadru.lx, cadru.ly, cadru.rx, cadru.ry),
      cadru.start,
      cadru.select,
      cadru.r2};
  const DecizieSiguranta stare = siguranta.actualizeaza(intrare);

  if (stare.oprireImediata) controlMotoare.oprireImediata();

  if (stare.miscarePermisa && cadru.dateValide) {
    ComandaDeplasare comanda;
    TinteMotoare tinte;
    comandaTankPS2(cadru.lx, cadru.ly, cadru.ry, comanda);
    amestecaMecanum(comanda, tinte);
    controlMotoare.seteazaTinte(tinte);
    const uint16_t timp = static_cast<uint16_t>(
        min(static_cast<uint32_t>(PAS_MAXIM_RAMPA_MS), acum - ultimaActualizareRampa));
    controlMotoare.actualizeazaRampa(timp);
  }

  ultimaActualizareRampa = acum;
  afiseazaDiagnostic(acum, cadru, stare);
}
