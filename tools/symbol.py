"""Erzeugt build/icon.ico: zwei gefächerte Karten auf dunkler Spielmatte. Aufruf: python tools/symbol.py"""
from pathlib import Path
from PIL import Image, ImageDraw

G = 1024


def karte(farbe, rand, winkel, versatz):
    ebene = Image.new("RGBA", (G, G), (0, 0, 0, 0))
    z = ImageDraw.Draw(ebene)
    b, h = 400, 560
    x, y = (G - b) // 2, (G - h) // 2
    z.rounded_rectangle((x, y, x + b, y + h), 44, fill=rand)
    z.rounded_rectangle((x + 34, y + 34, x + b - 34, y + h - 34), 22, fill=farbe)
    z.rounded_rectangle((x + 62, y + 84, x + b - 62, y + 300), 12, fill=rand)
    return ebene.rotate(winkel, resample=Image.Resampling.BICUBIC, center=(G // 2, G // 2 + 260)).transform(
        (G, G), Image.Transform.AFFINE, (1, 0, -versatz, 0, 1, 0)
    )


bild = Image.new("RGBA", (G, G), (0, 0, 0, 0))
ImageDraw.Draw(bild).rounded_rectangle((0, 0, G - 1, G - 1), 210, fill="#1a2d31")
for k in (karte("#5fa8a0", "#0b1213", 16, -70), karte("#ec7f3c", "#0b1213", -10, 80)):
    bild.alpha_composite(k)
ziel = Path(__file__).resolve().parent.parent / "build" / "icon.ico"
ziel.parent.mkdir(exist_ok=True)
bild.save(ziel, sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
print(ziel)
