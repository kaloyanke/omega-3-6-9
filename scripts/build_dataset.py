import zipfile, xml.etree.ElementTree as ET, pathlib, re, json, math

ROOT = pathlib.Path(r'C:\Users\User\kade-mi-e-lekarstvoto')
RAW = ROOT / 'data' / 'raw'
OUT = ROOT / 'data' / 'processed'
OUT.mkdir(parents=True, exist_ok=True)

BGN_PER_EUR = 1.95583

def parse_float(val):
    if val is None:
        return None
    s = str(val).strip().replace(',', '.').replace('%', '').replace(' ', '')
    if not s or s == '-':
        return None
    try:
        v = float(s)
        return None if math.isnan(v) else round(v, 4)
    except ValueError:
        return None

def parse_pack_qty(g_val, h_val=''):
    v = parse_float(g_val)
    if v and v > 0:
        return v
    m = re.search(r'(\d+(?:\.\d+)?)', str(h_val or ''))
    return float(m.group(1)) if m else None

def load_nhif_xlsx(path):
    with zipfile.ZipFile(path) as z:
        shared = []
        if 'xl/sharedStrings.xml' in z.namelist():
            root = ET.fromstring(z.read('xl/sharedStrings.xml'))
            ns = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
            for si in root.findall('s:si', ns):
                shared.append(''.join(t.text or '' for t in si.findall('.//s:t', ns)))
        root = ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
        ns = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
        drugs = []
        for idx, r in enumerate(root.findall('.//s:sheetData/s:row', ns)):
            if idx < 8:
                continue
            row = {}
            for c in r.findall('s:c', ns):
                ref = c.attrib.get('r', '')
                m = re.match(r'[A-Z]+', ref)
                if not m:
                    continue
                col = m.group(0)
                t = c.attrib.get('t')
                v = c.find('s:v', ns)
                if v is None:
                    is_el = c.find('s:is', ns)
                    val = ''.join(x.text or '' for x in is_el.findall('.//s:t', ns)) if is_el is not None else ''
                elif t == 's':
                    val = shared[int(v.text)]
                else:
                    val = v.text or ''
                row[col] = val.strip()

            name = row.get('C', '')
            inn = row.get('B', '')
            form = row.get('D', '')
            status = row.get('AB', '')
            if not name or not inn or not form:
                continue

            max_retail = parse_float(row.get('M'))
            wholesale = parse_float(row.get('L'))
            nhif_pays = parse_float(row.get('Q')) or 0.0
            reimb_pct = parse_float(row.get('P')) or 0.0
            # Effective ceiling price: pharmacy retail if present, else wholesale (hospital/100% reimbursed)
            ceiling = max_retail if max_retail is not None else wholesale
            if ceiling is None or ceiling <= 0:
                continue

            copay = round(max(0.0, ceiling - nhif_pays), 2)
            pack_qty = parse_pack_qty(row.get('G'), row.get('H'))
            strength_num = row.get('E', '').strip()
            strength_unit = row.get('F', '').strip()
            strength = f"{strength_num} {strength_unit}".strip()

            is_active = ('активен' in status.lower()) and ('заличен' not in row.get('AG', '').lower())

            drugs.append({
                'id': row.get('AF') or f"NN-{row.get('AC', idx)}",
                'nhif_code': row.get('AF', ''),
                'national_number': row.get('AC', ''),
                'atc': row.get('A', ''),
                'inn': inn,
                'inn_norm': re.sub(r'\s+', ' ', inn.lower().strip()),
                'name': name,
                'form': form,
                'strength': strength,
                'strength_norm': re.sub(r'\s+', '', strength.lower()),
                'pack_qty': pack_qty,
                'pack_text': row.get('H', '') or (f"x {int(pack_qty) if pack_qty and pack_qty.is_integer() else pack_qty}" if pack_qty else ''),
                'mah': row.get('I', ''),
                'wholesale_price': round(wholesale, 2) if wholesale is not None else None,
                'max_retail_price': round(max_retail, 2) if max_retail is not None else None,
                'ceiling_price': round(ceiling, 2),
                'reimb_pct': int(round(reimb_pct)) if reimb_pct else 0,
                'nhif_pays': round(nhif_pays, 2),
                'patient_copay': copay,
                'price_per_unit': round(ceiling / pack_qty, 4) if pack_qty and pack_qty > 0 else None,
                'copay_per_unit': round(copay / pack_qty, 4) if pack_qty and pack_qty > 0 else None,
                'icd_codes': row.get('U', ''),
                'indications': row.get('R', '')[:300],
                'prescription': row.get('AI', ''),
                'protocol': row.get('AJ', ''),
                'status': 'active' if is_active else 'delisted',
                'is_retail': max_retail is not None,
            })
        return drugs

