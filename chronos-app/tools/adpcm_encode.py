"""IMA ADPCM encoder, 4 biti pe esantion, fara dependinte."""

from __future__ import annotations

STEP_TABLE = [
    7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31,
    34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143,
    157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658,
    724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024,
    3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899,
    15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
]

INDEX_TABLE = [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8]

BLOCK_SAMPLES = 1024


def _clamp16(value: int) -> int:
    if value > 32767:
        return 32767
    if value < -32768:
        return -32768
    return value


def encode_adpcm(samples: list[int]) -> bytes:
    out = bytearray()
    predictor = 0
    step_index = 0
    out += bytes([0, 0, 0, 0])

    for position, sample in enumerate(samples):
        if position > 0 and position % BLOCK_SAMPLES == 0:
            out += bytes([predictor & 0xFF, (predictor >> 8) & 0xFF, step_index, 0])
        diff = sample - predictor
        sign = 8 if diff < 0 else 0
        if diff < 0:
            diff = -diff
        step = STEP_TABLE[step_index]
        delta = 0
        if diff >= step:
            diff -= step
            delta = 4
        if diff >= step >> 1:
            diff -= step >> 1
            delta |= 2
        if diff >= step >> 2:
            delta |= 1
        nibble = sign | delta

        step = STEP_TABLE[step_index]
        quantized = step >> 3
        if delta & 4:
            quantized += step
        if delta & 2:
            quantized += step >> 1
        if delta & 1:
            quantized += step >> 2
        predictor = _clamp16(predictor - quantized if sign else predictor + quantized)
        step_index += INDEX_TABLE[nibble]
        if step_index < 0:
            step_index = 0
        elif step_index > 88:
            step_index = 88

        if position % 2 == 0:
            out.append(nibble)
        else:
            out[-1] |= nibble << 4

    if len(samples) % 2 != 0:
        out[-1] |= 0xF0
    return bytes(out)
