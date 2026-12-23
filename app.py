"""Interface web mobile-friendly : lien YouTube ou .mp4 -> clips verticaux prêts à poster.

    python app.py                 # lien public (téléphone) + accès local
    python app.py --no-share      # accès local seulement
"""

from __future__ import annotations

import argparse
import os
import queue
import shutil
import threading
import time
from pathlib import Path

import gradio as gr

from downloader import download_youtube
from editor import clip_filename, render_clip
from media import ClipperError, probe
from transcriber import MODELS, transcribe
from viral_brain import find_viral_clips

ROOT = Path(__file__).resolve().parent
OUTPUTS = ROOT / "outputs"
WORK = ROOT / "work"
MAX_CLIPS = 8
LANGUAGES = [
    ("Détection automatique", ""), ("Français", "fr"), ("Anglais", "en"), ("Espagnol", "es"),
    ("Portugais", "pt"), ("Allemand", "de"), ("Italien", "it"), ("Arabe", "ar"),
]

CSS = """
.gradio-container {max-width: 720px !important; margin: 0 auto !important;}
button.primary {min-height: 56px; font-size: 1.15rem !important;}
input, textarea {font-size: 16px !important;}  /* évite le zoom automatique sur iPhone */
"""


def run_pipeline(source, cookies, api_key, n_clips, max_len, model, language, notify):
    """Chaîne complète. `notify(étape, avancement, clip)` transmet la progression."""
    run_id = time.strftime("%Y%m%d-%H%M%S")
    work, out = WORK / run_id, OUTPUTS / run_id
    work.mkdir(parents=True, exist_ok=True)
    out.mkdir(parents=True, exist_ok=True)
    try:
        if source.startswith("file:"):
            video = Path(source[5:])
        else:
            notify("Téléchargement de la vidéo YouTube", 0.0)
            video = download_youtube(
                source, work, cookies, lambda p: notify("Téléchargement de la vidéo YouTube", p)
            )
        probe(video)  # échoue tôt si le fichier n'est pas une vidéo

        notify("Transcription (le premier lancement télécharge le modèle)", 0.0)
        transcript = transcribe(
            video, out / "transcription.json", model, language or None,
            lambda p: notify("Transcription", p),
        )
        notify("Recherche des moments viraux", 0.0)
        clips = find_viral_clips(
            transcript, api_key, n_clips,
            min_len=min(20, max_len / 2), max_len=max_len, json_path=out / "clips.json",
        )
        for i, clip in enumerate(clips, 1):
            step = f"Montage du clip {i}/{len(clips)}"
            notify(step, 0.0)
            path = render_clip(
                video, transcript["words"], clip, out / clip_filename(i, clip),
                lambda p, step=step: notify(step, p),
            )
            notify(step, 1.0, (clip, str(path)))
    finally:
        shutil.rmtree(work, ignore_errors=True)


def _clip_label(clip: dict) -> str:
    return f"{clip['score']}/100 · {clip['title']}"


def _clip_details(clip: dict) -> str:
    teaser = f"\n- **Teaser ajouté au début :** « {clip['teaser']['text']} »" if clip["teaser"] else ""
    return (
        f"### {_clip_label(clip)}\n- **Hook :** {clip['hook']}{teaser}\n"
        f"- **Mots-clés :** {', '.join(clip['keywords'])}\n- **Pourquoi :** {clip['reason']}"
    )


def _view(status: str, done: list, busy: bool):
    """Valeurs de tous les composants de sortie."""
    videos = [
        gr.update(value=done[i][1], label=_clip_label(done[i][0]), visible=True)
        if i < len(done)
        else gr.update(value=None, visible=False)
        for i in range(MAX_CLIPS)
    ]
    return [
        status,
        gr.update(value=[p for _, p in done] or None, visible=bool(done)),
        "\n\n".join(_clip_details(c) for c, _ in done),
        gr.update(interactive=not busy),
        *videos,
    ]


