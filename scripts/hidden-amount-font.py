"""Builds the font of « Mode discret » (#888): one colour glyph, U+E000, that
stands for a hidden amount (`HIDDEN_AMOUNT`, `packages/ui/src/lib/discreet.ts`).

A COLR v0 glyph (read by Chrome, Safari and Firefox). « Brume » (the owner's
choice, 2026-12-11): a pill whose edges melt into the card, drawn as stacked
layers of one faint grey, each a little larger and almost transparent, so the
middle is denser than the edges, like frosted glass. The CPAL palette holds
the light theme's grey; the dark theme's is printed for
`@font-palette-values --capi-hidden-amount-dark` in `globals.css`.

    pip install fonttools brotli
    python3 scripts/hidden-amount-font.py packages/ui/src/fonts/capi-hidden-amount.woff2 [brume|flou|contour]

then paste the printed colours into `override-colors`. « Flou » (blurred
figures) and « Contour » (an outline in the text's colour) were the other
mockups.

Safari (CoreText) refuses a font whose name table has no full name and no
PostScript name: it then draws a missing-glyph box « □ » instead (the bug of
2026-12-11). Keep every name below.
"""

import math
import sys

from fontTools.colorLib.builder import buildCOLR, buildCPAL
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.reverseContourPen import ReverseContourPen
from fontTools.pens.ttGlyphPen import TTGlyphPen

UPM = 1000
# 2026-12-11 00:00 UTC in seconds since 1904-01-01 (the `head` table's epoch).
EPOCH = 3848256000

def rrect(pen, x0, y0, x1, y1, r):
    r = max(0, min(r, (x1 - x0) / 2, (y1 - y0) / 2))
    pen.moveTo((x0 + r, y1))
    pen.lineTo((x1 - r, y1))
    quarter(pen, (x1 - r, y1), (x1, y1), (x1, y1 - r))
    pen.lineTo((x1, y0 + r))
    quarter(pen, (x1, y0 + r), (x1, y0), (x1 - r, y0))
    pen.lineTo((x0 + r, y0))
    quarter(pen, (x0 + r, y0), (x0, y0), (x0, y0 + r))
    pen.lineTo((x0, y1 - r))
    quarter(pen, (x0, y1 - r), (x0, y1), (x0 + r, y1))
    pen.closePath()

def quarter(pen, p0, c, p1):
    """A quarter circle from p0 to p1 around corner c, in two quadratics."""
    cx, cy = p0[0] + p1[0] - c[0], p0[1] + p1[1] - c[1]
    r = abs(p0[0] - p1[0]) or abs(p0[1] - p1[1])
    if r:
        mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
        dx, dy = mx - cx, my - cy
        d = math.hypot(dx, dy)
        m = (cx + dx / d * r, cy + dy / d * r)
        c1 = ((p0[0] + c[0]) / 2 + (c[0] - p0[0]) * 0.1, (p0[1] + c[1]) / 2 + (c[1] - p0[1]) * 0.1)
        c2 = ((p1[0] + c[0]) / 2 + (c[0] - p1[0]) * 0.1, (p1[1] + c[1]) / 2 + (c[1] - p1[1]) * 0.1)
        pen.qCurveTo(c1, m)
        pen.qCurveTo(c2, p1)
    else:
        pen.lineTo(p1)

def feather(boxes, radius, layers, spread, inner):
    """The layers of a soft edge: every box grown by d, d from +spread down
    to -inner. Drawn one over the other, the middle gets every layer and the
    rim only the largest ones."""
    pens = []
    for i in range(layers):
        d = spread - (spread + inner) * i / (layers - 1)
        pen = TTGlyphPen(None)
        for (x0, y0, x1, y1) in boxes:
            rrect(pen, x0 - d, y0 - d, x1 + d, y1 + d, radius + d)
        pens.append(pen)
    return pens

def alpha_per_layer(core, n):
    """The opacity of each of n layers so that all n make `core`."""
    return 1 - (1 - core) ** (1 / n)

