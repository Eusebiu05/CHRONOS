# Tank PS2 · firmware UNO

Sketch-ul foloseste codul original QGPMaker V5.2 din kit. Target-ul probabil este Arduino UNO R3, dar placa fizica nu a fost verificata. Schema livrata este Motor Shield V5.3; sursa si biblioteca sunt V5.2.

- PS2X: CLK D13, CMD D11, ATT D10, DAT D12.
- Motoare: M1+M3 stanga, M2+M4 dreapta, conform exemplului Mecanum4WD al producatorului. Verifica ordinea si sensul cu rotile ridicate.
- Stick Y are deadzone 18/255 si comanda proportional PWM pana la 77/255 (aprox. 30%).
- START armeaza/dezarmeaza, R2 este dead-man, SELECT si pierderea cadrului PS2 opresc imediat. Dupa deconectare este necesara armare noua.

Arduino CLI compileaza cu `arduino-cli compile --fqbn arduino:avr:uno --libraries ./libraries ./TankPS2`. Task-urile VS Code includ detectarea placii, compilarea, incarcarea explicita si monitorizarea seriala. Nu incarca pana cand modelul fizic si portul USB nu sunt confirmate.