# Official shortage / export ban evidence from Заповед № РД-01-392/27.05.2026 г. на МЗ (чл. 217а, ал. 3 ЗЛПХМ / СЕСПА) & ИАЛ чл. 54
SHORTAGE_RULES = [
    {
        'id': 'ban-prolia',
        'match_type': 'name',
        'patterns': ['prolia'],
        'inn': 'Denosumab',
        'category': 'Остеопороза (M05BX)',
        'severity': 'critical',
        'status_bg': 'Забрана за износ · Критичен недостиг',
        'regions_affected_pct': 57,
        'pharmacies_affected': '133 от 327 проверени аптеки (над 40%) · 58 отказа от склад',
        'order_ref': 'Заповед № РД-01-392/27.05.2026 г. на МЗ (чл. 217а, ал. 3 ЗЛПХМ)',
        'reason': 'Нерегулярни доставки и системни откази от складове на търговци на едро при риск от паралелен износ.',
    },
    {
        'id': 'ban-mesalazine',
        'match_type': 'inn',
        'patterns': ['mesalazine'],
        'inn': 'Mesalazine',
        'category': 'Хронични чревни заболявания / Болест на Крон (A07EC)',
        'severity': 'critical',
        'status_bg': 'Забрана за износ · Недостиг в 50% от областите',
        'regions_affected_pct': 50,
        'pharmacies_affected': '90 аптеки с докладван недостиг (основно Salofalk 500 mg)',
        'order_ref': 'Заповед № РД-01-392/27.05.2026 г. на МЗ (чл. 217а, ал. 3 ЗЛПХМ)',
        'reason': 'Масови откази за доставка от търговци на едро към аптеки за улцерозен колит и болест на Крон.',
    },
    {
        'id': 'ban-insulins',
        'match_type': 'name',
        'patterns': ['fiasp', 'insulatard', 'tresiba', 'mixtard', 'levemir', 'actrapid', 'humalog', 'novomix'],
        'inn': 'Insulin analogues (A10A)',
        'category': 'Диабет — Инсулини (A10A)',
        'severity': 'critical',
        'status_bg': 'Забрана за износ · Недостиг в 6–13 области',
        'regions_affected_pct': 50,
        'pharmacies_affected': '18% до 50% от областите в страната със забавени или намалени доставки',
        'order_ref': 'Заповед № РД-01-392/27.05.2026 г. на МЗ (чл. 217а, ал. 3 ЗЛПХМ)',
        'reason': 'Системни забавяния и доставки на по-малки количества на животоспасяващи инсулини поради паралелен износ.',
    },
    {
        'id': 'ban-sglt2',
        'match_type': 'name',
        'patterns': ['forxiga', 'jardiance'],
        'inn': 'Dapagliflozin / Empagliflozin',
        'category': 'Диабет тип 2 — SGLT-2 инхибитори (A10BK)',
        'severity': 'high',
        'status_bg': 'Забрана за износ · Откази по складовете',
        'regions_affected_pct': 21,
        'pharmacies_affected': 'Jardiance (21% от областите) и Forxiga (18% от областите)',
        'order_ref': 'Заповед № РД-01-392/27.05.2026 г. на МЗ (чл. 217а, ал. 3 ЗЛПХМ)',
        'reason': 'Сигнали за откази по складовете и затруднено снабдяване на аптеките.',
    },
    {
        'id': 'ban-cefuroxime-susp',
        'match_type': 'inn_form',
        'patterns': ['cefuroxime'],
        'form_patterns': ['suspension', 'суспензия', 'granules', 'powder for oral'],
        'inn': 'Cefuroxime (суспензия)',
        'category': 'Детски антибиотици (J01)',
        'severity': 'high',
        'status_bg': 'Забрана за износ · Недостиг при детски форми',
        'regions_affected_pct': 21,
        'pharmacies_affected': '21% от областите с откази от складове и нерегулярни доставки',
        'order_ref': 'Заповед № РД-01-392/27.05.2026 г. на МЗ (чл. 217а, ал. 3 ЗЛПХМ)',
        'reason': 'Забавяния и откази на перорални суспензии с цефуроксим за деца.',
    },
    {
        'id': 'ban-neorecormon',
        'match_type': 'name',
        'patterns': ['neorecormon'],
        'inn': 'Epoetin beta',
        'category': 'Бъбречна недостатъчност / Анемия (B03XA)',
        'severity': 'critical',
        'status_bg': 'Преустановени продажби до юни 2027 г. + Забрана за износ',
        'regions_affected_pct': 100,
        'pharmacies_affected': 'Официално уведомление до ИАЛ по чл. 54 ЗЛПХМ (19.11.2025)',
        'order_ref': 'Заповед № РД-01-392/27.05.2026 г. на МЗ + Регистър ИАЛ чл. 54',
        'reason': 'Притежателят на разрешението е уведомил ИАЛ за преустановяване на продажбите до края на юни 2027 г.',
    },
    {
        'id': 'ban-chemo',
        'match_type': 'inn',
        'patterns': ['ifosfamide', 'cyclophosphamide'],
        'inn': 'Ifosfamide / Cyclophosphamide',
        'category': 'Онкология / Химиотерапия (L01AA)',
        'severity': 'critical',
        'status_bg': 'Преустановени продажби до 31.03.2027 г. + Забрана за износ',
        'regions_affected_pct': 100,
        'pharmacies_affected': 'Holoxan 2g и Endoxan 500mg — официално преустановени по чл. 54 ЗЛПХМ',
        'order_ref': 'Заповед № РД-01-392/27.05.2026 г. на МЗ + Регистър ИАЛ чл. 54',
        'reason': 'Временно преустановяване по производствени причини от 07.05.2026 г. до 31.03.2027 г.',
    },
    {
        'id': 'ban-entyvio',
        'match_type': 'inn',
        'patterns': ['vedolizumab'],
        'inn': 'Vedolizumab (Entyvio)',
        'category': 'Моноклонални антитела — Крон / Колит (L04AG)',
        'severity': 'high',
        'status_bg': 'Забрана за износ · Нерегулярни доставки',
        'regions_affected_pct': 35,
        'pharmacies_affected': 'Сигнали от пациенти към МЗ за липса в аптечната мрежа',
        'order_ref': 'Заповед № РД-01-392/27.05.2026 г. на МЗ (чл. 217а, ал. 3 ЗЛПХМ)',
        'reason': 'Установена нерегулярност в доставките на Entyvio при пациенти с улцерозен колит и болест на Крон.',
    },
]

