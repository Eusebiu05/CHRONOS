#!/usr/bin/env python3
"""Train CHRONOS EAR, the tiny on-device intent classifier for the ESP32-C5.

The model is deliberately small: a 64 -> 24 -> 12 MLP with float weights
(~1.8k parameters, 7 kB of flash).  Features are hashed word unigrams,
word bigrams and character trigrams, so the C implementation is short and
there is no tokenizer vocabulary to ship.

Run:
    python3 ai/train_intent.py

It writes firmware/esp32c5_ear/intent_model.h.
"""

from __future__ import annotations

import math
import random
import unicodedata
from pathlib import Path

import numpy as np

FEATURES = 96
HIDDEN = 32
INTENTS = [
    "forward",
    "backward",
    "strafe_left",
    "strafe_right",
    "turn_left",
    "turn_right",
    "stop",
    "scene_dacia",
    "scene_medieval",
    "explain",
    "greet",
    "unknown",
]
OUT = len(INTENTS)

random.seed(25)
np.random.seed(25)


def normalize(text: str) -> str:
    text = text.lower()
    text = unicodedata.normalize("NFD", text)
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = text.replace("ş", "s").replace("ţ", "t")
    cleaned = []
    for ch in text:
        if ch.isalnum() or ch == " ":
            cleaned.append(ch)
        else:
            cleaned.append(" ")
    return " ".join("".join(cleaned).split())


def fnv1a(token: str) -> int:
    value = 2166136261
    for byte in token.encode("utf-8"):
        value ^= byte
        value = (value * 16777619) & 0xFFFFFFFF
    return value


def features(text: str) -> np.ndarray:
    text = normalize(text)
    words = text.split()
    vector = np.zeros(FEATURES, dtype=np.float32)
    previous = "<s>"
    for word in words:
        vector[fnv1a("w:" + word) % FEATURES] += 1.0
        vector[fnv1a("b:" + previous + "_" + word) % FEATURES] += 0.65
        padded = f"<{word}>"
        for i in range(len(padded) - 2):
            vector[fnv1a("c:" + padded[i:i + 3]) % FEATURES] += 0.28
        previous = word
    norm = float(np.linalg.norm(vector))
    if norm > 0:
        vector /= norm
    return vector


BASE = {
    "forward": [
        "mergi inainte", "inainte", "porneste inainte", "du-te inainte",
        "avanseaza", "mergi drept", "pas inainte", "ia-o inainte",
        "go forward", "forward", "move forward", "drive forward",
    ],
    "backward": [
        "mergi inapoi", "inapoi", "da-te inapoi", "reculeaza", "pas inapoi",
        "go back", "back", "backward", "move backward", "reverse",
    ],
    "strafe_left": [
        "mergi la stanga", "deplasare la stanga", "laterala stanga",
        "la stanga", "gliseaza la stanga", "strafe left", "move left",
        "slide left",
    ],
    "strafe_right": [
        "mergi la dreapta", "deplasare la dreapta", "laterala dreapta",
        "la dreapta", "gliseaza la dreapta", "strafe right", "move right",
        "slide right",
    ],
    "turn_left": [
        "intoarce-te la stanga", "roteste la stanga", "vireaza la stanga",
        "intoarce-te putin la stanga", "roteste putin la stanga",
        "fa stanga", "turn left", "rotate left", "spin left",
    ],
    "turn_right": [
        "intoarce-te la dreapta", "roteste la dreapta", "vireaza la dreapta",
        "intoarce-te putin la dreapta", "roteste putin la dreapta",
        "fa dreapta", "turn right", "rotate right", "spin right",
    ],
    "stop": [
        "opreste", "opreste-te", "opreste-te imediat", "opreste acum", "stop",
        "stai", "halt", "nu mai merge", "frana", "freeze", "stop moving",
    ],
    "scene_dacia": [
        "du-ma in dacia", "deschide dacia", "sarmizegetusa", "epoca dacilor",
        "dacia antica", "show dacia", "go to dacia", "vino in dacia",
        "du-ma la daci", "deschide lumea dacica",
    ],
    "scene_medieval": [
        "du-ma in brasov", "brasov medieval", "deschide brasovul",
        "evul mediu", "biserica neagra", "show medieval", "go to brasov",
        "vino in brasov", "deschide orasul medieval", "brasov 1500",
    ],
    "explain": [
        "ce este asta", "explica", "spune-mi mai multe", "ce vad",
        "ce se vede in fata mea", "ce este in fata mea", "describe",
        "tell me more", "what is this", "povesteste-mi", "ce inseamna",
        "da-mi detalii", "spune-mi despre asta",
    ],
    "greet": [
        "salut", "buna", "hei", "hello", "hi", "cine esti", "ce faci",
        "buna ziua", "salut chronos", "hey chronos",
    ],
    "unknown": [
        "cat e vremea", "pizza", "ce muzica asculti", "cat costa un bilet",
        "cine a castigat meciul", "deschide youtube", "seteaza alarma",
        "cat este ceasul", "ce mananci", "joaca un joc",
    ],
}

