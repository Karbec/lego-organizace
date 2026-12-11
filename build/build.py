#!/usr/bin/env python3
"""Sestaví data pro stránku.

Vezme inventáře sad z build/sets/*.json, dílky sady EV3 45544 (z PDF níže)
a Technic dílky z knihovny LDraw, zkopíruje jejich 3D soubory (včetně všech
podsouborů) do ../ldraw/parts a vygeneruje ../data/parts.js.

Použití:  python3 build/build.py [/cesta/k/rozbalene/ldraw]
Bez cesty si knihovnu LDraw stáhne do build/.cache (cca 140 MB).
"""
import glob, io, json, os, re, shutil, sys, urllib.request, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)
OUT_PARTS = os.path.join(OUT, 'ldraw', 'parts')


def get_library():
    if len(sys.argv) > 1:
        return sys.argv[1]
    cache = os.path.join(HERE, '.cache')
    lib = os.path.join(cache, 'ldraw')
    if not os.path.isdir(lib):
        print('Stahuji knihovnu LDraw…')
        data = urllib.request.urlopen('https://library.ldraw.org/library/updates/complete.zip').read()
        zipfile.ZipFile(io.BytesIO(data)).extractall(cache)
    return lib


LIB = get_library()

# Sady, které se nabízí v „Moje sady“ – výchozí počet vlastněných kusů
OWNED_DEFAULT = {'45544-1': 3, '45560-1': 5, '31313-1': 1}

