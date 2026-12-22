import unittest
from pathlib import Path

from vlib.storyboard import load_storyboard, validate, wrap

ROOT = Path(__file__).resolve().parent.parent


def chapter(**over):
    base = {"id": "x", "badge": {"en": "X", "zh": "X"}, "callout": {"en": "", "zh": ""},
            "lines": [{"en": {"text": "Hello."}, "zh": {"text": "你好。"}}], "steps": []}
    base.update(over)
    return base


class StoryboardTest(unittest.TestCase):
    def test_real_storyboard_is_valid(self):
        sb = load_storyboard(ROOT / "storyboard.json")
        self.assertEqual(validate(sb), [])
        self.assertEqual(sb["chapters"][0]["id"], "intro")
        self.assertEqual(len(sb["chapters"]), 12)

    def test_brand_spoken_correctly(self):
        sb = load_storyboard(ROOT / "storyboard.json")
        tts = " ".join(l[g]["tts"] for c in sb["chapters"] for l in c["lines"] for g in ("en", "zh"))
        self.assertNotIn("d2graph", tts.lower())

    def test_tts_defaults_to_text(self):
        sb = load_storyboard(ROOT / "storyboard.json")
        line = sb["chapters"][0]["lines"][0]["en"]
        self.assertEqual(line["tts"], line["text"])

    def test_wrap_zh_18_chars(self):
        rows = wrap("十三套模板，一个离线页面，为你的编程助手而生。", "zh")
        self.assertEqual(len(rows), 2)
        self.assertTrue(all(len(x) <= 18 for x in rows))

    def test_wrap_en_42_chars(self):
        rows = wrap("Restyle every card and every connection, and watch it update live.", "en")
        self.assertEqual(len(rows), 2)
        self.assertTrue(all(len(x) <= 42 for x in rows))
        self.assertEqual(" ".join(rows), "Restyle every card and every connection, and watch it update live.")

    def test_wrap_short_is_one_row(self):
        self.assertEqual(wrap("The layout holds.", "en"), ["The layout holds."])

    def test_wrap_rejects_three_lines(self):
        with self.assertRaises(ValueError) as ctx:
            wrap("字" * 60, "zh")
        self.assertIn("字" * 10, str(ctx.exception))

    def test_validate_reports_overlong_line(self):
        sb = {"chapters": [chapter(lines=[{"en": {"text": "word " * 30}, "zh": {"text": "好"}}])]}
        errors = validate(sb)
        self.assertTrue(any("x" in e and "en" in e for e in errors), errors)

    def test_validate_rejects_step_line_out_of_range(self):
        sb = {"chapters": [chapter(id="canvas", steps=[{"line": 3, "delay": 0, "do": "click", "selector": "#a"}])]}
        self.assertTrue(any("canvas" in e for e in validate(sb)))

    def test_validate_rejects_unknown_action(self):
        sb = {"chapters": [chapter(steps=[{"line": 0, "delay": 0, "do": "dance", "selector": "#a"}])]}
        self.assertTrue(any("dance" in e for e in validate(sb)))

    def test_validate_requires_selector_for_click(self):
        sb = {"chapters": [chapter(steps=[{"line": 0, "delay": 0, "do": "click"}])]}
        self.assertTrue(validate(sb))


if __name__ == "__main__":
    unittest.main()
