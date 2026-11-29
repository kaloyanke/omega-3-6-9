import {
  BGN_PER_EUR,
  db,
  drugsList,
  pharmaciesList,
  priceChangesData,
  ripoffsData,
  shortagesData,
  statsData,
} from './db.js';
import { cyrToLat, expandQueryTerms, phoneticKey } from './translit.js';

const MANUFACTURER_REGEX =
  /(?:^|[\s\-–—/])(sopharma|софарма|accord|акорд|teva|тева|stada|стада|actavis|актавис|sandoz|сандоз|krka|крка|zentiva|зентива|alkaloid|алкалоид|mylan|майлан|viatris|tchaikapharma|чайкафарма|adipharm|адифарм|balkanpharma|балканфарма|genericon|polpharma|полфарма|medochemie|unipharm|nobel|lek|aurobindo|ecopharm|екофарм|danhson|дансон|inbiotech|chemax|antibiotic|berlin-?chemie|hexal|ratiopharm|sanofi|pfizer|bayer|novartis|roche|merck|servier|astrazeneca|abbott|glaxo|gsk|msd|lilly|boehringer|takeda|chiesi|menarini|ferrer|gedeon|richter|pharma)(?=$|[\s\-–—/])/giu;

function normalizeUnits(str) {
  return String(str || '')
    .replace(/mсg/gi, 'mcg') // Cyrillic 'с' lookalike
    .replace(/мкг/gi, 'mcg')
    .replace(/мг/gi, 'mg')
    .replace(/мл/gi, 'ml')
    .replace(/г(?=\b|[\s/]|$)/gi, 'g');
}

export function cleanPharmacyQuery(drugName, strength = '', inn = '') {
  const raw = String(drugName || '').replace(/[®™]/g, '').trim();
  let cleaned = raw
    .replace(MANUFACTURER_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—/]+|[\s\-–—/]+$/g, '')
    .trim();

  if (cleaned.length < 3 && inn) {
    cleaned = String(inn).split(/[+/,]/)[0].trim();
  }
  if (!cleaned) cleaned = raw;

  const normStrength = normalizeUnits(strength);
  const doseMatch = normStrength.match(
    /\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|ml|iu|ui|%)(?:\s*\/\s*\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|ml|iu|ui|%))?/i
  );
  if (doseMatch) {
    const cleanDose = doseMatch[0].replace(/\s+/g, ' ').trim();
    const primaryNum = cleanDose.match(/^\d+(?:[.,]\d+)?/)?.[0];
    const alreadyHasNum = primaryNum && new RegExp(`(?:^|\\D)${primaryNum.replace('.', '\\.')}(?:\\D|$)`).test(cleaned);
    if (!alreadyHasNum && !cleaned.toLowerCase().includes(cleanDose.toLowerCase())) {
      cleaned = `${cleaned} ${cleanDose}`;
    }
  }
  return cleaned;
}

export function buildPharmacyLinks(query) {
  const clean = String(query || '').trim();
  if (!clean) return [];
  const q = encodeURIComponent(clean);
  return [
    { label: 'Subra', url: `https://subra.bg/bg/-base-/5/1?search=${q}`, direct: true },
    { label: 'BENU', url: `https://benu.bg/search?term=${q}`, direct: true },
    { label: 'Remedium', url: `https://remedium.bg/catalogsearch/result/?q=${q}`, direct: true },
    { label: 'Аптеки 36.6', url: `https://366.bg/search?q=${q}`, direct: true },
    { label: 'Galen', url: `https://galen.bg/catalogsearch/result/?q=${q}`, direct: true },
  ];
}

