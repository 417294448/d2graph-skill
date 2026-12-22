"""One command for both videos: voice -> timeline -> record -> sound -> compose."""
import argparse
import hashlib
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

from vlib.record import record
from vlib.sound import mix
from vlib.storyboard import load_storyboard
from vlib.timeline import build_timeline
from vlib.voice import build_voice
from compose import compose

ROOT = Path(__file__).resolve().parent
STAGES = ("voice", "timeline", "record", "sound", "compose")
DEFAULT_SLOW = 10.0


def timeline_hash(tl):
    return hashlib.sha1(json.dumps(tl, sort_keys=True).encode("utf-8")).hexdigest()[:16]


def record_is_current(cache, tl, slow):
    meta_path = cache / "record.meta.json"
    for name in ("frames.json", "actions.json"):
        if not (cache / name).exists():
            return False
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        frames = json.loads((cache / "frames.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    if meta.get("timeline") != timeline_hash(tl) or meta.get("slow") != slow:
        return False
    if not frames or frames[-1]["t"] < tl["total"] - 0.6:
        return False
    return (cache / frames[-1]["file"]).exists()


def contact_sheet(mp4, path, total, every=6.0, cols=4, width=480):
    times = [i * every for i in range(int(math.ceil(total / every)))]
    tmp = Path(tempfile.mkdtemp())
    for i, t in enumerate(times):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.2f}", "-i", str(mp4),
                        "-frames:v", "1", "-vf", f"scale={width}:-1", str(tmp / f"{i:03d}.jpg")], check=True)
    imgs = [Image.open(p).convert("RGB") for p in sorted(tmp.glob("*.jpg"))]
    if not imgs:
        return
    w, h = imgs[0].size
    rows = math.ceil(len(imgs) / cols)
    sheet = Image.new("RGB", (cols * w, rows * h), (11, 11, 26))
    for i, img in enumerate(imgs):
        sheet.paste(img, ((i % cols) * w, (i // cols) * h))
    sheet.save(path, quality=88)


def run_lang(lang, start, slow, force_record=False):
    cache = ROOT / ".cache" / lang
    cache.mkdir(parents=True, exist_ok=True)
    first = STAGES.index(start)
    sb = load_storyboard(ROOT / "storyboard.json")
    print(f"== {lang} ==", flush=True)

    if first <= STAGES.index("voice"):
        print("  voice: synthesising narration", flush=True)
        build_voice(sb, lang, cache)
    elif not (cache / "voice.json").exists():
        raise SystemExit(f"{lang}: missing voice.json, run the voice stage first")

    if first <= STAGES.index("timeline"):
        voice = json.loads((cache / "voice.json").read_text(encoding="utf-8"))
        tl = build_timeline(sb, voice, lang)
        (cache / "timeline.json").write_text(json.dumps(tl, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"  timeline: {tl['total']:.2f}s, {len(tl['steps'])} steps", flush=True)
    else:
        if not (cache / "timeline.json").exists():
            raise SystemExit(f"{lang}: missing timeline.json, run the timeline stage first")
        tl = json.loads((cache / "timeline.json").read_text(encoding="utf-8"))

    if first <= STAGES.index("record"):
        if not force_record and start != "record" and record_is_current(cache, tl, slow):
            print("  record: reusing cached frames", flush=True)
        else:
            print(f"  record: driving page at slow={slow}", flush=True)
            record(tl, ROOT / "source" / "output.html", cache, slow=slow, root=ROOT)
            (cache / "record.meta.json").write_text(json.dumps(
                {"timeline": timeline_hash(tl), "slow": slow, "total": tl["total"]}), encoding="utf-8")
    elif not record_is_current(cache, tl, slow):
        raise SystemExit(f"{lang}: recording is missing or stale; rerun with --from record")

    actions = json.loads((cache / "actions.json").read_text(encoding="utf-8"))
    if first <= STAGES.index("sound"):
        print("  sound: mixing bgm, sfx and narration", flush=True)
        mix(tl, actions, cache, cache / "audio" / "mix.wav")

    out_dir = ROOT / "out"
    out_dir.mkdir(exist_ok=True)
    mp4, srt = out_dir / f"d2graph-skill-arcade-{lang}.mp4", out_dir / f"d2graph-skill-arcade-{lang}.srt"
    if first <= STAGES.index("compose"):
        print("  compose: rendering frames", flush=True)
        compose(lang, cache, mp4, srt)
        total = json.loads((cache / "timeline.json").read_text(encoding="utf-8"))["total"]
        contact_sheet(mp4, out_dir / f"contact-{lang}.jpg", total)
    elif not mp4.exists():
        raise SystemExit(f"{lang}: {mp4} missing, run the compose stage first")
    print(f"  done: {mp4}  {srt}", flush=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--lang", choices=("en", "zh", "all"), default="all")
    ap.add_argument("--from", dest="start", choices=STAGES, default="voice")
    ap.add_argument("--slow", type=float, default=DEFAULT_SLOW)
    ap.add_argument("--force-record", action="store_true", help="re-record even when cached frames are current")
    args = ap.parse_args()
    langs = ("en", "zh") if args.lang == "all" else (args.lang,)
    for lang in langs:
        run_lang(lang, args.start, args.slow, force_record=args.force_record)


if __name__ == "__main__":
    main()