# Sada LEGO Mindstorms EV3 Education (45544) podle EV3-Parts-List.pdf
# (element ID, LDraw díl, LDraw barva, počet, český název)
EV3 = [
    ('4239601', '32123a', 14, 10, 'Průchodka ½, žlutá'),
    ('4211622', '3713', 71, 10, 'Průchodka 1 modul, šedá'),
    ('4121715', '2780', 0, 60, 'Kolík s třením 2 moduly, černý'),
    ('4211807', '3673', 71, 10, 'Kolík 2 moduly, šedý'),
    ('4666579', '3749', 19, 8, 'Kolík s osou 2 moduly, béžový'),
    ('4514554', '32556a', 19, 6, 'Kolík 3 moduly, béžový'),
    ('4206482', '43093', 1, 20, 'Kolík s třením / osa 2 moduly, modrý'),
    ('4514553', '6558', 1, 30, 'Kolík s třením 3 moduly, modrý'),
    ('4140806', '32054', 4, 22, 'Kolík s průchodkou 3 moduly, červený'),
    ('6031821', '6587', 28, 2, 'Osa s čepem 3 moduly, tmavě béžová'),
    ('4560177', '87083', 72, 2, 'Osa s dorazem 4 moduly, tmavě šedá'),
    ('4499858', '55013', 72, 2, 'Osa s dorazem 8 modulů, tmavě šedá'),
    ('4142865', '32062', 4, 10, 'Osa 2 moduly, červená'),
    ('4211815', '4519', 71, 14, 'Osa 3 moduly, šedá'),
    ('370526', '3705', 0, 4, 'Osa 4 moduly, černá'),
    ('4211639', '32073', 71, 6, 'Osa 5 modulů, šedá'),
    ('370626', '3706', 0, 4, 'Osa 6 modulů, černá'),
    ('4211805', '44294', 71, 5, 'Osa 7 modulů, šedá'),
    ('370726', '3707', 0, 2, 'Osa 8 modulů, černá'),
    ('4535768', '60485', 71, 2, 'Osa 9 modulů, šedá'),
    ('373726', '3737', 0, 2, 'Osa 10 modulů, černá'),
    ('370826', '3708', 0, 2, 'Osa 12 modulů, černá'),
    ('4173941', '41669', 15, 4, 'Ukazatel 3 moduly, bílý'),
    ('4552347', '60484', 0, 4, 'T-nosník 3×3, černý'),
    ('6006140', '60483', 0, 4, 'Nosník s křížovým otvorem 2 moduly, černý'),
    ('4142822', '32523', 0, 2, 'Nosník 3 moduly, černý'),
    ('6007973', '32523', 2, 4, 'Nosník 3 moduly, zelený'),
    ('4153718', '32523', 4, 4, 'Nosník 3 moduly, červený'),
    ('4509376', '32523', 1, 4, 'Nosník 3 moduly, modrý'),
    ('4153707', '32523', 14, 4, 'Nosník 3 moduly, žlutý'),
    ('4141270', '32140', 4, 6, 'Úhlový nosník 2×4, červený'),
    ('4211713', '32526', 71, 2, 'Úhlový nosník 3×5, šedý'),
    ('4585040', '32526', 15, 4, 'Úhlový nosník 3×5, bílý'),
    ('4211651', '32316', 71, 4, 'Nosník 5 modulů, šedý'),
    ('4495930', '32524', 71, 4, 'Nosník 7 modulů, šedý'),
    ('4211866', '40490', 71, 6, 'Nosník 9 modulů, šedý'),
    ('4611705', '32525', 71, 4, 'Nosník 11 modulů, šedý'),
    ('4522934', '41239', 71, 6, 'Nosník 13 modulů, šedý'),
    ('4542578', '32278', 15, 6, 'Nosník 15 modulů, bílý'),
    ('4509912', '32348', 15, 6, 'Úhlový nosník 4×4, bílý'),
    ('4211624', '32271', 71, 4, 'Úhlový nosník 3×7, šedý'),
    ('4112282', '6629', 0, 4, 'Úhlový nosník 4×6, černý'),
    ('4495412', '32009', 15, 4, 'Dvojitě lomený nosník 3×7, bílý'),
    ('4539880', '64179', 71, 3, 'Rám 5×7, šedý'),
    ('4540797', '64178', 71, 1, 'Rám 5×11, šedý'),
    ('4560175', '87082', 71, 4, 'Dvojitý kolík 3 moduly, šedý'),
    ('4225033', '55615', 71, 6, 'Dvojitý kolík 3×3, šedý'),
    ('4296059', '48989', 71, 4, 'Úhlový kolíkový spoj 3×3, šedý'),
    ('4211775', '6536', 71, 8, 'Křížový blok 2 moduly, šedý'),
    ('4210857', '42003', 72, 8, 'Křížový blok 3 moduly, tmavě šedý'),
    ('4538007', '63869', 71, 6, 'Křížový blok 3×2, šedý'),
    ('4121667', '32184', 0, 8, 'Dvojitý křížový blok 3 moduly, černý'),
    ('4162857', '41678', 0, 4, 'Vidlice křížového bloku 2×2, černá'),
    ('4140430', '32291', 0, 4, 'Křížový blok 2×2, černý'),
    ('6008527', '44809', 4, 2, 'Příčný nosník 2×1, červený'),
    ('4563044', '33299a', 0, 2, 'Kolík s rukojetí 3 moduly, černý'),
    ('4142236', '32449', 0, 2, 'Poloviční nosník 4 moduly, černý'),
    ('6009019', '99773', 71, 4, 'Poloviční trojúhelník 5×3, šedý'),
    ('4502595', '57585', 71, 2, 'Trojramenný úhlový blok 3×120°, šedý'),
    ('4526985', '75535', 71, 4, 'Trubička 2 moduly, šedá'),
    ('4513174', '59443', 4, 6, 'Spojka os 2 moduly, červená'),
    ('4107085', '32013', 0, 4, 'Úhlový blok 1 (0°), černý'),
    ('4107783', '32034', 0, 4, 'Úhlový blok 2 (180°), černý'),
    ('4107767', '32014', 0, 2, 'Úhlový blok 6 (90°), černý'),
    ('4198367', '45590', 0, 4, 'Gumová spojka os 2 moduly, černá'),
    ('4514559', '3647', 72, 4, 'Ozubené kolo 8 zubů, tmavě šedé'),
    ('4565452', '6589', 19, 2, 'Kuželové kolo 12 zubů, béžové'),
    ('4640536', '94925', 71, 4, 'Ozubené kolo 16 zubů, šedé'),
    ('4514558', '3648b', 72, 4, 'Ozubené kolo 24 zubů, tmavě šedé'),
    ('4285634', '3649', 71, 2, 'Ozubené kolo 40 zubů, šedé'),
    ('4177431', '32270', 0, 2, 'Dvojité kuželové kolo 12 zubů, černé'),
    ('4177430', '32269', 0, 2, 'Dvojité kuželové kolo 20 zubů, černé'),
    ('4255563', '32498', 0, 2, 'Dvojité kuželové kolo 36 zubů, černé'),
    ('4211510', '4716', 71, 2, 'Šnek, šedý'),
    ('4248204', '32072', 0, 4, 'Ozubené kolo 4 zuby (knoflík), černé'),
    ('4652235', '99009', 71, 2, 'Otočný stůl spodek 28 zubů, šedý'),
    ('4652236', '99010', 0, 2, 'Otočný stůl vršek 28 zubů, černý'),
    ('4582792', '57519', 0, 4, 'Řetězové kolo 40,7×15 mm, černé'),
    ('4634091', '56908', 71, 2, 'Disk kola 43,2×26 mm, šedý'),
    ('6035364', '41897', 0, 2, 'Nízkoprofilová pneumatika 56×28 mm, černá'),
    ('6028041', '2815', 0, 4, 'Pneumatika 30,4×4 mm, černá'),
    ('4587275', '4185a', 72, 4, 'Disk 24×4 mm, tmavě šedý'),
    ('6023956', '99948', 80, 1, 'Ocelová kulička, stříbrná'),
    ('4610380', '92911', 72, 1, 'Kulové ložisko, tmavě šedé'),
    ('6014648', '57518', 0, 54, 'Článek pásu 5×1,5 modulu, černý'),
    ('4566249', '87086', 0, 1, 'Pravý zakřivený panel 3×5, černý'),
    ('4566251', '87080', 0, 1, 'Levý zakřivený panel 3×5, černý'),
    ('4543490', '64682', 0, 1, 'Pravý zakřivený panel 5×11, černý'),
    ('4541326', '64392', 0, 1, 'Levý zakřivený panel 5×11, černý'),
    ('6009996', '95646', 15, 1, 'EV3 kostka (řídicí jednotka)'),
    ('6012820', '95656', 71, 1, 'Nabíjecí baterie'),
    ('6009430', '95658', 15, 2, 'Velký motor'),
    ('6008577', '99455', 15, 1, 'Střední motor'),
    ('6008919', '95650', 15, 1, 'Senzor barev'),
    ('6008472', '95648', 15, 2, 'Dotykový senzor'),
    ('6008924', '95652', 15, 1, 'Ultrazvukový senzor'),
    ('6008916', '99380', 15, 1, 'Gyroskopický senzor'),
    ('6024581', '11145', 0, 4, 'Kabel 25 cm'),
    ('6024583', '11146', 0, 2, 'Kabel 35 cm'),
    ('6024585', '11147', 0, 1, 'Kabel 50 cm'),
    ('6036901', None, 0, 1, 'USB kabel'),
]

