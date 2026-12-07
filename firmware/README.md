# Firmware CHRONOS

Target de compilare: Arduino UNO (`arduino:avr:uno`); placa fizica nu a fost verificata. Foloseste Motor Shield QGPMaker si biblioteca originala V5.2 din kit.

- Pinii PS2 sunt confirmati in exemplul producatorului: CLK 13, CMD 11, ATT 10, DAT 12.
- Firmware-ul grupeaza M1/M2 pe stanga si M3/M4 pe dreapta. Exemplul confirma tiparele de rotatie si lateral, dar nu eticheteaza pozitia fizica a rotilor; verifica gruparea si polaritatea cu rotile ridicate.
- LY stang/drept comanda proportional cele doua perechi; LX stang adauga deplasare laterala conform tiparului Mecanum4WD.
- Zona moarta si limita 30% se ajusteaza in `Configurare.h`. Rampa accelereaza/decelereaza fiecare motor separat.
- START armeaza numai cu joystickurile neutre si R2 eliberat; R2 este dead-man, SELECT opreste. La pierderea conexiunii este necesara o noua armare.
- Pornirea placii elibereaza toate motoarele. Debug-ul serial este la 115200 baud.

Module: `ControllerPS2` citeste maneta, `Deplasare` transforma comenzile in viteze Mecanum, `ControlMotoare` aplica limitele si rampa, iar `Siguranta` gestioneaza armarea si oprirea.

Compilare din acest director: `arduino-cli compile --fqbn arduino:avr:uno --libraries ./libraries ./TankPS2`.
