"""Genera los íconos PNG de la app. Uso: python -I herramientas/iconos.py <carpeta icons>"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FUENTE = r"C:\Windows\Fonts\segoeuib.ttf"


def icono(tam: int, escala_glifo: float = 1.0) -> Image.Image:
    base = 1024
    img = Image.new("RGB", (base, base))
    d = ImageDraw.Draw(img)
    # Degradado diagonal verde
    a, b = (0x1A, 0x5F, 0x4F), (0x3F, 0xA3, 0x82)
    for y in range(base):
        for x in range(0, base, 8):
            t = (x + y) / (2 * base)
            c = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
            d.line([(x, y), (x + 8, y)], fill=c)
    # Moneda con sombra suave
    r = int(300 * escala_glifo)
    cx, cy = base // 2, base // 2 + 10
    sombra = Image.new("L", (base, base), 0)
    ImageDraw.Draw(sombra).ellipse([cx - r, cy - r + 24, cx + r, cy + r + 24], fill=90)
    sombra = sombra.filter(ImageFilter.GaussianBlur(28))
    img.paste((10, 40, 32), (0, 0), sombra)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 250, 238))
    r2 = int(r * 0.84)
    d.ellipse([cx - r2, cy - r2, cx + r2, cy + r2], outline=(232, 196, 108), width=int(14 * escala_glifo))
    f = ImageFont.truetype(FUENTE, int(400 * escala_glifo))
    d.text((cx, cy + 6), "$", font=f, fill=(31, 111, 92), anchor="mm")
    return img.resize((tam, tam), Image.LANCZOS)


def main(destino: str) -> None:
    out = Path(destino)
    out.mkdir(parents=True, exist_ok=True)
    icono(192).save(out / "icono-192.png", optimize=True)
    icono(512).save(out / "icono-512.png", optimize=True)
    icono(180).save(out / "apple-touch-icon.png", optimize=True)
    icono(512, 0.78).save(out / "icono-maskable-512.png", optimize=True)
    print("ok", sorted(p.name for p in out.iterdir()))


if __name__ == "__main__":
    main(sys.argv[1])
