#pragma once

#include <Arduino.h>

// Interfata comuna pentru PS2 si viitoare surse de comanda.
struct ComandaDeplasare {
  int16_t inainte;
  int16_t lateral;
  int16_t rotatie;
};

// Ordinea urmeaza canalele Motor Shield: M1, M2, M3, M4.
struct TinteMotoare {
  int16_t viteza[4];
};

// Cadru citit de adaptorul PS2; deplasarea nu depinde de biblioteca PS2X.
struct CadruPS2 {
  bool conectat;
  bool dateValide;
  bool incercareConectare;
  bool conectatAcum;
  bool pierdutAcum;
  uint8_t eroareConfigurare;
  uint8_t lx;
  uint8_t ly;
  uint8_t rx;
  uint8_t ry;
  bool start;
  bool select;
  bool r2;
};
