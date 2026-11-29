// Bi-directional Bulgarian Cyrillic <-> Latin phonetic search & symptom/category helper (Rx + OTC)

const CYR_TO_LAT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch',
  ш: 'sh', щ: 'sht', ъ: 'a', ь: '', ю: 'yu', я: 'ya',
};

const BG_ALIASES = {
  // OTC everyday medicines & symptoms
  'парацетамол': ['paracetamol', 'panadol', 'efferalgan'],
  'панадол': ['panadol', 'paracetamol'],
  'аналгин': ['analgin', 'metamizole', 'hexalgin'],
  'нурофен': ['nurofen', 'ibuprofen', 'mig', 'blokmax'],
  'ибупрофен': ['ibuprofen', 'nurofen', 'blokmax', 'mig'],
  'аспирин': ['aspirin', 'acetylsalicylic', 'acard', 'acetylin'],
  'спазмалгон': ['spasmalgon', 'metamizole'],
  'беналгин': ['benalgin', 'metamizole'],
  'но-шпа': ['no-spa', 'drotaverine'],
  'ношпа': ['no-spa', 'drotaverine'],
  'олинт': ['olynth', 'xylometazoline', 'otrivin'],
  'отривин': ['otrivin', 'xylometazoline', 'olynth'],
  'смекта': ['smecta', 'diosmectite'],
  'еспумизан': ['espumisan', 'simeticone'],
  'волтарен': ['voltaren', 'diclofenac'],
  'кларитин': ['claritine', 'loratadine'],
  'лоратадин': ['loratadine', 'claritine'],
  'стрепсилс': ['strepsils'],
  'мукосолван': ['mucosolvan', 'ambroxol'],
  'фервекс': ['fervex', 'paracetamol'],
  'тайлол': ['tylol', 'paracetamol'],
  'терафлу': ['theraflu', 'paracetamol'],
  'колдрекс': ['coldrex', 'paracetamol'],
  'ефералган': ['efferalgan', 'paracetamol'],
  'нимезил': ['nimesil', 'nimesulide', 'aulin'],
  'вентолин': ['ventolin', 'salbutamol'],
  'нексиум': ['nexium', 'esomeprazole'],
  'глюкофаж': ['glucophage', 'metformin'],
  'л-тироксин': ['l-thyroxin', 'levothyroxine'],
  'тироксин': ['l-thyroxin', 'levothyroxine'],
  'главоболие': ['paracetamol', 'ibuprofen', 'metamizole', 'analgin', 'nurofen', 'aspirin', 'benalgin'],
  'температура': ['paracetamol', 'ibuprofen', 'metamizole', 'nurofen', 'analgin', 'panadol'],
  'болка': ['ibuprofen', 'metamizole', 'paracetamol', 'ketoprofen', 'diclofenac', 'analgin', 'nurofen', 'spasmalgon'],
  'настинка': ['paracetamol', 'ibuprofen', 'xylometazoline', 'ambroxol', 'acetylcysteine'],
  'хрема': ['xylometazoline', 'oxymetazoline', 'olynth', 'otrivin'],
  'кашлица': ['ambroxol', 'acetylcysteine', 'bromhexine', 'mucosolvan', 'acc'],
  'алергия': ['cetirizine', 'loratadine', 'desloratadine', 'levocetirizine', 'fexofenadine'],
  'разстройство': ['loperamide', 'diosmectite', 'smecta'],
  'подуване': ['simeticone', 'espumisan'],
  // Rx chronic conditions & brands
  'кръвно': ['amlodipine', 'perindopril', 'valsartan', 'olmesartan', 'irbesartan', 'losartan', 'ramipril', 'telmisartan', 'bisoprolol', 'lisinopril'],
  'хипертония': ['amlodipine', 'perindopril', 'valsartan', 'olmesartan', 'irbesartan', 'losartan', 'ramipril', 'telmisartan'],
  'диабет': ['metformin', 'insulin', 'dapagliflozin', 'empagliflozin', 'gliclazide', 'sitagliptin', 'semaglutide', 'liraglutide'],
  'инсулин': ['insulin', 'fiasp', 'tresiba', 'humalog', 'levemir', 'novomix', 'actrapid', 'insulatard', 'mixtard', 'lantus', 'toujeo'],
  'стомах': ['omeprazole', 'pantoprazole', 'esomeprazole', 'lansoprazole', 'famotidine'],
  'киселини': ['omeprazole', 'pantoprazole', 'esomeprazole', 'famotidine'],
  'гастрит': ['omeprazole', 'pantoprazole', 'esomeprazole'],
  'сърце': ['bisoprolol', 'metoprolol', 'nebivolol', 'apixaban', 'rivaroxaban', 'clopidogrel', 'amiodarone', 'ivabradine'],
  'разреждане': ['apixaban', 'rivaroxaban', 'dabigatran', 'clopidogrel', 'acenocoumarol'],
  'холестерол': ['atorvastatin', 'rosuvastatin', 'simvastatin', 'ezetimibe', 'fenofibrate'],
  'астма': ['salbutamol', 'budesonide', 'formoterol', 'fluticasone', 'montelukast', 'tiotropium'],
  'хобб': ['tiotropium', 'budesonide', 'formoterol', 'indacaterol', 'glycopyrronium'],
  'антибиотик': ['cefuroxime', 'amoxicillin', 'azithromycin', 'clarithromycin', 'ciprofloxacin', 'levofloxacin'],
  'депресия': ['escitalopram', 'sertraline', 'duloxetine', 'venlafaxine', 'fluoxetine', 'paroxetine', 'mirtazapine'],
  'тревожност': ['escitalopram', 'sertraline', 'duloxetine', 'venlafaxine', 'pregabalin'],
  'остеопороза': ['denosumab', 'prolia', 'alendronic', 'ibandronic', 'zoledronic'],
  'щитовидна': ['levothyroxine', 'thiamazole', 'euthyrox', 'l-thyroxin'],
  'простата': ['tamsulosin', 'finasteride', 'dutasteride', 'alfuzosin'],
  'епилепсия': ['levetiracetam', 'lamotrigine', 'valproic', 'carbamazepine', 'topiramate', 'pregabalin'],
  'крон': ['mesalazine', 'salofalk', 'vedolizumab', 'entyvio', 'adalimumab', 'azathioprine'],
  'колит': ['mesalazine', 'salofalk', 'vedolizumab', 'entyvio', 'budesonide'],
  'бъбреци': ['epoetin', 'neorecormon', 'darbepoetin'],
  'анемия': ['epoetin', 'neorecormon', 'iron', 'ferric'],
  'еликуис': ['eliquis', 'apixaban'],
  'пролиа': ['prolia', 'denosumab'],
  'салофалк': ['salofalk', 'mesalazine'],
  'форксига': ['forxiga', 'dapagliflozin'],
  'джардианс': ['jardiance', 'empagliflozin'],
  'карсил': ['carsil', 'silymarin'],
  'конкор': ['concor', 'bisoprolol'],
  'метформин': ['metformin', 'siofor', 'glucophage'],
  'сиофор': ['siofor', 'metformin'],
  'еутирокс': ['euthyrox', 'levothyroxine'],
  'биопразол': ['bioprazol', 'omeprazole'],
  'омепразол': ['omeprazole'],
  'финастерид': ['finasteride'],
  'есциталопрам': ['escitalopram'],
  'дулоксетин': ['duloxetine'],
  'урзофалк': ['ursofalk', 'ursodeoxycholic'],
  'пренеса': ['prenessa', 'perindopril'],
  'нолипрел': ['noliprel', 'perindopril'],
  'крестор': ['crestor', 'rosuvastatin'],
  'липримар': ['liprimar', 'atorvastatin'],
  'ксарелто': ['xarelto', 'rivaroxaban'],
  'цефуроксим': ['cefuroxime'],
  'неорекормон': ['neorecormon', 'epoetin'],
  'ендоксан': ['endoxan', 'cyclophosphamide'],
  'холоксан': ['holoxan', 'ifosfamide'],
  'ентивио': ['entyvio', 'vedolizumab'],
};

