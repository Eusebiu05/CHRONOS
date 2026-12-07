"""Text -> MP3 44.1 kHz mono, pentru vocea robotului.

Motor: edge-tts (voce masculina ro-RO-EmilNeural), cu Google Translate TTS ca
rezerva (pitch coborat, tot masculin). Rulat de ruta /api/robot/say.
"""

from __future__ import annotations

import argparse
import asyncio
import shutil
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

SAMPLE_RATE = 44100
BITRATE = "64k"
GOOGLE_CHUNK = 180
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
COMPRESS = (
    "acompressor=threshold=-20dB:ratio=4:attack=5:release=100,"
    "loudnorm=I=-14:TP=-1.5:LRA=9"
)
# Vocea lui Chronos: joasa, cu ecou de piatra, fara sa sune a robot.
CHRONOS = (
    "aecho=0.85:0.9:70|130:0.35|0.18,"
    "bass=g=9:f=100:w=0.7,"
    "acompressor=threshold=-18dB:ratio=6:attack=4:release=160,"
    "loudnorm=I=-15:TP=-1.5:LRA=8"
)
CHRONOS_PITCH = 0.8


def ffmpeg_exe() -> str:
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    import imageio_ffmpeg

    return imageio_ffmpeg.get_ffmpeg_exe()


def _split(text: str, limit: int) -> list[str]:
    parts: list[str] = []
    current = ""
    for sentence in text.replace("\n", " ").split(". "):
        piece = sentence.strip()
        if not piece:
            continue
        if len(current) + len(piece) + 2 <= limit:
            current = f"{current}. {piece}" if current else piece
        else:
            if current:
                parts.append(current)
            while len(piece) > limit:
                parts.append(piece[:limit])
                piece = piece[limit:]
            current = piece
    if current:
        parts.append(current)
    return parts or [text[:limit]]


def google_tts(text: str, out_path: Path) -> None:
    audio = b""
    for chunk in _split(text, GOOGLE_CHUNK):
        query = urllib.parse.urlencode(
            {"ie": "UTF-8", "client": "tw-ob", "tl": "ro", "q": chunk}
        )
        request = urllib.request.Request(
            f"https://translate.google.com/translate_tts?{query}",
            headers={"User-Agent": USER_AGENT},
        )
        with urllib.request.urlopen(request, timeout=20) as response:
            audio += response.read()
    if not audio:
        raise RuntimeError("google tts nu a intors audio")
    out_path.write_bytes(audio)


def edge_tts_speak(text: str, out_path: Path, rate: str = "-2%") -> None:
    import edge_tts

    async def run() -> None:
        await edge_tts.Communicate(text, "ro-RO-EmilNeural", rate=rate).save(
            str(out_path)
        )

    # Serviciul cade des; taiem repede si trecem pe vocea locala.
    asyncio.run(asyncio.wait_for(run(), timeout=10))


def andrei_tts(text: str, out_path: Path) -> None:
    """Voce masculina OneCore din Windows, rezerva offline pentru edge-tts."""
    script = Path(__file__).with_name("win_tts.ps1")
    subprocess.run(
        [
            "powershell",
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(script),
            "-Text",
            text,
            "-Out",
            str(out_path),
        ],
        check=True,
        capture_output=True,
    )
    if not out_path.exists() or out_path.stat().st_size == 0:
        raise RuntimeError("windows tts nu a produs audio")


def encode(src: Path, dst: Path, pitch: float = 1.0, style: str = "robot") -> None:
    parts: list[str] = []
    if pitch != 1.0:
        parts.append(
            f"aresample=24000,asetrate=24000*{pitch},"
            f"aresample={SAMPLE_RATE},atempo={1 / pitch:.4f}"
        )
    parts.append(CHRONOS if style == "chronos" else COMPRESS)
    filters = ",".join(parts)
    subprocess.run(
        [
            ffmpeg_exe(),
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(src),
            "-af",
            filters,
            "-ac",
            "1",
            "-ar",
            str(SAMPLE_RATE),
            "-b:a",
            BITRATE,
            str(dst),
        ],
        check=True,
    )


def text_to_mp3(
    text: str, out_path: Path, engine: str = "auto", style: str = "robot"
) -> int:
    errors: list[str] = []
    edge_pitch = CHRONOS_PITCH if style == "chronos" else 1.0
    edge_rate = "-10%" if style == "chronos" else "-2%"
    local_pitch = 0.8 if style == "chronos" else 1.0
    google_pitch = 0.7 if style == "chronos" else 0.85
    edge_attempt = (lambda t, o: edge_tts_speak(t, o, edge_rate), edge_pitch)
    local_attempt = (andrei_tts, local_pitch)
    if engine == "edge":
        attempts = [edge_attempt]
    elif engine == "andrei":
        attempts = [local_attempt]
    elif engine == "google":
        attempts = [(google_tts, google_pitch)]
    else:
        attempts = [edge_attempt, local_attempt]
        if style != "chronos":  # Google Translate nu are voce masculina
            attempts.append((google_tts, google_pitch))
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / "voice.raw"

        for synthesize, pitch in attempts:
            try:
                synthesize(text, raw)
                out_path.parent.mkdir(parents=True, exist_ok=True)
                encode(raw, out_path, pitch, style)
                break
            except Exception as error:  # incearca urmatorul motor
                errors.append(f"{synthesize.__name__}: {error}")
        else:
            raise RuntimeError("; ".join(errors))

    return out_path.stat().st_size


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--text", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument(
        "--engine", default="auto", choices=["auto", "google", "edge", "andrei"]
    )
    parser.add_argument("--style", default="robot", choices=["robot", "chronos"])
    args = parser.parse_args()

    if args.out == "-":
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "voice.mp3"
            size = text_to_mp3(args.text, target, args.engine, args.style)
            sys.stdout.buffer.write(target.read_bytes())
            sys.stdout.buffer.flush()
            print(size, file=sys.stderr)
        return 0

    size = text_to_mp3(args.text, Path(args.out), args.engine, args.style)
    print(size)
    return 0


if __name__ == "__main__":
    sys.exit(main())
