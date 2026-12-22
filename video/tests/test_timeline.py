import unittest

from vlib.timeline import GAP, INTRO_MIN, LEAD_IN, OUTRO_MIN, STEP_PAD, TAIL, build_timeline


def line(en, zh):
    return {"en": {"text": en, "tts": en}, "zh": {"text": zh, "tts": zh}}


SB = {"chapters": [
    {"id": "intro", "badge": {"en": "", "zh": ""}, "callout": {"en": "", "zh": ""},
     "lines": [line("Hi.", "你好。")], "steps": []},
    {"id": "canvas", "badge": {"en": "Canvas", "zh": "画布"}, "callout": {"en": "Dark", "zh": "暗色"},
     "lines": [line("One.", "一。"), line("Two.", "二。")],
     "steps": [{"line": 1, "delay": 0.4, "do": "click", "selector": "#a"},
               {"line": -1, "delay": 0.2, "do": "restore", "selector": "#b"},
               {"line": 0, "delay": 0.1, "do": "type", "text": "abc"}]},
    {"id": "outro", "badge": {"en": "", "zh": ""}, "callout": {"en": "", "zh": ""},
     "lines": [line("Bye.", "再见。")], "steps": []},
]}


def voice(durations, lang="en"):
    out, k = [], 0
    for chapter in SB["chapters"]:
        for i, l in enumerate(chapter["lines"]):
            out.append({"chapter": chapter["id"], "index": i, "text": l[lang]["text"],
                        "file": f"voice/{chapter['id']}-{i}.wav", "duration": durations[k]})
            k += 1
    return out


class TimelineTest(unittest.TestCase):
    def test_chapters_contiguous(self):
        tl = build_timeline(SB, voice([1, 2, 2, 1]), "en")
        chapters = tl["chapters"]
        self.assertEqual(chapters[0]["start"], 0.0)
        for a, b in zip(chapters, chapters[1:]):
            self.assertAlmostEqual(a["end"], b["start"])
        self.assertAlmostEqual(tl["total"], chapters[-1]["end"])

    def test_intro_outro_minimums(self):
        tl = build_timeline(SB, voice([1, 2, 2, 1]), "en")
        self.assertGreaterEqual(tl["chapters"][0]["end"] - tl["chapters"][0]["start"], INTRO_MIN)
        self.assertGreaterEqual(tl["chapters"][-1]["end"] - tl["chapters"][-1]["start"], OUTRO_MIN)

    def test_chapter_length_from_narration(self):
        tl = build_timeline(SB, voice([1, 2, 2, 1]), "en")
        canvas = tl["chapters"][1]
        self.assertAlmostEqual(canvas["end"] - canvas["start"], LEAD_IN + 2 + GAP + 2 + TAIL)

    def test_steps_follow_language_line_times(self):
        en = build_timeline(SB, voice([1, 2, 2, 1]), "en")
        zh = build_timeline(SB, voice([1, 3, 3, 1], "zh"), "zh")
        for tl in (en, zh):
            second = [l for l in tl["lines"] if l["chapter"] == "canvas"][1]
            click = [s for s in tl["steps"] if s["do"] == "click"][0]
            self.assertAlmostEqual(click["t"], second["start"] + 0.4)
        self.assertNotAlmostEqual([s for s in en["steps"] if s["do"] == "click"][0]["t"],
                                  [s for s in zh["steps"] if s["do"] == "click"][0]["t"])

    def test_steps_keep_their_fields(self):
        tl = build_timeline(SB, voice([1, 2, 2, 1]), "en")
        typed = [s for s in tl["steps"] if s["do"] == "type"][0]
        self.assertEqual((typed["text"], typed["chapter"]), ("abc", "canvas"))

    def test_steps_sorted_by_time(self):
        tl = build_timeline(SB, voice([1, 2, 2, 1]), "en")
        times = [s["t"] for s in tl["steps"]]
        self.assertEqual(times, sorted(times))

    def test_end_of_chapter_step(self):
        tl = build_timeline(SB, voice([1, 2, 2, 1]), "en")
        last = [l for l in tl["lines"] if l["chapter"] == "canvas"][-1]
        canvas = tl["chapters"][1]
        restore = [s for s in tl["steps"] if s["do"] == "restore"][0]
        self.assertAlmostEqual(restore["t"], last["end"] + 0.2)
        self.assertLess(restore["t"], canvas["end"])

    def test_late_step_extends_chapter(self):
        sb = {"chapters": [dict(SB["chapters"][1], steps=[{"line": 0, "delay": 9.0, "do": "click", "selector": "#a"}])]}
        v = [{"chapter": "canvas", "index": i, "text": "x", "file": "f", "duration": 1} for i in range(2)]
        tl = build_timeline(sb, v, "en")
        self.assertGreaterEqual(tl["chapters"][0]["end"], tl["steps"][0]["t"] + STEP_PAD)

    def test_lines_do_not_overlap(self):
        tl = build_timeline(SB, voice([1, 2, 2, 1]), "en")
        for a, b in zip(tl["lines"], tl["lines"][1:]):
            self.assertLessEqual(a["end"], b["start"])

    def test_language_strings_selected(self):
        tl = build_timeline(SB, voice([1, 2, 2, 1], "zh"), "zh")
        self.assertEqual(tl["chapters"][1]["badge"], "画布")
        self.assertEqual(tl["chapters"][1]["callout"], "暗色")
        self.assertEqual(tl["lines"][0]["text"], "你好。")


if __name__ == "__main__":
    unittest.main()
