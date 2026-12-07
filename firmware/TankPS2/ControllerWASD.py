#!/usr/bin/env python3
"""Control simplu WASD pentru Arduino UNO prin USB Serial."""

import tkinter as tk
from tkinter import messagebox

import serial

PORT = "/dev/cu.usbserial-110"
BAUD = 115200
INTERVAL_MS = 50


class ControllerWASD:
    def __init__(self, radacina):
        self.radacina = radacina
        self.serial = serial.Serial(PORT, BAUD, timeout=0, write_timeout=0.1)
        self.taste = []
        self.space_apasat = False
        self.activ = True

        radacina.title("CHRONOS - WASD")
        radacina.resizable(False, False)
        radacina.protocol("WM_DELETE_WINDOW", self.inchide)
        tk.Label(
            radacina, text="CONTROL TANK", font=("Helvetica", 18, "bold")
        ).pack(padx=28, pady=(20, 6))
        tk.Label(
            radacina,
            text="W inainte   S inapoi   A/D rotire\nSPACE STOP   ESC inchide",
            font=("Helvetica", 12),
        ).pack(padx=28, pady=6)
        self.stare = tk.StringVar(value="Conectat la " + PORT)
        tk.Label(radacina, textvariable=self.stare).pack(padx=20, pady=(8, 20))

        radacina.bind_all("<KeyPress>", self.la_apasare)
        radacina.bind_all("<KeyRelease>", self.la_eliberare)
        radacina.bind("<FocusOut>", self.pierde_focusul)
        radacina.after(INTERVAL_MS, self.puls)
        radacina.focus_force()

    def trimite(self, comanda):
        if not self.activ:
            return
        try:
            self.serial.write(comanda.encode("ascii"))
        except (serial.SerialException, OSError) as eroare:
            self.activ = False
            self.taste.clear()
            self.stare.set("USB pierdut; UNO opreste in 300 ms")
            try:
                self.serial.close()
            except (serial.SerialException, OSError):
                pass
            messagebox.showerror("USB Serial", str(eroare), parent=self.radacina)
            self.inchide()

    def comanda_curenta(self):
        if self.space_apasat or not self.taste:
            return "X"
        return self.taste[-1].upper()

    def la_apasare(self, eveniment):
        tasta = eveniment.keysym.lower()
        if tasta == "escape":
            self.inchide()
        elif tasta == "space":
            self.space_apasat = True
            self.taste.clear()
            self.trimite("X")
            self.stare.set("STOP")
        elif tasta in ("w", "a", "s", "d") and not self.space_apasat:
            if tasta not in self.taste:
                self.taste.append(tasta)
            self.trimite(self.comanda_curenta())
            self.stare.set("Comanda: " + self.comanda_curenta())
        return "break"

    def la_eliberare(self, eveniment):
        tasta = eveniment.keysym.lower()
        if tasta == "space":
            self.space_apasat = False
            self.taste.clear()
            self.trimite("X")
            self.stare.set("Oprit")
        elif tasta in ("w", "a", "s", "d"):
            if tasta in self.taste:
                self.taste.remove(tasta)
            self.trimite(self.comanda_curenta())
            self.stare.set("Comanda: " + self.comanda_curenta())
        return "break"

    def pierde_focusul(self, _eveniment):
        if self.taste or self.space_apasat:
            self.taste.clear()
            self.space_apasat = False
            self.trimite("X")
            self.stare.set("Focus pierdut; STOP")

    def puls(self):
        if not self.activ:
            return
        self.trimite(self.comanda_curenta())
        try:
            disponibile = self.serial.in_waiting
            if disponibile:
                self.serial.read(disponibile)
        except (serial.SerialException, OSError) as eroare:
            if self.activ:
                self.stare.set("USB pierdut: " + str(eroare))
                self.inchide()
            return
        self.radacina.after(INTERVAL_MS, self.puls)

    def inchide(self):
        if self.activ:
            try:
                self.serial.write(b"XXX")
                self.serial.flush()
            except (serial.SerialException, OSError):
                pass
        self.activ = False
        try:
            self.serial.close()
        except (serial.SerialException, OSError):
            pass
        self.radacina.destroy()


def main():
    radacina = tk.Tk()
    try:
        ControllerWASD(radacina)
    except (serial.SerialException, OSError) as eroare:
        messagebox.showerror("USB Serial", str(eroare), parent=radacina)
        radacina.destroy()
        return
    radacina.mainloop()


if __name__ == "__main__":
    main()