CATEGORIES = [  # (klíč, název, regex na anglický název LDraw)
    ('elektronika', 'Elektronika', r'^Electric|Motor|Linear Actuator|Battery|Sensor|Cable|Hub'),
    ('pneumatika', 'Pneumatika', r'Pneumatic'),
    ('podvozek', 'Řízení, tlumiče, klouby', r'Shock Absorber|Suspension|Steering|Universal Joint|Ball Joint|Constant Velocity|Link'),
    ('kola', 'Kola, pneumatiky, pásy', r'Wheel|Tyre|Tire|Rim|Tread|Sprocket'),
    ('ozubeni', 'Ozubená kola a převody', r'Gear|Worm|Turntable|Rack|Differential|Gearbox|Clutch'),
    ('panely', 'Panely', r'Panel|Fairing'),
    ('cepy', 'Kolíky (piny)', r'\bPin\b(?!.*(Connector|Joiner|Block))|Axle Pin'),
    ('osy', 'Osy', r'^Technic Axle(?! Joiner| Connector| and)|Axle \d|Axle Towball'),
    ('spojky', 'Spojky, bloky, průchodky', r'Connector|Cross Block|Joiner|Bush|Angle Connector|Technic.*Block'),
    ('nosniky', 'Nosníky (liftarmy)', r'Technic Beam|Liftarm|Technic Brick|Technic Plate'),
    ('kostky', 'Kostky a desky', r'^Brick|^Plate|^Tile|^Slope|^Wedge|^Panel|^Baseplate|^Round|^Cone|^Arch|^Bracket'),
    ('minifig', 'Figurky a doplňky', r'Minifig|Figure|Animal|Plant|Flower|Accessory'),
    ('ostatni', 'Ostatní', r'.'),
]


def categorize(title):
    for key, _, rx in CATEGORIES:
        if re.search(rx, title):
            return key
    return 'ostatni'


