"""Antreneaza reteaua locala de decizie pentru Asediul Sucevei.

Profesorul e tabelul de comportamente din prezentare. Reteaua invata sa-l
imite, apoi e cuantizata int8 si scrisa in firmware/esp2-local/policy.h.

Rulare: python train_policy.py
"""

from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "firmware" / "esp2-local" / "policy.h"

BEATS = 8
IN = BEATS + 3  # beat one-hot + phase + energy + distance
HID = 32
OUT_N = 7
ACTIONS = ["stop", "creep", "charge", "retreat", "orbitCW", "orbitCCW", "scan"]

CREEP, CHARGE, RETREAT, ORBIT_CW, ORBIT_CCW, SCAN = 1, 2, 3, 4, 5, 6


def teacher(beat: int, phase: float, energy: float, dist: float) -> int:
    """Comportamentul dorit, secunda cu secunda, pentru fiecare moment."""
    if beat == 0:
        action = CREEP          # drumul ostii: inainte incet
    elif beat == 1:
        action = RETREAT        # valea alba: retragere
    elif beat == 2:
        action = SCAN           # zidurile: priveste cetatea
    elif beat == 3:
        action = SCAN if phase < 0.5 else 0   # tabara: priveste, apoi sta
    elif beat == 4:
        action = RETREAT if phase < 0.55 else CREEP  # tunuri: recul, apoi revine
    elif beat == 5:
        action = ORBIT_CW if np.sin(2 * np.pi * phase) > 0 else ORBIT_CCW
    elif beat == 6:
        action = RETREAT        # foametea: oastea se retrage
    else:
        action = CHARGE if phase < 0.35 else 0  # cetatea ramane: inainte, apoi sta
    if dist < 0.15 and action in (CREEP, CHARGE):
        action = RETREAT        # obstacol aproape: nu intra in el
    return action


def make_dataset(n: int, rng: np.random.Generator):
    beat = rng.integers(0, BEATS, n)
    phase = rng.random(n)
    energy = rng.random(n)
    dist = rng.random(n)
    x = np.zeros((n, IN), dtype=np.float32)
    x[np.arange(n), beat] = 1.0
    x[:, BEATS] = phase
    x[:, BEATS + 1] = energy
    x[:, BEATS + 2] = dist
    y = np.array(
        [teacher(int(b), p, e, d) for b, p, e, d in zip(beat, phase, energy, dist)]
    )
    noise = rng.random(n) < 0.03
    y[noise] = rng.integers(0, OUT_N, noise.sum())
    return x, y


def train(x: np.ndarray, y: np.ndarray, rng: np.random.Generator):
    n, din = x.shape
    w1 = rng.normal(0, np.sqrt(2 / din), (din, HID)).astype(np.float32)
    b1 = np.zeros(HID, dtype=np.float32)
    w2 = rng.normal(0, np.sqrt(2 / HID), (HID, OUT_N)).astype(np.float32)
    b2 = np.zeros(OUT_N, dtype=np.float32)
    params = [w1, b1, w2, b2]
    m = [np.zeros_like(p) for p in params]
    v = [np.zeros_like(p) for p in params]
    lr, beta1, beta2, eps = 0.01, 0.9, 0.999, 1e-8
    onehot = np.eye(OUT_N, dtype=np.float32)[y]
    step = 0
    for epoch in range(300):
        order = rng.permutation(n)
        for start in range(0, n, 512):
            idx = order[start : start + 512]
            xb, yb = x[idx], onehot[idx]
            h = np.maximum(0, xb @ w1 + b1)
            logits = h @ w2 + b2
            logits -= logits.max(axis=1, keepdims=True)
            prob = np.exp(logits)
            prob /= prob.sum(axis=1, keepdims=True)
            dlog = (prob - yb) / len(idx)
            dw2 = h.T @ dlog
            db2 = dlog.sum(axis=0)
            dh = (dlog @ w2.T) * (h > 0)
            dw1 = xb.T @ dh
            db1 = dh.sum(axis=0)
            step += 1
            grads = (dw1, db1, dw2, db2)
            for i, grad in enumerate(grads):
                m[i] = beta1 * m[i] + (1 - beta1) * grad
                v[i] = beta2 * v[i] + (1 - beta2) * grad * grad
                m_hat = m[i] / (1 - beta1**step)
                v_hat = v[i] / (1 - beta2**step)
                params[i] -= lr * m_hat / (np.sqrt(v_hat) + eps)
    return params