def match_shortage(drug):
    nl = drug['name'].lower()
    il = drug['inn'].lower()
    fl = drug['form'].lower()
    for rule in SHORTAGE_RULES:
        if rule['match_type'] == 'name' and any(p in nl for p in rule['patterns']):
            return rule
        if rule['match_type'] == 'inn' and any(p in il for p in rule['patterns']):
            return rule
        if rule['match_type'] == 'inn_form' and any(p in il for p in rule['patterns']) and any(fp in fl for fp in rule['form_patterns']):
            return rule
    return None

def form_bucket(form_str):
    f = form_str.lower()
    if any(w in f for w in ['tablet', 'capsule', 'таблет', 'капсул']):
        return 'oral_solid'
    if any(w in f for w in ['injection', 'infusion', 'инжекц', 'инфуз', 'syringe', 'pen']):
        return 'injectable'
    if any(w in f for w in ['suspension', 'syrup', 'oral solution', 'drops', 'капки', 'сироп', 'суспенз']):
        return 'oral_liquid'
    if any(w in f for w in ['inhalation', 'spray', 'инхалац', 'спрей']):
        return 'inhaler'
    if any(w in f for w in ['cream', 'gel', 'ointment', 'крем', 'гел', 'маз']):
        return 'topical'
    return f[:20]

print('Parsing Nov 16 2026 NHIF list...')
nov_all = load_nhif_xlsx(RAW / 'nhif_2026_11_16.xlsx')
print('Parsing Dec 1 2026 NHIF list...')
dec_all = load_nhif_xlsx(RAW / 'nhif_2026_12_01.xlsx')

nov_active = [d for d in nov_all if d['status'] == 'active']
dec_active = [d for d in dec_all if d['status'] == 'active']

# Map Dec 1 by nhif_code (or national_number) for exact diff
dec_by_code = {d['id']: d for d in dec_all}
nov_by_code = {d['id']: d for d in nov_all}

