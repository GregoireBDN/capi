"""Builds the font of « Mode discret » (#888): one glyph, U+E000, that stands
for a hidden amount (`HIDDEN_AMOUNT`, `packages/ui/src/lib/discreet.ts`).

« Brume douce » (the owner's choice, 2026-12-11, after stacked-layer pills
looked banded and blurred figures looked square): a round grey pill under a
real Gaussian blur, its edges melting into the card. A blur cannot be drawn
with outlines, so the glyph is a picture: PNG strikes in an `sbix` table
(Safari and Chrome draw them; the outline pill under it is for a browser
that does not). One neutral translucent grey reads on the light and the dark
cards alike, so no palette is needed.

    pip install fonttools brotli pillow
    python3 scripts/hidden-amount-font.py packages/ui/src/fonts/capi-hidden-amount.woff2 [flou|brume|givre]

« Flou » (blurred figures « 888 ») and « Givre » (figures in a frosted
pill, grain) were the other mockups; they were drawn for a taller picture and
are clipped inside this one.

Safari (CoreText) refuses a font whose name table has no full name and no
PostScript name: it then draws a missing-glyph box « □ » instead (the bug of
2026-12-11). Keep every name below.
"""

import io
import os
import random
import sys
import tempfile

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables import sbixGlyph, sbixStrike
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
# The figures are drawn with the app's own font, decompressed once.
_ttf = TTFont(os.path.join(HERE, '../packages/ui/src/fonts/instrument-sans-latin.woff2'))
_ttf.flavor = None
FIGURES_FONT = os.path.join(tempfile.mkdtemp(), 'instrument-sans.ttf')
_ttf.save(FIGURES_FONT)

UPM = 1000
ADV = 1.9  # em, the glyph's width
# The picture stays inside the font's ascent and descent (900 / -250): a
# browser may clip a glyph there, which cut the blur flat (2026-12-11).
TOP, BOT = 0.88, -0.22  # em above / below the baseline the picture covers
GREY = (150, 152, 162)  # translucent: light grey on white, mid grey on dark

