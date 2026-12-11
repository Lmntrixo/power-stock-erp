import os
from PIL import Image, ImageDraw

os.makedirs("public", exist_ok=True)

def make_icon(size, out_path):
    img = Image.new("RGBA", (size, size), (27, 67, 50, 255))  # Vert foret #1b4332
    draw = ImageDraw.Draw(img)
    cx, cy = size / 2, size / 2
    r = size * 0.30
    top = [(cx, cy - r), (cx + r * 0.866, cy - r * 0.5), (cx, cy), (cx - r * 0.866, cy - r * 0.5)]
    left = [(cx - r * 0.866, cy - r * 0.5), (cx, cy), (cx, cy + r), (cx - r * 0.866, cy + r * 0.5)]
    right = [(cx, cy), (cx + r * 0.866, cy - r * 0.5), (cx + r * 0.866, cy + r * 0.5), (cx, cy + r)]
    draw.polygon(top, fill=(255, 255, 255, 255))
    draw.polygon(left, fill=(16, 185, 129, 255))   # Emeraude #10b981
    draw.polygon(right, fill=(209, 250, 229, 255)) # Vert clair #d1fae5
    img.convert("RGB").save(out_path, "PNG")

make_icon(192, "public/pwa-192x192.png")
make_icon(512, "public/pwa-512x512.png")
make_icon(180, "public/apple-touch-icon.png")
print("3 icones PWA creees dans public/ !")