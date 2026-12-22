"""Draws the CraftShelf mark, an isometric bookcase, from numbers. Original artwork: no game textures.

The case is a cube with edges of 1. On each open side u runs left to right, v upwards and d into the case.
"""
from math import cos, radians, sin

C = 3 ** .5 / 2
SIZE, EDGE = 1024, 500
FRAME, INSET, DEEP = .1, .045, .36
WOOD = dict(top='#f2c78d', seam='#dcaa69', left='#dd9f57', right='#b87c3f', edge='#ffe3b8',
            back='#43261a', wall='#7a4a29', floor='#a56a35')
BOOK = dict(blue='#2f6bea', red='#ea5b45', cream='#fcefd8', green='#22a08a')
# start, width, height, colour, stripes (from, to in shares of the height), degrees it leans to the left
LEFT = [(.0, .27, .86, 'blue', [(.72, .82)], 0), (.27, .22, .68, 'cream', [(.14, .2), (.8, .86)], 0), (.662, .25, .76, 'red', [(.72, .82)], 14)]
RIGHT = [(.0, .3, .74, 'green', [(.72, .82)], 0), (.3, .32, .88, 'red', [(.14, .2), (.78, .84)], 0), (.62, .36, .77, 'blue', [(.72, .82)], 0)]


def left(u, v, d=0): return -C + C * u + C * d, .5 + .5 * u - v - .5 * d
def right(u, v, d=0): return C * u - C * d, 1 - .5 * u - v - .5 * d
def top(a, b): return C * (a - b), -1 + .5 * (a + b)


def tint(colour, k):
    """Below 1 darkens without turning grey; above 1 mixes in white."""
    rgb = [int(colour[i:i + 2], 16) for i in (1, 3, 5)]
    warm = rgb[0] > rgb[2]
    rgb = [c * k ** e for c, e in zip(rgb, (.8, 1.05, 1.35) if warm else (1.15, 1.05, .85))] if k <= 1 else [c + (255 - c) * (k - 1) for c in rgb]
    return '#' + ''.join(f'{min(255, round(c)):02x}' for c in rgb)


def dots(points): return [(SIZE / 2 + x * EDGE, SIZE / 2 + y * EDGE) for x, y in points]
def shape(points, fill): return f'<path fill="{fill}" d="M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in dots(points)) + 'Z"/>'


def rounded(points, r):
    p, out = dots(points), []
    for i, (x, y) in enumerate(p):
        ends = []
        for ox, oy in (p[i - 1], p[(i + 1) % len(p)]):
            n = ((ox - x) ** 2 + (oy - y) ** 2) ** .5
            ends.append(f'{x + (ox - x) * r / n:.1f} {y + (oy - y) * r / n:.1f}')
        out.append(f'{"L" if out else "M"}{ends[0]}Q{x:.1f} {y:.1f} {ends[1]}')
    return f'<path d="{"".join(out)}Z"/>'


def shelf(face, books, dim, name):
    a, b, w = FRAME, 1 - FRAME, 1 - 2 * FRAME
    hole = [face(a, a), face(b, a), face(b, b), face(a, b)]
    flip = face is right            # the side of a book that can be seen
    wall = b if flip else a
    out = [f'<clipPath id="{name}">{rounded(hole, 14)}</clipPath><g clip-path="url(#{name})">', shape(hole, tint(WOOD['back'], dim)),
           shape([face(wall, a), face(wall, b), face(wall, b, DEEP), face(wall, a, DEEP)], tint(WOOD['wall'], dim)),
           shape([face(a, a), face(b, a), face(b, a, DEEP), face(a, a, DEEP)], tint(WOOD['floor'], dim))]
    for start, wide, high, colour, stripes, lean in (reversed(books) if flip else books):
        t, x0, wide, high, colour = radians(lean), a + start * w, wide * w, high * w, BOOK[colour]
        def at(x, y, d=INSET): return face(x0 + x * cos(t) - y * sin(t), a + x * sin(t) + y * cos(t), d)
        side = 0 if flip else wide
        out += [shape([at(side, 0), at(side, high), at(side, high, DEEP), at(side, 0, DEEP)], tint(colour, dim * .62)),
                shape([at(0, high), at(wide, high), at(wide, high, DEEP), at(0, high, DEEP)], tint(colour, 1.3 if dim == 1 else 1.08)),
                shape([at(0, 0), at(wide, 0), at(wide, high), at(0, high)], tint(colour, dim))]
        band = tint(BOOK['blue'] if colour == BOOK['cream'] else BOOK['cream'], dim)
        out += [shape([at(0, y0 * high), at(wide, y0 * high), at(wide, y1 * high), at(0, y1 * high)], band) for y0, y1 in stripes]
    return ''.join(out) + '</g>'


def mark():
    e = .014
    out = [f'<clipPath id="o">{rounded([(0, -1), (C, -.5), (C, .5), (0, 1), (-C, .5), (-C, -.5)], 34)}</clipPath><g clip-path="url(#o)">',
           shape([(-C, -.5), (0, 0), (0, 1), (-C, .5)], WOOD['left']), shape([(0, 0), (C, -.5), (C, .5), (0, 1)], WOOD['right']),
           shape([(0, -1.01), (C + .01, -.5), (0, .003), (-C - .01, -.5)], WOOD['top'])]
    out += [shape([top(0, b - .008), top(1, b - .008), top(1, b + .008), top(0, b + .008)], WOOD['seam']) for b in (1 / 3, 2 / 3)]
    out += [shelf(left, LEFT, 1, 'l'), shelf(right, RIGHT, .8, 'r'),
            shape([left(0, 1), left(1, 1), left(1, 1 - e), left(0, 1 - e)], WOOD['edge']),
            shape([right(0, 1), right(1, 1), right(1, 1 - e), right(0, 1 - e)], tint(WOOD['edge'], .88)),
            shape([left(1 - e * .8, 0), left(1, 0), left(1, 1 - e), left(1 - e * .8, 1 - e)], tint(WOOD['left'], 1.35))]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {SIZE} {SIZE}">' + ''.join(out) + '</g></svg>\n'
