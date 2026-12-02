"""Run with Pillow to rebuild the shipping mask from the unmodified provider PNG."""
from pathlib import Path
from PIL import Image, ImageChops

HERE = Path(__file__).resolve().parent
im = Image.open(HERE / 'source.png').convert('RGBA')
# Composite onto the requested black ground before extracting white silhouettes.
mask = ImageChops.multiply(im.convert('L'), im.getchannel('A')).point(
    lambda v: round(max(0, min(1, (v - 24) / 206)) * 255))
size = 64
sheet = Image.new('RGBA', (4 * size, 4 * size))
for row in range(4):
    for col in range(4):
        cut = mask.crop((round(col * im.width / 4), round(row * im.height / 4),
                         round((col + 1) * im.width / 4), round((row + 1) * im.height / 4)))
        cell = cut.crop(cut.getbbox())
        cell.thumbnail((56, 56), Image.Resampling.LANCZOS)
        glyph = Image.new('RGBA', cell.size, 'white')
        glyph.putalpha(cell)
        sheet.paste(glyph, (col * size + (size - cell.width) // 2,
                            row * size + (size - cell.height) // 2))
sheet.save(HERE.parent / 'assets/ui/meter-sources.webp', lossless=True, method=6)