# --- index celé knihovny: (podsložka, normalizovaný odkaz) -> skutečná cesta ---
index = {}
for sub in ('parts', 'p'):
    root = os.path.join(LIB, sub)
    for dp, _, fns in os.walk(root):
        rel = os.path.relpath(dp, root)
        for fn in fns:
            if fn.lower().endswith('.dat'):
                r = fn.lower() if rel == '.' else (rel.replace(os.sep, '/') + '/' + fn).lower()
                index[(sub, r)] = os.path.join(dp, fn)


def resolve(ref):
    """Odkaz z řádku typu 1 -> (klíč zdroje, plochý název výstupu)."""
    r = ref.replace('\\', '/').lower()
    for sub in ('parts', 'p'):
        if (sub, r) in index:
            flat = r.replace('/', '__')
            return (sub, r), ('p__' + flat if sub == 'p' else flat)
    return None, None


done, missing = {}, set()


def copy_closure(ref):
    key, flat = resolve(ref)
    if key is None:
        missing.add(ref)
        return None
    if key in done:
        return flat
    done[key] = flat
    out_lines = []
    with open(index[key], encoding='utf-8', errors='replace') as f:
        for line in f:
            parts = line.split()
            if len(parts) >= 15 and parts[0] == '1':
                sub_flat = copy_closure(' '.join(parts[14:]))
                if sub_flat is None:
                    continue
                line = ' '.join(parts[:14] + [sub_flat]) + '\n'
            out_lines.append(line)
    with open(os.path.join(OUT_PARTS, flat), 'w', encoding='utf-8') as f:
        f.writelines(out_lines)
    return flat


def title_of(part):
    key, _ = resolve(part + '.dat')
    with open(index[key], encoding='utf-8', errors='replace') as f:
        return f.readline()[2:].strip()


# Čísla designu LEGO (inventáře z Brickset), která se v LDraw/BrickLink jmenují jinak
DESIGN_ALIAS = {
    '42137': '32140', '42798': '3713', '49750': '4185a', '65668': '4185a', '40147': '60483', '42155': '32014',
    '42142': '32184', '42127': '32013', '42136': '32123a', '42479': '57518', '42796': '42003', '42134': '32034',
    '40146': '44809', '42149': '6629', '42160': '32271', '42163': '6536', '42165': '32348', '42156': '32192',
    '42128': '32016', '41488': '32015', '65123': '6632', '28626': '85861', '42191': '63869', '3274': '3626c',
    '35399': '24246', '43500': '11947', '43499': '11946', '49135': '32072', '63782': '32449', '65193': '99773',
    '44864': '11478', '28570': '32063', '44862': '41677', '17715': '87994', '51488': '56908', '51150': '15038',
    '59605': '32056', '65125': '32250', '13927': '50451', '44842': '4085c', '6006140': '60483', '74695': '60483',
    '6590': '3713', '6562': '3749', '33299': '33299a', '58486': '32065',
}


def ldraw_part(num):
    """Číslo dílu z BrickLinku/Rebrickable -> název souboru v LDraw (nebo None)."""
    n = DESIGN_ALIAS.get(num.strip(), num).lower().strip()
    cands = [n, n + 'a', n + 'b', n + 'c', re.sub(r'pr\d+$|pat\d+$', '', n), re.sub(r'[a-z]$', '', n)]
    for c in dict.fromkeys(cands):
        if c and ('parts', c + '.dat') in index:
            t = title_of(c)
            m = re.match(r'~Moved to (\S+)', t)
            if m:
                return ldraw_part(m.group(1))
            return c
    return None


# --- barvy z LDConfig: název -> kód, a tabulka pro stránku ---
COLORS, by_name = {}, {}
for line in open(os.path.join(LIB, 'LDConfig.ldr'), encoding='utf-8', errors='replace'):
    m = re.match(r'0 !COLOUR (\S+)\s+CODE\s+(\d+)\s+VALUE\s+#(\w+)', line)
    if m:
        name, code, hexv = m.group(1), int(m.group(2)), m.group(3)
        COLORS[code] = [name.replace('_', ' '), '#' + hexv]
        by_name.setdefault(re.sub(r'[^a-z]', '', name.lower()), code)
