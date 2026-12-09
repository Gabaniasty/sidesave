"""Which of the engine's vehicle models have no picture in public/art/pictures.js?

Run from the repo root:  vendor/save-garage/.venv/Scripts/python -I scripts/vehicle-pictures.py
It reads the engine's catalogue (vendor/save-garage/engine/garagedata.py MODELS) and the picture index
(public/art/pictures.js, window.SG_ART.vehicles: key = model name or 8-hex model hash -> [label, file, w, h]) and matches
each model the same way the Garage tab does (src/lib/art.ts vehiclePic): by model hash, by model name, by the name
without a damaged/broken-up suffix (bus2_dmg is bus2), then by the picture's label (exact, then ignoring case,
spacing and punctuation). Nothing is downloaded and the engine is not changed.
"""
import importlib.util
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('garagedata', ROOT / 'vendor/save-garage/engine/garagedata.py')
gd = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gd)

js = (ROOT / 'public/art/pictures.js').read_text(encoding='utf-8')
art = json.loads(re.search(r'window\.SG_ART\s*=\s*(\{.*?\})\s*;\s*$', js, re.S | re.M).group(1))['vehicles']
# the pictures scripts/sync-art.cjs adds for vehicles with no photo (drawn from the 3D models), where none is set
for extra in re.findall(r'\(window\.SG_ART\.vehicles,\s*(\{.*?\})\);\s*$', js, re.S | re.M):
    for k, v in json.loads(extra).items():
        art.setdefault(k, v)


def loose(s):
    return re.sub(r'[^a-z0-9]', '', s.lower())


by_label = {}
by_loose = {}
for v in art.values():
    by_label.setdefault(v[0].strip().lower(), v)
    by_loose.setdefault(loose(v[0]), v)

how = {'hash': 0, 'name': 0, 'name variant': 0, 'label': 0, 'label (loose)': 0}
missing = []
for m in gd.MODELS:
    name, mh, _spec, label, cls = m[0], m[1], m[2], m[3], m[4]
    hx = '%08x' % (mh & 0xFFFFFFFF)
    if hx in art:
        how['hash'] += 1
    elif name and name in art:
        how['name'] += 1
    elif name and re.sub(r'_(dmg|frag|damaged|broken)$', '', name, flags=re.I) in art:
        how['name variant'] += 1
    elif label.strip().lower() in by_label:
        how['label'] += 1
    elif loose(label) in by_loose:
        how['label (loose)'] += 1
    else:
        missing.append((hx, name, label, cls))

total = len(gd.MODELS)
print(f'{total} models, {total - len(missing)} with a picture, {len(missing)} without.')
print('matched by: ' + ', '.join(f'{k} {n}' for k, n in how.items()))
for hx, name, label, cls in sorted(missing, key=lambda r: (r[3], r[2])):
    print(f'  {hx}  {name or "-":<18} {label:<28} {cls}')
sys.exit(0)
