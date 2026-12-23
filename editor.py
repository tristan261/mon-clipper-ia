"""Moteur de montage : 9:16 suivi du visage, jump cuts, punch-in et sous-titres animés.

Déroulé pour chaque clip :
  1. build_segments  : on retire les silences -> liste de morceaux de la source à garder ;
  2. mark_highlights : choix des mots en jaune (zoom + pop + bruitage) ;
  3. track_faces     : trajectoire de caméra, lissée plan par plan ;
  4. build_ass       : sous-titres calés sur la nouvelle chronologie ;
  5. render_clip     : ffmpeg décode, Python recadre et zoome, ffmpeg incruste et encode.

Utilisable seul :  python editor.py video.mp4 transcription.json clips.json -o outputs
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import tempfile
import urllib.request
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Callable, Iterator

import cv2
import numpy as np

import sfx
from media import ClipperError, VideoInfo, probe, run
from viral_brain import STOPWORDS, normalize

ROOT = Path(__file__).resolve().parent
FONT_FILE = ROOT / "fonts" / "Anton-Regular.ttf"
FONT_NAME = "Anton"
FACE_MODEL = ROOT / "models" / "blaze_face_short_range.tflite"
FACE_MODEL_URL = (
    "https://storage.googleapis.com/mediapipe-models/face_detector/"
    "blaze_face_short_range/float16/latest/blaze_face_short_range.tflite"
)

OUT_W, OUT_H = 1080, 1920
MAX_FPS = 30
AUDIO_RATE = 48000

MAX_SILENCE = 0.25  # au-delà, le silence est coupé
CUT_PADDING = 0.06  # air conservé de chaque côté d'une coupe (s)
MIN_SEGMENT = 0.12  # pas de morceau plus court que ça

SLOW_ZOOM = 1.06  # zoom lent 100 % -> 106 % sur chaque morceau
SLOW_ZOOM_MIN = 3.0  # un morceau très court ne parcourt qu'une partie du zoom : il reste lent
PUNCH_ZOOM = 1.14  # punch-in 114 %
PUNCH_IN, PUNCH_HOLD, PUNCH_OUT = 0.10, 0.70, 0.22

HIGHLIGHT_EVERY = 3.5  # jamais plus de 3,5 s de parole sans mot en jaune
SFX_DB = -18  # niveau des bruitages par rapport à la voix
WHOOSH_SPACING = 3.0  # évite un whoosh à chaque coupe quand elles s'enchaînent
POP_SPACING = 0.35

MAX_WORDS = 3  # mots affichés en même temps
MAX_CHARS = 18
FONT_SIZE = 118
MARGIN_V = 520  # au-dessus des boutons et de la légende TikTok
YELLOW = "&H00E5FF&"  # ASS s'écrit en BGR : jaune vif #FFE500
WHITE = "&HFFFFFF&"


@dataclass(frozen=True)
class Segment:
    """Morceau de source conservé, exprimé en images entières pour éviter toute dérive."""

    part: int  # 0 = teaser (s'il existe), puis le clip
    first: int  # première image, relative au début de la partie
    count: int
    out_first: int  # position dans le clip final


# --------------------------------------------------------------------------- 1. silences


def read_audio(video: str | Path, start: float, duration: float) -> np.ndarray:
    """Audio stéréo 48 kHz (échantillons, 2), complété à la durée demandée."""
    raw = run(
        ["ffmpeg", "-v", "error", "-ss", f"{start:.6f}", "-t", f"{duration:.6f}", "-i", str(video),
         "-map", "0:a:0", "-af", "aresample=async=1:first_pts=0",
         "-ac", "2", "-ar", str(AUDIO_RATE), "-f", "s16le", "-"]
    )
    audio = np.frombuffer(raw, dtype=np.int16).reshape(-1, 2)
    wanted = round(duration * AUDIO_RATE)
    if len(audio) < wanted:
        audio = np.vstack([audio, np.zeros((wanted - len(audio), 2), np.int16)])
    return audio[:wanted]


def _quiet_ranges(audio: np.ndarray) -> list[tuple[float, float]]:
    """Plages quasi muettes, avec un seuil relatif au niveau de la voix."""
    hop = AUDIO_RATE // 50  # fenêtres de 20 ms
    n = len(audio) // hop
    if n == 0:
        return []
    mono = audio[: n * hop].astype(np.float32).mean(axis=1).reshape(n, hop)
    level = 20 * np.log10(np.sqrt((mono**2).mean(axis=1)) / 32768 + 1e-7)
    quiet = level < max(np.percentile(level, 90) - 32, -60)
    edges = np.flatnonzero(np.diff(np.r_[False, quiet, False].astype(np.int8)))
    return [(a / 50, b / 50) for a, b in zip(edges[::2], edges[1::2], strict=True)]


def find_silences(words: list[dict], audio: np.ndarray, duration: float) -> list[tuple[float, float]]:
    """Silences de plus de MAX_SILENCE : trous entre les mots + passages réellement muets.

    Whisper étire parfois un mot sur le silence qui suit : croiser les deux sources permet de
    couper aussi ces silences-là.
    """
    gaps, cursor = [], 0.0
    for w in words:
        gaps.append((cursor, w["start"]))
        cursor = max(cursor, w["end"])
    gaps.append((cursor, duration))

    merged: list[list[float]] = []
    for a, b in sorted(g for g in gaps + _quiet_ranges(audio) if g[1] - g[0] > MAX_SILENCE):
        if merged and a <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], b)
        else:
            merged.append([a, b])
    return [(a, b) for a, b in merged]


def build_segments(
    silences: list[tuple[float, float]], duration: float, fps: float, part: int, out_first: int
) -> list[Segment]:
    """Complément des silences, arrondi à l'image."""
    keep, cursor = [], 0.0
    for a, b in silences:
        # Au bord du clip il n'y a pas de voix à protéger : on coupe à ras.
        cut_from = 0.0 if a <= 0 else a + CUT_PADDING
        cut_to = duration if b >= duration else b - CUT_PADDING
        keep.append((cursor, cut_from))
        cursor = cut_to
    keep.append((cursor, duration))

    segments = []
    for a, b in keep:
        if b - a < MIN_SEGMENT:
            continue
        first, last = round(a * fps), round(b * fps)
        segments.append(Segment(part, first, last - first, out_first))
        out_first += last - first
    return segments


