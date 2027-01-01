"""Builds the sign of « Mode discret » (#888): one glyph, U+E000, that stands
for a hidden amount (`HIDDEN_AMOUNT`, `packages/shared/src/discreet.ts`).

« Étoiles » (the owner's choice, 2026-12-29, after a blurred pill that an
iPhone cut to a rectangle in the app): five round-ended stars, as wide as a
short amount and centred on the figures. A plain outline, so it takes the
colour and the size of the text around it, on a card as on a blue bar.

    pip install fonttools brotli
    python3 scripts/hidden-amount-font.py

- The web gets a font of that glyph alone, written as base64 in a module:
  `lib/hidden-amount-face.ts` hands it to the browser as bytes, so the stars
  never wait for the network (#1867). Safari (CoreText) refuses a font
  whose name table has no full name and no PostScript name: it then draws a
  missing-glyph box « □ » instead (the bug of 2026-12-11). Keep every name
  below.
- The phone app gets the glyph inside each of its own faces
  (`InstrumentSans-*.ttf`): beside them, in a font of its own, an iPhone drew
  the box « □ » of the words' face in its place (2026-12-30). Run it again
  after changing one of those files.
"""

import base64
import glob
import io
import math
import os

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
WEB = 'packages/ui/src/lib/hidden-amount-face.data.ts'
APP = 'apps/mobile/assets/fonts/InstrumentSans-*.ttf'
GLYPH = 'uniE000'

UPM = 1000
STARS = 5
STEP = 545  # from one star's centre to the next
RADIUS = 250
THICK = 112
MIDDLE = 350  # half the height of Instrument Sans's figures
SIDE = 40  # the room at each end
HALF = RADIUS * math.cos(math.radians(30))  # half a star's width, about
ADVANCE = round(2 * (SIDE + HALF) + (STARS - 1) * STEP)
OVERLAP_SIMPLE = 0x40  # glyf flag: the three bars of a star overlap


def bar(pen, x, angle):
    """One of a star's three bars, its ends round."""
    along = (math.cos(angle), math.sin(angle))
    reach = RADIUS - THICK / 2
    points = []
    for end in (1, -1):
        for i in range(9):
            turn = math.radians(-90 * end + i * 22.5)
            u = end * reach + THICK / 2 * math.cos(turn)
            v = THICK / 2 * math.sin(turn)
            points.append((round(x + u * along[0] - v * along[1]),
                           round(MIDDLE + u * along[1] + v * along[0])))
    points.reverse()  # clockwise, as TrueType fills
    pen.moveTo(points[0])
    for point in points[1:]:
        pen.lineTo(point)
    pen.closePath()


def stars():
    pen = TTGlyphPen(None)
    for i in range(STARS):
        for degrees in (90, 30, 150):
            bar(pen, SIDE + HALF + i * STEP, math.radians(degrees))
    glyph = pen.glyph()
    glyph.flags[0] |= OVERLAP_SIMPLE
    return glyph


def web():
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(['.notdef', GLYPH])
    fb.setupCharacterMap({0xE000: GLYPH})
    fb.setupGlyf({'.notdef': TTGlyphPen(None).glyph(), GLYPH: stars()})
    fb.setupHorizontalMetrics({
        name: (advance, fb.font['glyf'][name].xMin if name != '.notdef' else 0)
        for name, advance in (('.notdef', 500), (GLYPH, ADVANCE))})
    fb.setupHorizontalHeader(ascent=900, descent=-250)
    fb.setupNameTable({
        'familyName': 'Capi Hidden Amount', 'styleName': 'Regular',
        'uniqueFontIdentifier': 'Capi Hidden Amount Regular 3.000',
        'fullName': 'Capi Hidden Amount Regular',
        'psName': 'CapiHiddenAmount-Regular', 'version': 'Version 3.000'})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-250, sTypoLineGap=0,
                usWinAscent=900, usWinDescent=250, fsSelection=0x40,
                achVendID='CAPI')
    fb.setupPost()
    fb.setupHead(unitsPerEm=UPM, fontRevision=3.0, created=3849811200,
                 modified=3849811200)
    fb.font.recalcTimestamp = False
    fb.font.flavor = 'woff2'
    woff2 = io.BytesIO()
    fb.save(woff2)
    with open(os.path.join(ROOT, WEB), 'w') as out:
        out.write('// Built by `scripts/hidden-amount-font.py`: do not edit.\n'
                  'export const HIDDEN_AMOUNT_WOFF2 =\n  \'%s\'\n'
                  % base64.b64encode(woff2.getvalue()).decode())


def app(path):
    """Puts the glyph in one of the app's faces, or replaces it there."""
    font = TTFont(path, recalcTimestamp=False)
    if font['head'].unitsPerEm != UPM:
        raise SystemExit(f'{path}: {UPM} units per em expected')
    font.ensureDecompiled()  # every table read with the glyphs it was made for
    glyf = font['glyf']
    glyf[GLYPH] = stars()
    glyf[GLYPH].recalcBounds(glyf)
    font.setGlyphOrder(list(glyf.glyphOrder))
    font['hmtx'][GLYPH] = (ADVANCE, glyf[GLYPH].xMin)
    for table in font['cmap'].tables:
        if table.isUnicode():
            table.cmap[0xE000] = GLYPH
    font.save(path)


if __name__ == '__main__':
    web()
    for face in sorted(glob.glob(os.path.join(ROOT, APP))):
        app(face)
