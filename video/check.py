"""Acceptance checks for a rendered video: format, size, loudness, silence gaps, transcript and SRT."""
import difflib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MAX_BYTES = 10 * 1024 * 1024
FPS = 30.0


def run(cmd):
    out = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return out.stdout + out.stderr


def probe(mp4):
    info = json.loads(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries",
         "stream=codec_type,width,height,avg_frame_rate:format=duration,size", "-of", "json", str(mp4)],
        capture_output=True, text=True, check=True).stdout)
    streams = info["streams"]
    video = next((s for s in streams if s["codec_type"] == "video"), None)
    audio = next((s for s in streams if s["codec_type"] == "audio"), None)
    num, den = (video or {}).get("avg_frame_rate", "0/1").split("/")
    fps = float(num) / float(den) if float(den) else 0.0
    return video, audio, fps, float(info["format"]["duration"]), int(info["format"]["size"])


def loudness(mp4):
    log = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(mp4), "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"])
    tail = log[log.rfind("Summary:"):] if "Summary:" in log else log
    m = re.search(r"I:\s*(-?[\d.]+)\s*LUFS", tail)
    p = re.search(r"Peak:\s*(-?[\d.]+)\s*dBFS", tail)
    return (float(m.group(1)) if m else None), (float(p.group(1)) if p else None)


def silences(mp4, noise_db=-35, min_d=0.9):
    log = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(mp4), "-vn",
               "-af", f"silencedetect=noise={noise_db}dB:d={min_d}", "-f", "null", "-"])
    starts = [float(x) for x in re.findall(r"silence_start:\s*(-?[\d.]+)", log)]
    ends = [float(x) for x in re.findall(r"silence_end:\s*(-?[\d.]+)", log)]
    return list(zip(starts, ends))


def overlap(a0, a1, b0, b1):
    return max(0.0, min(a1, b1) - max(a0, b0))


def normalize(text, lang):
    text = text.lower()
    if lang == "zh":
        return re.sub(r"[^\u4e00-\u9fff0-9a-z]", "", text)
    return re.sub(r"[^a-z0-9' ]+", " ", text).split()


def transcript(mp4, lang):
    os.environ["HF_HUB_OFFLINE"] = "1"
    from faster_whisper import WhisperModel
    model = WhisperModel("base", device="cpu", compute_type="int8", local_files_only=True)
    options = {"language": lang, "beam_size": 5}
    if lang == "zh":
        options["initial_prompt"] = (
            "以下是普通话的句子，使用简体中文：d2graph-skill、HTML、SVG、PNG、D2、"
            "画布、边框、连线、手绘、布局、签名、矢量、源码、模板、编程助手、隐藏标题、适配画布、实时生效。")
    segments, _ = model.transcribe(str(mp4), **options)
    return " ".join(seg.text for seg in segments)


def parse_srt(path):
    blocks = [b for b in re.split(r"\n\s*\n", Path(path).read_text(encoding="utf-8").strip()) if b.strip()]
    entries = []
    for block in blocks:
        rows = block.splitlines()
        m = re.match(r"(\d+):(\d+):(\d+),(\d+)\s*-->\s*(\d+):(\d+):(\d+),(\d+)", rows[1])
        start = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + int(m.group(3)) + int(m.group(4)) / 1000
        entries.append({"start": start, "text": "\n".join(rows[2:])})
    return entries


def check(mp4):
    mp4 = Path(mp4).resolve()
    lang = "zh" if mp4.stem.endswith("-zh") else "en"
    cache = ROOT / ".cache" / lang
    tl = json.loads((cache / "timeline.json").read_text(encoding="utf-8"))
    sb = json.loads((ROOT / "storyboard.json").read_text(encoding="utf-8"))
    results = []

    def report(ok, label, detail):
        results.append(ok)
        print(f"[{'PASS' if ok else 'FAIL'}] {label}: {detail}")

    video, audio, fps, duration, size = probe(mp4)
    ok = bool(video) and (video.get("width"), video.get("height")) == (1920, 1080) \
        and abs(fps - FPS) < 0.05 and audio is not None
    report(ok, "format", f"{video.get('width')}x{video.get('height')} @ {fps:.2f} fps, audio={'yes' if audio else 'no'}, {duration:.2f}s")
    report(size <= MAX_BYTES, "size", f"{size / 1e6:.2f} MB (limit {MAX_BYTES / 1e6:.0f} MB)")

    lufs, peak = loudness(mp4)
    ok = lufs is not None and peak is not None and -17 <= lufs <= -15 and peak <= -1.0
    report(ok, "loudness", f"I={lufs} LUFS, true peak={peak} dBTP")

    lines = tl["lines"]
    gaps = silences(mp4)
    bad = []
    for s, e in gaps:
        inside = sum(overlap(s, e, l["start"] - 0.1, l["end"] + 0.05) for l in lines)
        if inside > 0.9 or (inside <= 0.05 and e - s > 1.2):
            bad.append((round(s, 2), round(e, 2), round(inside, 2)))
    report(not bad, "silence", f"{len(gaps)} silence(s) >= 0.9 s detected, {len(bad)} too long {bad}")

    heard = transcript(mp4, lang)
    expect = " ".join(l[lang]["text"] for c in sb["chapters"] for l in c["lines"])
    if lang == "zh":
        a, b = list("".join(normalize(expect, lang))), list("".join(normalize(heard, lang)))
    else:
        a, b = normalize(expect, lang), normalize(heard, lang)
    ratio = difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()
    ok = ratio >= 0.85 and not (lang == "en" and "two graph" in " ".join(b))
    report(ok, "transcript", f"similarity {ratio:.3f} (need >= 0.85); heard: {heard.strip()[:160]!r}")

    srt = mp4.with_suffix(".srt")
    entries = parse_srt(srt) if srt.exists() else []
    timing_ok = len(entries) == len(lines) and all(
        abs(entry["start"] - max(0.0, line["start"] - 0.1)) <= 0.02 and entry["start"] <= line["start"] + 0.02
        for entry, line in zip(entries, lines))
    report(timing_ok, "srt", f"{len(entries)} entries for {len(lines)} lines, timing aligned"
           if timing_ok else f"{len(entries)} entries for {len(lines)} lines, timing mismatch")

    print(f"== {lang}: {sum(results)}/{len(results)} checks passed ==")
    return all(results)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: python check.py <out.mp4>")
    sys.exit(0 if check(sys.argv[1]) else 1)
