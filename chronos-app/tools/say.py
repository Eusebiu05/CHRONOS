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


def edge_tts_speak(text: str, out_path: Path) -> None:
    import edge_tts

    async def run() -> None:
        await edge_tts.Communicate(text, "ro-RO-EmilNeural", rate="-2%").save(
            str(out_path)
        )

    asyncio.run(run())


def encode(src: Path, dst: Path, pitch: float = 1.0) -> None:
    filters = COMPRESS
    if pitch != 1.0:
        filters = (
            f"asetrate=24000*{pitch},aresample={SAMPLE_RATE},atempo={1 / pitch:.4f},"
            + COMPRESS
        )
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


def text_to_mp3(text: str, out_path: Path, engine: str = "auto") -> int:
    errors: list[str] = []
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / "voice.raw"
        if engine == "edge":
            attempts = [(edge_tts_speak, 1.0)]
        elif engine == "google":
            attempts = [(google_tts, 0.85)]
        else:
            attempts = [(edge_tts_speak, 1.0), (google_tts, 0.85)]

        for synthesize, pitch in attempts:
            try:
                synthesize(text, raw)
                out_path.parent.mkdir(parents=True, exist_ok=True)
                encode(raw, out_path, pitch)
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
    parser.add_argument("--engine", default="auto", choices=["auto", "google", "edge"])
    args = parser.parse_args()

    if args.out == "-":
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "voice.mp3"
            size = text_to_mp3(args.text, target, args.engine)
            sys.stdout.buffer.write(target.read_bytes())
            sys.stdout.buffer.flush()
            print(size, file=sys.stderr)
        return 0

    size = text_to_mp3(args.text, Path(args.out), args.engine)
    print(size)
    return 0


if __name__ == "__main__":
    sys.exit(main())