def accuracy(params, x, y):
    w1, b1, w2, b2 = params
    h = np.maximum(0, x @ w1 + b1)
    return float((np.argmax(h @ w2 + b2, axis=1) == y).mean())


def quantize(params, x, y):
    w1, b1, w2, b2 = params
    sx = 1.0 / 127.0
    s1 = float(np.abs(w1).max()) / 127.0
    d1 = sx * s1
    w1q = np.clip(np.round(w1 / s1), -127, 127).astype(np.int32)
    xq = np.clip(np.round(x * 127), 0, 127).astype(np.int32)
    acc1 = (b1 / d1).astype(np.int32) + xq @ w1q
    k1 = float(np.percentile(acc1.max(axis=1), 99.9))
    zq = np.clip(np.round(acc1 * 127.0 / k1), 0, 127).astype(np.int32)
    s_z = d1 * k1 / 127.0
    s2 = float(np.abs(w2).max()) / 127.0
    w2q = np.clip(np.round(w2 / s2), -127, 127).astype(np.int32)
    b2q = np.round(b2 / (s_z * s2)).astype(np.int32)
    acc2 = b2q + zq @ w2q
    quant_acc = float((np.argmax(acc2, axis=1) == y).mean())
    return {
        "w1q": w1q,
        "b1q": (b1 / d1).astype(np.int32),
        "w2q": w2q,
        "b2q": b2q,
        "k1": k1,
        "quant_acc": quant_acc,
    }


def c_array(values: np.ndarray, cast: str) -> str:
    flat = np.asarray(values).reshape(-1)
    rows = []
    for start in range(0, len(flat), 16):
        rows.append("  " + ", ".join(str(int(v)) for v in flat[start : start + 16]) + ",")
    return "\n".join(rows)


def write_header(q, float_acc: float):
    names = ", ".join(f'"{name}"' for name in ACTIONS)
    text = f"""// Generat de train/train_policy.py. Nu edita manual.
// MLP {IN}-{HID}-{OUT_N}, int8, politica Asediului Sucevei.
// Acuratete fata de profesor: float {float_acc * 100:.1f}%, int8 {q['quant_acc'] * 100:.1f}%.
#pragma once
#include <stdint.h>

#define POLICY_IN {IN}
#define POLICY_HID {HID}
#define POLICY_OUT {OUT_N}
#define POLICY_K1 {q['k1']:.1f}f

static const char* const kPolicyActions[POLICY_OUT] = {{{names}}};

// w1 are POLICY_HID linii, fiecare cu POLICY_IN coloane.
static const int8_t kPolicyW1[POLICY_HID * POLICY_IN] = {{
{c_array(q['w1q'].T, 'int8_t')}
}};

static const int32_t kPolicyB1[POLICY_HID] = {{
{c_array(q['b1q'], 'int32_t')}
}};

// w2 are POLICY_OUT linii, fiecare cu POLICY_HID coloane.
static const int8_t kPolicyW2[POLICY_OUT * POLICY_HID] = {{
{c_array(q['w2q'].T, 'int8_t')}
}};

static const int32_t kPolicyB2[POLICY_OUT] = {{
{c_array(q['b2q'], 'int32_t')}
}};
"""
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8")


def main():
    rng = np.random.default_rng(7)
    x, y = make_dataset(24000, rng)
    params = train(x, y, rng)
    xt, yt = make_dataset(6000, rng)
    float_acc = accuracy(params, xt, yt)
    q = quantize(params, x, y)
    write_header(q, float_acc)
    print(f"float acc {float_acc:.4f}")
    print(f"int8  acc {q['quant_acc']:.4f}")
    print(f"k1 {q['k1']:.1f}")
    print(f"params {(IN * HID + HID + HID * OUT_N + OUT_N)}")
    print(f"scris {OUT}")


if __name__ == "__main__":
    main()
