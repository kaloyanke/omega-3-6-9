import urllib.request, urllib.parse, http.cookiejar, re, pathlib

OUT_RAW = pathlib.Path(r'C:\Users\User\kade-mi-e-lekarstvoto\data\raw')

cj = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
opener.addheaders = [('User-Agent', 'Mozilla/5.0')]

url = 'https://portal.ncpr.bg/registers/pages/register/list-medicament.xhtml'
print('1. Loading NCPR portal session...')
html = opener.open(url, timeout=25).read().decode('utf-8', errors='ignore')
m = re.search(r'name="javax\.faces\.ViewState"[^>]+value="([^"]+)"', html)
if not m:
    raise RuntimeError('No ViewState found')
vs = m.group(1)
print('Got ViewState:', vs)

# Step 2: Export Register 6 (Регистър на максималните продажни цени — OTC without prescription!)
# Find the exact export button name near resultRegisterSix / 6th export button
exports = re.findall(r'name="(medicamentSearchForm:j_idt\d+)"\s+value="Експорт на резултата"', html)
print('Export buttons found:', exports)

# Trigger search for Register 6 (active OTC) then export, or direct submit of 6th export button!
for label, reg_val, btn_idx in [('otc', '6', -1)]:
    btn_name = exports[btn_idx]
    print(f'2. Submitting export for register={reg_val} using {btn_name}...')
    data = urllib.parse.urlencode({
        'medicamentSearchForm': 'medicamentSearchForm',
        'medicamentSearchForm:register:register': reg_val,
        'medicamentSearchForm:status:status': 'PUBLISHED',
        btn_name: 'Експорт на резултата',
        'javax.faces.ViewState': vs,
    }).encode('utf-8')
    req = urllib.request.Request(url, data=data, method='POST')
    resp = opener.open(req, timeout=400)
    ctype = resp.headers.get('Content-Type', '')
    cdisp = resp.headers.get('Content-Disposition', '')
    body = resp.read()
    print('Response:', resp.status, 'Content-Type:', ctype, 'Disposition:', cdisp, 'Bytes:', len(body))
    ext = 'xlsx' if 'openxmlformats' in ctype or '.xlsx' in cdisp else ('xls' if 'excel' in ctype or '.xls' in cdisp else 'bin')
    out_file = OUT_RAW / f'ncpr_otc_2026_11.{ext}'
    out_file.write_bytes(body)
    print('Saved to:', out_file, 'magic:', body[:16])