price_changes = []
for d in nov_active:
    d2 = dec_by_code.get(d['id'])
    if not d2:
        continue
    if d2['status'] == 'delisted':
        d['dec1_change'] = {'type': 'delisted', 'old_ceiling': d['ceiling_price'], 'new_ceiling': None, 'old_copay': d['patient_copay'], 'new_copay': None}
        price_changes.append({
            'id': d['id'], 'name': d['name'], 'inn': d['inn'], 'strength': d['strength'], 'pack_text': d['pack_text'],
            'type': 'delisted', 'old_ceiling': d['ceiling_price'], 'new_ceiling': None,
            'old_copay': d['patient_copay'], 'new_copay': None, 'copay_diff': None,
            'reimb_pct': d['reimb_pct'],
        })
    else:
        c_diff = round(d2['patient_copay'] - d['patient_copay'], 2)
        p_diff = round(d2['ceiling_price'] - d['ceiling_price'], 2)
        if abs(c_diff) >= 0.05 or abs(p_diff) >= 0.05 or d2['reimb_pct'] != d['reimb_pct']:
            ctype = 'copay_up' if c_diff > 0.04 else ('copay_down' if c_diff < -0.04 else ('price_up' if p_diff > 0 else 'price_down'))
            d['dec1_change'] = {
                'type': ctype,
                'old_ceiling': d['ceiling_price'],
                'new_ceiling': d2['ceiling_price'],
                'old_copay': d['patient_copay'],
                'new_copay': d2['patient_copay'],
                'copay_diff': c_diff,
                'price_diff': p_diff,
            }
            price_changes.append({
                'id': d['id'], 'name': d['name'], 'inn': d['inn'], 'strength': d['strength'], 'pack_text': d['pack_text'],
                'type': ctype,
                'old_ceiling': d['ceiling_price'], 'new_ceiling': d2['ceiling_price'],
                'old_copay': d['patient_copay'], 'new_copay': d2['patient_copay'],
                'copay_diff': c_diff, 'price_diff': p_diff,
                'reimb_pct': d2['reimb_pct'],
            })

# Newly added on Dec 1
for d2 in dec_active:
    old = nov_by_code.get(d2['id'])
    if not old or old['status'] != 'active':
        price_changes.append({
            'id': d2['id'], 'name': d2['name'], 'inn': d2['inn'], 'strength': d2['strength'], 'pack_text': d2['pack_text'],
            'type': 'added',
            'old_ceiling': None, 'new_ceiling': d2['ceiling_price'],
            'old_copay': None, 'new_copay': d2['patient_copay'],
            'copay_diff': None, 'price_diff': None,
            'reimb_pct': d2['reimb_pct'],
        })

# Group active drugs by exact (inn_norm, strength_norm, form_bucket) for fair generic comparison
exact_groups = {}
inn_groups = {}
for d in nov_active:
    d['form_bucket'] = form_bucket(d['form'])
    sh = match_shortage(d)
    d['shortage'] = {
        'id': sh['id'],
        'severity': sh['severity'],
        'status_bg': sh['status_bg'],
        'regions_affected_pct': sh['regions_affected_pct'],
        'pharmacies_affected': sh['pharmacies_affected'],
        'order_ref': sh['order_ref'],
        'reason': sh['reason'],
    } if sh else None

    ek = (d['inn_norm'], d['strength_norm'], d['form_bucket'])
    exact_groups.setdefault(ek, []).append(d)
    inn_groups.setdefault(d['inn_norm'], []).append(d)

ripoffs = []
seen_ripoff_keys = set()

