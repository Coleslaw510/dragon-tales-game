"""Build the phone-sized art the game actually loads.

The PNGs in art/build/ are the source of truth (as delivered by the art AI).
This writes a .webp next to each one, resized to what the game needs on a 3x
screen, and resizes the island plates. Nothing is trimmed: the transparent
padding is what keeps buildings anchored on their base line.
"""
from PIL import Image
import glob
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(ROOT, "art", "build")

# max canvas side in pixels, by file prefix
SIZES = [
    ("habitat-", 470),
    ("building-", 470),
    ("nest", 470),
    ("tree", 380),
    ("egg-", 200),
    ("dragon-", 360),
]

QUALITY = 82


def target_side(name):
    for prefix, side in SIZES:
        if name.startswith(prefix):
            return side
    return 360


def convert(src):
    name = os.path.basename(src)
    dst = os.path.splitext(src)[0] + ".webp"
    im = Image.open(src).convert("RGBA")
    side = target_side(name)
    if max(im.size) > side:
        scale = side / max(im.size)
        im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
    im.save(dst, "WEBP", quality=QUALITY, method=6)
    return os.path.getsize(src), os.path.getsize(dst)


def plate(name, size=(1600, 2844)):
    src = os.path.join(BUILD, name)
    im = Image.open(src).convert("RGB")
    if im.size != size:
        im = im.resize(size, Image.LANCZOS)
    im.save(src, quality=84, optimize=True, progressive=True)
    webp = os.path.splitext(src)[0] + ".webp"
    im.save(webp, "WEBP", quality=80, method=6)
    return os.path.getsize(src), os.path.getsize(webp)


total_src = total_dst = 0
files = sorted(glob.glob(os.path.join(BUILD, "*.png")))
for src in files:
    a, b = convert(src)
    total_src += a
    total_dst += b
print(f"{len(files)} sprites: {total_src / 1e6:.1f} MB png -> {total_dst / 1e6:.1f} MB webp")

for name in ("island-plate-wild.jpg", "island-plate.jpg"):
    p = os.path.join(BUILD, name)
    if os.path.exists(p):
        jpg, web = plate(name)
        print(f"{name}: {jpg / 1e6:.2f} MB jpg -> {web / 1e6:.2f} MB webp")