def on_launch(url, upload, api_key, n_clips, max_len, model, language, cookies):
    """Lance le montage dans un fil d'exécution et diffuse la progression."""
    url = (url or "").strip()
    api_key = (api_key or "").strip() or os.environ.get("GEMINI_API_KEY", "")
    if not url and not upload:
        yield _view("⚠️ Colle un lien YouTube ou choisis une vidéo.", [], False)
        return
    if not api_key:
        yield _view("⚠️ Entre ta clé API Gemini gratuite.", [], False)
        return

    events: queue.Queue = queue.Queue()

    def worker():
        try:
            run_pipeline(
                f"file:{upload}" if upload else url, cookies, api_key, int(n_clips),
                float(max_len), model, language, lambda *event: events.put(("step", *event)),
            )
            events.put(("end", None))
        except ClipperError as exc:
            events.put(("end", str(exc)))
        except Exception as exc:  # on affiche plutôt que de laisser l'écran figé
            import traceback

            traceback.print_exc()
            events.put(("end", f"Erreur inattendue : {type(exc).__name__}: {str(exc)[:300]}"))

    threading.Thread(target=worker, daemon=True).start()

    done: list = []
    yield _view("⏳ Démarrage…", done, True)
    while True:
        batch = [events.get()]
        time.sleep(0.5)  # regroupe les événements : moins de données sur mobile
        while not events.empty():
            batch.append(events.get())
        finished, new_clip, status = None, False, ""
        for kind, *payload in batch:
            if kind == "end":
                finished = payload
                break
            step, progress, *clip = payload
            status = f"⏳ **{step}** : {progress:.0%}"
            if clip:
                done.append(clip[0])
                new_clip = True
        if finished is not None:
            error = finished[0]
            text = f"❌ {error}" if error else f"✅ Terminé : {len(done)} clip(s) prêt(s) !"
            yield _view(text, done, False)
            return
        if new_clip:
            yield _view(status, done, True)
        else:
            yield [status] + [gr.skip()] * (MAX_CLIPS + 3)


def recover_last():
    """Retrouve les clips du dernier montage (utile si le téléphone s'est mis en veille)."""
    for folder in sorted(OUTPUTS.glob("*"), reverse=True):
        files = [str(p) for p in sorted(folder.glob("*.mp4"))]
        if files:
            return f"📁 {len(files)} clip(s) retrouvé(s).", gr.update(value=files, visible=True)
    return "Aucun clip terminé pour le moment.", gr.update(visible=False)


def build_ui() -> gr.Blocks:
    with gr.Blocks(title="Mon Clipper IA") as demo:
        gr.Markdown("# 🎬 Mon Clipper IA\nUne longue vidéo → des clips verticaux prêts à poster.")
        url = gr.Textbox(label="Lien YouTube", placeholder="https://youtu.be/…", max_lines=1)
        # gr.File plutôt que gr.Video : pas de conversion ni de prévisualisation lourde.
        upload = gr.File(
            label="… ou une vidéo du téléphone (prioritaire sur le lien)",
            file_types=["video"], type="filepath",
        )
        api_key = gr.Textbox(
            label="Clé API Gemini (gratuite)", type="password", max_lines=1,
            info="À créer sur aistudio.google.com/apikey. Elle n'est jamais enregistrée.",
        )
        n_clips = gr.Slider(1, MAX_CLIPS, value=3, step=1, label="Nombre de clips")
        max_len = gr.Slider(20, 90, value=60, step=5, label="Durée maximale d'un clip (s)")
        with gr.Accordion("Options avancées", open=False):
            model = gr.Dropdown(
                list(MODELS), value="auto", label="Modèle Whisper",
                info="auto = large-v3 sur GPU, medium sur CPU",
            )
            language = gr.Dropdown(LANGUAGES, value="", label="Langue de la vidéo")
            cookies = gr.File(
                label="cookies.txt (si YouTube bloque Colab)", file_types=[".txt"], type="filepath"
            )
        launch = gr.Button("🚀 Créer mes clips", variant="primary")
        status = gr.Markdown()
        videos = [gr.Video(visible=False, height=520) for _ in range(MAX_CLIPS)]
        files = gr.Files(label="⬇️ Télécharger les clips", visible=False, interactive=False)
        details = gr.Markdown()
        recover = gr.Button("🔄 Retrouver mes derniers clips", size="sm")

        launch.click(
            on_launch,
            [url, upload, api_key, n_clips, max_len, model, language, cookies],
            [status, files, details, launch, *videos],
            concurrency_limit=1,  # un seul montage à la fois
            show_progress="hidden",
            api_visibility="private",
        )
        recover.click(recover_last, None, [status, files], api_visibility="private")
    return demo


def main() -> None:
    parser = argparse.ArgumentParser(description="Mon Clipper IA")
    parser.add_argument("--no-share", action="store_true", help="ne pas créer de lien public")
    parser.add_argument("--port", type=int, default=None)
    args = parser.parse_args()
    # Optionnel : protège le lien public (identifiant « clipper »).
    password = os.environ.get("CLIPPER_PASSWORD")
    build_ui().queue().launch(
        share=not args.no_share,
        server_port=args.port,
        css=CSS,
        theme=gr.themes.Soft(),
        auth=("clipper", password) if password else None,
        allowed_paths=[str(OUTPUTS)],
    )


if __name__ == "__main__":
    main()
