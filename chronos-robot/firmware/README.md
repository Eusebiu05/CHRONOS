# Firmware CHRONOS

## Implementarea curentă

```text
Laptop --USB--> ESP32-C5 (AI)
  --UART 115200--> ESP32 clasic (punte)
  --UART 9600--> Arduino Uno / Nano clasic ATmega328P (motoare)
```

- `esp2-local/`: modelul local existent, alege mișcări după momentul poveștii.
- `esp1-bridge/`: punte între cele două UART-uri; retransmite confirmările Arduino.
- `uno/`: același sketch pentru Uno și Nano clasic, parser și controlul a două canale de motor.
- `libraries/ChronosLink/`: parser și limită de timp comune, fără alocări dinamice.

Nu se implementează audio/JBL în aceste două sketch-uri noi.

## Starea configurației motoarelor

**Implicit `MOTOR_OUTPUTS_ENABLED = false` în `uno/config.h`.** Niciun pin de motor nu este configurat ca ieșire în acest mod. `PING` răspunde `PONG`, `STOP` răspunde `ACK`, iar `MOVE` răspunde `ERR motors-disabled`.

Pinii din config sunt doar o propunere pentru un driver cu două intrări de direcție și un enable PWM per canal. Nu sunt cablajul confirmat al shield-ului utilizatorului. Confirmă modelul driverului, padurile bypass, izolarea circuitului I²C original și orice intrare STANDBY înainte de activare. Un driver cu altă interfață necesită adaptarea funcției `motor()`.

| Funcție propusă | Pin Arduino |
|---|---|
| PWM stânga | D5 |
| Direcție stânga | D7, D8 |
| PWM dreapta | D6 |
| Direcție dreapta | D9, D10 |

`INVERT_LEFT` și `INVERT_RIGHT` pot inversa sensurile după verificare. Oprirea pune PWM la zero și direcțiile LOW; frânarea sau rularea liberă depind de driver, nu se promite frânare activă.

## Legături seriale propuse

Aceste numere corespund constantelor din sketch-uri. Confirmă disponibilitatea lor pe placa ESP32 exactă.

| Sursă | Destinație |
|---|---|
| C5 GPIO4 TX | ESP32 GPIO26 RX |
| C5 GPIO5 RX | ESP32 GPIO27 TX |
| ESP32 GPIO33 TX | Arduino D2 RX, prin translator de nivel 3,3 → 5 V |
| Arduino D4 TX | ESP32 GPIO32 RX, prin translator de nivel 5 → 3,3 V |
| GND | GND comun între toate plăcile |

C5 și ESP32 folosesc logică de 3,3 V. Uno/Nano clasic folosește 5 V: **nu conecta TX-ul de 5 V direct la RX-ul ESP32**. Folosește un translator potrivit pentru UART push-pull, cu direcțiile corespunzătoare. Motoarele se alimentează prin driver din sursa lor, nu din pini GPIO. D0/D1 Arduino rămân liberi pentru upload și consola USB.

Referințe hardware: [Arduino Uno](https://docs.arduino.cc/resources/datasheets/A000066-datasheet.pdf), [pini PWM Arduino](https://support.arduino.cc/hc/en-us/articles/9350537961500-Use-PWM-output-with-Arduino), [ESP32](https://docs.espressif.com/projects/esp-techpedia/en/latest/esp-friends/get-started/try-firmware/try-firmware-hardware/esp32.html).

## Protocol pe ambele legături UART

8N1; fiecare mesaj se termină cu LF (`\n`), se acceptă și CRLF.

```text
MOVE,45,45
MOVE,-45,-45
MOVE,-60,60
STOP
PING
```

Vitezele sunt întregi -100..100, scalate la PWM 0..255. Răspunsurile sunt `ACK`, `PONG` sau `ERR <motiv>`. Puntea nu inventează confirmarea executării. `PONG` confirmă legătura până la Arduino, dar nu înseamnă că motoarele sunt activate.

Comenzile invalide sau cadrele supradimensionate opresc mișcarea. Parserul aruncă întregul cadru invalid până la LF. Niciun `PING` nu reînnoiește mișcarea. La 1500 ms de la ultimul `MOVE`, fiecare controler oprește independent mișcarea; C5 trimite deja STOP mai devreme pentru acțiunile sale obișnuite. Un flux continuu trebuie să reînnoiască MOVE înainte de expirare. După timeout, un nou MOVE valid poate reporni mișcarea.

## Compilare și încărcare

Rulează din rădăcina repository-ului. Necesită core-urile `arduino:avr` și `esp32:esp32`.

```sh
arduino-cli compile --fqbn arduino:avr:uno --libraries chronos-robot/firmware/libraries chronos-robot/firmware/uno
arduino-cli compile --fqbn arduino:avr:nano:cpu=atmega328 --libraries chronos-robot/firmware/libraries chronos-robot/firmware/uno
arduino-cli compile --fqbn esp32:esp32:esp32 --libraries chronos-robot/firmware/libraries chronos-robot/firmware/esp1-bridge
arduino-cli compile --fqbn esp32:esp32:esp32c5 chronos-robot/firmware/esp2-local
```

La Nano cu bootloader vechi folosește `arduino:avr:nano:cpu=atmega328old` atât la compile, cât și la upload. Identifică portul real cu `arduino-cli board list`; nu încărca automat pe un port necunoscut.

Exemplu upload după compilarea pentru Nano:

```sh
arduino-cli upload --port PORTUL_NANO --fqbn arduino:avr:nano:cpu=atmega328 chronos-robot/firmware/uno
arduino-cli upload --port PORTUL_ESP32 --fqbn esp32:esp32:esp32 chronos-robot/firmware/esp1-bridge
```

## Test inițial fără motoare

1. Lasă ieșirile de motor dezactivate și conectează doar legăturile seriale cu nivelurile corecte.
2. Încarcă cele trei firmware-uri. C5 emite periodic PING; în consola sa la 460800 trebuie să apară răspunsul PONG al Arduino.
3. Trimite `move fwd 400` către consola C5. Arduino trebuie să raporteze `ERR motors-disabled` prin punte.
4. Confirmă driverul și cablajul înainte de activarea ieșirilor. Primul test cu motoare se face cu roțile ridicate, verificând și oprirea la întreruperea comunicației.

Testele host pentru parser, framing și expirarea mișcării:

```sh
c++ -std=c++11 -Wall -Wextra -Werror chronos-robot/tests/link_test.cpp -o /tmp/chronos-link-test
/tmp/chronos-link-test
```

Reantrenarea modelului C5: `python chronos-robot/train/train_policy.py`; rezultatul este `chronos-robot/firmware/esp2-local/policy.h`.