def cut_audio(audio: np.ndarray, segments: list[Segment], fps: float) -> np.ndarray:
    """Assemble l'audio des segments, avec un micro-fondu anti-clic à chaque coupe."""
    pieces = []
    for s in segments:
        a = round(s.first / fps * AUDIO_RATE)
        # Longueur calculée sur la position finale : aucune erreur d'arrondi ne s'accumule.
        size = round((s.out_first + s.count) / fps * AUDIO_RATE) - round(
            s.out_first / fps * AUDIO_RATE
        )
        piece = np.zeros((size, 2), np.float32)
        chunk = audio[a : a + size]
        piece[: len(chunk)] = chunk
        fade = min(AUDIO_RATE // 200, size // 2)  # 5 ms
        ramp = np.linspace(0, 1, fade, dtype=np.float32)[:, None]
        piece[:fade] *= ramp
        piece[size - fade :] *= ramp[::-1]
        pieces.append(piece)
    return np.concatenate(pieces).astype(np.int16)


def remap_words(words: list[dict], segments: list[Segment], fps: float) -> list[dict]:
    """Replace les mots d'une partie sur la chronologie du clip monté."""
    result = []
    for w in words:
        best, best_overlap = None, 0.0
        for s in segments:
            a, b = s.first / fps, (s.first + s.count) / fps
            overlap = min(b, w["end"]) - max(a, w["start"])
            if overlap > best_overlap:
                best, best_overlap = s, overlap
        if best is None:
            continue
        a, b = best.first / fps, (best.first + best.count) / fps
        shift = best.out_first / fps - a
        result.append(
            {
                "word": w["word"],
                "start": max(a, w["start"]) + shift,
                "end": min(b, w["end"]) + shift,
                "part": best.part,
            }
        )
    return result


# --------------------------------------------------------------------------- 2. visage


def read_frames(
    video: str | Path, start: float, n_frames: int, fps: float, width: int, height: int
) -> Iterator[np.ndarray]:
    """Décode n_frames images BGR à cadence fixe (la dernière est répétée si besoin)."""
    cmd = [
        "ffmpeg", "-v", "error", "-ss", f"{start:.6f}", "-i", str(video), "-map", "0:v:0", "-an",
        "-vf", f"fps={fps:.6f}:start_time=0,scale={width}:{height}:flags=bicubic",
        "-frames:v", str(n_frames), "-pix_fmt", "bgr24", "-f", "rawvideo", "-",
    ]
    size = width * height * 3
    frame = None
    with subprocess.Popen(
        cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, bufsize=size
    ) as proc:
        try:
            for _ in range(n_frames):
                data = proc.stdout.read(size)
                if len(data) == size:
                    frame = np.frombuffer(data, np.uint8).reshape(height, width, 3)
                elif frame is None:
                    raise ClipperError("Impossible de lire les images de ce passage.")
                yield frame
        finally:
            proc.kill()


def _tiles(width: int, height: int, side: int) -> list[tuple[int, int, int, int]]:
    """Tuiles carrées qui se recouvrent et couvrent toute l'image."""

    def offsets(length: int) -> list[int]:
        span = length - side
        steps = int(np.ceil(span / (side * 0.6)))
        return [round(span * i / steps) for i in range(steps + 1)] if steps else [0]

    return [(x, y, side, side) for y in offsets(height) for x in offsets(width)]


def _face_detector():
    import mediapipe as mp
    from mediapipe.tasks import python as mp_tasks
    from mediapipe.tasks.python import vision

    if not FACE_MODEL.exists():
        FACE_MODEL.parent.mkdir(parents=True, exist_ok=True)
        tmp = FACE_MODEL.with_suffix(".part")
        try:
            urllib.request.urlretrieve(FACE_MODEL_URL, tmp)
        except OSError as exc:
            raise ClipperError("Téléchargement du modèle de détection de visage impossible.") from exc
        tmp.replace(FACE_MODEL)
    options = vision.FaceDetectorOptions(
        base_options=mp_tasks.BaseOptions(model_asset_path=str(FACE_MODEL)),
        min_detection_confidence=0.55,
    )
    try:
        detector = vision.FaceDetector.create_from_options(options)
    except OSError as exc:  # bibliothèques système absentes
        raise ClipperError(
            f"mediapipe ne démarre pas ({exc}). Sous Linux : apt install libegl1 libgles2"
        ) from exc

    def scan(frame: np.ndarray, tiles) -> list[tuple[float, float, float]]:
        h, w = frame.shape[:2]
        faces = []
        for x, y, tw, th in tiles:
            tile = np.ascontiguousarray(frame[y : y + th, x : x + tw, ::-1])
            found = detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=tile))
            for d in found.detections:
                b = d.bounding_box
                faces.append(
                    (
                        (x + b.origin_x + b.width / 2) / w,
                        (y + b.origin_y + b.height / 2) / h,
                        b.width / w,
                    )
                )
        return faces

    def detect(frame: np.ndarray) -> list[tuple[float, float, float]]:
        """Visages (centre x, centre y, largeur), en fractions de l'image.

        Le modèle voit en 128x128 : on lui montre l'image entière puis des tuiles, pour que
        les visages éloignés (plan large, facecam) soient assez grands pour être reconnus.
        """
        h, w = frame.shape[:2]
        side = min(h, w)
        return scan(frame, [(0, 0, w, h), *_tiles(w, h, round(side * 2 / 3))]) or scan(
            frame, _tiles(w, h, side // 2)
        )

    return detector, detect


def _choose_face(faces, previous):
    """Le plus grand visage, avec une prime à celui déjà suivi pour ne pas osciller."""

    def weight(face):
        near = previous is not None and abs(face[0] - previous[0]) < max(face[2], 0.06)
        return face[2] * (1.6 if near else 1.0)

    return max(faces, key=weight)


def _smooth_shot(points: list[tuple[int, float, float]], length: int, fps: float) -> np.ndarray:
    """Trajectoire (length, 2) d'un plan : interpolation, médiane, puis lissage gaussien."""
    if not points:
        return np.full((length, 2), np.nan)
    data = np.array(points, dtype=np.float64)
    path = np.empty((length, 2))
    for axis in (0, 1):
        values = data[:, axis + 1]
        padded = np.pad(values, 2, mode="edge")
        values = np.median(np.lib.stride_tricks.sliding_window_view(padded, 5), axis=1)
        if np.ptp(values) < 0.035:  # visage presque immobile : caméra fixe
            path[:, axis] = np.median(values)
            continue
        line = np.interp(np.arange(length), data[:, 0], values)
        sigma = 0.35 * fps
        radius = int(3 * sigma)
        kernel = np.exp(-0.5 * (np.arange(-radius, radius + 1) / sigma) ** 2)
        path[:, axis] = np.convolve(
            np.pad(line, radius, mode="edge"), kernel / kernel.sum(), mode="valid"
        )
    return path


def track_faces(
    video: str | Path, start: float, n_frames: int, fps: float, info: VideoInfo
) -> np.ndarray:
    """Centre du visage principal pour chaque image, en fractions de l'image (n_frames, 2)."""
    scale = min(1.0, 960 / max(info.width, info.height))
    width, height = _even(info.width * scale), _even(info.height * scale)
    step = max(1, round(fps / 6))  # ~6 détections par seconde

    path = np.empty((n_frames, 2))
    points: list[tuple[int, float, float]] = []
    shot_start, previous, last_hist = 0, None, None
    detector, detect = _face_detector()
    with detector:
        for i, frame in enumerate(read_frames(video, start, n_frames, fps, width, height)):
            small = cv2.resize(frame, (64, 36), interpolation=cv2.INTER_AREA)
            hist = cv2.calcHist([small], [0, 1, 2], None, [8, 8, 8], [0, 256] * 3)
            cv2.normalize(hist, hist, 1.0, norm_type=cv2.NORM_L1)
            # Changement de plan : on repart de zéro pour ne pas « glisser » entre deux caméras.
            if last_hist is not None and (
                cv2.compareHist(last_hist, hist, cv2.HISTCMP_BHATTACHARYYA) > 0.45
            ):
                path[shot_start:i] = _smooth_shot(points, i - shot_start, fps)
                shot_start, previous, points = i, None, []
            last_hist = hist
            if (i - shot_start) % step == 0:
                faces = detect(frame)
                if faces:
                    previous = _choose_face(faces, previous)
                    points.append((i - shot_start, previous[0], previous[1]))
    path[shot_start:] = _smooth_shot(points, n_frames - shot_start, fps)
    path[np.isnan(path[:, 0])] = (0.5, 0.45)  # plan sans visage : cadre centré
    return path


# --------------------------------------------------------------------------- punch-in


def punch_curve(keyword_times: list[float], n_frames: int, fps: float) -> np.ndarray:
    """Facteur de zoom par image : attaque rapide, maintien, retour souple."""
    t = np.arange(n_frames) / fps
    zoom = np.zeros(n_frames)
    for k in keyword_times:
        dt = t - k
        rise = np.clip(dt / PUNCH_IN, 0, 1)
        fall = np.clip((dt - PUNCH_IN - PUNCH_HOLD) / PUNCH_OUT, 0, 1)
        ease = (1 - (1 - rise) ** 3) * (1 - fall * fall * (3 - 2 * fall))
        zoom = np.maximum(zoom, ease)  # deux mots-clés proches : un seul zoom maintenu
    return 1 + (PUNCH_ZOOM - 1) * zoom


def slow_zoom_curve(segments: list[Segment], fps: float) -> np.ndarray:
    """Zoom avant continu, qui repart de 100 % à chaque coupe."""
    curves = []
    for s in segments:
        length = max(s.count, SLOW_ZOOM_MIN * fps)
        curves.append(1 + (SLOW_ZOOM - 1) * np.arange(s.count) / length)
    return np.concatenate(curves)


def crop_frame(frame: np.ndarray, center: np.ndarray, zoom: float) -> np.ndarray:
    """Recadre en 9:16 autour du visage, en précision sous-pixel (pas de tremblement)."""
    h, w = frame.shape[:2]
    base_w = min(w, h * OUT_W / OUT_H)
    crop_w = base_w / zoom
    crop_h = crop_w * OUT_H / OUT_W
    x = np.clip(center[0] * w - crop_w / 2, 0, w - crop_w)
    y = np.clip(center[1] * h - crop_h * 0.40, 0, h - crop_h)  # visage un peu au-dessus du centre
    s = OUT_W / crop_w
    # Alignement des centres de pixels.
    matrix = np.array([[s, 0, (0.5 - x) * s - 0.5], [0, s, (0.5 - y) * s - 0.5]])
    return cv2.warpAffine(
        frame, matrix, (OUT_W, OUT_H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE
    )


# --------------------------------------------------------------------------- 3. sous-titres


@lru_cache(maxsize=1)
def _font():
    from PIL import ImageFont

    return ImageFont.truetype(str(FONT_FILE), 100)


def _ass_time(t: float) -> str:
    cs = max(0, round(t * 100))
    return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"


def _display(word: str) -> str:
    """Texte affiché : majuscules, sans ponctuation faible ni caractères spéciaux ASS."""
    word = re.sub(r"[{}\\\n]", "", word).strip(" .,;:…\"«»()-–")
    return word.upper()


def mark_highlights(words: list[dict], keywords: set[str]) -> None:
    """Marque « hot » les mots en jaune : les mots-clés, plus des renforts entre eux.

    Un clip peut n'avoir que 5 mots-clés pour 60 s : on complète avec les mots les plus
    forts (chiffres, mots longs) pour relancer l'œil toutes les HIGHLIGHT_EVERY secondes.
    """
    for w in words:
        w["hot"] = normalize(w["word"]) in keywords

    def strength(w: dict) -> tuple:
        key = normalize(w["word"])
        is_strong = any(c.isdigit() for c in key) or (len(key) > 3 and key not in STOPWORDS)
        return is_strong, any(c.isdigit() for c in key), len(key)

    last = words[0]["start"] if words else 0.0
    i = 0
    while i < len(words):
        w = words[i]
        if w["hot"]:
            last = w["start"]
        elif w["start"] - last > HIGHLIGHT_EVERY or (
            i + 1 < len(words) and words[i + 1]["start"] - last > HIGHLIGHT_EVERY
        ):
            # Meilleur mot de la fenêtre, sans coller au précédent mot en jaune.
            window = [x for x in words[: i + 1] if x["start"] >= last + 1.2 and _display(x["word"])]
            best = max(window or [w], key=strength)
            best["hot"] = True
            last = best["start"]
            i = words.index(best)
        i += 1


def spaced(times: list[float], gap: float) -> list[float]:
    """Retire les instants trop proches du précédent."""
    kept: list[float] = []
    for t in sorted(times):
        if not kept or t - kept[-1] >= gap:
            kept.append(t)
    return kept


def sound_events(
    words: list[dict], segments: list[Segment], fps: float
) -> list[tuple[str, float]]:
    """Whoosh sur les coupes (le passage teaser -> clip est prioritaire), pop sur le jaune."""
    cuts = list(zip(segments, segments[1:], strict=False))
    main = [b.out_first / fps for a, b in cuts if a.part != b.part]
    others = [
        b.out_first / fps
        for a, b in cuts
        if a.part == b.part and all(abs(b.out_first / fps - m) >= WHOOSH_SPACING for m in main)
    ]
    whooshes = main + spaced(others, WHOOSH_SPACING)
    pops = spaced([w["start"] for w in words if w["hot"]], POP_SPACING)
    return [("whoosh", t) for t in whooshes] + [("pop", t) for t in pops]


def group_words(words: list[dict]) -> list[list[dict]]:
    """Groupes de 3 mots max, coupés aux fins de phrase, aux pauses et aux changements de partie."""
    groups: list[list[dict]] = []
    for w in words:
        if not _display(w["word"]):
            continue
        last = groups[-1] if groups else None
        if (
            last is None
            or len(last) >= MAX_WORDS
            or last[-1]["part"] != w["part"]
            or w["start"] - last[-1]["end"] > 0.4
            or last[-1]["word"].rstrip("\"»)")[-1:] in ".!?…,;:"
            or sum(len(_display(x["word"])) + 1 for x in last) + len(_display(w["word"])) > MAX_CHARS
        ):
            groups.append([w])
        else:
            last.append(w)
    return groups


def build_ass(words: list[dict], duration: float) -> str:
    """Sous-titres .ass : chaque groupe surgit en « pop », les mots en jaune rebondissent."""
    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {OUT_W}
PlayResY: {OUT_H}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Pop,{FONT_NAME},{FONT_SIZE},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,1,0,1,10,3,2,40,40,{MARGIN_V},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    groups = group_words(words)
    lines = []
    for i, group in enumerate(groups):
        start = group[0]["start"]
        next_start = groups[i + 1][0]["start"] if i + 1 < len(groups) else duration
        # Reste affiché jusqu'au groupe suivant si la pause est courte : pas de clignotement.
        end = min(next_start, group[-1]["end"] + 0.35)
        if round(end * 100) <= round(start * 100):
            continue

        text = " ".join(_display(w["word"]) for w in group)
        # Marge pour le contour et le rebond des mots-clés (1,2x).
        room = (OUT_W - 100) / 1.2
        size = min(FONT_SIZE, int(room / max(1.0, _font().getlength(text) / 100)))
        parts = [f"{{\\fs{size}\\fad(20,0)}}"]
        for w in group:
            t0 = max(0, round((w["start"] - start) * 1000))
            # Pop du groupe : 65 % -> 108 % -> 100 % en 130 ms.
            pop = (
                "\\fscx65\\fscy65\\t(0,70,\\fscx108\\fscy108)\\t(70,130,\\fscx100\\fscy100)"
            )
            if w["hot"]:
                t0 = max(t0, 130)  # après le pop du groupe
                tags = (
                    f"\\c{YELLOW}{pop}"
                    f"\\t({t0},{t0 + 70},\\fscx120\\fscy120)"
                    f"\\t({t0 + 70},{t0 + 180},\\fscx107\\fscy107)"
                )
            else:
                tags = f"\\c{WHITE}{pop}"
            parts.append(f"{{{tags}}}{_display(w['word'])} ")
        lines.append(
            f"Dialogue: 0,{_ass_time(start)},{_ass_time(end)},Pop,,0,0,0,,{''.join(parts).rstrip()}"
        )
    return header + "\n".join(lines) + "\n"


# --------------------------------------------------------------------------- 4. rendu


def _even(value: float) -> int:
    return max(2, round(value / 2) * 2)


@lru_cache(maxsize=1)
def _video_encoder() -> tuple[str, ...]:
    """NVENC si le GPU le permet (beaucoup plus rapide), sinon x264."""
    nvenc = ("-c:v", "h264_nvenc", "-preset", "p5", "-rc", "vbr", "-cq", "21", "-b:v", "0")
    test = ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=s=640x640:d=0.2", *nvenc,
            "-f", "null", "-"]
    if subprocess.run(test, capture_output=True, check=False).returncode == 0:
        return nvenc
    return ("-c:v", "libx264", "-preset", "veryfast", "-crf", "19")


def render_clip(
    video: str | Path,
    words: list[dict],
    clip: dict,
    out_path: str | Path,
    on_progress: Callable[[float], None] | None = None,
) -> Path:
    """Monte un clip complet et renvoie le chemin du .mp4 final."""
    info = probe(video)
    fps = min(info.fps, MAX_FPS)
    keywords = {normalize(k) for k in clip["keywords"]} - {""}

    # Parties de la source, dans l'ordre du montage : teaser éventuel, puis le clip.
    bounds = [(clip["start"], clip["end"])]
    if clip.get("teaser"):
        bounds.insert(0, (clip["teaser"]["start"], clip["teaser"]["end"]))

    parts, out_words, audio_pieces, total = [], [], [], 0
    for index, (a, b) in enumerate(bounds):
        # Marge pour ne pas mordre sur la première et la dernière syllabe (Whisper est souvent
        # un peu court), sans empiéter sur les mots voisins.
        before = max((w["end"] for w in words if w["end"] <= a + 0.01), default=0.0)
        after = min((w["start"] for w in words if w["start"] >= b - 0.01), default=info.duration)
        start = max(0.0, a - 0.12, min(before, a))
        end = max(b, min(b + 0.22, after, info.duration or b + 0.22))
        n_source = max(1, round((end - start) * fps))
        length = n_source / fps

        local = [
            {**w, "start": max(0.0, w["start"] - start), "end": min(length, w["end"] - start)}
            for w in words
            if w["start"] >= a - 0.01 and w["end"] <= b + 0.01
        ]
        audio = read_audio(video, start, length)
        segments = build_segments(find_silences(local, audio, length), length, fps, index, total)
        if not segments:
            continue
        total = segments[-1].out_first + segments[-1].count
        audio_pieces.append(cut_audio(audio, segments, fps))
        out_words += remap_words(local, segments, fps)
        parts.append((start, segments))
    if not parts:
        raise ClipperError("Ce passage ne contient que du silence.")

    mark_highlights(out_words, keywords)
    timeline = [s for _, segments in parts for s in segments]
    zoom = slow_zoom_curve(timeline, fps) * punch_curve(
        [w["start"] for w in out_words if w["hot"]], total, fps
    )
    audio = sfx.mix(
        np.concatenate(audio_pieces), sound_events(out_words, timeline, fps), SFX_DB
    )

    # Résolution de travail : inutile de décoder de la 4K pour sortir du 1080x1920.
    scale = min(1.0, 1440 / info.height) if info.width > info.height else min(1.0, 1440 / info.width)
    width, height = _even(info.width * scale), _even(info.height * scale)

    out_path = Path(out_path).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp_name:
        # ffmpeg tourne dans ce dossier : des noms simples évitent tout échappement de chemins.
        tmp = Path(tmp_name)
        shutil.copy(FONT_FILE, tmp / FONT_FILE.name)
        (tmp / "subs.ass").write_text(build_ass(out_words, total / fps), encoding="utf-8")
        (tmp / "audio.raw").write_bytes(audio.tobytes())
        cmd = [
            "ffmpeg", "-y", "-v", "error",
            "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{OUT_W}x{OUT_H}", "-r", f"{fps:.6f}",
            "-i", "-",
            "-f", "s16le", "-ar", str(AUDIO_RATE), "-ac", "2", "-i", "audio.raw",
            "-vf", "ass=subs.ass:fontsdir=.,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
            *_video_encoder(),
            "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
            "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "out.mp4",
        ]
        with open(tmp / "ffmpeg.log", "w+b") as log:
            encoder = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=log, cwd=tmp)
            try:
                written = 0
                for start, segments in parts:
                    n_source = segments[-1].first + segments[-1].count
                    path = track_faces(video, start, n_source, fps, info)
                    wanted = np.zeros(n_source, bool)
                    for s in segments:
                        wanted[s.first : s.first + s.count] = True
                    frames = read_frames(video, start, n_source, fps, width, height)
                    for i, frame in enumerate(frames):
                        if not wanted[i]:
                            continue
                        encoder.stdin.write(crop_frame(frame, path[i], zoom[written]).tobytes())
                        written += 1
                        if on_progress and written % 15 == 0:
                            on_progress(written / total)
                encoder.stdin.close()
                code = encoder.wait()
            except BrokenPipeError:
                code = encoder.wait() or 1
            except BaseException:
                encoder.kill()
                encoder.wait()
                raise
            if code != 0:
                log.seek(0)
                details = log.read().decode("utf-8", "replace")[-800:]
                raise ClipperError(f"L'encodage du clip a échoué :\n{details}")
        shutil.move(tmp / "out.mp4", out_path)
    if on_progress:
        on_progress(1.0)
    return out_path


def clip_filename(index: int, clip: dict) -> str:
    slug = re.sub(r"[^\w]+", "-", clip["title"], flags=re.UNICODE).strip("-_")[:50].strip("-_")
    return f"{index:02d}_score{clip['score']}_{slug or 'clip'}.mp4"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Monte les clips verticaux.")
    parser.add_argument("video")
    parser.add_argument("transcription")
    parser.add_argument("clips")
    parser.add_argument("-o", "--output", default="outputs")
    args = parser.parse_args()
    all_words = json.loads(Path(args.transcription).read_text(encoding="utf-8"))["words"]
    all_clips = json.loads(Path(args.clips).read_text(encoding="utf-8"))["clips"]
    for n, item in enumerate(all_clips, 1):
        print(render_clip(args.video, all_words, item, Path(args.output) / clip_filename(n, item)))
