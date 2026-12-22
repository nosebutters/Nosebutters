"""Cuts the Romanian trails, ski slopes, lifts, peaks and huts out of an OpenStreetMap extract, into one small
file for each square of the map (data/osm/<x>_<y>.json). The app draws them without asking a busy public server.

usage: osm.py filtered.osm.pbf romania.poly out_dir
Data © OpenStreetMap contributors, ODbL."""
import json, math, os, re, shutil, sys
from collections import defaultdict
import osmium

CW, CH = 0.24, 0.18  # the same squares as in relief.js
TRAIL = {'red', 'blue', 'yellow', 'green', 'orange', 'black', 'purple', 'brown'}
PAINT = re.compile(r'^(red|blue|yellow|green|orange|black|purple|brown)_(stripe|triangle|cross|dot|circle|bar)$')
PISTE = {'downhill', 'skitour', 'nordic'}
LIFT = {'cable_car', 'gondola', 'mixed_lift', 'chair_lift', 'drag_lift', 't-bar', 'j-bar', 'platter', 'rope_tow', 'magic_carpet'}
HUT = {'alpine_hut', 'wilderness_hut'}


class Relations(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.colour, self.marks = {}, defaultdict(list)

    def relation(self, r):
        if r.tags.get('route') not in ('hiking', 'foot'):
            return
        sym = r.tags.get('osmc:symbol', '').split(':')
        paint = next((x for x in sym[2:4] if PAINT.match(x)), None)
        c = next((x for x in ((paint or '').split('_')[0], sym[0], r.tags.get('colour', '')) if x in TRAIL), '')
        for m in r.members:
            if m.type != 'w':
                continue
            if c or m.ref not in self.colour:
                self.colour[m.ref] = c
            if paint and len(self.marks[m.ref]) < 2 and paint not in self.marks[m.ref]:
                self.marks[m.ref].append(paint)


def simplify(p, tol):
    """Drops points that lie within tol metres of the line without them."""
    if len(p) < 3:
        return p
    kx, ky = 111320 * math.cos(math.radians(p[0][1])), 110540
    q, keep, stack = [(x * kx, y * ky) for x, y in p], {0, len(p) - 1}, [(0, len(p) - 1)]
    while stack:
        a, b = stack.pop()
        (ax, ay), (bx, by) = q[a], q[b]
        dx, dy = bx - ax, by - ay
        n, far, at = dx * dx + dy * dy, 0, None
        for i in range(a + 1, b):
            px, py = q[i][0] - ax, q[i][1] - ay
            t = max(0, min(1, (px * dx + py * dy) / n)) if n else 0
            d = math.hypot(px - t * dx, py - t * dy)
            if d > far:
                far, at = d, i
        if far > tol:
            keep.add(at)
            stack += [(a, at), (at, b)]
    return [p[i] for i in sorted(keep)]


class Shapes(osmium.SimpleHandler):
    def __init__(self, rel):
        super().__init__()
        self.rel, self.cells = rel, defaultdict(lambda: {'l': [], 'n': []})

    def place(self, o, lon, lat):
        name, hut = o.tags.get('name'), o.tags.get('tourism') in HUT
        if not name or not (hut or o.tags.get('natural') == 'peak'):
            return
        m = re.match(r'\s*(\d+(?:\.\d+)?)', o.tags.get('ele', ''))
        self.cells[(math.floor(lon / CW), math.floor(lat / CH))]['n'].append([name[:28], round(float(m[1])) if m else 0, int(hut), round(lon, 5), round(lat, 5)])

    def node(self, n):
        self.place(n, n.location.lon, n.location.lat)

    def way(self, w):
        p = [(n.location.lon, n.location.lat) for n in w.nodes if n.location.valid()]
        if len(p) < 2:
            return
        if w.tags.get('tourism') in HUT:
            self.place(w, (min(x for x, _ in p) + max(x for x, _ in p)) / 2, (min(y for _, y in p) + max(y for _, y in p)) / 2)
        piste, marks = w.tags.get('piste:type'), None
        if w.tags.get('aerialway') in LIFT:
            kind, key = 'l', ''
        elif piste == 'skitour':
            kind, key = 's', ''
        elif piste in PISTE:
            kind, key = 'p', 'nordic' if piste == 'nordic' else w.tags.get('piste:difficulty', '')
        elif w.id in self.rel.colour:
            kind, key, marks = 'h', self.rel.colour[w.id], self.rel.marks.get(w.id)
        else:
            return
        name = w.tags.get('name') or w.tags.get('piste:name') or ''
        q = [(round(x * 1e5), round(y * 1e5)) for x, y in simplify(p, 2.5)]
        flat = [*q[0]] + [d for a, b in zip(q, q[1:]) for d in (b[0] - a[0], b[1] - a[1])]
        # Every square that the line passes through gets the whole line.
        hit = {(math.floor(x / CW), math.floor(y / CH)) for a, b in zip(p, p[1:]) for t in (0, .25, .5, .75, 1) for x, y in [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)]}
        for c in hit:
            self.cells[c]['l'].append([kind, key, ','.join(marks or []), name, flat])


def border(path):
    ring, rings = [], []
    for line in open(path):
        s = line.split()
        if len(s) == 2:
            ring.append((float(s[0]), float(s[1])))
        elif ring:
            rings.append(ring)
            ring = []
    return max(rings, key=len)


def inside(ring, x, y):
    ok = False
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            ok = not ok
    return ok


def main(src, poly, out):
    rel = Relations()
    rel.apply_file(src)
    shapes = Shapes(rel)
    shapes.apply_file(src, locations=True)
    ring = border(poly)
    # Only squares that lie wholly in Romania: at the border the neighbour's side would be missing.
    xs, ys = [x for x, _ in ring], [y for _, y in ring]
    whole = [(x, y) for x in range(math.floor(min(xs) / CW), math.ceil(max(xs) / CW)) for y in range(math.floor(min(ys) / CH), math.ceil(max(ys) / CH))
             if all(inside(ring, (x + i / 4) * CW, (y + j / 4) * CH) for i in range(5) for j in range(5))]
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    size, full = 0, []
    for c in whole:
        d = shapes.cells.get(c)
        if d and (d['l'] or d['n']):
            text = json.dumps(d, ensure_ascii=False, separators=(',', ':'))
            size += len(text.encode())
            full.append(f'{c[0]},{c[1]}')
            open(f'{out}/{c[0]}_{c[1]}.json', 'w', encoding='utf-8').write(text)
    empty = [f'{x},{y}' for x, y in whole if f'{x},{y}' not in set(full)]
    json.dump({'credit': '© OpenStreetMap contributors, ODbL', 'full': full, 'empty': empty}, open(f'{out}/index.json', 'w'), separators=(',', ':'))
    print(f'{len(whole)} squares, {len(full)} with something in them, {size / 1e6:.1f} MB,', sum(len(shapes.cells[tuple(map(int, k.split(",")))]["l"]) for k in full), 'lines')
    if len(full) < 100:
        sys.exit('Far too little: not saving this')


if __name__ == '__main__':
    main(*sys.argv[1:])
