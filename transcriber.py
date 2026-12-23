"""Transcription au mot près avec faster-whisper.

Utilisable seul :  python transcriber.py video.mp4 -o transcription.json
"""

from __future__ import annotations

import argparse
import ctypes
import json
import sys
import tempfile
from functools import lru_cache
from pathlib import Path
from typing import Callable

from media import ClipperError, probe, run

MODELS = ("auto", "large-v3", "medium", "small")


def _preload_cuda_libs() -> None:
    """Charge le cuBLAS 12 installé par pip (Colab fournit une version de CUDA plus récente)."""
    for folder in map(Path, sys.path):
        for lib in sorted(folder.glob("nvidia/cublas/lib/libcublas*.so.12"), reverse=True):
            try:
                ctypes.CDLL(str(lib), mode=ctypes.RTLD_GLOBAL)
            except OSError:
                pass  # la version du système sera utilisée si elle existe


def has_gpu() -> bool:
    try:
        import ctranslate2

        return ctranslate2.get_cuda_device_count() > 0
    except Exception:  # pilote absent ou incompatible : on travaille sur CPU
        return False


@lru_cache(maxsize=1)
def _load_model(name: str, device: str):
    from faster_whisper import WhisperModel

    if device == "cuda":
        _preload_cuda_libs()
        return WhisperModel(name, device="cuda", compute_type="float16")
    return WhisperModel(name, device="cpu", compute_type="int8")


def extract_audio(video: str | Path, wav: str | Path) -> None:
    """Extrait l'audio en WAV mono 16 kHz, calé sur le début de la vidéo."""
    run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(video), "-map", "0:a:0", "-vn",
         "-af", "aresample=async=1:first_pts=0", "-ac", "1", "-ar", "16000", str(wav)]
    )


def _transcribe_wav(wav, model_name, device, language, on_progress) -> dict:
    model = _load_model(model_name, device)
    segments_iter, info = model.transcribe(
        str(wav),
        language=language,
        beam_size=5,
        word_timestamps=True,
        vad_filter=True,
        condition_on_previous_text=False,  # évite les répétitions en boucle
    )
    segments, words = [], []
    for seg in segments_iter:
        seg_words = [
            {
                "word": w.word.strip(),
                "start": round(float(w.start), 3),
                "end": round(float(max(w.end, w.start + 0.02)), 3),
                "probability": round(float(w.probability), 3),
            }
            for w in seg.words or []
            if w.word.strip()
        ]
        if seg_words:
            segments.append(
                {
                    "id": len(segments),
                    "start": seg_words[0]["start"],
                    "end": seg_words[-1]["end"],
                    "text": seg.text.strip(),
                }
            )
            words.extend(seg_words)
        if on_progress and info.duration:
            on_progress(min(1.0, seg.end / info.duration))
    return {
        "language": info.language,
        "duration": round(float(info.duration), 3),
        "model": model_name,
        "device": device,
        "segments": segments,
        "words": words,
    }


def transcribe(
    video: str | Path,
    json_path: str | Path | None = None,
    model: str = "auto",
    language: str | None = None,
    on_progress: Callable[[float], None] | None = None,
) -> dict:
    """Transcrit une vidéo ; renvoie (et enregistre en JSON) segments et mots horodatés.

    « auto » choisit large-v3 sur GPU et medium sur CPU.
    """
    if model not in MODELS:
        raise ClipperError(f"Modèle Whisper inconnu : {model}")
    if not probe(video).has_audio:
        raise ClipperError("Cette vidéo n'a pas de son : impossible de la transcrire.")

    device = "cuda" if has_gpu() else "cpu"
    cpu_name = "medium" if model == "auto" else model
    name = cpu_name if device == "cpu" or model != "auto" else "large-v3"

    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "audio.wav"
        extract_audio(video, wav)
        try:
            result = _transcribe_wav(wav, name, device, language, on_progress)
        except (RuntimeError, ValueError) as exc:
            if device == "cpu":
                raise
            print(f"[transcriber] GPU inutilisable ({exc}), passage sur CPU.", file=sys.stderr)
            result = _transcribe_wav(wav, cpu_name, "cpu", language, on_progress)

    if not result["words"]:
        raise ClipperError("Aucune parole détectée dans cette vidéo.")
    if json_path:
        Path(json_path).write_text(
            json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Transcrit une vidéo au mot près (JSON).")
    parser.add_argument("video")
    parser.add_argument("-o", "--output", default="transcription.json")
    parser.add_argument("-m", "--model", choices=MODELS, default="auto")
    parser.add_argument("-l", "--language", help="ex. fr, en (détection auto par défaut)")
    args = parser.parse_args()
    data = transcribe(args.video, args.output, args.model, args.language)
    print(f"{len(data['words'])} mots ({data['language']}) -> {args.output}")
