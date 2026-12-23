"""Petits outils ffmpeg partagés par tous les modules."""

from __future__ import annotations

import json
import subprocess
from dataclasses import dataclass
from pathlib import Path


class ClipperError(RuntimeError):
    """Erreur « attendue », dont le message peut être montré tel quel à l'utilisateur."""


@dataclass(frozen=True)
class VideoInfo:
    width: int  # dimensions affichées (rotation du téléphone déjà prise en compte)
    height: int
    fps: float
    duration: float
    has_audio: bool


def run(cmd: list[str]) -> bytes:
    """Lance une commande et renvoie sa sortie standard, ou lève ClipperError."""
    try:
        result = subprocess.run(cmd, capture_output=True, check=False)
    except FileNotFoundError as exc:
        raise ClipperError(f"« {cmd[0]} » est introuvable : installe ffmpeg.") from exc
    if result.returncode != 0:
        details = result.stderr.decode("utf-8", "replace").strip()[-800:]
        raise ClipperError(f"{cmd[0]} a échoué :\n{details}")
    return result.stdout


def _ratio(value: str | None) -> float:
    try:
        num, _, den = (value or "0").partition("/")
        return float(num) / float(den or 1)
    except (ValueError, ZeroDivisionError):
        return 0.0


def probe(path: str | Path) -> VideoInfo:
    """Lit les caractéristiques d'une vidéo avec ffprobe."""
    data = json.loads(
        run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)])
    )
    streams = data.get("streams", [])
    video = next(
        (
            s
            for s in streams
            if s.get("codec_type") == "video"
            and not s.get("disposition", {}).get("attached_pic")
        ),
        None,
    )
    if video is None:
        raise ClipperError("Ce fichier ne contient pas de piste vidéo.")

    width, height = int(video["width"]), int(video["height"])
    # Pixels non carrés : ffmpeg nous donnera la largeur réellement affichée.
    sar = _ratio((video.get("sample_aspect_ratio") or "1:1").replace(":", "/")) or 1.0
    width = round(width * sar)
    rotation = next(
        (sd["rotation"] for sd in video.get("side_data_list", []) if "rotation" in sd), 0
    )
    if round(abs(float(rotation))) % 180 == 90:
        width, height = height, width

    fps = _ratio(video.get("avg_frame_rate")) or _ratio(video.get("r_frame_rate")) or 30.0
    duration = float(data.get("format", {}).get("duration") or video.get("duration") or 0)
    has_audio = any(s.get("codec_type") == "audio" for s in streams)
    return VideoInfo(width, height, fps, duration, has_audio)
