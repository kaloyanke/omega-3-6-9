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

def read_xlsx_rows(path):
    with zipfile.ZipFile(path) as z:
        ns = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
        shared = []
        if 'xl/sharedStrings.xml' in z.namelist():
            root = ET.fromstring(z.read('xl/sharedStrings.xml'))
            for si in root.findall('s:si', ns):
                shared.append(''.join(t.text or '' for t in si.findall('.//s:t', ns)))
        sheet_name = sorted([n for n in z.namelist() if n.startswith('xl/worksheets/sheet')])[0]
        root = ET.fromstring(z.read(sheet_name))
        rows = []
        for r in root.findall('.//s:sheetData/s:row', ns):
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
            rows.append(row)
        return rows

def form_bucket(form_str):
    f = form_str.lower()
    if any(w in f for w in ['tablet', 'capsule', 'таблет', 'капсул', 'lozenge', 'pastille']):
        return 'oral_solid'
    if any(w in f for w in ['injection', 'infusion', 'инжекц', 'инфуз', 'syringe', 'pen']):
        return 'injectable'
    if any(w in f for w in ['suspension', 'syrup', 'oral solution', 'drops', 'капки', 'сироп', 'суспенз', 'sachet', 'powder for oral', 'granules']):
        return 'oral_liquid'
    if any(w in f for w in ['inhalation', 'spray', 'инхалац', 'спрей', 'nasal']):
        return 'inhaler'
    if any(w in f for w in ['cream', 'gel', 'ointment', 'крем', 'гел', 'маз', 'cutaneous', 'plaster']):
        return 'topical'
    if any(w in f for w in ['suppositor', 'свещич']):
        return 'suppository'
    return f[:20]

def load_nhif_xlsx(path):
    raw_rows = read_xlsx_rows(path)
    drugs = []
    for idx, row in enumerate(raw_rows[8:], start=8):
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
            'prescription': row.get('AI', '') or 'По лекарско предписание (НЗОК)',
            'protocol': row.get('AJ', ''),
            'status': 'active' if is_active else 'delisted',
            'is_retail': max_retail is not None,
            'is_otc': False,
            'source_register': 'NHIF_PLS',
        })
    return drugs

def parse_otc_description(desc):
    # Example: "Analgin, Tablet, 500, mg, Pack: 20, Blister PVC/Al"
    # Example: "Benalgin, Tablet, 500 mg/50 mg/38,75 mg, -, Pack: 10, Blister PVC/Al"
    # Example: "Analgin, Oral drops, solution, 500 mg/ml - 20 ml, -, Pack: 1, Bottle"
    pack_qty = None
    pack_text = ''
    m_pack = re.search(r',\s*Pack:\s*([0-9]+(?:[.,][0-9]+)?)([^,]*)', desc, flags=re.I)
    before_pack = desc
    if m_pack:
        pack_qty = parse_float(m_pack.group(1))
        extra_unit = m_pack.group(2).strip()
        if pack_qty:
            qty_str = str(int(pack_qty)) if pack_qty.is_integer() else str(pack_qty)
            pack_text = f"x {qty_str}" + (f" {extra_unit}" if extra_unit else '')
        before_pack = desc[:m_pack.start()].strip()

    parts = [p.strip() for p in before_pack.split(',') if p.strip() and p.strip() != '-']
    if not parts:
        return desc.strip(), '', '', pack_qty, pack_text

    raw_name = parts[0]
    # Clean ALL CAPS names slightly (keep acronyms <= 4 chars like ACC, N-A)
    if raw_name.isupper() and len(raw_name) > 5:
        name = raw_name.title()
    else:
        name = raw_name

    rest = parts[1:]
    # Detect strength start: first token containing a digit
    strength_idx = None
    for i, tok in enumerate(rest):
        if re.search(r'\d', tok):
            strength_idx = i
            break

    if strength_idx is not None:
        form = ', '.join(rest[:strength_idx]).strip() or 'Лекарствен продукт'
        strength_parts = rest[strength_idx:]
        # Join "500" + "mg" cleanly as "500 mg"
        strength = ' '.join(strength_parts).strip()
    else:
        form = ', '.join(rest).strip() or 'Лекарствен продукт'
        strength = ''

    # Clean trailing dashes, excess spaces, and duplicate units like "200 mg mg"
    strength = re.sub(r'\s+', ' ', strength).strip(' -')
    strength = re.sub(r'\b(mg|mcg|g|ml|iu|ui)\s+\1\b', r'\1', strength, flags=re.I)
    return name, form, strength, pack_qty, pack_text

