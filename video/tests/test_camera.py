import unittest

from vlib.camera import (CURSOR_HOME, H, MOVE_LEAD, PRESS_SECONDS, W, camera_at, camera_keys, cursor_at,
                         ease_in_out)


def crop(cx, cy, scale):
    w, h = W / scale, H / scale
    return cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2


class EaseTest(unittest.TestCase):
    def test_ease_endpoints(self):
        self.assertEqual(ease_in_out(0), 0)
        self.assertEqual(ease_in_out(1), 1)
        self.assertAlmostEqual(ease_in_out(0.5), 0.5)
        self.assertEqual(ease_in_out(-3), 0)
        self.assertEqual(ease_in_out(7), 1)


class CameraTest(unittest.TestCase):
    def test_camera_starts_full(self):
        keys = camera_keys([{"t": 2.0, "do": "camera", "box": [100, 100, 200, 100], "scale": 1.8}])
        self.assertEqual(camera_at(0.0, keys), (800, 450, 1.0))
        self.assertEqual(camera_at(1.99, keys), (800, 450, 1.0))

    def test_camera_reaches_target_after_move(self):
        keys = camera_keys([{"t": 2.0, "do": "camera", "box": [700, 400, 200, 100], "scale": 1.5}])
        cx, cy, s = camera_at(2.0 + 0.8, keys)
        self.assertEqual((round(cx), round(cy), s), (800, 450, 1.5))

    def test_camera_midway_is_between(self):
        keys = camera_keys([{"t": 2.0, "do": "camera", "box": [700, 400, 200, 100], "scale": 1.5}])
        _, _, s = camera_at(2.4, keys)
        self.assertTrue(1.0 < s < 1.5)

    def test_full_returns_home(self):
        keys = camera_keys([{"t": 1.0, "do": "camera", "box": [100, 100, 50, 50], "scale": 2.0},
                            {"t": 3.0, "do": "camera", "box": None, "scale": None}])
        self.assertEqual(camera_at(5.0, keys), (800, 450, 1.0))

    def test_camera_clamped_to_frame(self):
        keys = camera_keys([{"t": 0.0, "do": "camera", "box": [1580, 880, 20, 20], "scale": 2.0}])
        x0, y0, x1, y1 = crop(*camera_at(5.0, keys))
        self.assertLessEqual(x1, W + 1e-6)
        self.assertLessEqual(y1, H + 1e-6)
        self.assertGreaterEqual(x0, -1e-6)
        self.assertGreaterEqual(y0, -1e-6)

    def test_camera_scale_bounds(self):
        big = camera_keys([{"t": 0, "do": "camera", "box": [0, 0, 1500, 800], "scale": None}])
        tiny = camera_keys([{"t": 0, "do": "camera", "box": [500, 500, 10, 10], "scale": None}])
        forced = camera_keys([{"t": 0, "do": "camera", "box": [500, 500, 10, 10], "scale": 3.5}])
        self.assertEqual(big[-1]["scale"], 1.0)
        self.assertEqual(tiny[-1]["scale"], 2.0)
        self.assertEqual(forced[-1]["scale"], 2.0)

    def test_non_camera_actions_ignored(self):
        keys = camera_keys([{"t": 1, "do": "click", "box": [0, 0, 5, 5], "point": [2, 2], "scale": None}])
        self.assertEqual(len(keys), 1)


class CursorTest(unittest.TestCase):
    ACTIONS = [{"t": 2.0, "do": "click", "point": [400, 300]},
               {"t": 4.0, "do": "restore", "point": None},
               {"t": 5.0, "do": "move", "point": [1000, 600]}]

    def test_cursor_starts_home(self):
        x, y, press = cursor_at(0.0, self.ACTIONS)
        self.assertEqual((x, y, press), (*CURSOR_HOME, 0.0))

    def test_cursor_arrives_on_time(self):
        x, y, _ = cursor_at(2.0, self.ACTIONS)
        self.assertAlmostEqual(x, 400)
        self.assertAlmostEqual(y, 300)

    def test_cursor_waits_until_move_lead(self):
        self.assertEqual(cursor_at(2.0 - MOVE_LEAD - 0.01, self.ACTIONS)[:2], CURSOR_HOME)

    def test_cursor_ignores_actions_without_point(self):
        x, y, _ = cursor_at(4.2, self.ACTIONS)
        self.assertAlmostEqual(x, 400)
        self.assertAlmostEqual(y, 300)

    def test_cursor_path_arcs_upward(self):
        mid_t = 5.0 - MOVE_LEAD / 2
        _, y, _ = cursor_at(mid_t, self.ACTIONS)
        self.assertLess(y, (300 + 600) / 2)

    def test_press_decays(self):
        self.assertAlmostEqual(cursor_at(2.0, self.ACTIONS)[2], 1.0)
        mid = cursor_at(2.0 + PRESS_SECONDS / 2, self.ACTIONS)[2]
        self.assertTrue(0 < mid < 1)
        self.assertEqual(cursor_at(2.0 + PRESS_SECONDS + 0.01, self.ACTIONS)[2], 0.0)
        self.assertEqual(cursor_at(5.0, self.ACTIONS)[2], 0.0)  # move, not click


if __name__ == "__main__":
    unittest.main()