def build(variant, out):
    """Writes the font of `variant` to `out`, prints the dark colours."""
    pal, dark = [], []
    def color(light, darkc):
        pal.append(light); dark.append(darkc); return len(pal) - 1
    layers = []  # (pen, paletteIndex)
    if variant == 'flou':
        # blurred figures « 8 888 »: four soft digit blobs
        ADV = 1900
        xs, x = [], 150
        for i, w in enumerate((250, 330, 330, 330)):
            xs.append((x, 90, x + w, 610))
            x += w + (170 if i == 0 else 60)
        n = 16
        a = alpha_per_layer(0.34, n)
        idx = color((0.06, 0.09, 0.16, a), (1, 1, 1, a * 1.05))
        for p in feather(xs, 150, n, 150, 110):
            layers.append((p, idx))
        base = TTGlyphPen(None)
        for b in xs:
            rrect(base, *b, 120)
    elif variant == 'brume':
        # one soft frosted pill, edges melting into the card
        ADV = 1900
        box = [(110, 120, 1790, 580)]
        n = 16
        a = alpha_per_layer(0.26, n)
        idx = color((0.06, 0.09, 0.16, a), (1, 1, 1, a))
        for p in feather(box, 230, n, 100, 120):
            layers.append((p, idx))
        base = TTGlyphPen(None); rrect(base, *box[0], 230)
    else:  # 'contour': thin capsule outline in the text's own colour
        ADV = 1900
        x0, y0, x1, y1, w = 70, 150, 1830, 560, 46
        pen = TTGlyphPen(None)
        r = (y1 - y0) / 2
        rrect(pen, x0, y0, x1, y1, r)
        rrect(ReverseContourPen(pen), x0 + w, y0 + w, x1 - w, y1 - w, r - w)
        idx = 0xFFFF
        layers.append((pen, idx))
        # faint fill inside, same grey as before
        fill = TTGlyphPen(None); rrect(fill, x0 + w, y0 + w, x1 - w, y1 - w, r - w)
        fi = color((0.06, 0.09, 0.16, 0.05), (1, 1, 1, 0.06))
        layers.insert(0, (fill, fi))
        base = TTGlyphPen(None); rrect(base, x0, y0, x1, y1, r)
    if not pal:
        color((0, 0, 0, 0), (0, 0, 0, 0))
    names = [f'l{i}' for i in range(len(layers))]
    order = ['.notdef', 'uniE000'] + names
    nd = TTGlyphPen(None); nd.moveTo((0, 0)); nd.lineTo((0, 1)); nd.lineTo((1, 1)); nd.closePath()
    glyf = {'.notdef': nd.glyph(), 'uniE000': base.glyph()}
    for nme, (p, _) in zip(names, layers):
        glyf[nme] = p.glyph()
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({0xE000: 'uniE000'})
    fb.setupGlyf(glyf)
    fb.setupHorizontalMetrics({g: (500 if g == '.notdef' else ADV, 0) for g in order})
    fb.setupHorizontalHeader(ascent=900, descent=-250)
    fb.setupNameTable({
        'familyName': 'Capi Hidden Amount', 'styleName': 'Regular',
        'uniqueFontIdentifier': 'Capi Hidden Amount Regular 1.000',
        'fullName': 'Capi Hidden Amount Regular', 'psName': 'CapiHiddenAmount-Regular',
        'version': 'Version 1.000',
    })
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-250, sTypoLineGap=0,
                usWinAscent=900, usWinDescent=250, fsSelection=0x40, achVendID='CAPI')
    fb.setupPost()
    # Fixed dates, so the file is the same at every build.
    fb.setupHead(fontRevision=1.0, created=EPOCH, modified=EPOCH)
    fb.font['COLR'] = buildCOLR({'uniE000': [(nm, c) for nm, (_, c) in zip(names, layers)]}, version=0)
    fb.font['CPAL'] = buildCPAL([pal])
    fb.font.flavor = 'woff2'
    fb.save(out)
    print(', '.join(f'{i} rgb({round(r*255)} {round(g*255)} {round(b*255)} / {round(a,3)})' for i, (r, g, b, a) in enumerate(dark)))

if __name__ == '__main__':
    build(*(sys.argv[2:3] or ['brume']), sys.argv[1])
