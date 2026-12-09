"""Builds the font of « Mode discret » (#888): one colour glyph, U+E000, a
small flat grey pill that stands for a hidden amount (`HIDDEN_AMOUNT`,
`packages/ui/src/lib/discreet.ts`).

A COLR v0 glyph (read by Chrome, Safari and Firefox) in one flat grey from the
CPAL palette (light theme), whatever the text's colour. The dark theme's colours are printed
for `@font-palette-values --capi-hidden-amount-dark` in `globals.css`.

    pip install fonttools brotli
    python3 scripts/hidden-amount-font.py packages/ui/src/fonts/capi-hidden-amount.woff2 [1|2|3]

then paste the printed colours into `override-colors`. 1 « Pilule grise »;
2 « Points » and 3 « Chiffres fantômes » were the other mockups (2026-12-09).
"""

import math
import sys

from fontTools.colorLib.builder import buildCOLR, buildCPAL
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.reverseContourPen import ReverseContourPen
from fontTools.pens.ttGlyphPen import TTGlyphPen

UPM = 1000
# The bar: 1.8 em long, from 0.12 to 0.56 em above the baseline, 0.06 em of
# space on each side.
X0, X1, Y0, Y1, ADVANCE = 60, 1860, 120, 560, 1920


def bar(pen, x0, y0, x1, y1):
    """A capsule: straight sides, half circles at both ends (quadratics)."""
    r = (y1 - y0) / 2
    cy = (y0 + y1) / 2

    def arc(cx, a0, a1, steps=4):
        for i in range(1, steps + 1):
            t0 = a0 + (a1 - a0) * (i - 1) / steps
            t1 = a0 + (a1 - a0) * i / steps
            tm = (t0 + t1) / 2
            rr = r / math.cos((t1 - t0) / 2)
            pen.qCurveTo(
                (cx + rr * math.cos(tm), cy + rr * math.sin(tm)),
                (cx + r * math.cos(t1), cy + r * math.sin(t1)),
            )

    pen.moveTo((x0 + r, y1))
    pen.lineTo((x1 - r, y1))
    arc(x1 - r, math.pi / 2, -math.pi / 2)
    pen.lineTo((x0 + r, y0))
    arc(x0 + r, -math.pi / 2, -3 * math.pi / 2)
    pen.closePath()


def bar_rect(pen, x0, y0, x1, y1, r):
    """A rectangle with round corners of radius r (quadratic quarters)."""
    pen.moveTo((x0 + r, y1))
    pen.lineTo((x1 - r, y1))
    pen.qCurveTo((x1, y1), (x1, y1 - r))
    pen.lineTo((x1, y0 + r))
    pen.qCurveTo((x1, y0), (x1 - r, y0))
    pen.lineTo((x0 + r, y0))
    pen.qCurveTo((x0, y0), (x0, y0 + r))
    pen.lineTo((x0, y1 - r))
    pen.qCurveTo((x0, y1), (x0 + r, y1))
    pen.closePath()


def cap(x0, y0, x1, y1):
    pen = TTGlyphPen(None)
    bar(pen, x0, y0, x1, y1)
    return pen


def ring(x0, y0, x1, y1, w):
    pen = TTGlyphPen(None)
    bar(pen, x0, y0, x1, y1)
    bar(ReverseContourPen(pen), x0 + w, y0 + w, x1 - w, y1 - w)
    return pen


def main(out, variant='1'):
    pal, DARK = [], []

    def color2(light, dark):
        pal.append(light)
        DARK.append(dark)
        return len(pal) - 1

    H = Y1 - Y0
    # One flat grey shape, no colour of its own and no sheen: the theme's
    # faint grey, like an empty field. (light, dark) for every layer.
    grey = color2((0.06, 0.09, 0.16, 0.13), (1, 1, 1, 0.16))
    mid = (Y0 + Y1) / 2
    if variant == '1':  # « Pilule grise »: one flat rounded bar
        shape = cap(X0, 190, X1, 490)
    elif variant == '2':  # « Points »: four round dots, like a hidden code
        shape = TTGlyphPen(None)
        for i in range(4):
            cx = 230 + i * 440
            bar(shape, cx - 120, mid - 120, cx + 120, mid + 120)
    else:  # « Chiffres fantômes »: the outline of a figure, « 8 888 »
        shape = TTGlyphPen(None)
        x = X0
        for w in (300, 0, 300, 300, 300):
            if w == 0:
                x += 150
                continue
            bar_rect(shape, x + 30, 110, x + w - 40, 630, 80)
            x += w
    L = [('shape', shape, grey)]

    names = [n for n, _, _ in L]
    order = ['.notdef', 'uniE000'] + names
    notdef = TTGlyphPen(None)
    notdef.moveTo((0, 0))
    notdef.lineTo((0, 1))
    notdef.lineTo((1, 1))
    notdef.closePath()
    glyf = {'.notdef': notdef.glyph(), 'uniE000': cap(X0, Y0, X1, Y1).glyph()}
    for name, pen, _ in L:
        glyf[name] = pen.glyph()

    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({0xE000: 'uniE000'})
    fb.setupGlyf(glyf)
    fb.setupHorizontalMetrics({g: (500 if g == '.notdef' else ADVANCE, 0) for g in order})
    fb.setupHorizontalHeader(ascent=900, descent=-250)
    fb.setupNameTable({'familyName': 'Capi Hidden Amount', 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-250, usWinAscent=900, usWinDescent=250)
    fb.setupPost()
    fb.font['COLR'] = buildCOLR({'uniE000': [(n, c) for n, _, c in L]}, version=0)
    fb.font['CPAL'] = buildCPAL([pal])
    fb.font.flavor = 'woff2'
    fb.save(out)
    print(', '.join(
        f'{i} rgb({round(r * 255)} {round(g * 255)} {round(b * 255)} / {a})'
        for i, (r, g, b, a) in enumerate(DARK)
    ))


if __name__ == '__main__':
    main(*sys.argv[1:])
