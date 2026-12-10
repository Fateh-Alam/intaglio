"""Compile the original Edgeprint film-edge lettering into web type and SVG paths.
One-time authoring dependencies: python -m pip install fonttools brotli shapely
Run python scripts/edgeprint-type.py, then node scripts/brand-assets.ts.
"""

import json
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from shapely import LineString, Polygon, box, union_all
from shapely.affinity import scale, translate
from shapely.geometry.polygon import orient

ROOT = Path(__file__).resolve().parents[1]

# 40-unit film edge, square terminals, bevel joins. The SILVERGRAIN letters,
# their widths, the lockup tracking and all three punches come from study 06.
ALPHABET = {
    "A": (20, "M2 38L8 2H12L18 38M5 25H15"),
    "B": (20, "M2 38V2H12L16 6V15L12 19H2M12 19L17 23V34L13 38H2"),
    "C": (20, "M17 6L13 2H6L2 6V34L6 38H13L17 34"),
    "D": (20, "M2 38V2H11L17 8V32L11 38Z"),
    "E": (17, "M15 2H2V38H15M2 19H13"),
    "F": (17, "M2 38V2H15M2 19H13"),
    "G": (20, "M17 6L13 2H6L2 6V34L6 38H13L17 34V21H10"),
    "H": (20, "M2 2V38M17 2V38M2 19H17"),
    "I": (9, "M4.5 2V38"),
    "J": (17, "M14 2V34L10 38H5L2 35"),
    "K": (20, "M2 2V38M17 2L2 23M8 16L18 38"),
    "L": (17, "M2 2V38H15"),
    "M": (26, "M2 38V2L13 23L24 2V38"),
    "N": (20, "M2 38V2L17 38V2"),
    "O": (20, "M6 2H13L17 6V34L13 38H6L2 34V6Z"),
    "P": (20, "M2 38V2H12L17 7V17L13 21H2"),
    "Q": (21, "M6 2H13L17 6V33L12 38H6L2 34V6ZM10 29L20 40"),
    "R": (20, "M2 38V2H12L16 6V17L12 21H2M9 21L18 38"),
    "S": (19, "M16 5L13 2H6L2 6V16L6 20H12L16 24V34L12 38H5L2 35"),
    "T": (20, "M0 2H20M10 2V38"),
    "U": (20, "M2 2V34L6 38H13L17 34V2"),
    "V": (20, "M2 2L9 38H11L18 2"),
    "W": (29, "M2 2L6 38H8L14 16L21 38H23L27 2"),
    "X": (20, "M2 2L18 38M18 2L2 38"),
    "Y": (20, "M1 2L10 21L19 2M10 21V38"),
    "Z": (19, "M2 2H16L2 38H17"),
    "0": (20, "M6 2H13L17 6V34L13 38H6L2 34V6ZM4 29L15 11"),
    "1": (20, "M3 9L10 2V38M3 38H17"),
    "2": (20, "M2 9V6L6 2H13L17 6V13L2 32V38H17"),
    "3": (20, "M2 6L6 2H13L17 6V15L13 19H7M13 19L17 23V34L13 38H6L2 34"),
    "4": (20, "M13 38V2H10L2 26H18"),
    "5": (20, "M17 2H3V17H12L17 22V34L13 38H6L2 34"),
    "6": (20, "M16 5L13 2H7L2 8V34L6 38H13L17 34V22L13 18H7L2 22"),
    "7": (20, "M1 2H17V7L6 38"),
    "8": (20, "M6 2H13L17 6V15L13 19H6L2 15V6ZM6 19L2 23V34L6 38H13L17 34V23L13 19"),
    "9": (20, "M3 35L6 38H12L17 32V6L13 2H6L2 6V18L6 22H12L17 18"),
    ".": (7, "M3 34V39"), ",": (8, "M5 34V38L2 43"),
    "·": (9, "M4 17V22"), ":": (8, "M4 11V16M4 29V34"),
    "!": (8, "M4 2V28M4 34V39"), "/": (17, "M1 40L16 0"),
    "-": (15, "M1 20H14"), "—": (28, "M1 20H27"),
    "'": (7, "M4 0V8"), "’": (7, "M5 0V5L2 9"),
    "&": (23, "M21 38L5 13V6L9 2H13L16 5V11L2 28V34L6 38H12L21 22"),
}


def expand(d):
    pen = RecordingPen()
    parse_path(d, pen)
    paths = []
    for op, points in pen.value:
        if op == "moveTo":
            stroke = list(points)
        elif op == "lineTo":
            stroke.extend(points)
        elif op in ("closePath", "endPath"):
            if op == "closePath" and stroke[0] != stroke[-1]:
                stroke.append(stroke[0])
            if len(stroke) > 1:
                paths.append(LineString(stroke).buffer(2.15, cap_style="flat", join_style="bevel"))
    return union_all(paths)