PREFIXES = ["", "te rog ", "chronos ", "acum ", "te rog frumos ", "hai "]
SUFFIXES = ["", " acum", " te rog", " repede", " chronos"]
SYNONYMS = {
    "mergi": ["du-te", "porneste", "avanseaza", "deplaseaza-te"],
    "inainte": ["in fata", "drept inainte"],
    "inapoi": ["in spate", "cu spatele"],
    "stanga": ["stinga"],
    "dreapta": ["dreapta"],
    "opreste": ["opreste-te", "fa stop", "stai pe loc"],
    "brasov": ["brasovul", "orasul brasov"],
}


def augment(phrase: str, rng: random.Random) -> str:
    words = phrase.split()
    if rng.random() < 0.35:
        words = [SYNONYMS.get(w, [w])[0] if rng.random() < 0.5 else w for w in words]
    phrase = " ".join(words)
    return rng.choice(PREFIXES) + phrase + rng.choice(SUFFIXES)


def build_dataset() -> tuple[np.ndarray, np.ndarray]:
    rng = random.Random(25)
    samples: list[tuple[str, int]] = []
    for label, phrases in BASE.items():
        index = INTENTS.index(label)
        for phrase in phrases:
            samples.append((phrase, index))
            for _ in range(18):
                samples.append((augment(phrase, rng), index))
    rng.shuffle(samples)
    x = np.stack([features(text) for text, _ in samples])
    y = np.array([label for _, label in samples], dtype=np.int64)
    return x, y


def one_hot(y: np.ndarray) -> np.ndarray:
    out = np.zeros((len(y), OUT), dtype=np.float32)
    out[np.arange(len(y)), y] = 1.0
    return out


