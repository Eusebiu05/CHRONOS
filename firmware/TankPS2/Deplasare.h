#pragma once

#include <Arduino.h>
#include "InterfataComanda.h"

int16_t convertesteAxaPS2(uint8_t valoare, bool axaY);
bool joystickuriNeutre(uint8_t lx, uint8_t ly, uint8_t rx, uint8_t ry);
void comandaTankPS2(uint8_t lx, uint8_t ly, uint8_t ry,
                    ComandaDeplasare& comanda);
void amestecaMecanum(const ComandaDeplasare& comanda,
                     TinteMotoare& tinte);
