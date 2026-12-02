"""Pack the original provider emblems into an 8x8 full-colour HUD WebP. Requires Pillow, Node.
Run from anywhere. Only removal of dark ground, centering, and resampling are applied.
"""
from pathlib import Path
from math import ceil, sqrt
import json
import subprocess
from PIL import Image, ImageChops, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
GROUPS = json.loads((HERE / 'plates.json').read_text())
IDS = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
    "import {BONUS_IDS} from './src/ui/raid-bonus-art.js';console.log(JSON.stringify(BONUS_IDS))"], cwd=ROOT))
assert IDS == [key for group in GROUPS.values() for key in group]
REVISIONS = json.loads((HERE / 'revisions.json').read_text())
CELL = 96
atlas = Image.new('RGBA', (8 * CELL, 8 * CELL))

def read(stem):
    original = Image.open(HERE / 'originals' / (stem + '.png')).convert('RGBA')
    black = Image.new('RGB', original.size)
    black.paste(original, mask=original.getchannel('A'))
    r, g, b = black.split()
    bright = ImageChops.lighter(r, ImageChops.lighter(g, b))
    # Retain charcoal ink. Clear the near-black background and feather its noisy fringe.
    alpha = bright.point(lambda v: min(255, max(0, (v - 12) * 18)))
    black.putalpha(alpha)
    return black, bright.point(lambda v: 255 if v >= 44 else 0)

def gutters(mask, n, horizontal=False):
    # The supplier sometimes offsets a row or column. Split at the closest empty
    # scanline to the expected gutter; never cut through a neighbouring silhouette.
    if horizontal: mask = mask.transpose(Image.Transpose.TRANSPOSE)
    cuts = [0]
    for i in range(1, n):
        center = round(i * mask.width / n)
        span = round(0.23 * mask.width / n)
        for x in sorted(range(center - span, center + span + 1), key=lambda x: abs(center-x)):
            if not mask.crop((x, 0, x+1, mask.height)).getbbox(): break
        else: raise ValueError('No clear gutter near ' + str(center))
        cuts.append(x)
    return cuts + [mask.width]

ledger = []
for batch, keys in GROUPS.items():
    n = ceil(sqrt(len(keys)))
    im, mask = read(batch)
    ys = gutters(mask, n, horizontal=True)
    for i, key in enumerate(keys):
        row, col = divmod(i, n)
        xs = gutters(mask.crop((0, ys[row], im.width, ys[row+1])), n)
        bounds = [xs[col], ys[row], xs[col+1], ys[row+1]]
        stem = REVISIONS.get(key, batch)
        if stem == batch:
            frame = im.crop(bounds); ink = mask.crop(bounds)
        else:
            frame, ink = read(stem); bounds = [0, 0, *frame.size]
        # Crop off the surrounding black only. Full-colour shapes are not redrawn.
        x, y, X, Y = ink.getbbox()
        frame = frame.crop((max(0, x-2),max(0, y-2),min(frame.width, X+2),min(frame.height, Y+2)))
        frame.thumbnail((88, 88), Image.Resampling.LANCZOS)
        r, c = divmod(IDS.index(key), 8)
        atlas.paste(frame, (c*CELL+(CELL-frame.width)//2, r*CELL+(CELL-frame.height)//2))
        ledger.append({'id': key, 'original': stem, 'crop': bounds, 'atlas_xy': [c, r]})

atlas.save(ROOT/'assets/ui/raid-bonuses.webp', lossless=True, method=6, exact=True)
(HERE/'crops.json').write_text(json.dumps(ledger, indent=2)+'\n')
# Labelled index of the actual shipping bytes, including the 24px HUD rendition.
atlas = Image.open(ROOT/'assets/ui/raid-bonuses.webp').convert('RGBA')
board = Image.new('RGB', (8*140, ceil(len(IDS)/8)*135), '#10191e'); d = ImageDraw.Draw(board)
try: font=ImageFont.truetype('Arial.ttf', 13)
except OSError: font=ImageFont.load_default()
for i, key in enumerate(IDS):
    r, c = divmod(i, 8); x,y = c*140,r*135
    tile = atlas.crop((c*CELL,r*CELL,(c+1)*CELL,(r+1)*CELL)); x0=x+5;y0=y+6
    board.paste(tile, (x0, y0),tile)
    hud = tile.resize((24,24), Image.Resampling.LANCZOS); board.paste(hud,(x+106,y+52),hud)
    d.text((x+7,y+108), key, fill='#e1ecee',font=font);d.line((x,y+134,x+139,y+134),fill='#33444b')
board.save(HERE/'evidence/plates.png', optimize=True)
