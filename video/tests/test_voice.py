import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from vlib import voice


class FailingComm:
    calls = 0

    def __init__(self, *args, **kwargs):
        pass

    async def save(self, path):
        FailingComm.calls += 1
        raise ConnectionError("network down")


class EmptyComm:
    def __init__(self, *args, **kwargs):
        pass

    async def save(self, path):
        Path(path).write_bytes(b"")


SB = {"chapters": [{"id": "intro", "lines": [{"en": {"text": "Hi.", "tts": "Hi."}, "zh": {"text": "你好。", "tts": "你好。"}}]}]}


class VoiceTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def test_synth_retries_then_raises(self):
        FailingComm.calls = 0
        with self.assertRaises(RuntimeError) as ctx:
            voice.synth("Clarity, delivered.", voice.VOICES["en"], self.tmp / "a.mp3", _comm=FailingComm, _sleep=0)
        self.assertEqual(FailingComm.calls, 3)
        self.assertIn("Clarity, delivered.", str(ctx.exception))

    def test_empty_audio_rejected(self):
        with self.assertRaises(RuntimeError):
            voice.synth("Hi.", voice.VOICES["en"], self.tmp / "a.mp3", _comm=EmptyComm, _sleep=0)

    def test_build_voice_skips_cached(self):
        wav = self.tmp / "voice" / "intro-0.wav"
        wav.parent.mkdir(parents=True)
        wav.write_bytes(b"RIFF")
        entry = {"chapter": "intro", "index": 0, "text": "Hi.", "file": "voice/intro-0.wav",
                 "duration": 0.8, "hash": voice.line_hash("Hi.", "en")}
        (self.tmp / "voice.json").write_text(json.dumps([entry]), encoding="utf-8")
        with mock.patch.object(voice, "synth") as synth, mock.patch.object(voice, "postprocess") as post:
            out = voice.build_voice(SB, "en", self.tmp)
        synth.assert_not_called()
        post.assert_not_called()
        self.assertEqual(out[0]["duration"], 0.8)

    def test_build_voice_resynthesizes_changed_text(self):
        def fake_post(src, dst):
            Path(dst).write_bytes(b"RIFF")
            return 1.25
        with mock.patch.object(voice, "synth") as synth, mock.patch.object(voice, "postprocess", side_effect=fake_post):
            out = voice.build_voice(SB, "zh", self.tmp)
        synth.assert_called_once()
        self.assertEqual(synth.call_args[0][1], voice.VOICES["zh"])
        self.assertEqual(out, [{"chapter": "intro", "index": 0, "text": "你好。", "file": "voice/intro-0.wav",
                                "duration": 1.25, "hash": voice.line_hash("你好。", "zh")}])
        saved = json.loads((self.tmp / "voice.json").read_text(encoding="utf-8"))
        self.assertEqual(saved, out)


if __name__ == "__main__":
    unittest.main()
