"""SubRip output that matches the burned-in subtitles."""
from pathlib import Path

from vlib.storyboard import wrap

LEAD = 0.1  # subtitles appear slightly before the voice


def stamp(seconds):
    ms = round(max(0.0, seconds) * 1000)
    h, rest = divmod(ms, 3_600_000)
    m, rest = divmod(rest, 60_000)
    s, ms = divmod(rest, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def write_srt(lines, lang, path):
    blocks = []
    for n, line in enumerate(lines, 1):
        text = "\n".join(wrap(line["text"], lang))
        blocks.append(f"{n}\n{stamp(line['start'] - LEAD)} --> {stamp(line['end'])}\n{text}\n\n")
    Path(path).write_text("".join(blocks), encoding="utf-8")