export function cyrToLat(str) {
  let out = '';
  for (const ch of String(str || '').toLowerCase()) {
    out += CYR_TO_LAT[ch] !== undefined ? CYR_TO_LAT[ch] : ch;
  }
  return out;
}

export function phoneticKey(str) {
  return cyrToLat(str)
    .toLowerCase()
    .replace(/ph/g, 'f')
    .replace(/qu/g, 'k')
    .replace(/ck/g, 'k')
    .replace(/ch/g, 'k')
    .replace(/ts/g, 'c')
    .replace(/z/g, 's')
    .replace(/c(?=[ei])/g, 's')
    .replace(/c/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/y/g, 'i')
    .replace(/w/g, 'v')
    .replace(/e\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function expandQueryTerms(rawQuery) {
  const clean = String(rawQuery || '').trim().toLowerCase();
  if (!clean) return { raw: '', lat: '', phonetic: '', aliases: [] };
  const lat = cyrToLat(clean);
  const phonetic = phoneticKey(clean);
  const aliases = new Set();

  for (const [k, vals] of Object.entries(BG_ALIASES)) {
    if (clean === k || (clean.length >= 3 && k.startsWith(clean)) || clean.includes(k)) {
      for (const v of vals) aliases.add(v);
    }
  }
  return { raw: clean, lat, phonetic, aliases: Array.from(aliases) };
}