for d in nov_active:
    ek = (d['inn_norm'], d['strength_norm'], d['form_bucket'])
    peers = [p for p in exact_groups[ek] if p['price_per_unit'] is not None]
    d['same_inn_count'] = len(inn_groups[d['inn_norm']])
    d['exact_generic_count'] = len(exact_groups[ek])

    if len(peers) >= 2 and d['price_per_unit'] is not None and d['pack_qty']:
        # Cheapest by ceiling price per unit
        cheapest_price_peer = min(peers, key=lambda x: x['price_per_unit'])
        cheapest_copay_peer = min(peers, key=lambda x: (x['copay_per_unit'] if x['copay_per_unit'] is not None else 999999))
        equiv_cheapest_price = round(cheapest_price_peer['price_per_unit'] * d['pack_qty'], 2)
        equiv_cheapest_copay = round(cheapest_copay_peer['copay_per_unit'] * d['pack_qty'], 2)
        d['cheapest_alt'] = {
            'id': cheapest_price_peer['id'],
            'name': cheapest_price_peer['name'],
            'mah': cheapest_price_peer['mah'],
            'ceiling_price': cheapest_price_peer['ceiling_price'],
            'patient_copay': cheapest_price_peer['patient_copay'],
            'pack_qty': cheapest_price_peer['pack_qty'],
            'price_per_unit': cheapest_price_peer['price_per_unit'],
            'savings_retail': round(max(0.0, d['ceiling_price'] - equiv_cheapest_price), 2),
            'savings_copay': round(max(0.0, d['patient_copay'] - equiv_cheapest_copay), 2),
            'markup_ratio': round(d['price_per_unit'] / cheapest_price_peer['price_per_unit'], 2) if cheapest_price_peer['price_per_unit'] > 0 else 1.0,
        }
        # Collect most shocking brand-vs-generic markups (same molecule + same dose + same form, retail pharmacy)
        if d['is_retail'] and cheapest_price_peer['is_retail'] and d['id'] != cheapest_price_peer['id']:
            ratio = d['cheapest_alt']['markup_ratio']
            copay_save = d['cheapest_alt']['savings_copay']
            retail_save = d['cheapest_alt']['savings_retail']
            if ratio >= 1.8 and retail_save >= 4.0 and ek not in seen_ripoff_keys:
                # Pick the most expensive vs cheapest in this exact group
                most_exp = max(peers, key=lambda x: x['price_per_unit'])
                best_ratio = round(most_exp['price_per_unit'] / cheapest_price_peer['price_per_unit'], 2)
                best_save = round(most_exp['ceiling_price'] - cheapest_price_peer['price_per_unit'] * most_exp['pack_qty'], 2)
                best_copay_save = round(most_exp['patient_copay'] - cheapest_copay_peer['copay_per_unit'] * most_exp['pack_qty'], 2)
                if best_ratio >= 1.8 and best_save >= 4.0:
                    seen_ripoff_keys.add(ek)
                    ripoffs.append({
                        'inn': most_exp['inn'],
                        'strength': most_exp['strength'],
                        'form': most_exp['form'],
                        'expensive': {
                            'id': most_exp['id'],
                            'name': most_exp['name'],
                            'mah': most_exp['mah'],
                            'ceiling_price': most_exp['ceiling_price'],
                            'patient_copay': most_exp['patient_copay'],
                            'pack_qty': most_exp['pack_qty'],
                            'price_per_unit': most_exp['price_per_unit'],
                        },
                        'cheapest': {
                            'id': cheapest_price_peer['id'],
                            'name': cheapest_price_peer['name'],
                            'mah': cheapest_price_peer['mah'],
                            'ceiling_price': cheapest_price_peer['ceiling_price'],
                            'patient_copay': cheapest_price_peer['patient_copay'],
                            'pack_qty': cheapest_price_peer['pack_qty'],
                            'price_per_unit': cheapest_price_peer['price_per_unit'],
                        },
                        'markup_ratio': best_ratio,
                        'retail_savings_eur': round(best_save, 2),
                        'copay_savings_eur': round(max(0.0, best_copay_save), 2),
                        'alternatives_count': len(peers),
                    })
    else:
        d['cheapest_alt'] = None

ripoffs.sort(key=lambda x: (x['markup_ratio'], x['retail_savings_eur']), reverse=True)
price_changes.sort(key=lambda x: abs(x['copay_diff'] or 0) + (100 if x['type'] == 'delisted' else 0), reverse=True)

# Clean real OSM Burgas pharmacies
osm_raw = json.loads((RAW / 'osm_burgas_pharmacies.json').read_text(encoding='utf-8'))
pharmacies = []
for el in osm_raw.get('elements', []):
    lat = el.get('lat') or el.get('center', {}).get('lat')
    lon = el.get('lon') or el.get('center', {}).get('lon')
    tags = el.get('tags', {})
    name = tags.get('name') or tags.get('brand') or tags.get('alt_name')
    if not lat or not lon:
        continue
    street = tags.get('addr:street', '')
    housenum = tags.get('addr:housenumber', '')
    addr = f"{street} {housenum}".strip() or 'Бургас'
    hours = tags.get('opening_hours', '')
    is_247 = '24/7' in hours
    pharmacies.append({
        'id': f"osm-{el['id']}",
        'name': name or f"Аптека ({addr})",
        'named': bool(name),
        'brand': tags.get('brand', ''),
        'city': tags.get('addr:city', 'Бургас'),
        'address': addr,
        'lat': round(lat, 6),
        'lon': round(lon, 6),
        'opening_hours': hours,
        'is_247': is_247,
        'phone': tags.get('phone') or tags.get('contact:phone') or '',
    })

