"""Procedural background music, UI sound effects, narration track and the final mix."""
import subprocess
import wave
from pathlib import Path

import numpy as np

SR = 48000
BPM = 100
BEAT = 60.0 / BPM
BGM_PEAK_DB = -6.0
SFX_PEAK_DB = -6.0
BGM_BASE_DB = -20.0
INTRO_HIT_AT = 1.6
CHORD_SECONDS = 4 * BEAT
# Am - F - C - G, one voicing kept in a narrow register so the pad stays soft.
CHORDS = (
    (220.00, 261.63, 329.63),
    (174.61, 220.00, 261.63),
    (196.00, 261.63, 329.63),
    (196.00, 246.94, 293.66),
)


def db_to_gain(db):
    return 10.0 ** (db / 20.0)


def write_wav(path, data, sr=SR):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    data = np.asarray(data, dtype=np.float64)
    if data.ndim == 1:
        data = np.stack([data, data], axis=1)
    pcm = (np.clip(data, -1.0, 1.0) * 32767.0).round().astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(data.shape[1])
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def read_wav(path):
    with wave.open(str(path), "rb") as w:
        channels, width, rate = w.getnchannels(), w.getsampwidth(), w.getframerate()
        raw = w.readframes(w.getnframes())
    if width != 2:
        raise ValueError(f"expected 16-bit wav: {path}")
    data = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    data = data.reshape(-1, channels)
    if rate != SR:
        n = round(len(data) * SR / rate)
        idx = np.linspace(0, len(data) - 1, n)
        data = np.stack([np.interp(idx, np.arange(len(data)), data[:, c]) for c in range(channels)], axis=1)
    return data


def _normalize(data, peak_db):
    peak = float(np.max(np.abs(data)))
    return data * (db_to_gain(peak_db) / peak) if peak > 1e-12 else data


def _lowpass(signal, cutoff, sr):
    """Zero-phase spectral low-pass (Butterworth-like magnitude) on a mono signal."""
    spec = np.fft.rfft(signal)
    freqs = np.fft.rfftfreq(len(signal), 1.0 / sr)
    return np.fft.irfft(spec / np.sqrt(1.0 + (freqs / cutoff) ** 4), len(signal))


def _pad_voice(freqs, n, sr, detune):
    """Band-limited saw-ish chord with a slow swell envelope, length-n mono."""
    t = np.arange(n) / sr
    out = np.zeros(n)
    for f in freqs:
        for h in range(1, 7):
            out += np.sin(2 * np.pi * f * h * detune * t + h * 0.4) / h
    attack, release = 0.55, 0.7
    env = np.ones(n)
    a = min(n, int(attack * sr))
    r = min(n, int(release * sr))
    env[:a] = 0.5 - 0.5 * np.cos(np.pi * np.arange(a) / max(a - 1, 1))
    env[n - r:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(r) / max(r - 1, 1))
    return out * env / (len(freqs) * 2.0)


def make_bgm(duration, path, sr=SR):
    n = round(duration * sr)
    if n <= 0:
        write_wav(path, np.zeros((1, 2)), sr)
        return
    t = np.arange(n) / sr
    left, right = np.zeros(n), np.zeros(n)
    chord_len = round(CHORD_SECONDS * sr)
    start = 0
    idx = 0
    while start < n:
        length = min(chord_len, n - start)
        freqs = CHORDS[idx % len(CHORDS)]
        left[start:start + length] += _pad_voice(freqs, length, sr, 1.0)
        right[start:start + length] += _pad_voice(freqs, length, sr, 1.003)
        start += chord_len
        idx += 1

    # Intro filter opens up: blend a muffled and a bright copy of the pad over the first 3.2 s.
    dark_l, dark_r = _lowpass(left, 280.0, sr), _lowpass(right, 280.0, sr)
    bright_l, bright_r = _lowpass(left, 1500.0, sr), _lowpass(right, 1500.0, sr)
    u = np.clip(t / 3.2, 0.0, 1.0)
    u = u * u * (3 - 2 * u)
    left = dark_l * (1 - u) + bright_l * u
    right = dark_r * (1 - u) + bright_r * u

    # 100 BPM soft low pulse.
    pulse = np.zeros(n)
    for k in range(int(duration / BEAT) + 1):
        i0 = round(k * BEAT * sr)
        seg = min(n - i0, int(0.4 * sr))
        if seg <= 0:
            continue
        tt = np.arange(seg) / sr
        env = np.exp(-tt / 0.12) * np.minimum(1.0, tt / 0.008)
        pulse[i0:i0 + seg] += (np.sin(2 * np.pi * 55 * tt) + 0.25 * np.sin(2 * np.pi * 110 * tt)) * env
    pulse *= 0.32 * np.max(np.abs(left) + np.abs(right) + 1e-9) / max(np.max(np.abs(pulse)), 1e-9)
    left += pulse
    right += pulse

    # Fade the ending out over the last 3 s and soften the very first few milliseconds.
    fade = min(3.0, duration * 0.5)
    if fade > 0:
        tail = np.clip((t - (duration - fade)) / fade, 0.0, 1.0)
        g = 0.5 + 0.5 * np.cos(np.pi * tail)
        left *= g
        right *= g
    head = min(n, int(0.03 * sr))
    left[:head] *= np.linspace(0.0, 1.0, head)
    right[:head] *= np.linspace(0.0, 1.0, head)

    data = _normalize(np.stack([left, right], axis=1), BGM_PEAK_DB)
    write_wav(path, data, sr)


