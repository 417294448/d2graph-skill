import tempfile
import unittest
import wave
from pathlib import Path

import numpy as np

from vlib.sound import SR, make_bgm, make_sfx, read_wav, voice_track, write_wav


def db(x):
    return 20 * np.log10(max(float(np.max(np.abs(x))), 1e-9))


class SoundTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def test_bgm_duration_and_peak(self):
        path = self.tmp / "bgm.wav"
        make_bgm(10.0, path)
        data = read_wav(path)
        self.assertEqual(data.shape[1], 2)
        self.assertLess(abs(data.shape[0] / SR - 10.0), 1 / 30)
        self.assertLessEqual(db(data), -6 + 0.1)
        self.assertGreater(db(data), -12)

    def test_bgm_fades_out(self):
        path = self.tmp / "bgm.wav"
        make_bgm(10.0, path)
        data = read_wav(path)
        self.assertLess(db(data[-200:]), db(data[SR * 4:SR * 6]) - 20)

    def test_sfx_kinds(self):
        for kind in ("click", "whoosh", "hit"):
            path = self.tmp / f"{kind}.wav"
            make_sfx(kind, path)
            self.assertGreater(db(read_wav(path)), -20, kind)
        with self.assertRaises(ValueError):
            make_sfx("boing", self.tmp / "x.wav")

    def test_voice_track_places_lines(self):
        tone = 0.5 * np.sin(2 * np.pi * 220 * np.arange(SR) / SR)
        for name in ("a", "b"):
            write_wav(self.tmp / f"{name}.wav", tone[:, None])
        timeline = {"total": 5.0, "lines": [{"start": 0.5, "file": "a.wav"}, {"start": 3.0, "file": "b.wav"}]}
        out = self.tmp / "voice.wav"
        voice_track(timeline, self.tmp, out)
        data = read_wav(out)
        self.assertLess(abs(data.shape[0] / SR - 5.0), 1 / 30)
        rms = lambda a, b: float(np.sqrt(np.mean(data[int(a * SR):int(b * SR)] ** 2)))  # noqa: E731
        self.assertGreater(rms(0.6, 1.4), 0.1)
        self.assertLess(rms(1.6, 2.9), 1e-4)
        self.assertGreater(rms(3.1, 3.9), 0.1)

    def test_write_wav_is_48k_16bit(self):
        path = self.tmp / "x.wav"
        write_wav(path, np.zeros((SR, 2)))
        with wave.open(str(path)) as w:
            self.assertEqual((w.getframerate(), w.getsampwidth(), w.getnchannels()), (48000, 2, 2))


if __name__ == "__main__":
    unittest.main()
