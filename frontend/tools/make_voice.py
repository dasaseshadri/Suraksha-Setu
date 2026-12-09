"""Generate Mahi's clips from src/voice-lines.json with edge-tts (te-IN-ShrutiNeural, same voice as the puppet demo).
Demo-only voice (terms unchecked, see akka-puppet/ASSETS.md); production voice is Gemini Live. Skips clips that exist."""
import asyncio, json, pathlib, sys
import edge_tts

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "assets" / "voice"

async def main() -> None:
    lines = json.loads((ROOT / "src" / "voice-lines.json").read_text(encoding="utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)
    for name, text in lines.items():
        path = OUT / f"{name}.mp3"
        if path.exists() and "--force" not in sys.argv:
            continue
        await edge_tts.Communicate(text, "te-IN-ShrutiNeural").save(str(path))
        print("made", name)

asyncio.run(main())
