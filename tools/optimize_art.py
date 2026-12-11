"""Trim transparent margins, downscale, and compress every sprite for mobile."""
from PIL import Image
import os
import glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "art", "build")
os.makedirs(OUT, exist_ok=True)


def trim_and_fit(src, dst, max_side, pad=8):
    im = Image.open(src).convert("RGBA")
    alpha_bbox = im.split()[3].getbbox()
    if alpha_bbox:
        im = im.crop(alpha_bbox)
    w, h = im.size
    scale = (max_side - pad * 2) / max(w, h)
    im = im.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.LANCZOS)
    # pad back so nothing clips at the edges
    canvas = Image.new("RGBA", (im.size[0] + pad * 2, im.size[1] + pad * 2), (0, 0, 0, 0))
    canvas.paste(im, (pad, pad), im)
    canvas.save(dst, optimize=True)
    return canvas.size, os.path.getsize(dst)


for src in sorted(glob.glob(os.path.join(ROOT, "art", "sprites", "*.png"))):
    name = os.path.basename(src)
    size, b = trim_and_fit(src, os.path.join(OUT, name), 400)
    print(f"{name:24s} {size}  {b // 1024}KB")

for src in sorted(glob.glob(os.path.join(ROOT, "art", "buildings", "*.png"))):
    name = os.path.basename(src)
    size, b = trim_and_fit(src, os.path.join(OUT, name), 470)
    print(f"{name:24s} {size}  {b // 1024}KB")

terrain = Image.open(os.path.join(ROOT, "art", "terrain.png")).convert("RGB")
terrain = terrain.resize((1600, int(1600 * terrain.size[1] / terrain.size[0])), Image.LANCZOS)
dst = os.path.join(OUT, "terrain.jpg")
terrain.save(dst, quality=86, optimize=True, progressive=True)
print(f"{'terrain.jpg':24s} {terrain.size}  {os.path.getsize(dst) // 1024}KB")