def load_ncpr_otc_xlsx(path):
    if not path.exists():
        return []
    raw_rows = read_xlsx_rows(path)
    drugs = []
    seen_ids = set()
    for idx, row in enumerate(raw_rows[6:], start=6):
        inn = row.get('A', '').strip()
        desc = row.get('C', '').strip()
        status = row.get('M', '').strip()
        max_price = parse_float(row.get('F'))
        if not inn or not desc or max_price is None or max_price <= 0:
            continue
        if 'активен' not in status.lower():
            continue

        nat_raw = row.get('N', '').strip()
        nat_num = re.sub(r'\.0$', '', nat_raw) if nat_raw else str(idx)
        drug_id = f"OTC-{nat_num}"
        if drug_id in seen_ids:
            drug_id = f"OTC-{nat_num}-{idx}"
        seen_ids.add(drug_id)

        name, form, strength, pack_qty, pack_text = parse_otc_description(desc)
        mah = row.get('D', '').strip() or row.get('E', '').strip()

        drugs.append({
            'id': drug_id,
            'nhif_code': '',
            'national_number': nat_num,
            'atc': '',
            'inn': inn,
            'inn_norm': re.sub(r'\s+', ' ', inn.lower().strip()),
            'name': name,
            'form': form,
            'strength': strength,
            'strength_norm': re.sub(r'\s+', '', strength.lower()),
            'pack_qty': pack_qty,
            'pack_text': pack_text,
            'mah': mah,
            'wholesale_price': None,
            'max_retail_price': round(max_price, 2),
            'ceiling_price': round(max_price, 2),
            'reimb_pct': 0,
            'nhif_pays': 0.0,
            'patient_copay': round(max_price, 2),
            'price_per_unit': round(max_price / pack_qty, 4) if pack_qty and pack_qty > 0 else None,
            'copay_per_unit': round(max_price / pack_qty, 4) if pack_qty and pack_qty > 0 else None,
            'icd_codes': '',
            'indications': f"Лекарство без лекарско предписание (ОТС). Рег. № {row.get('B', '')} · Решение: {row.get('G', '')}",
            'prescription': 'Без рецепта (ОТС)',
            'protocol': '',
            'status': 'active',
            'is_retail': True,
            'is_otc': True,
            'source_register': 'NCPR_OTC',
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
    if drug.get('is_otc'):
        return None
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

print('Parsing Nov 16 2026 NHIF list...')
nov_all = load_nhif_xlsx(RAW / 'nhif_2026_11_16.xlsx')
print('Parsing Dec 1 2026 NHIF list...')
dec_all = load_nhif_xlsx(RAW / 'nhif_2026_12_01.xlsx')
print('Parsing Nov 2 2026 NCPR OTC (without prescription) list...')
otc_active = load_ncpr_otc_xlsx(RAW / 'ncpr_otc_2026_11.xlsx')

nov_active = [d for d in nov_all if d['status'] == 'active']
dec_active = [d for d in dec_all if d['status'] == 'active']

# Map Dec 1 by nhif_code for exact diff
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

# Merge active NHIF Rx + NCPR OTC
all_active = nov_active + otc_active

exact_groups = {}
inn_groups = {}
for d in all_active:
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

    ek = (d['inn_norm'], d['strength_norm'], d['form_bucket'], d['is_otc'])
    exact_groups.setdefault(ek, []).append(d)
    inn_groups.setdefault(d['inn_norm'], []).append(d)

ripoffs = []
seen_ripoff_keys = set()

for d in all_active:
    ek = (d['inn_norm'], d['strength_norm'], d['form_bucket'], d['is_otc'])
    peers = [p for p in exact_groups[ek] if p['price_per_unit'] is not None and p['pack_qty'] and p['pack_qty'] >= 4]
    d['same_inn_count'] = len(inn_groups[d['inn_norm']])
    d['exact_generic_count'] = len(exact_groups[ek])

    if len(peers) >= 2 and d['price_per_unit'] is not None and d['pack_qty']:
        other_brand_peers = [p for p in peers if p['name'].strip().lower() != d['name'].strip().lower()]
        alt_pool = other_brand_peers if other_brand_peers else [p for p in peers if p['id'] != d['id']]
        cheapest_price_peer = min(alt_pool, key=lambda x: x['price_per_unit']) if alt_pool else None
        cheapest_copay_peer = min(alt_pool, key=lambda x: (x['copay_per_unit'] if x['copay_per_unit'] is not None else 999999)) if alt_pool else None
        if cheapest_price_peer and cheapest_price_peer['price_per_unit'] < d['price_per_unit']:
            equiv_cheapest_price = round(cheapest_price_peer['price_per_unit'] * d['pack_qty'], 2)
            equiv_cheapest_copay = round(cheapest_copay_peer['copay_per_unit'] * d['pack_qty'], 2) if cheapest_copay_peer and cheapest_copay_peer['copay_per_unit'] is not None else d['patient_copay']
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
            if d['is_retail'] and cheapest_price_peer['is_retail'] and d['id'] != cheapest_price_peer['id']:
                ratio = d['cheapest_alt']['markup_ratio']
                retail_save = d['cheapest_alt']['savings_retail']
                if ratio >= 1.8 and retail_save >= 3.5 and ek not in seen_ripoff_keys:
                    most_exp = max(peers, key=lambda x: x['price_per_unit'])
                    best_ratio = round(most_exp['price_per_unit'] / cheapest_price_peer['price_per_unit'], 2)
                    best_save = round(most_exp['ceiling_price'] - cheapest_price_peer['price_per_unit'] * most_exp['pack_qty'], 2)
                    best_copay_save = round(most_exp['patient_copay'] - (cheapest_copay_peer['copay_per_unit'] * most_exp['pack_qty']), 2) if cheapest_copay_peer and cheapest_copay_peer['copay_per_unit'] is not None else 0.0
                    # Guard against corrupted extreme outliers (>15x) from different pack units
                    if 1.8 <= best_ratio <= 15.0 and best_save >= 3.5:
                        seen_ripoff_keys.add(ek)
                        ripoffs.append({
                            'inn': most_exp['inn'],
                            'strength': most_exp['strength'],
                            'form': most_exp['form'],
                            'is_otc': most_exp['is_otc'],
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

pharmacies.sort(key=lambda x: (not x['named'], not x['is_247'], x['name']))

shortage_drugs_count = sum(1 for d in all_active if d['shortage'])
stats = {
    'dataset_effective_date': '16.11.2026',
    'otc_effective_date': '02.11.2026',
    'next_effective_date': '01.12.2026',
    'total_active_drugs': len(all_active),
    'total_rx_drugs': len(nov_active),
    'total_otc_drugs': len(otc_active),
    'total_delisted_drugs': len(nov_all) - len(nov_active),
    'unique_molecules': len(inn_groups),
    'shortage_flagged_drugs': shortage_drugs_count,
    'shortage_orders_groups': len(SHORTAGE_RULES),
    'ripoff_pairs_found': len(ripoffs),
    'max_markup_ratio': ripoffs[0]['markup_ratio'] if ripoffs else 0,
    'dec1_changes_total': len(price_changes),
    'dec1_copay_increases': sum(1 for c in price_changes if c['type'] == 'copay_up'),
    'dec1_copay_decreases': sum(1 for c in price_changes if c['type'] == 'copay_down'),
    'dec1_delisted': sum(1 for c in price_changes if c['type'] == 'delisted'),
    'dec1_added': sum(1 for c in price_changes if c['type'] == 'added'),
    'burgas_pharmacies_count': len(pharmacies),
    'currency': 'EUR',
    'bgn_rate': BGN_PER_EUR,
    'sources': [
        {'name': 'НЗОК — Списък с лекарствени продукти по рецепта (в сила от 16.11.2026 г.)', 'url': 'https://www.nhif.bg/bg/medicine_food/medical-list/2026'},
        {'name': 'НСЦРЛП — Регистър на максималните продажни цени БЕЗ рецепта / ОТС (актуализация 02.11.2026 г.)', 'url': 'https://portal.ncpr.bg/registers/pages/register/list-medicament.xhtml'},
        {'name': 'НЗОК — Изменение на ПЛС-НЗОК (в сила от 01.12.2026 г.)', 'url': 'https://www.nhif.bg/bg/medicine_food/medical-list/2026'},
        {'name': 'МЗ — Заповед № РД-01-392/27.05.2026 г. (Забрана за износ по чл. 217а ЗЛПХМ / СЕСПА)', 'url': 'https://www.mh.government.bg/bg/normativni-aktove/zapovedi-pravilnitsi-instruktsii/'},
        {'name': 'OpenStreetMap — Реални аптеки в Бургас (Overpass API)', 'url': 'https://www.openstreetmap.org/'},
    ],
}

(OUT / 'drugs.json').write_text(json.dumps(all_active, ensure_ascii=False), encoding='utf-8')
(OUT / 'shortages.json').write_text(json.dumps(SHORTAGE_RULES, ensure_ascii=False, indent=2), encoding='utf-8')
(OUT / 'ripoffs.json').write_text(json.dumps(ripoffs, ensure_ascii=False, indent=2), encoding='utf-8')
(OUT / 'price_changes.json').write_text(json.dumps(price_changes, ensure_ascii=False, indent=2), encoding='utf-8')
(OUT / 'pharmacies.json').write_text(json.dumps(pharmacies, ensure_ascii=False, indent=2), encoding='utf-8')
(OUT / 'stats.json').write_text(json.dumps(stats, ensure_ascii=False, indent=2), encoding='utf-8')

print('\n=== REAL DATASET BUILT (NHIF RX + NCPR OTC) ===')
print(json.dumps(stats, ensure_ascii=False, indent=2))
print('\n=== TOP 10 REAL MARKUPS ===')
for r in ripoffs[:10]:
    tag = 'ОТС' if r['is_otc'] else 'НЗОК'
    print(f"[{tag}] {r['markup_ratio']}x | {r['inn']} {r['strength']}: {r['expensive']['name']} (€{r['expensive']['ceiling_price']}) vs {r['cheapest']['name']} (€{r['cheapest']['ceiling_price']})")
