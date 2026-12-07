#pragma once

#include <Arduino.h>

// Pinii urmeaza exemplul PS2X Mecanum4WD din kitul V2 Metal Car.
constexpr uint8_t PIN_PS2_CLK = 13;
constexpr uint8_t PIN_PS2_CMD = 11;
constexpr uint8_t PIN_PS2_ATT = 10;
constexpr uint8_t PIN_PS2_DAT = 12;

// Schimba zona moarta si limita aici, daca este nevoie.
constexpr uint8_t ZONA_MOARTA_PS2 = 18;
constexpr uint8_t LIMITA_VITEZA_PROCENT = 30;
constexpr uint16_t INTERVAL_REINCERCARE_PS2_MS = 1500;
constexpr uint16_t INTERVAL_DEBUG_MS = 250;
constexpr uint16_t TIMEOUT_SERIAL_WASD_MS = 300;
constexpr uint16_t PAS_MAXIM_RAMPA_MS = 100;
constexpr uint16_t ACCELERARE_PWM_PE_SECUNDA = 250;
constexpr uint16_t DECELERARE_PWM_PE_SECUNDA = 400;

// Inverseaza separat un motor doar dupa testul cu rotile ridicate.
constexpr int8_t POLARITATE_MOTOARE[4] = {1, 1, 1, 1};

constexpr int16_t COMANDA_MAXIMA = 1000;
constexpr uint8_t VITEZA_PWM_MAXIMA =
    (255UL * LIMITA_VITEZA_PROCENT + 50UL) / 100UL;