INK = {char: expand(d) for char, (_, d) in ALPHABET.items()}


def positioned_letters(text, tracking=4.2):
    cursor, shapes = 0, []
    for char in text:
        shapes.append(translate(INK[char], xoff=cursor))
        cursor += ALPHABET[char][0] + tracking
    return shapes


def contours(shape):
    polygons = [shape] if isinstance(shape, Polygon) else shape.geoms
    for polygon in polygons:
        polygon = orient(polygon, sign=1)
        for ring in (polygon.exterior, *polygon.interiors):
            yield list(ring.coords)[:-1]


def svg_path(shape):
    def number(v):
        return f"{v:.3f}".rstrip("0").rstrip(".")
    return "".join("M" + "L".join(f"{number(x)} {number(y)}" for x, y in ring) + "Z"
                   for ring in contours(shape))


def build_paths():
    sg = translate(scale(union_all(positioned_letters("SG", tracking=3)), 1.325, 1.325, origin=(0, 0)), 18.175, 23.5)
    punches = [box(82, y, 88, y + 7) for y in (28, 46, 64)]
    plate = Polygon([(6, 14), (94, 14), (94, 80), (87, 87), (6, 87)])
    mark = plate.difference(union_all([sg, *punches]))
    letters = positioned_letters("SILVERGRAIN")
    # Tight viewBox for fluid sizing without 100-unit icon padding in the lockup.
    x, y, right, bottom = union_all(letters).bounds
    glyphs = []
    for letter in letters:
        normalized = translate(letter, -x, -y)
        left, _, end, _ = normalized.bounds
        glyphs.append({"x": round(left, 3), "width": round(end - left, 3), "path": svg_path(normalized)})
    # A grid-fit optical cut preserves the counters at 16 CSS pixels.
    small = ("M0 1H16V13L14 15H0Z"
             "M3 3H6V4H3V7H5L6 8V12L5 13H2V12H5V9H3L2 8V4Z"
             "M9 3H12V4H9V12H11V9H10V8H12V12L11 13H9L8 12V4Z"
             "M14 4H15V6H14ZM14 7H15V9H14ZM14 10H15V12H14Z")
    data = {"mark": svg_path(mark), "smallMark": small, "letters": glyphs,
            "width": round(right - x, 3), "height": round(bottom - y, 3)}
    target = ROOT / "app/components/brand/edgeprint.json"
    target.write_text(json.dumps(data, indent=2) + "\n")


def build_font():
    glyphs = {".notdef": TTGlyphPen(None).glyph(), "space": TTGlyphPen(None).glyph()}
    widths = {".notdef": (520, 0), "space": (265, 0)}
    cmap = {32: "space"}
    for char, shape in INK.items():
        name = f"uni{ord(char):04X}"
        pen = TTGlyphPen(None)
        for ring in contours(shape):
            points = [(round((x + 2) * 20), round((40 - y) * 20)) for x, y in ring]
            pen.moveTo(points[0])
            for point in points[1:]:
                pen.lineTo(point)
            pen.closePath()
        glyphs[name] = pen.glyph()
        widths[name] = (round((ALPHABET[char][0] + 4.2) * 20), round((shape.bounds[0] + 2) * 20))
        for alias in {char, char.lower()}:
            cmap[ord(alias)] = name
    font = FontBuilder(1000, isTTF=True)
    font.setupGlyphOrder(list(glyphs))
    font.setupCharacterMap(cmap)
    font.setupGlyf(glyphs)
    font.setupHorizontalMetrics(widths)
    font.setupHorizontalHeader(ascent=880, descent=-120)
    font.setupNameTable({"familyName": "Silvergrain Edgeprint", "styleName": "Regular",
                         "uniqueFontIdentifier": "SilvergrainEdgeprint-Regular-1",
                         "fullName": "Silvergrain Edgeprint Regular", "psName": "SilvergrainEdgeprint-Regular"})
    font.setupOS2(sTypoAscender=880, sTypoDescender=-120, sTypoLineGap=0, usWinAscent=900, usWinDescent=140,
                  sCapHeight=800, sxHeight=800)
    font.setupPost()
    font.font.recalcTimestamp = False
    font.font["head"].created = font.font["head"].modified = 3800000000
    font.font.flavor = "woff2"
    font.save(ROOT / "app/fonts/Edgeprint.woff2")


if __name__ == "__main__":
    build_paths()
    build_font()