COLOR_ALIAS = {'lightgray': 'lightgrey', 'darkgray': 'darkgrey', 'flatdarkgray': 'darkgrey',
               'lightbluishgray': 'lightbluishgrey', 'darkbluishgray': 'darkbluishgrey',
               'pearldarkgray': 'pearldarkgrey', 'pearllightgray': 'pearllightgrey',
               'transclear': 'transclear', 'chromesilver': 'chromesilver', 'silver': 'flatsilver',
               'metallicsilver': 'metallicsilver', 'brightlightyellow': 'brightlightyellow'}
# Oficiální názvy barev LEGO (inventáře z Brickset) -> kód LDraw
LEGO_COLORS = {
    'Black': 0, 'Medium Stone Grey': 71, 'Bright Blue': 1, 'White': 15, 'Dark Stone Grey': 72, 'Bright Red': 4,
    'Bright Yellow': 14, 'Brick Yellow': 19, 'Bright Yellowish Green': 27, 'Bright Orange': 25, 'Reddish Brown': 70,
    'Dark Green': 2, 'Medium Azur': 322, 'Sand Yellow': 28, 'Medium Lilac': 85, 'Bright Green': 10, 'Transparent': 47,
    'Multicombination': 15, 'Flame Yellowish Orange': 191, 'Bright Purple': 5, 'Transparent Light Blue': 43,
    'Medium Lavender': 30, 'Bright Reddish Violet': 26, 'Transparent Red': 36, 'Silver Metallic': 179, 'Dark Orange': 484,
    'Dark Azur': 321, 'Warm Gold': 297, 'Dark Brown': 308, 'Transparent Blue': 33, 'Earth Blue': 272, 'Light Purple': 29,
    'Bright Bluish Green': 3, 'Transparent Yellow': 46, 'Light Royal Blue': 212, 'Lavender': 31, 'Sand Green': 378,
    'Cool Yellow': 226, 'Dark Red': 320, 'New Dark Red': 320, 'Transparent Medium Reddish Violet': 37,
    'Transparent Light Blue With Opalescence': 43, 'Transparent Light Blue With Glitter': 43, 'Aqua': 323,
    'Medium Nougat': 84, 'Vibrant Coral': 353, 'Earth Green': 288, 'Transparent Bright Green': 35, 'Gold Ink': 297,
    'Transparent Bright Orange': 57, 'Transparent Brown': 40, 'Transparent Fluorescent Green': 42, 'Olive Green': 330,
    'Spring Yellowish Green': 326, 'Nougat': 92, 'Transparent Bright Violet': 52, 'Transparent Green': 34, 'Medium Blue': 73,
}
unknown_colors = set()


def color_code(name):
    if isinstance(name, int):
        return name
    if name in LEGO_COLORS:
        return LEGO_COLORS[name]
    k = re.sub(r'[^a-z]', '', (name or '').lower().replace('grey', 'gray'))
    k = COLOR_ALIAS.get(k, k)
    for cand in (k, k.replace('gray', 'grey')):
        if cand in by_name:
            return by_name[cand]
    unknown_colors.add(name)
    return 71


if os.path.isdir(OUT_PARTS):
    shutil.rmtree(OUT_PARTS)
os.makedirs(OUT_PARTS)
shutil.copy(os.path.join(LIB, 'LDConfig.ldr'), os.path.join(OUT, 'ldraw', 'LDConfig.ldr'))

items = {}   # (ldraw díl nebo bl:číslo, barva) -> položka
sets_meta = []


EV3_BY_ELEMENT = {e[0]: e for e in EV3 if e[1]}


def add(num, color, qty, set_id, en=None, element=None, name_cz=None, ldraw=None):
    element = str(element) if element else None
    if not ldraw and element in EV3_BY_ELEMENT:
        ldraw = EV3_BY_ELEMENT[element][1]
    ld = ldraw or ldraw_part(num)
    key = (ld or 'bl:' + num.lower(), color)
    it = items.get(key)
    if not it:
        title = title_of(ld) if ld else (en or num)
        it = items[key] = {'id': f'{ld or num.lower()}-{color}', 'part': ld, 'bl': num, 'color': color,
                           'en': title.lstrip('=_ ') if ld else (en or num).capitalize(), 'name': None, 'element': None,
                           'cat': categorize(title), 'sets': {}}
        if ld:
            copy_closure(ld + '.dat')
    if name_cz:
        it['name'] = name_cz
    if element and not it['element']:
        it['element'] = element
    it['sets'][set_id] = it['sets'].get(set_id, 0) + qty


