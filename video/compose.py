"""Render every frame with Pillow, pipe it to ffmpeg, and write the MP4 plus its SRT."""
import json
import subprocess
import sys
import time
from pathlib import Path

from vlib.render import OUT_H, OUT_W, Renderer, render_logo
from vlib.srt import write_srt

ROOT = Path(__file__).resolve().parent
FPS = 30
MAX_BYTES = 10 * 1024 * 1024
CRF_START, CRF_MAX, CRF_STEP = 26, 32, 2


def ensure_logo(cache_root):
    png = Path(cache_root) / "logo-dark.png"
    if not png.exists():
        render_logo(ROOT / "source" / "logo-dark.svg", png, 880)
    return png


def encode(lang, cache, out_mp4, crf):
    cache = Path(cache)
    tl = json.loads((cache / "timeline.json").read_text(encoding="utf-8"))
    frames = json.loads((cache / "frames.json").read_text(encoding="utf-8"))
    actions = json.loads((cache / "actions.json").read_text(encoding="utf-8"))
    mix = cache / "audio" / "mix.wav"
    if not mix.exists():
        raise FileNotFoundError(f"missing mix: {mix} (run the sound stage first)")
    renderer = Renderer(tl, frames, actions, lang, cache, logo=ensure_logo(cache.parent))
    count = round(tl["total"] * FPS)
    cmd = ["ffmpeg", "-v", "error", "-y",
           "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{OUT_W}x{OUT_H}", "-r", str(FPS), "-i", "-",
           "-i", str(mix),
           "-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-pix_fmt", "yuv420p", "-profile:v", "high",
           "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-shortest", str(out_mp4)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    t0 = time.time()
    try:
        for n in range(count):
            proc.stdin.write(renderer.frame(n / FPS).tobytes())
            if n % 300 == 0:
                print(f"  [{lang}] frame {n}/{count} ({time.time() - t0:.0f}s)", flush=True)
    finally:
        proc.stdin.close()
    if proc.wait() != 0:
        raise RuntimeError(f"ffmpeg failed with exit code {proc.returncode}")
    return tl


def compose(lang, cache, out_mp4, out_srt, crf=CRF_START):
    cache, out_mp4 = Path(cache), Path(out_mp4)
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    tl = encode(lang, cache, out_mp4, crf)
    write_srt(tl["lines"], lang, out_srt)
    size = out_mp4.stat().st_size
    while size > MAX_BYTES and crf < CRF_MAX:
        crf = min(CRF_MAX, crf + CRF_STEP)
        print(f"  [{lang}] {size / 1e6:.2f} MB > 10 MB, re-encoding at CRF {crf}", flush=True)
        encode(lang, cache, out_mp4, crf)
        size = out_mp4.stat().st_size
    print(f"  [{lang}] wrote {out_mp4.name} ({size / 1e6:.2f} MB, {tl['total']:.2f}s)", flush=True)
    return out_mp4, out_srt


def main():
    if len(sys.argv) < 4:
        raise SystemExit("usage: python compose.py <lang> <cache> <out.mp4> <out.srt>")
    lang, cache, out_mp4, out_srt = sys.argv[1:5]
    compose(lang, cache, out_mp4, out_srt)


if __name__ == "__main__":
    main()