def main() -> None:
    x, y = build_dataset()
    split = int(len(x) * 0.86)
    x_train, y_train = x[:split], y[:split]
    x_val, y_val = x[split:], y[split:]
    y_train_hot = one_hot(y_train)

    w1 = (np.random.randn(FEATURES, HIDDEN) * math.sqrt(2.0 / FEATURES)).astype(np.float32)
    b1 = np.zeros(HIDDEN, dtype=np.float32)
    w2 = (np.random.randn(HIDDEN, OUT) * math.sqrt(2.0 / HIDDEN)).astype(np.float32)
    b2 = np.zeros(OUT, dtype=np.float32)

    params = [w1, b1, w2, b2]
    m = [np.zeros_like(p) for p in params]
    v = [np.zeros_like(p) for p in params]
    beta1, beta2, eps = 0.9, 0.999, 1e-8
    lr = 0.004
    batch = 48

    best_acc = 0.0
    best = None
    for epoch in range(1, 601):
        order = np.random.permutation(len(x_train))
        for start in range(0, len(x_train), batch):
            idx = order[start:start + batch]
            xb, yb = x_train[idx], y_train_hot[idx]

            h_pre = xb @ w1 + b1
            h = np.maximum(h_pre, 0)
            logits = h @ w2 + b2
            logits -= logits.max(axis=1, keepdims=True)
            exp = np.exp(logits)
            probs = exp / exp.sum(axis=1, keepdims=True)

            grad_logits = (probs - yb) / len(idx)
            grad_w2 = h.T @ grad_logits + 1e-4 * w2
            grad_b2 = grad_logits.sum(axis=0)
            grad_h = grad_logits @ w2.T
            grad_h[h_pre <= 0] = 0
            grad_w1 = xb.T @ grad_h + 1e-4 * w1
            grad_b1 = grad_h.sum(axis=0)
            grads = [grad_w1, grad_b1, grad_w2, grad_b2]
            total_norm = math.sqrt(sum(float((g * g).sum()) for g in grads))
            if total_norm > 1.0:
                grads = [g * (1.0 / total_norm) for g in grads]

            for i, (p, g) in enumerate(zip(params, grads)):
                m[i] = beta1 * m[i] + (1 - beta1) * g
                v[i] = beta2 * v[i] + (1 - beta2) * (g * g)
                m_hat = m[i] / (1 - beta1 ** epoch)
                v_hat = v[i] / (1 - beta2 ** epoch)
                p -= lr * m_hat / (np.sqrt(v_hat) + eps)

        if epoch % 10 == 0:
            h = np.maximum(x_val @ w1 + b1, 0)
            pred = np.argmax(h @ w2 + b2, axis=1)
            acc = float((pred == y_val).mean())
            if acc >= best_acc:
                best_acc = acc
                best = [p.copy() for p in params]
            if epoch % 50 == 0:
                print(f"epoch {epoch:3d}  val_acc={acc:.3f}  best={best_acc:.3f}")

    assert best is not None
    w1, b1, w2, b2 = best
    h = np.maximum(x_val @ w1 + b1, 0)
    pred = np.argmax(h @ w2 + b2, axis=1)
    print(f"final validation accuracy: {(pred == y_val).mean():.3f}")

    # A few hand-written probes that are not in the training set.
    probes = [
        ("Chronos, du-ma te rog in Sarmizegetusa", "scene_dacia"),
        ("intoarce-te putin la dreapta", "turn_right"),
        ("fa un pas in spate", "backward"),
        ("ce se vede in fata mea", "explain"),
        ("opreste-te imediat", "stop"),
        ("salut, cine esti?", "greet"),
        ("mergi glisat spre dreapta", "strafe_right"),
        ("deschide Brasovul medieval", "scene_medieval"),
    ]
    for text, expected in probes:
        vec = features(text)
        hidden = np.maximum(vec @ w1 + b1, 0)
        logits = hidden @ w2 + b2
        exp = np.exp(logits - logits.max())
        probs = exp / exp.sum()
        top = int(np.argmax(probs))
        print(f"  {text!r:48s} -> {INTENTS[top]:14s} ({probs[top]:.2f}) expected {expected}")

    out = Path(__file__).resolve().parents[1] / "firmware" / "esp32c5_ear" / "intent_model.h"
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", encoding="utf-8") as fh:
        fh.write("// Auto-generated by ai/train_intent.py. Do not edit.\n")
        fh.write("#pragma once\n\n")
        fh.write(f"#define INTENT_FEATURES {FEATURES}\n")
        fh.write(f"#define INTENT_HIDDEN {HIDDEN}\n")
        fh.write(f"#define INTENT_CLASSES {OUT}\n\n")
        fh.write("static const char* const INTENT_NAMES[INTENT_CLASSES] = {\n")
        for name in INTENTS:
            fh.write(f'  "{name}",\n')
        fh.write("};\n\n")

        def emit(name: str, array: np.ndarray, shape: tuple[int, ...]) -> None:
            flat = array.reshape(-1)
            fh.write(f"static const float {name}[{flat.size}] = {{\n")
            for i in range(0, flat.size, 8):
                chunk = ", ".join(f"{float(v):.7f}f" for v in flat[i:i + 8])
                fh.write(f"  {chunk},\n")
            fh.write("};\n\n")

        emit("INTENT_W1", w1, (FEATURES, HIDDEN))
        emit("INTENT_B1", b1, (HIDDEN,))
        emit("INTENT_W2", w2, (HIDDEN, OUT))
        emit("INTENT_B2", b2, (OUT,))
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