def _sfx_click(sr):
    t = np.arange(round(0.14 * sr)) / sr
    env = np.exp(-t / 0.012)
    body = (np.sin(2 * np.pi * 2200 * t) + 0.25 * np.sin(2 * np.pi * 4400 * t)) * env
    attack = np.minimum(1.0, t / 0.0015)
    return body * attack


def _sfx_whoosh(sr):
    dur = 0.6
    n = round(dur * sr)
    rng = np.random.default_rng(7)
    noise = rng.standard_normal(n)
    frame, hop = 4096, 1024
    win = np.hanning(frame)
    out = np.zeros(n + frame)
    norm = np.zeros(n + frame)
    freqs = np.fft.rfftfreq(frame, 1.0 / sr)
    logf = np.log2(np.maximum(freqs, 1.0))
    for i, i0 in enumerate(range(0, n, hop)):
        chunk = np.zeros(frame)
        seg = noise[i0:i0 + frame]
        chunk[:len(seg)] = seg
        tc = min(1.0, (i0 + frame / 2) / n)
        fc = 400.0 * (4000.0 / 400.0) ** tc
        gain = np.exp(-0.5 * ((logf - np.log2(fc)) / 0.55) ** 2)
        band = np.fft.irfft(np.fft.rfft(chunk * win) * gain, frame)
        out[i0:i0 + frame] += band * win
        norm[i0:i0 + frame] += win * win
    out = out[:n] / np.maximum(norm[:n], 1e-3)
    t = np.arange(n) / sr
    env = np.minimum(1.0, t / 0.14) * np.minimum(1.0, (dur - t) / 0.24)
    return out * env * env


def _sfx_hit(sr):
    dur = 0.9
    n = round(dur * sr)
    t = np.arange(n) / sr
    rng = np.random.default_rng(11)
    body = np.sin(2 * np.pi * 55 * t) * np.exp(-t / 0.28)
    body += 0.25 * np.sin(2 * np.pi * 110 * t) * np.exp(-t / 0.18)
    transient = rng.standard_normal(n) * np.exp(-t / 0.018) * 0.45
    return (body + transient) * np.minimum(1.0, t / 0.004)


def make_sfx(kind, path, sr=SR):
    makers = {"click": _sfx_click, "whoosh": _sfx_whoosh, "hit": _sfx_hit}
    if kind not in makers:
        raise ValueError(f"unknown sfx kind: {kind}")
    data = _normalize(makers[kind](sr), SFX_PEAK_DB)
    write_wav(path, data, sr)


def voice_track(timeline, cache, path):
    cache = Path(cache)
    n = round(timeline["total"] * SR)
    buf = np.zeros((n, 2))
    for line in timeline.get("lines", []):
        wav = read_wav(cache / line["file"])
        if wav.shape[1] == 1:
            wav = np.repeat(wav, 2, axis=1)
        i0 = round(line["start"] * SR)
        if i0 >= n:
            continue
        seg = min(len(wav), n - i0)
        buf[i0:i0 + seg, :wav.shape[1]] += wav[:seg]
    write_wav(path, buf)


def _place(buf, wav, at, gain_db):
    i0 = round(at * SR)
    if i0 >= len(buf):
        return
    if i0 < 0:
        wav, i0 = wav[-i0:], 0
    seg = min(len(wav), len(buf) - i0)
    buf[i0:i0 + seg] += wav[:seg] * db_to_gain(gain_db)


def mix(timeline, actions, cache, out_wav):
    cache = Path(cache)
    audio = cache / "audio"
    audio.mkdir(parents=True, exist_ok=True)
    voice_wav = audio / "voice-track.wav"
    bgm_wav = audio / "bgm.wav"
    sfx_wav = audio / "sfx-track.wav"
    voice_track(timeline, cache, voice_wav)
    if not bgm_wav.exists():
        make_bgm(timeline["total"], bgm_wav)

    for kind in ("click", "whoosh", "hit"):
        if not (audio / f"{kind}.wav").exists():
            make_sfx(kind, audio / f"{kind}.wav")
    clips = {kind: read_wav(audio / f"{kind}.wav") for kind in ("click", "whoosh", "hit")}
    n = round(timeline["total"] * SR)
    sfx = np.zeros((n, 2))
    for a in actions:
        if a["do"] == "click":
            _place(sfx, clips["click"], a["t"], -14.0)
    for chapter in timeline["chapters"][1:]:
        _place(sfx, clips["whoosh"], max(0.0, chapter["start"] - 0.25), -12.0)
    if timeline["total"] > INTRO_HIT_AT:
        _place(sfx, clips["hit"], INTRO_HIT_AT, -8.0)
    write_wav(sfx_wav, sfx)

    graph = (
        "[0:a]aresample=48000,aformat=channel_layouts=stereo[voice];"
        f"[1:a]aresample=48000,aformat=channel_layouts=stereo,volume={BGM_BASE_DB}dB[bgm];"
        "[2:a]aresample=48000,aformat=channel_layouts=stereo[sfx];"
        "[bgm][voice]sidechaincompress=threshold=0.06:ratio=8:attack=20:release=350[ducked];"
        "[voice][ducked][sfx]amix=inputs=3:normalize=0:dropout_transition=0,"
        "loudnorm=I=-16:TP=-2.0:LRA=7,aresample=48000[mixout]"
    )
    Path(out_wav).parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y",
                    "-i", str(voice_wav), "-i", str(bgm_wav), "-i", str(sfx_wav),
                    "-filter_complex", graph, "-map", "[mixout]",
                    "-ar", "48000", "-c:a", "pcm_s16le", str(out_wav)], check=True)
