# 🎬 Mon Clipper IA

Transforme une longue vidéo (YouTube ou .mp4) en clips verticaux 9:16 prêts pour TikTok, Shorts et
Reels. Gratuit : Whisper et le montage tournent sur ta machine ou sur Google Colab, et l'analyse
utilise le quota gratuit de Google Gemini.

## Sur téléphone, avec Google Colab

1. Crée une clé gratuite sur [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Sur [colab.research.google.com](https://colab.research.google.com), choisis **Ouvrir → GitHub**,
   coche « Inclure les dépôts privés » et ouvre `Lancer_sur_Colab.ipynb`.
3. **Exécution → Modifier le type d'exécution → T4 GPU**.
4. Dépôt privé : crée un [jeton GitHub fine-grained](https://github.com/settings/personal-access-tokens/new)
   limité à ce dépôt (*Contents : Read-only*) et ajoute-le dans les **Secrets** 🔑 de Colab sous le nom
   `GITHUB_TOKEN`.
5. Lance les deux cellules et ouvre le lien `https://….gradio.live`.

## En local

```bash
sudo apt install ffmpeg libegl1 libgles2   # macOS : brew install ffmpeg
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python app.py                              # --no-share pour rester en local
```

Avec une carte NVIDIA, ajoute `pip install nvidia-cublas-cu12`.

## Architecture

| Fichier | Rôle |
|---|---|
| `app.py` | Interface Gradio et enchaînement des étapes |
| `downloader.py` | Téléchargement YouTube (yt-dlp) |
| `transcriber.py` | Transcription au mot près → `transcription.json` |
| `viral_brain.py` | Choix, note, teaser et mots-clés par Gemini → `clips.json` |
| `editor.py` | Silences, suivi du visage, punch-in, sous-titres, rendu |
| `sfx.py` | Bruitages synthétisés (`assets/sfx/`) et mixage |
| `media.py` | Outils ffmpeg partagés |

`transcriber.py`, `viral_brain.py` et `editor.py` s'utilisent aussi seuls (`--help`). Les réglages de
style (zooms, silence, sous-titres, fréquence du jaune, volume des bruitages) sont les constantes en haut de `editor.py`.
Tu peux remplacer `whoosh.wav` et `pop.wav` par tes propres sons (WAV 16 bits, stéréo, 48 kHz).

## Bon à savoir

- **Le lien gradio.live est public** : toute personne qui l'a peut utiliser l'application et
  récupérer tes derniers clips. Définis `CLIPPER_PASSWORD` pour le protéger (identifiant `clipper`).
- **YouTube bloque souvent les serveurs de Colab.** Fournis alors un `cookies.txt` (options
  avancées) ou uploade la vidéo. Ces cookies donnent accès à ton compte : utilise un compte secondaire.
- **Écran en veille ?** Le montage continue ; « Retrouver mes derniers clips » les affiche ensuite.
- Colab efface tout à la fin de la session : télécharge tes clips.
- N'utilise que des vidéos dont tu as les droits.

Police [Anton](https://fonts.google.com/specimen/Anton) sous licence OFL (`fonts/OFL.txt`).

Un jeu de conduite en monde ouvert, indépendant du clipper, se trouve dans [`jeu/`](jeu/README.md).
