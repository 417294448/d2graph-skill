import json
import tempfile
import unittest
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

from vlib.record import RecordError, record, resolve

PAGE = """<!doctype html><html><body style="margin:0">
<button id="a" style="position:absolute;left:100px;top:200px;width:80px;height:40px"
 onclick="this.textContent='clicked'">go</button>
<div id="hidden" style="display:none">x</div>
<button id="j" style="position:absolute;top:400px;width:80px;height:40px">js</button>
<script>document.getElementById('j').style.left = (innerWidth / 2 - 40) + 'px';</script></body></html>"""


class ResolveTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()
        cls.page = cls.browser.new_page(viewport={"width": 1600, "height": 900})
        cls.page.set_content(PAGE)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def test_missing_selector_fails_with_chapter_id(self):
        with self.assertRaises(RecordError) as ctx:
            resolve(self.page, {"chapter": "canvas", "selector": "#nope"})
        self.assertIn("canvas", str(ctx.exception))
        self.assertIn("#nope", str(ctx.exception))

    def test_invisible_selector_fails(self):
        with self.assertRaises(RecordError):
            resolve(self.page, {"chapter": "focus", "selector": "#hidden"})

    def test_resolve_returns_center_point(self):
        box, point = resolve(self.page, {"chapter": "x", "selector": "#a"})
        self.assertEqual(box, [100, 200, 80, 40])
        self.assertEqual(point, [140, 220])


class RecordTest(unittest.TestCase):
    def test_frames_json_monotonic(self):
        tmp = Path(tempfile.mkdtemp())
        page = tmp / "page.html"
        page.write_text(PAGE, encoding="utf-8")
        timeline = {"total": 1.6, "steps": [
            {"t": 0.3, "chapter": "x", "do": "camera", "selector": "#a", "scale": 1.5},
            {"t": 0.8, "chapter": "x", "do": "click", "selector": "#a"},
            {"t": 1.0, "chapter": "x", "do": "camera", "selector": "full"},
            {"t": 1.2, "chapter": "x", "do": "move", "selector": "#j"},
        ]}
        record(timeline, page, tmp / "rec", slow=2.0)
        frames = json.loads((tmp / "rec" / "frames.json").read_text(encoding="utf-8"))
        actions = json.loads((tmp / "rec" / "actions.json").read_text(encoding="utf-8"))
        times = [f["t"] for f in frames]
        self.assertGreater(len(frames), 1)
        self.assertEqual(times, sorted(times))
        self.assertEqual(Image.open(tmp / "rec" / frames[0]["file"]).size, (3200, 1800))
        self.assertGreater(len(frames), 1.6 * 3)  # more than a handful of frames per second of video
        clicks = [a for a in actions if a["do"] == "click"]
        self.assertEqual(len(clicks), 1)
        self.assertEqual(clicks[0]["point"], [140, 220])
        self.assertAlmostEqual(clicks[0]["t"], 0.8, delta=0.15)
        cams = [a for a in actions if a["do"] == "camera"]
        self.assertEqual(cams[0]["box"], [100, 200, 80, 40])
        self.assertIsNone(cams[1]["box"])
        moves = [a for a in actions if a["do"] == "move"]
        self.assertEqual(moves[0]["point"], [800, 420])  # page laid out at a true 1600px width


if __name__ == "__main__":
    unittest.main()