# 1) inventáře sad stažené z Rebrickable / BrickLink / Brickset
set_files = sorted(glob.glob(os.path.join(HERE, 'sets', '*.json')))
have = set()
for fp in set_files:
    d = json.load(open(fp, encoding='utf-8'))
    sid = d['set']
    have.add(sid)
    for p in d['parts']:
        add(str(p['part']), color_code(p['color']), int(p['qty']), sid, en=p.get('name'), element=p.get('element'))
    sets_meta.append({'id': sid, 'name': d['name'], 'year': d.get('year'), 'season': d.get('season'),
                      'fll': bool(d.get('season')), 'owned': OWNED_DEFAULT.get(sid, 0)})

# 2) EV3 45544 z oficiálního PDF – české názvy; inventář, pokud chybí v build/sets
for elem, part, color, qty, name in EV3:
    if not part:
        if '45544-1' not in have:
            add('usb', 0, qty, '45544-1', en='USB Cable', element=elem, name_cz=name)
        continue
    if '45544-1' in have:
        key = (part, color)
        if key in items:
            items[key]['name'] = name
            items[key]['element'] = items[key]['element'] or elem
    else:
        add(part, color, qty, '45544-1', element=elem, name_cz=name, ldraw=part)
if '45544-1' not in have:
    sets_meta.insert(0, {'id': '45544-1', 'name': 'Mindstorms EV3 Core Set', 'year': 2013,
                         'season': None, 'fll': False, 'owned': OWNED_DEFAULT['45544-1']})
sets_meta.sort(key=lambda s: (s['fll'], s['year'] or 0, s['id']))

# 3) katalog všech Technic dílků z LDraw (bez potisků, nálepek, aliasů a zastaralých)
in_sets = {k[0] for k in items}
for (sub, r), path in sorted(index.items()):
    if sub != 'parts' or '/' in r:
        continue
    with open(path, encoding='utf-8', errors='replace') as f:
        head = [next(f, '') for _ in range(6)]
    title = head[0][2:].strip()
    if not title.startswith('Technic ') or re.search(
            r'Sticker|Pattern|Needs Work|Obsolete|Bionicle|Constraction|Action Figure|Pneumatic Tube|Ribbed Hose|Flex-System Hose|RoboRider', title):
        continue
    org = next((h for h in head if '!LDRAW_ORG' in h), '')
    if not re.search(r'\b(Part|Shortcut)\b', org) or 'Alias' in org:
        continue
    part = r[:-4]
    if re.search(r'd\d\d$|p[0-9a-z]{2,}$', part) or part in in_sets:
        continue
    copy_closure(r)
    items[(part, 71)] = {'id': 'ld-' + part, 'part': part, 'bl': None, 'color': 71, 'en': title, 'name': None,
                         'element': None, 'cat': categorize(title), 'sets': {}}

used_colors = {it['color'] for it in items.values()} | {0, 1, 2, 4, 14, 15, 19, 25, 28, 70, 71, 72, 80}
os.makedirs(os.path.join(OUT, 'data'), exist_ok=True)
with open(os.path.join(OUT, 'data', 'parts.js'), 'w', encoding='utf-8') as f:
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    f.write('// Vygenerováno skriptem build/build.py – needitovat ručně\n')
    f.write('window.CATEGORIES = ' + dump([[k, n] for k, n, _ in CATEGORIES]) + ';\n')
    f.write('window.SETS = ' + dump(sets_meta) + ';\n')
    f.write('window.LDCOLORS = ' + dump({c: COLORS[c] for c in sorted(used_colors) if c in COLORS}) + ';\n')
    f.write('window.PARTS = ' + dump(list(items.values())) + ';\n')

# seznam 3D souborů pro stažení do offline režimu (service worker)
with open(os.path.join(OUT, 'data', 'ldraw-files.json'), 'w') as f:
    json.dump(sorted(os.listdir(OUT_PARTS)), f, separators=(',', ':'))

print(f'sad: {len(sets_meta)}, dílků: {len(items)}, souborů LDraw: {len(done)}')
no3d = sorted({it['bl'] for it in items.values() if not it['part']})
if no3d:
    print(f'bez 3D modelu ({len(no3d)}):', ' '.join(no3d[:40]))
if unknown_colors:
    print('neznámé barvy (použita šedá):', sorted(unknown_colors))
if missing:
    print('chybějící podsoubory:', sorted(missing)[:20], len(missing))
