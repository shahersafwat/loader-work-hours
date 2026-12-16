#!/usr/bin/env python3
"""Regenerate the launcher icon resources for ساعات اللودر from the master art.

Writes, into ../res-src/res:
  drawable-{m,h,xh,xxh,xxxh}dpi/ic_launcher_foreground.png   adaptive foreground, 108dp
  mipmap-{...}-v4/ic_launcher.png                            legacy, rounded square
  mipmap-{...}-v4/ic_launcher_round.png                      legacy, round

Then rebuild the resource table with aapt2 (see RESOURCES.md) and run ./build-sign.sh.

The master art is 1024x1024 with a baked rounded-square frame. We crop inside that
frame, then place the art on a 108dp canvas small enough that every mask the
launcher may apply (circle, squircle, rounded square, all 72/108 of the canvas)
still shows it whole: the art box is 284/432 = 65.8% of the canvas, so its edge
midpoints sit at 142px from the centre, inside the 144px radius of the circle mask.
"""
import math, os
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(HERE, '..', 'res-src', 'res')
SRC = os.path.join(HERE, 'loader-hours-icon-source.jpg')

FRAME = (160, 152, 862, 872)   # inside the baked rounded-square stroke
SUBJ = (28, 30, 670, 672)      # the artwork inside that crop
CANVAS = 432                   # 108dp at xxxhdpi
ART = 284                      # artwork box on the canvas
PLATE_IN = (46, 41, 33)        # warm plate, centre
PLATE_OUT = (19, 17, 13)       # warm plate, edge
SCALES = {'mdpi': 1.0, 'hdpi': 1.5, 'xhdpi': 2.0, 'xxhdpi': 3.0, 'xxxhdpi': 4.0}


def plate(size=CANVAS):
    img = Image.new('RGB', (size, size))
    px = img.load()
    cx, cy = size * 0.5, size * 0.42
    rmax = math.hypot(size * 0.5, size * 0.58)
    for y in range(size):
        for x in range(size):
            t = min(1.0, math.hypot(x - cx, y - cy) / rmax) ** 1.15
            px[x, y] = tuple(int(PLATE_IN[i] + (PLATE_OUT[i] - PLATE_IN[i]) * t) for i in range(3))
    return img


def foreground():
    art = Image.open(SRC).convert('RGB').crop(FRAME).crop(SUBJ).resize((ART, ART), Image.LANCZOS)
    fg = plate().convert('RGBA')
    mask = Image.new('L', (ART, ART), 255)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, ART - 1, ART - 1], radius=int(ART * 0.18), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(ART * 0.035))
    fg.paste(art, ((CANVAS - ART) // 2, (CANVAS - ART) // 2), mask)
    return fg


def shape_mask(size, kind):
    ss = 4
    n = size * ss
    m = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(m)
    box = [0, 0, n - 1, n - 1]
    if kind == 'circle':
        d.ellipse(box, fill=255)
    elif kind == 'rounded':
        d.rounded_rectangle(box, radius=int(n * 0.22), fill=255)
    elif kind == 'squircle':          # superellipse, n = 4
        c = n / 2
        pts = []
        for i in range(721):
            th = 2 * math.pi * i / 720
            ct, st = math.cos(th), math.sin(th)
            pts.append((c + c * math.copysign(abs(ct) ** 0.5, ct),
                        c + c * math.copysign(abs(st) ** 0.5, st)))
        d.polygon(pts, fill=255)
    return m.resize((size, size), Image.LANCZOS)


def legacy(px, kind, fg):
    small = fg.resize((px, px), Image.LANCZOS)
    out = Image.new('RGBA', (px, px), (0, 0, 0, 0))
    out.paste(small, (0, 0), shape_mask(px, kind))
    return out


def main():
    fg = foreground()
    for dpi, f in SCALES.items():
        d = os.path.join(RES, 'drawable-' + dpi)
        os.makedirs(d, exist_ok=True)
        fg.resize((int(round(108 * f)),) * 2, Image.LANCZOS).save(
            os.path.join(d, 'ic_launcher_foreground.png'), optimize=True)
        m = os.path.join(RES, 'mipmap-%s-v4' % dpi)
        os.makedirs(m, exist_ok=True)
        px = int(round(48 * f))
        legacy(px, 'rounded', fg).save(os.path.join(m, 'ic_launcher.png'), optimize=True)
        legacy(px, 'circle', fg).save(os.path.join(m, 'ic_launcher_round.png'), optimize=True)
        print(dpi, px)


if __name__ == '__main__':
    main()
