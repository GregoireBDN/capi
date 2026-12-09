"""Builds the font of « Mode discret » (#888): one glyph, U+E000, a rounded bar
that stands for a hidden amount (`HIDDEN_AMOUNT`, `packages/ui/src/lib/discreet.ts`).

Drawn on the regular faces' metrics so it sits on the line like a figure and
takes the text's colour and size. Run it again only to change the shape:

    pip install fonttools brotli
    python3 scripts/hidden-amount-font.py packages/ui/src/fonts/capi-hidden-amount.woff2
"""

import math
import sys

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

UPM = 1000
# Bar: 1.8 em long, from 0.21 to 0.47 em above the baseline (around the
# figures' middle), 0.06 em of space on each side.
X0, X1, Y0, Y1, ADVANCE = 60, 1860, 210, 470, 1920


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


def main(out):
    glyph = TTGlyphPen(None)
    bar(glyph, X0, Y0, X1, Y1)
    notdef = TTGlyphPen(None)
    notdef.moveTo((0, 0))
    notdef.lineTo((0, 1))
    notdef.lineTo((1, 1))
    notdef.closePath()

    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(['.notdef', 'uniE000'])
    fb.setupCharacterMap({0xE000: 'uniE000'})
    fb.setupGlyf({'.notdef': notdef.glyph(), 'uniE000': glyph.glyph()})
    fb.setupHorizontalMetrics({'.notdef': (500, 0), 'uniE000': (ADVANCE, 0)})
    fb.setupHorizontalHeader(ascent=900, descent=-250)
    fb.setupNameTable({'familyName': 'Capi Hidden Amount', 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-250, usWinAscent=900, usWinDescent=250)
    fb.setupPost()
    fb.font.flavor = 'woff2'
    fb.save(out)


if __name__ == '__main__':
    main(sys.argv[1])
