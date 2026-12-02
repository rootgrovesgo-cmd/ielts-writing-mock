#!/usr/bin/env python3
"""Generate short UK-English mp3s for the dictation bank using edge-tts + ffmpeg.

Build-time only — do not add edge-tts to the web app requirements.
Reuses normalize() from generate_listening_audio.py but does not rebuild
Listening Sets A–D, and does not apply atempo to finished files.
Rate is +0% (normal speaking speed, same idea as Set D).
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(ROOT))

from generate_listening_audio import BITRATE, SAMPLE_RATE, normalize  # noqa: E402

BANK_PATH = ROOT / "prompts" / "dictation_bank.json"
OUT_DIR = ROOT / "static" / "audio" / "dictation"
WORK_DIR = ROOT / "tools" / ".dictation-audio-work"

VOICE = "en-GB-LibbyNeural"
TTS_RATE = "+0%"


async def tts_to_file(text: str, voice: str, dest: Path, rate: str = TTS_RATE, attempts: int = 4) -> None:
    import edge_tts

    tmp = dest.with_suffix(".raw.mp3")
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            tmp.unlink(missing_ok=True)
            communicate = edge_tts.Communicate(text, voice, rate=rate)
            await communicate.save(str(tmp))
            if tmp.stat().st_size < 200:
                raise RuntimeError(f"TTS wrote an empty clip for {dest.name}")
            normalize(tmp, dest)
            tmp.unlink(missing_ok=True)
            return
        except Exception as exc:  # noqa: BLE001 — retry network/TTS flakiness
            last_error = exc
            tmp.unlink(missing_ok=True)
            dest.unlink(missing_ok=True)
            if attempt >= attempts:
                break
            await asyncio.sleep(2 * attempt)
    raise last_error or RuntimeError("TTS failed")


def load_items() -> list[dict]:
    data = json.loads(BANK_PATH.read_text(encoding="utf-8"))
    items = data.get("items") or []
    return [item for item in items if item.get("id") and (item.get("spoken") or item.get("answer"))]


async def main_async(args: argparse.Namespace) -> int:
    items = load_items()
    if args.id:
        wanted = {token.strip() for token in args.id}
        items = [item for item in items if item.get("id") in wanted]
        missing = wanted - {item.get("id") for item in items}
        if missing:
            print(f"Unknown id(s): {', '.join(sorted(missing))}", file=sys.stderr)
            return 2
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    work = Path(args.work or WORK_DIR)
    work.mkdir(parents=True, exist_ok=True)
    voice = args.voice or VOICE
    rate = args.rate or TTS_RATE
    built = 0
    skipped = 0
    for item in items:
        item_id = item["id"]
        spoken = (item.get("spoken") or item.get("answer") or "").strip()
        dest = OUT_DIR / (item.get("audio") or f"{item_id}.mp3")
        if dest.exists() and dest.stat().st_size > 200 and not args.force:
            skipped += 1
            continue
        print(f"  {item_id}: {spoken}")
        cache = work / f"{item_id}.mp3"
        await tts_to_file(spoken, voice, cache, rate=rate)
        # Copy the normalized cache file to the public audio dir (already mp3).
        dest.write_bytes(cache.read_bytes())
        built += 1
    print(f"Built {built}, skipped {skipped}, total bank {len(load_items())} at rate {rate} ({voice})")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate dictation-bank mp3s (UK English, +0% rate)")
    parser.add_argument("--force", action="store_true", help="Regenerate clips even if they already exist")
    parser.add_argument("--id", action="append", help="Build only this item id (repeatable)")
    parser.add_argument("--voice", default=VOICE, help=f"edge-tts voice (default {VOICE})")
    parser.add_argument("--rate", default=TTS_RATE, help="edge-tts rate (default +0%)")
    parser.add_argument("--work", type=Path, help="Working directory for intermediate clips")
    args = parser.parse_args()
    return asyncio.run(main_async(args))


if __name__ == "__main__":
    raise SystemExit(main())
