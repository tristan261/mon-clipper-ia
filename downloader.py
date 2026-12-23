"""Téléchargement d'une vidéo YouTube avec yt-dlp."""

from __future__ import annotations

from pathlib import Path
from typing import Callable
from urllib.parse import urlparse

from media import ClipperError

ALLOWED_HOSTS = ("youtube.com", "youtu.be", "youtube-nocookie.com")


def check_url(url: str) -> str:
    """Vérifie que le lien est bien un lien YouTube et le renvoie nettoyé."""
    url = url.strip()
    if "://" not in url:
        url = "https://" + url
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    if parsed.scheme not in ("http", "https") or not any(
        host == h or host.endswith("." + h) for h in ALLOWED_HOSTS
    ):
        raise ClipperError("Ce lien n'est pas un lien YouTube valide.")
    return url


def download_youtube(
    url: str,
    out_dir: str | Path,
    cookies: str | Path | None = None,
    on_progress: Callable[[float], None] | None = None,
) -> Path:
    """Télécharge la vidéo (1080p max) en .mp4 et renvoie son chemin."""
    from yt_dlp import YoutubeDL
    from yt_dlp.utils import DownloadError

    url = check_url(url)
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    def hook(status: dict) -> None:
        total = status.get("total_bytes") or status.get("total_bytes_estimate")
        if on_progress and status.get("status") == "downloading" and total:
            on_progress(min(1.0, status.get("downloaded_bytes", 0) / total))

    options = {
        "format": (
            "bv*[height<=1080][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=1080]+ba/b[height<=1080]/b"
        ),
        "merge_output_format": "mp4",
        "outtmpl": str(out_dir / "source.%(ext)s"),
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "retries": 5,
        "progress_hooks": [hook],
        "js_runtimes": {"deno": {}, "node": {}},
    }
    if cookies:
        options["cookiefile"] = str(cookies)

    try:
        with YoutubeDL(options) as ydl:
            info = ydl.extract_info(url, download=True)
    except DownloadError as exc:
        message = str(exc)
        if "not a bot" in message or "Sign in" in message or "429" in message:
            raise ClipperError(
                "YouTube bloque ce serveur (fréquent sur Colab). Solutions : ajoute un fichier "
                "cookies.txt dans les options avancées, ou uploade directement le .mp4."
            ) from exc
        raise ClipperError(f"Téléchargement YouTube impossible : {message[:400]}") from exc

    downloads = (info or {}).get("requested_downloads") or []
    if downloads and Path(downloads[0].get("filepath", "")).is_file():
        return Path(downloads[0]["filepath"])
    found = [p for p in out_dir.glob("source.*") if p.suffix in (".mp4", ".mkv", ".webm")]
    if not found:
        raise ClipperError("Le téléchargement n'a produit aucun fichier vidéo.")
    return found[0]