const STOP_WORDS = new Set([
  'кое', 'кой', 'коя', 'кои', 'е', 'са', 'ли', 'да', 'за', 'на', 'от', 'до', 'в', 'във', 'с', 'със', 'по',
  'и', 'или', 'но', 'а', 'ако', 'ми', 'ме', 'си', 'се', 'ще', 'има', 'няма', 'искам', 'търся', 'намери',
  'провери', 'проверка', 'кажи', 'какво', 'как', 'къде', 'колко', 'струва', 'цена', 'цени', 'таван',
  'най', 'евтино', 'евтиното', 'евтин', 'евтини', 'по-евтин', 'по-евтино', 'по-евтини', 'аналог',
  'аналози', 'генерик', 'генерици', 'заместител', 'лекарство', 'лекарства', 'аптека', 'аптеки',
  'аптеката', 'наличност', 'налично', 'онлайн', 'бургас', 'денонощна', 'денонощни', 'рецепта',
  'без', 'нзок', 'отс', 'otc', 'платих', 'дадох', 'искаха', 'бон', 'касов', 'надценка', 'законно',
  'незаконно', 'евро', 'eur', 'лева', 'лв', 'bgn', 'декември', 'промени', 'промяна', 'отпада',
  'отпадат', 'заличава', 'заличени', 'дефицит', 'липсва', 'липсват', 'забрана', 'износ', 'сеспа',
  'случва', 'става', 'боли', 'имам', 'много', 'моля', 'дайте', 'покажи', 'mg', 'мг', 'ml', 'мл', 'mcg', 'мкг',
  'what', 'where', 'is', 'the', 'cheapest', 'for', 'price', 'in', 'stock', 'pharmacy', 'burgas',
]);

function extractRequestedDose(message) {
  const norm = normalizeUnits(String(message || '').toLowerCase());
  // Match explicit strength like "500 mg", "400mg", "2.5 mg", "100 mcg" (not currency like "12 евро" / "5 лева")
  const m = norm.match(/(\d+(?:[.,]\d+)?)\s*(mg|mcg|g|ml|iu|ui|%)\b/i);
  if (m) return { num: parseFloat(m[1].replace(',', '.')), unit: m[2].toLowerCase() };
  return null;
}

function drugMatchesDose(drug, dose) {
  if (!dose) return false;
  const s = normalizeUnits(String(drug.strength || '').toLowerCase());
  const numStr = String(dose.num);
  return s.includes(numStr) && s.includes(dose.unit);
}

function extractTopicTerms(message) {
  // Remove currency amounts so "12 евро" doesn't pollute drug search
  const cleaned = String(message || '')
    .toLowerCase()
    .replace(/\d+(?:[.,]\d+)?\s*(?:€|евро|eur|лв\.?|лева|bgn)/giu, ' ')
    .replace(/\d+(?:[.,]\d+)?\s*(?:mg|мг|mcg|мкг|ml|мл|g|iu|ui|%)/giu, ' ');

  return cleaned
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w) && !/^\d+(?:[.,]\d+)?$/.test(w));
}