def render(variant, P):
    """The PNG of the glyph at P pixels per em, drawn 4× larger then reduced."""
    S = 4  # supersample
    W, H = round(ADV * P * S), round((TOP - BOT) * P * S)
    y_of = lambda em: (TOP - em) * P * S   # em above baseline -> px from top
    def blurred(mask, sigma_em):
        return mask.filter(ImageFilter.GaussianBlur(max(sigma_em * P, 1.8 if sigma_em > 0.09 else 1.2) * S))
    def pill(y0, y1, x0=0.12, x1=ADV - 0.12):
        m = Image.new('L', (W, H), 0)
        d = ImageDraw.Draw(m)
        r = (y1 - y0) / 2 * P * S
        d.rounded_rectangle([x0 * P * S, y_of(y1), x1 * P * S, y_of(y0)], r, fill=255)
        return m
    def digits(text='888', size=0.95, weight=560):
        m = Image.new('L', (W, H), 0)
        f = ImageFont.truetype(FIGURES_FONT, round(size * P * S))
        try: f.set_variation_by_axes([weight])
        except Exception: pass
        d = ImageDraw.Draw(m)
        bbox = d.textbbox((0, 0), text, font=f, anchor='ls')
        tw = bbox[2] - bbox[0]
        room = W - 2 * 0.2 * P * S
        if tw > room:
            f = ImageFont.truetype(FIGURES_FONT, round(size * P * S * room / tw))
            try: f.set_variation_by_axes([weight])
            except Exception: pass
            bbox = d.textbbox((0, 0), text, font=f, anchor='ls'); tw = bbox[2] - bbox[0]
        d.text(((W - tw) / 2 - bbox[0], y_of(0)), text, font=f, fill=255, anchor='ls')
        return m
    if variant == 'flou':          # Revolut-like: real figures, blurred
        a = blurred(digits(), 0.11).point(lambda v: round(min(255, v * 0.95)))
    elif variant == 'brume':       # soft pill, real gaussian edge
        a = blurred(pill(0.14, 0.54, 0.2, ADV - 0.2), 0.06).point(lambda v: round(v * 0.5))
    else:                          # 'givre': frosted pill + figures melting in it, fine grain
        p = blurred(pill(0.0, 0.72, 0.2, ADV - 0.2), 0.07).point(lambda v: round(v * 0.24))
        g = blurred(digits(size=0.85), 0.1).point(lambda v: round(min(255, v * 0.65)))
        a = ImageChops.lighter(p, g)
        rnd = random.Random(7)
        noise = Image.frombytes('L', (W, H), bytes(rnd.randrange(0, 256) for _ in range(W * H)))
        noise = noise.point(lambda v: 255 if v > 200 else 0).filter(ImageFilter.GaussianBlur(0.6 * S))
        a = ImageChops.subtract(a, noise.point(lambda v: round(v * 0.25)))
    a = a.resize((W // S, H // S), Image.LANCZOS)
    img = Image.new('RGBA', a.size, GREY + (0,))
    img.putalpha(a)
    buf = io.BytesIO(); img.save(buf, 'PNG', optimize=True)
    return buf.getvalue()

def build(variant, out, ppems=(20, 32, 48, 72, 112)):
    """Writes the font: the outline pill plus one PNG strike per size."""
    order = ['.notdef', 'uniE000']
    nd = TTGlyphPen(None); nd.moveTo((0, 0)); nd.lineTo((0, 1)); nd.lineTo((1, 1)); nd.closePath()
    empty = TTGlyphPen(None)
    r = 200
    x0, x1, y0, y1 = 120, round(ADV * UPM) - 120, 140, 540
    empty.moveTo((x0 + r, y1)); empty.lineTo((x1 - r, y1)); empty.qCurveTo((x1, y1), (x1, y0 + r)); empty.qCurveTo((x1, y0), (x1 - r, y0))
    empty.lineTo((x0 + r, y0)); empty.qCurveTo((x0, y0), (x0, y0 + r)); empty.qCurveTo((x0, y1), (x0 + r, y1)); empty.closePath()
    # Safari and Chrome place an sbix picture at the lower-left corner of the
    # glyph's own box (its outline's bounds), offset by originOffset, and draw
    # it only inside that box: two flat, invisible contours at the picture's
    # corners make the box the whole picture (offset 0), or the blur is cut
    # flat (2026-12-11).
    top, bot, right = round(TOP * UPM), round(BOT * UPM), round(ADV * UPM)
    for x, y in ((0, bot), (right, top)):
        empty.moveTo((x, y)); empty.lineTo((x, y)); empty.lineTo((x, y)); empty.closePath()
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({0xE000: 'uniE000'})
    # The font's box (`head`) covers the whole picture, never less.
    nd.moveTo((0, round(BOT * UPM))); nd.lineTo((1, round(TOP * UPM))); nd.lineTo((0, round(TOP * UPM))); nd.closePath()
    fb.setupGlyf({'.notdef': nd.glyph(), 'uniE000': empty.glyph()})
    fb.setupHorizontalMetrics({'.notdef': (500, 0), 'uniE000': (round(ADV * UPM), 0)})
    fb.setupHorizontalHeader(ascent=900, descent=-250)
    fb.setupNameTable({'familyName': 'Capi Hidden Amount', 'styleName': 'Regular',
        'uniqueFontIdentifier': 'Capi Hidden Amount Regular 2.000', 'fullName': 'Capi Hidden Amount Regular',
        'psName': 'CapiHiddenAmount-Regular', 'version': 'Version 2.000'})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-250, sTypoLineGap=0, usWinAscent=900, usWinDescent=250, fsSelection=0x40, achVendID='CAPI')
    fb.setupPost()
    fb.setupHead(fontRevision=2.0, created=3848256000, modified=3848256000)
    t = newTable('sbix'); t.version = 1; t.flags = 1; t.strikes = {}
    for P in ppems:
        st = sbixStrike.Strike(ppem=P, resolution=72)
        st.glyphs['uniE000'] = sbixGlyph.Glyph(glyphName='uniE000', graphicType='png ', imageData=render(variant, P),
                                               originOffsetX=0, originOffsetY=0)
        t.strikes[P] = st
    fb.font['sbix'] = t
    fb.font.flavor = 'woff2'
    fb.save(out)

if __name__ == '__main__':
    build(*(sys.argv[2:3] or ['brume']), sys.argv[1])
