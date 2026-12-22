"""Lay out one language's chapters, narration lines and page actions on a single clock."""

LEAD_IN = 0.5    # chapter start -> first line
GAP = 0.4        # between lines
TAIL = 0.6       # last line -> chapter end (room for restore actions)
STEP_PAD = 0.4   # a chapter never ends sooner than this after its last action
INTRO_MIN = 4.0
OUTRO_MIN = 6.0


def build_timeline(sb, voice, lang):
    durations = {(v["chapter"], v["index"]): v for v in voice}
    chapters, lines, steps = [], [], []
    t = 0.0
    last = len(sb["chapters"]) - 1
    for n, chapter in enumerate(sb["chapters"]):
        cid = chapter["id"]
        start = t
        cursor = start + LEAD_IN
        spans = []
        for index, line in enumerate(chapter["lines"]):
            v = durations[(cid, index)]
            spans.append({"chapter": cid, "index": index, "start": round(cursor, 3),
                          "end": round(cursor + v["duration"], 3), "text": line[lang]["text"], "file": v["file"]})
            cursor += v["duration"] + GAP
        end = spans[-1]["end"] + TAIL
        for step in chapter["steps"]:
            anchor = spans[-1]["end"] if step["line"] == -1 else spans[step["line"]]["start"]
            at = round(anchor + step.get("delay", 0.0), 3)
            steps.append(dict(step, t=at, chapter=cid))
            end = max(end, at + STEP_PAD)
        minimum = INTRO_MIN if n == 0 else OUTRO_MIN if n == last else 0.0
        end = round(max(end, start + minimum), 3)
        chapters.append({"id": cid, "start": round(start, 3), "end": end,
                         "badge": chapter["badge"][lang], "callout": chapter["callout"][lang]})
        lines.extend(spans)
        t = end
    steps.sort(key=lambda s: s["t"])
    return {"lang": lang, "total": round(t, 3), "chapters": chapters, "lines": lines, "steps": steps}