function findMatchingDrugs(message, { otcOnly = false, rxOnly = false, limit = 20 } = {}) {
  const tokens = extractTopicTerms(message);
  if (tokens.length === 0) return { matches: [], usedQuery: '', dose: null };

  const dose = extractRequestedDose(message);
  const directTerms = new Set();
  const aliasTerms = new Set();

  const collect = (str) => {
    const { raw, lat, aliases } = expandQueryTerms(str);
    if (raw && raw.length >= 3) directTerms.add(raw);
    if (lat && lat.length >= 3) directTerms.add(lat);
    for (const a of aliases) {
      if (a && a.length >= 3 && !directTerms.has(a)) aliasTerms.add(a);
    }
  };

  const joined = tokens.join(' ');
  collect(joined);
  for (const tok of tokens) collect(tok);

  const directList = Array.from(directTerms);
  const aliasList = Array.from(aliasTerms);

  const scored = [];
  for (const d of drugsList) {
    if (otcOnly && !d.is_otc) continue;
    if (rxOnly && d.is_otc) continue;

    let score = 0;
    const nameL = d.name.toLowerCase();
    const innL = d.inn.toLowerCase();
    const pName = d._phonetic_name;
    const pInn = d._phonetic_inn;

    // Direct matches score significantly higher than alias expansions (so "Парацетамол" prefers Paracetamol over Panadol!)
    for (const t of directList) {
      if (nameL === t) score = Math.max(score, 220);
      else if (nameL.startsWith(`${t} `) || nameL.startsWith(`${t}-`)) score = Math.max(score, 205);
      else if (nameL.startsWith(t)) score = Math.max(score, 185);
      else if (innL === t) score = Math.max(score, 175);
      else if (innL.startsWith(t)) score = Math.max(score, 155);
      else if (nameL.includes(t)) score = Math.max(score, 130);
      else if (innL.includes(t)) score = Math.max(score, 115);
      else {
        const pt = phoneticKey(t);
        if (pt.length >= 4 && (pName.startsWith(pt) || pInn.startsWith(pt))) score = Math.max(score, 105);
        else if (pt.length >= 4 && (pName.includes(pt) || pInn.includes(pt))) score = Math.max(score, 85);
      }
    }

    // Aliases (e.g. "главоболие" -> paracetamol, ibuprofen, analgin...)
    if (score === 0) {
      for (const a of aliasList) {
        if (nameL === a || nameL.startsWith(`${a} `)) score = Math.max(score, 120);
        else if (innL === a) score = Math.max(score, 110);
        else if (nameL.includes(a) || innL.includes(a)) score = Math.max(score, 90);
      }
    }

    if (score > 0) {
      if (dose && drugMatchesDose(d, dose)) score += 60;
      // Prefer tablets/capsules over syrups when no form specified unless dose matches syrup
      if (!dose && /tablet|capsule|film-coated/i.test(d.form || '')) score += 6;
      scored.push({ d, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (a.d.price_per_unit ?? a.d.ceiling_price ?? 9999) - (b.d.price_per_unit ?? b.d.ceiling_price ?? 9999);
  });

  // Keep full scored list for cheapest calculations, plus deduped cards for UI
  const seen = new Set();
  const deduped = [];
  for (const { d } of scored) {
    const key = `${d.name.toLowerCase()}|${d.inn_norm}|${d.strength}|${d.is_otc ? '1' : '0'}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(d);
    if (deduped.length >= limit) break;
  }

  return { matches: deduped, allScored: scored.map((s) => s.d), usedQuery: joined, dose };
}

function fmtEurBgn(eur) {
  return `${Number(eur).toFixed(2)} € (${(Number(eur) * BGN_PER_EUR).toFixed(2)} лв.)`;
}

function fmtPackUnit(drug) {
  const parts = [];
  if (drug.pack_text) parts.push(drug.pack_text);
  else if (drug.pack_qty) parts.push(`x${drug.pack_qty}`);
  if (drug.price_per_unit != null) parts.push(`${drug.price_per_unit.toFixed(2)} €/бр.`);
  return parts.length ? ` (${parts.join(', ')})` : '';
}

function findBestSameInnAlternative(drug) {
  if (!drug) return null;
  const targetBrand = drug.name.trim().toLowerCase();
  const targetUnit = drug.price_per_unit ?? drug.ceiling_price;

  // Prefer same exact strength + different brand (across both Rx and OTC so Bioprazol finds Sopral/Omeprazid!)
  const sameStrengthPeers = drugsList.filter(
    (p) =>
      p.id !== drug.id &&
      p.inn_norm === drug.inn_norm &&
      p.strength_norm === drug.strength_norm &&
      p.name.trim().toLowerCase() !== targetBrand &&
      (p.price_per_unit ?? p.ceiling_price) < targetUnit
  );

  if (sameStrengthPeers.length > 0) {
    sameStrengthPeers.sort((a, b) => (a.price_per_unit ?? a.ceiling_price) - (b.price_per_unit ?? b.ceiling_price));
    return sameStrengthPeers[0];
  }

  // Fallback: any same-INN cheaper different brand
  const sameInnPeers = drugsList.filter(
    (p) =>
      p.id !== drug.id &&
      p.inn_norm === drug.inn_norm &&
      p.name.trim().toLowerCase() !== targetBrand &&
      (p.price_per_unit ?? p.ceiling_price) < targetUnit
  );
  if (sameInnPeers.length > 0) {
    sameInnPeers.sort((a, b) => (a.price_per_unit ?? a.ceiling_price) - (b.price_per_unit ?? b.ceiling_price));
    return sameInnPeers[0];
  }
  return null;
}

export function runLocalAssistant(message, sanitizeDrug) {
  const msg = String(message || '').trim();
  const lower = msg.toLowerCase();

  if (!msg) {
    return {
      answer:
        'Напиши име на лекарство, симптом или въпрос — например „Кое е най-евтиното за главоболие без рецепта?“ или „Платих 12 евро за Nurofen — законно ли е?“.',
      sources: ['НЗОК 16.11.2026', 'НСЦРЛП ОТС 02.11.2026'],
      drugs: [],
      pharmacy_links: [],
    };
  }

  // Unicode-safe intent detection (NO ASCII \b around Cyrillic!)
  const wantsOtc = /(?:^|[^\p{L}])(без рецепта|отс|otc|свободна)(?:$|[^\p{L}])/iu.test(lower);
  const wantsRx = /(?:^|[^\p{L}])(по нзок|с рецепта|рецептур\p{L}*)(?:$|[^\p{L}])/iu.test(lower);
  const wantsCheapest = /(най-?евтин|по-?евтин|аналог|генерик|заместител|надценк|евтино)/iu.test(lower);
  const wantsDec1 = /(01\.12|1\s*декември|декември|заличав|отпада|поскъпв)/iu.test(lower);
  const wantsShortage = /(дефицит|липсва|няма го|износ|забрана|сеспа)/iu.test(lower);
  const wantsPharmacy = /(къде|аптек|наличност|налично|бургас|денонощ|24\/7|онлайн)/iu.test(lower);
  const is247Query = /(денонощ|24\/7|нощн)/iu.test(lower);
  const priceMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(€|евро|eur|лв\.?|лева|bgn)/iu);
  const wantsPriceCheck = Boolean(priceMatch) || /(платих|касов|бон|законно ли|таван)/iu.test(lower);

  const { matches, allScored, dose } = findMatchingDrugs(msg, { otcOnly: wantsOtc, rxOnly: wantsRx, limit: 20 });
  const topDrug = matches[0] || null;

  // 1. Price / Receipt Overcharge Check Intent
  if (wantsPriceCheck && priceMatch && topDrug) {
    const rawNum = Number(priceMatch[1].replace(',', '.'));
    const isBgn = /лв|лева|bgn/iu.test(priceMatch[2]);
    const paidEur = isBgn ? Number((rawNum / BGN_PER_EUR).toFixed(2)) : Number(rawNum.toFixed(2));
    const useNhif = wantsRx && !topDrug.is_otc;
    const capEur = useNhif ? topDrug.patient_copay : topDrug.ceiling_price;
    const diffEur = Number((paidEur - capEur).toFixed(2));
    const isOvercharge = capEur === 0 ? diffEur > 0.005 : diffEur > 0.05;
    const cleanQ = cleanPharmacyQuery(topDrug.name, topDrug.strength, topDrug.inn);

    // Check if there are multiple packs of this same brand with higher ceilings (e.g., Paracetamol x20 vs x12)
    const brandPacks = drugsList.filter(
      (d) => d.name.toLowerCase() === topDrug.name.toLowerCase() && (!dose || drugMatchesDose(d, dose))
    );
    const maxPackCap = brandPacks.length > 1 ? Math.max(...brandPacks.map((d) => (useNhif ? d.patient_copay : d.ceiling_price))) : capEur;
    const packCaveat =
      isOvercharge && maxPackCap >= paidEur && !useNhif
        ? ` (Забележка: провери размера на опаковката на касовия бон — по-голяма опаковка ${topDrug.name} има таван до ${fmtEurBgn(maxPackCap)}.)`
        : '';

    const verdictLine = isOvercharge
      ? useNhif && capEur === 0
        ? `⚠️ НЕПРАВОМЕРНО ДОПЛАЩАНЕ (+${diffEur.toFixed(2)} €)! ${topDrug.name} (${topDrug.strength}) е 100% БЕЗПЛАТНО с рецепта по НЗОК (макс. доплащане 0.00 €), а си платил ${fmtEurBgn(paidEur)}!`
        : `⚠️ ВЪЗМОЖНО НАРУШЕНИЕ НА чл. 261а ЗЛПХМ! Платил си ${fmtEurBgn(paidEur)}, а ${
            useNhif ? 'макс. доплащане по НЗОК' : 'законовият таван'
          } за ${topDrug.name} (${topDrug.strength}${fmtPackUnit(topDrug)}) е ${fmtEurBgn(capEur)} — надценка от +${diffEur.toFixed(2)} €!${packCaveat}`
      : `✅ Цената ${fmtEurBgn(paidEur)} е в рамките на ${
          useNhif ? 'макс. доплащане по НЗОК' : 'законовия таван'
        } (${fmtEurBgn(capEur)}) за ${topDrug.name} (${topDrug.strength}${fmtPackUnit(topDrug)}).`;

    const cheaperAlt = findBestSameInnAlternative(topDrug);
    const altNote = cheaperAlt
      ? ` По-евтин на 1 единица аналог (${topDrug.inn}): ${cheaperAlt.name} (${cheaperAlt.strength}${fmtPackUnit(
          cheaperAlt
        )}) — таван ${fmtEurBgn(cheaperAlt.ceiling_price)}.`
      : '';

    return {
      answer: `${verdictLine}${altNote}`,
      sources: [topDrug.is_otc ? 'НСЦРЛП ОТС 02.11.2026' : 'НЗОК 16.11.2026', 'чл. 261а ЗЛПХМ'],
      clean_query: cleanQ,
      drugs: matches.slice(0, 4).map(sanitizeDrug),
      pharmacy_links: buildPharmacyLinks(cleanQ),
      quick_action: {
        label: isOvercharge ? 'Генерирай сигнал до КЗП' : 'Отвори калкулатора',
        tab: 'checker',
        mode: 'overcharge',
        drug: sanitizeDrug(topDrug),
      },
    };
  }

  // 2. Dec 1, 2026 Price Changes Intent
  if (wantsDec1) {
    if (topDrug) {
      // Check ALL packs of this brand (e.g., Eliquis has 3 packs: +13.15 €, -5.68 €, -6.36 €!)
      const brandDec1 = drugsList
        .filter((d) => d.name.toLowerCase() === topDrug.name.toLowerCase() && d.dec1_change)
        .sort((a, b) => {
          const scoreType = (x) =>
            x.dec1_change.type === 'delisted' ? 3 : x.dec1_change.type === 'copay_up' ? 2 : 1;
          const diff = scoreType(b) - scoreType(a);
          if (diff !== 0) return diff;
          return (b.dec1_change.copay_diff || 0) - (a.dec1_change.copay_diff || 0);
        });

      if (brandDec1.length > 0) {
        const headlineDrug = brandDec1[0];
        const parts = brandDec1.map((d) => {
          const c = d.dec1_change;
          if (c.type === 'delisted') {
            return `${d.name} (${d.strength}, ${d.pack_text || d.pack_qty}) се ЗАЛИЧАВА от НЗОК`;
          }
          const sign = (c.copay_diff || 0) > 0 ? '+' : '';
          return `${d.name} (${d.strength}, ${d.pack_text || `x${d.pack_qty}`}): доплащане от ${fmtEurBgn(
            c.old_copay
          )} → ${fmtEurBgn(c.new_copay)} (${sign}${Number(c.copay_diff || 0).toFixed(2)} €)`;
        });

        const cleanQ = cleanPharmacyQuery(headlineDrug.name, headlineDrug.strength, headlineDrug.inn);
        return {
          answer: `От 01.12.2026 г. за ${headlineDrug.name} има ${brandDec1.length} промени в НЗОК: ${parts.join('; ')}.`,
          sources: ['НЗОК 16.11.2026', 'Изменение ПЛС-НЗОК 01.12.2026'],
          clean_query: cleanQ,
          drugs: brandDec1.slice(0, 4).map(sanitizeDrug),
          pharmacy_links: buildPharmacyLinks(cleanQ),
          quick_action: { label: 'Виж всички 36 промени от 01.12', tab: 'dec1' },
        };
      }
    }

    const delisted = priceChangesData.filter((c) => c.type === 'delisted').slice(0, 4);
    const delistedNames = delisted.map((d) => `${d.name} (${d.strength})`).join(', ');
    return {
      answer: `От 01.12.2026 г. има общо ${statsData.dec1_changes_total} официални промени в списъка на НЗОК: ${statsData.dec1_delisted} заличени продукта (сред тях: ${delistedNames}), скок в доплащането на Eliquis (+13.15 € / кутия) и ${statsData.dec1_added} новодобавени лекарства.`,
      sources: ['НЗОК 16.11.2026', 'Изменение ПЛС-НЗОК 01.12.2026'],
      drugs: matches.slice(0, 4).map(sanitizeDrug),
      pharmacy_links: [],
      quick_action: { label: 'Отвори списъка за 01.12.2026', tab: 'dec1' },
    };
  }

  // 3. Shortage / Export Ban Intent
  if (wantsShortage) {
    const shortageMatch = (allScored || matches).find((m) => m.shortage) || null;
    if (shortageMatch) {
      const sh = shortageMatch.shortage;
      const cleanQ = cleanPharmacyQuery(shortageMatch.name, shortageMatch.strength, shortageMatch.inn);
      return {
        answer: `⚠️ ДА — ${shortageMatch.name} (${shortageMatch.inn}) е включено в официалния списък за недостиг (${sh.order_ref}): ${sh.status_bg} — недостиг в ${sh.regions_affected_pct}% от областите (${sh.pharmacies_affected}). ${sh.reason}`,
        sources: [sh.order_ref, 'ИАЛ / СЕСПА'],
        clean_query: cleanQ,
        drugs: matches.slice(0, 4).map(sanitizeDrug),
        pharmacy_links: buildPharmacyLinks(cleanQ),
        quick_action: {
          label: 'Подай сигнал за липса до ИАЛ',
          tab: 'checker',
          mode: 'shortage',
          drug: sanitizeDrug(shortageMatch),
        },
      };
    }

    const topGroups = shortagesData
      .slice(0, 4)
      .map((g) => `${g.inn} (${g.regions_affected_pct}% области)`)
      .join(', ');
    return {
      answer: `По Заповед № РД-01-392/27.05.2026 г. на МЗ има ${statsData.shortage_flagged_drugs} активни лекарства в ${statsData.shortage_orders_groups} критични групи за дефицит/забрана за износ: ${topGroups} и др.${
        topDrug ? ` За ${topDrug.name} няма активна забрана в тази заповед.` : ''
      }`,
      sources: ['Заповед № РД-01-392/27.05.2026 МЗ'],
      drugs: matches.slice(0, 4).map(sanitizeDrug),
      pharmacy_links: topDrug ? buildPharmacyLinks(cleanPharmacyQuery(topDrug.name, topDrug.strength, topDrug.inn)) : [],
      quick_action: { label: 'Виж всички дефицитни групи', tab: 'shortages' },
    };
  }

  // 4. Pharmacy / Availability / 24-7 Burgas Intent
  if (wantsPharmacy) {
    const open247 = pharmaciesList.filter((p) => p.is_247);
    const open247Text = open247.map((p) => `${p.name} (${p.address})`).join('; ');

    if (is247Query && !topDrug) {
      return {
        answer: `В картата на Бургас има ${open247.length} маркирани денонощни аптеки (24/7): ${
          open247Text || 'отвори картата и избери филтър „Денонощни 24/7“'
        }.`,
        sources: ['OpenStreetMap Бургас (48 аптеки)'],
        drugs: [],
        pharmacy_links: [],
        quick_action: { label: 'Отвори картата на Бургас', tab: 'map' },
      };
    }

    if (topDrug) {
      const cleanQ = cleanPharmacyQuery(topDrug.name, topDrug.strength, topDrug.inn);
      const sightings = db
        .prepare(
          `SELECT s.*, p.name as pharmacy_name, p.address as pharmacy_address
           FROM sightings s JOIN pharmacies p ON p.id = s.pharmacy_id
           WHERE s.drug_id = ? OR LOWER(s.drug_inn) = ?
           ORDER BY s.created_at DESC LIMIT 3`
        )
        .all(topDrug.id, topDrug.inn.toLowerCase());

      const sightingText =
        sightings.length > 0
          ? ` Има ${sightings.length} граждански сигнал(а) в Бургас (последен: ${sightings[0].pharmacy_name}${
              sightings[0].reported_price_eur ? ` — ${sightings[0].reported_price_eur.toFixed(2)} €` : ''
            }).`
          : ' Все още няма граждански сигнал в Бургас за него — затова не гадаем наличност, а ти даваме директни линкове към 5 големи БГ вериги по-долу.';

      const extra247 =
        is247Query && open247.length > 0 ? ` Денонощни аптеки 24/7 в Бургас: ${open247Text}.` : '';

      return {
        answer: `За ${topDrug.name} (${topDrug.strength}${fmtPackUnit(topDrug)}, ${
          topDrug.is_otc ? 'без рецепта' : 'по НЗОК'
        }) законовият ценови таван е ${fmtEurBgn(
          topDrug.ceiling_price
        )}.${sightingText}${extra247} Търсенето в аптеките е изчистено до „${cleanQ}“ (без производителя), за да видиш всички налични марки.`,
        sources: [topDrug.is_otc ? 'НСЦРЛП ОТС 02.11.2026' : 'НЗОК 16.11.2026', 'OpenStreetMap Бургас'],
        clean_query: cleanQ,
        drugs: matches.slice(0, 4).map(sanitizeDrug),
        pharmacy_links: buildPharmacyLinks(cleanQ),
        quick_action: { label: 'Виж на картата в Бургас', tab: 'map', drug: sanitizeDrug(topDrug) },
      };
    }
  }

  // 5. Cheapest / Generic / Analog Comparison Intent
  if (wantsCheapest) {
    const isSpecificAnalogAsk = /(аналог|генерик|заместител|по-?евтин.*на\s+)/iu.test(lower);

    if (isSpecificAnalogAsk && topDrug) {
      const bestAlt = findBestSameInnAlternative(topDrug);
      const sameInnOthers = drugsList
        .filter(
          (p) =>
            p.id !== topDrug.id &&
            p.inn_norm === topDrug.inn_norm &&
            p.name.trim().toLowerCase() !== topDrug.name.trim().toLowerCase() &&
            (!dose || drugMatchesDose(p, dose))
        )
        .sort((a, b) => (a.price_per_unit ?? a.ceiling_price) - (b.price_per_unit ?? b.ceiling_price));

      if (bestAlt) {
        const cleanQ = cleanPharmacyQuery(bestAlt.name, bestAlt.strength, bestAlt.inn);
        const unitDiff =
          topDrug.price_per_unit && bestAlt.price_per_unit && bestAlt.price_per_unit > 0
            ? `${(topDrug.price_per_unit / bestAlt.price_per_unit).toFixed(2)}× по-евтин на 1 бр.`
            : 'по-ниска цена';
        const cards = [topDrug, ...sameInnOthers.slice(0, 3)];
        return {
          answer: `За ${topDrug.name} (${topDrug.strength}${fmtPackUnit(topDrug)}, таван ${fmtEurBgn(
            topDrug.ceiling_price
          )}) има по-евтин аналог със същата молекула (${topDrug.inn}): ${bestAlt.name} (${bestAlt.strength}${fmtPackUnit(
            bestAlt
          )}) с таван ${fmtEurBgn(bestAlt.ceiling_price)} (${unitDiff}).`,
          sources: [
            topDrug.is_otc ? 'НСЦРЛП ОТС 02.11.2026' : 'НЗОК 16.11.2026',
            ...(bestAlt.is_otc !== topDrug.is_otc
              ? [bestAlt.is_otc ? 'НСЦРЛП ОТС 02.11.2026' : 'НЗОК 16.11.2026']
              : []),
          ],
          clean_query: cleanQ,
          drugs: cards.map(sanitizeDrug),
          pharmacy_links: buildPharmacyLinks(cleanQ),
          quick_action: { label: 'Виж всички скрити надценки', tab: 'ripoffs' },
        };
      }
    }

    // Symptom / general "cheapest for X" query: sort across ALL matched candidates by lowest price per unit & box!
    const pool = (allScored && allScored.length > 0 ? allScored : matches).filter(
      (d) => (d.price_per_unit ?? d.ceiling_price) > 0
    );
    if (pool.length > 0) {
      const sortedCheapest = [...pool].sort(
        (a, b) => (a.price_per_unit ?? a.ceiling_price) - (b.price_per_unit ?? b.ceiling_price) || a.ceiling_price - b.ceiling_price
      );
      const uniqueBest = [];
      const seenB = new Set();
      for (const item of sortedCheapest) {
        const k = `${item.name.toLowerCase()}|${item.strength}`;
        if (seenB.has(k)) continue;
        seenB.add(k);
        uniqueBest.push(item);
        if (uniqueBest.length >= 4) break;
      }
      const best = uniqueBest[0];
      const cleanQ = cleanPharmacyQuery(best.name, best.strength, best.inn);
      return {
        answer: `Най-достъпният вариант в официалния регистър е ${best.name} (${best.strength}${fmtPackUnit(best)}, ${
          best.is_otc ? 'без рецепта' : 'по НЗОК'
        }) с таван ${fmtEurBgn(best.ceiling_price)}. Виж подбраните най-изгодни варианти и директните линкове към 5 БГ вериги по-долу:`,
        sources: [best.is_otc ? 'НСЦРЛП ОТС 02.11.2026' : 'НЗОК 16.11.2026'],
        clean_query: cleanQ,
        drugs: uniqueBest.map(sanitizeDrug),
        pharmacy_links: buildPharmacyLinks(cleanQ),
        quick_action: { label: 'Виж всички скрити надценки', tab: 'ripoffs' },
      };
    }

    const topRip = ripoffsData[0];
    return {
      answer: `Най-голямата открита маркова надценка в официалните регистри е ${topRip.markup_ratio}× за ${topRip.inn} (${topRip.strength}): ${topRip.expensive.name} (${fmtEurBgn(
        topRip.expensive.ceiling_price
      )}) срещу ${topRip.cheapest.name} (${fmtEurBgn(topRip.cheapest.ceiling_price)}).`,
      sources: ['НЗОК 16.11.2026', 'НСЦРЛП ОТС 02.11.2026'],
      drugs: [],
      pharmacy_links: buildPharmacyLinks(`${topRip.inn} ${topRip.strength}`),
      quick_action: { label: 'Отвори „Скрити надценки“', tab: 'ripoffs' },
    };
  }

  // 6. General Drug / Symptom Lookup
  if (matches.length > 0 && topDrug) {
    const cleanQ = cleanPharmacyQuery(topDrug.name, topDrug.strength, topDrug.inn);
    const notes = [];
    const alt = findBestSameInnAlternative(topDrug);
    if (alt) {
      notes.push(`По-евтин аналог (${topDrug.inn}): ${alt.name} (${alt.strength}${fmtPackUnit(alt)}) — таван ${fmtEurBgn(alt.ceiling_price)}.`);
    }
    if (topDrug.dec1_change) {
      notes.push('⚠️ Има промяна по НЗОК от 01.12.2026 г.');
    }
    if (topDrug.shortage) {
      notes.push(`⚠️ В списъка за дефицит (${topDrug.shortage.regions_affected_pct}% области).`);
    }

    return {
      answer: `Намерихме ${matches.length}+ съвпадения. Топ резултат: ${topDrug.name} (${topDrug.strength}${fmtPackUnit(topDrug)}, ${
        topDrug.is_otc ? 'без рецепта — НСЦРЛП' : `по НЗОК ${topDrug.reimb_pct}%`
      }), законов таван ${fmtEurBgn(topDrug.ceiling_price)}${
        !topDrug.is_otc ? `, доплащане ${fmtEurBgn(topDrug.patient_copay)}` : ''
      }. ${notes.join(' ')}`.trim(),
      sources: [topDrug.is_otc ? 'НСЦРЛП ОТС 02.11.2026' : 'НЗОК 16.11.2026'],
      clean_query: cleanQ,
      drugs: matches.slice(0, 4).map(sanitizeDrug),
      pharmacy_links: buildPharmacyLinks(cleanQ),
      quick_action: { label: 'Провери в аптеките в Бургас', tab: 'map', drug: sanitizeDrug(topDrug) },
    };
  }

  // No match — do NOT generate useless pharmacy links for gibberish!
  return {
    answer: `Не открихме съвпадение в официалните регистри на НЗОК и НСЦРЛП за „${msg}“. Пробвай с име на лекарство (напр. Парацетамол, Нурофен, Аналгин, Bioprazol, Eliquis, Prolia) или симптом (главоболие, температура, кръвно, стомах).`,
    sources: ['НЗОК 16.11.2026', 'НСЦРЛП ОТС 02.11.2026'],
    drugs: [],
    pharmacy_links: [],
  };
}