# Prefer named pharmacies first, keep all 48 real OSM nodes
pharmacies.sort(key=lambda x: (not x['named'], not x['is_247'], x['name']))

shortage_drugs_count = sum(1 for d in nov_active if d['shortage'])
stats = {
    'dataset_effective_date': '16.11.2026',
    'next_effective_date': '01.12.2026',
    'total_active_drugs': len(nov_active),
    'total_delisted_drugs': len(nov_all) - len(nov_active),
    'unique_molecules': len(inn_groups),
    'shortage_flagged_drugs': shortage_drugs_count,
    'shortage_orders_groups': len(SHORTAGE_RULES),
    'ripoff_pairs_found': len(ripoffs),
    'max_markup_ratio': ripoffs[0]['markup_ratio'] if ripoffs else 0,
    'dec1_changes_total': len(price_changes),
    'dec1_copay_increases': sum(1 for c in price_changes if c['type'] == 'copay_up'),
    'dec1_delisted': sum(1 for c in price_changes if c['type'] == 'delisted'),
    'dec1_added': sum(1 for c in price_changes if c['type'] == 'added'),
    'burgas_pharmacies_count': len(pharmacies),
    'currency': 'EUR',
    'bgn_rate': BGN_PER_EUR,
    'sources': [
        {'name': 'НЗОК — Списък с лекарствени продукти (в сила от 16.11.2026 г.)', 'url': 'https://www.nhif.bg/bg/medicine_food/medical-list/2026'},
        {'name': 'НЗОК — Изменение на ПЛС-НЗОК (в сила от 01.12.2026 г.)', 'url': 'https://www.nhif.bg/bg/medicine_food/medical-list/2026'},
        {'name': 'МЗ — Заповед № РД-01-392/27.05.2026 г. (Забрана за износ по чл. 217а ЗЛПХМ / СЕСПА)', 'url': 'https://www.mh.government.bg/bg/normativni-aktove/zapovedi-pravilnitsi-instruktsii/'},
        {'name': 'OpenStreetMap — Реални аптеки в Бургас (Overpass API)', 'url': 'https://www.openstreetmap.org/'},
    ],
}

(OUT / 'drugs.json').write_text(json.dumps(nov_active, ensure_ascii=False), encoding='utf-8')
(OUT / 'shortages.json').write_text(json.dumps(SHORTAGE_RULES, ensure_ascii=False, indent=2), encoding='utf-8')
(OUT / 'ripoffs.json').write_text(json.dumps(ripoffs[:40], ensure_ascii=False, indent=2), encoding='utf-8')
(OUT / 'price_changes.json').write_text(json.dumps(price_changes, ensure_ascii=False, indent=2), encoding='utf-8')
(OUT / 'pharmacies.json').write_text(json.dumps(pharmacies, ensure_ascii=False, indent=2), encoding='utf-8')
(OUT / 'stats.json').write_text(json.dumps(stats, ensure_ascii=False, indent=2), encoding='utf-8')

print('\n=== REAL DATASET BUILT SUCCESSFULLY ===')
print(json.dumps(stats, ensure_ascii=False, indent=2))
print('\n=== TOP 8 REAL BRAND-VS-GENERIC MARKUPS ===')
for r in ripoffs[:8]:
    print(f"{r['markup_ratio']}x | {r['inn']} {r['strength']}: {r['expensive']['name']} (€{r['expensive']['ceiling_price']}) vs {r['cheapest']['name']} (€{r['cheapest']['ceiling_price']}) -> Save €{r['retail_savings_eur']}")
print('\n=== SAMPLE DEC 1 2026 CHANGES ===')
for c in price_changes[:8]:
    print(c['type'], c['name'], c['inn'], f"copay {c['old_copay']} -> {c['new_copay']}", f"ceiling {c['old_ceiling']} -> {c['new_ceiling']}")
