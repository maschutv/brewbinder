"""Erzeugt build/icon.ico und ui/symbol.png aus den Maskottchenbildern in build/. Aufruf: python tools/symbol.py

build/symbol.png ist die große Fassung mit Gürtel, build/symbol-klein.png die kompakte mit größerem Gesicht:
Sie bleibt auch in der Taskleiste erkennbar und steht in der App neben dem Namen.
"""
from pathlib import Path

from PIL import Image

ordner = Path(__file__).resolve().parent.parent
gross = Image.open(ordner / "build" / "symbol.png").convert("RGBA")
klein = Image.open(ordner / "build" / "symbol-klein.png").convert("RGBA")
stufen = [(klein if g <= 64 else gross).resize((g, g), Image.LANCZOS) for g in (256, 128, 64, 48, 40, 32, 24, 20, 16)]
stufen[0].save(ordner / "build" / "icon.ico", sizes=[s.size for s in stufen], append_images=stufen[1:])
klein.resize((144, 144), Image.LANCZOS).save(ordner / "ui" / "symbol.png", optimize=True)
