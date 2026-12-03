"""Pack the generated pictograms and add shape-coded category frames. Requires Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageChops, ImageOps
HERE = Path(__file__).resolve().parent
im = Image.open(HERE / 'niuma-glyphs.png').convert('RGBA')
ink = ImageChops.multiply(im.convert('L'), im.getchannel('A')).point(lambda v: max(0, min(255, (v-48)*2)))
# Find the dark gutter between neighboring cells; the original is not exactly 1024px.
def gaps(image, count):
    step = image.width/8
    return [0] + [min(range(round(step*(i-.26)), round(step*(i+.26))), key=lambda x:(sum(image.crop((x,0,x+1,image.height)).getdata()),abs(x-step*i))) for i in range(1,count)] + [image.width]
ys = gaps(ink.transpose(Image.Transpose.TRANSPOSE),8)
atlas = Image.new('L', (768,768)); small=[]
for row in range(7):
    band = ink.crop((0,ys[row],ink.width,ys[row+1])); xs = gaps(band,8)
    for col in range(8):
        i=row*8+col
        glyph=band.crop((xs[col],0,xs[col+1],band.height)); glyph=glyph.crop(glyph.getbbox()); glyph.thumbnail((68,66), Image.Resampling.LANCZOS)
        tile=Image.new('L',(96,96)); tile.paste(glyph,((96-glyph.width)//2,(96-glyph.height)//2)); d=ImageDraw.Draw(tile)
        if i<20 or i==54: # sensor: open square receiver brackets
            for x,a in [(4,1),(91,-1)]:
                d.line([(x+20*a,8),(x,8),(x,87),(x+20*a,87)],255,7)
        elif i<42 or i==55: # effector: two pointed output chevrons
            for x,a in [(3,1),(92,-1)]: d.line([(x+17*a,10),(x,48),(x+17*a,86)],255,7)
        else: # advanced: double rails at the poles
            for y in [3,12,83,92]: d.line([(20,y),(75,y)],255,4)
        atlas.paste(tile,(col*96,row*96)); small.append(tile.resize((18,18),Image.Resampling.LANCZOS))
rgba=Image.new('RGBA',atlas.size,'white');rgba.putalpha(atlas);rgba.save(HERE.parent/'assets/ui/raid-bindings.webp', lossless=True, method=6)
# Actual 18px silhouettes at 1x, with a 4x nearest-neighbor enlargement beside them.
board=Image.new('RGB',(8*24+8*80,7*80),'#10191e')
for i,a in enumerate(small):
    x=i%8; y=i//8
    board.paste('white',(x*24,y*24,x*24+18,y*24+18),a); aa=a.resize((72,72),Image.Resampling.NEAREST); board.paste('white',(192+x*80,y*80,192+x*80+72,y*80+72),aa)
board.save(HERE/'framed-at-18px.png')
