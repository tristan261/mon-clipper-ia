"""Bruitages synthétisés en Python (libres de droits) : whoosh.wav et pop.wav.

Régénérer les fichiers :  python sfx.py
"""

from __future__ import annotations

import wave
from functools import lru_cache
from pathlib import Path

import numpy as np

RATE = 48000
SFX_DIR = Path(__file__).resolve().parent / "assets" / "sfx"
PEAK = 10 ** (-1 / 20)  # fichiers normalisés à -1 dBFS


def make_whoosh() -> np.ndarray:
    """Souffle de 0,45 s : bruit filtré qui monte, passe, puis s'éteint."""
    n = int(0.45 * RATE)
    t = np.arange(n) / n
    rng = np.random.default_rng(7)
    size, hop = 1024, 256
    window = np.hanning(size)
    freqs = np.fft.rfftfreq(size, 1 / RATE)
    out = np.zeros((n + 2 * size, 2))
    for channel in (0, 1):
        noise = rng.normal(size=n + 2 * size)
        for start in range(0, n + size, hop):
            x = min(1.0, start / n)
            center = 350 + 2600 * np.sin(np.pi * x) ** 1.5  # la bande monte puis redescend
            band = np.exp(-0.5 * (np.log2(np.maximum(freqs, 1) / center) / 0.7) ** 2)
            spectrum = np.fft.rfft(noise[start : start + size] * window) * band
            out[start : start + size, channel] += np.fft.irfft(spectrum) * window
    out = out[size // 2 : size // 2 + n]
    envelope = np.where(t < 0.5, np.sin(np.pi * t) ** 3, np.sin(np.pi * t) ** 2)
    return out * envelope[:, None]


def make_pop() -> np.ndarray:
    """« Pop » de 90 ms : sinus dont la hauteur grimpe vite, sans clic."""
    n = int(0.09 * RATE)
    t = np.arange(n) / RATE
    freq = 420 + 620 * (1 - np.exp(-t / 0.012))
    wave_ = np.sin(2 * np.pi * np.cumsum(freq) / RATE)
    attack = np.clip(t / 0.003, 0, 1)
    release = np.clip((n / RATE - t) / 0.01, 0, 1)
    mono = wave_ * attack * release * np.exp(-t / 0.022)
    return np.column_stack([mono, mono])


def _write(path: Path, sound: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    data = np.round(sound / np.abs(sound).max() * PEAK * 32767).astype("<i2")
    with wave.open(str(path), "wb") as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes(data.tobytes())


@lru_cache(maxsize=2)
def load(name: str) -> np.ndarray:
    """Charge un bruitage (float, crête à 1), en le générant s'il n'existe pas.

    On peut remplacer les fichiers par les siens : WAV 16 bits, stéréo, 48 kHz.
    """
    path = SFX_DIR / f"{name}.wav"
    if not path.exists():
        _write(path, {"whoosh": make_whoosh, "pop": make_pop}[name]())
    with wave.open(str(path), "rb") as f:
        if (f.getnchannels(), f.getsampwidth(), f.getframerate()) != (2, 2, RATE):
            raise ValueError(f"{path.name} doit être un WAV 16 bits, stéréo, 48 kHz.")
        data = np.frombuffer(f.readframes(f.getnframes()), "<i2").reshape(-1, 2)
    return data.astype(np.float32) / max(1, int(np.abs(data.astype(np.int32)).max()))


def mix(audio: np.ndarray, events: list[tuple[str, float]], level_db: float) -> np.ndarray:
    """Ajoute les bruitages (nom, instant de leur crête) à une piste int16 stéréo.

    Le niveau est relatif aux crêtes de la voix : le dosage reste le même que
    la vidéo soit enregistrée fort ou doucement.
    """
    out = audio.astype(np.float32)
    voice_peak = float(np.percentile(np.abs(out), 99.9)) if len(out) else 0.0
    gain = voice_peak * 10 ** (level_db / 20)
    for name, at in events:
        sound = load(name)
        start = round(at * RATE) - int(np.abs(sound).max(axis=1).argmax())
        a, b = max(0, start), min(len(out), start + len(sound))
        if b > a:
            out[a:b] += sound[a - start : b - start] * gain
    return np.clip(np.round(out), -32768, 32767).astype(np.int16)


if __name__ == "__main__":
    _write(SFX_DIR / "whoosh.wav", make_whoosh())
    _write(SFX_DIR / "pop.wav", make_pop())
    print(f"Bruitages générés dans {SFX_DIR}")
