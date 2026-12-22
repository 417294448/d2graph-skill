import tempfile
import unittest
from pathlib import Path

from PIL import Image

from vlib.render import SUB_BOTTOM, Renderer
from vlib.srt import write_srt


def fake_cache(colors):
    cache = Path(tempfile.mkdtemp())
    (cache / "frames").mkdir()
    frames = []
    for i, (t, color) in enumerate(colors):
        name = f"frames/{i:06d}.jpg"
        Image.new("RGB", (3200, 1800), color).save(cache / name)
        frames.append({"t": t, "file": name})
    return cache, frames


TIMELINE = {
    "total": 12.0,
    "chapters": [{"id": "intro", "start": 0.0, "end": 4.0, "badge": "", "callout": ""},
                 {"id": "canvas", "start": 4.0, "end": 8.0, "badge": "Canvas", "callout": "Light ↔ Dark"},
                 {"id": "outro", "start": 8.0, "end": 12.0, "badge": "", "callout": ""}],
    "lines": [{"chapter": "canvas", "index": 0, "start": 5.0, "end": 6.5, "text": "Switch the canvas.", "file": "x"}],
    "steps": [],
}


class SrtTest(unittest.TestCase):
    def test_srt_format(self):
        path = Path(tempfile.mkdtemp()) / "a.srt"
        write_srt([{"start": 0.5, "end": 2.1, "text": "One diagram."},
                   {"start": 3.0, "end": 4.25, "text": "Restyle every card and every connection, and watch it update live."}],
                  "en", path)
        self.assertEqual(path.read_text(encoding="utf-8"),
                         "1\n00:00:00,400 --> 00:00:02,100\nOne diagram.\n\n"
                         "2\n00:00:02,900 --> 00:00:04,250\nRestyle every card and every connection,\nand watch it update live.\n\n")

    def test_srt_lead_clamped_at_zero(self):
        path = Path(tempfile.mkdtemp()) / "a.srt"
        write_srt([{"start": 0.05, "end": 1.0, "text": "你好。"}], "zh", path)
        self.assertIn("00:00:00,000 --> 00:00:01,000", path.read_text(encoding="utf-8"))


class RendererTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cache, cls.frames = fake_cache([(0.0, (255, 0, 0)), (6.0, (0, 0, 255))])
        cls.r = Renderer(TIMELINE, cls.frames, [], "en", cls.cache)

    def test_frame_size_and_mode(self):
        img = self.r.frame(4.5)
        self.assertEqual((img.size, img.mode), ((1920, 1080), "RGB"))

    def test_picks_latest_frame_before_t(self):
        self.assertEqual(self.r.source_at(5.9)["file"], "frames/000000.jpg")
        self.assertEqual(self.r.source_at(6.0)["file"], "frames/000001.jpg")
        center = self.r.frame(7.5).getpixel((960, 540))
        self.assertGreater(center[2], 200)
        self.assertLess(center[0], 60)

    def test_subtitle_drawn_only_during_line(self):
        y = 1080 - SUB_BOTTOM - 20
        inside = self.r.frame(5.5).crop((560, y - 60, 1360, y)).convert("L")
        outside = self.r.frame(7.0).crop((560, y - 60, 1360, y)).convert("L")
        self.assertGreater(max(inside.getdata()), 240)  # white subtitle glyphs over the red page
        self.assertNotEqual(list(inside.getdata()), list(outside.getdata()))


if __name__ == "__main__":
    unittest.main()
