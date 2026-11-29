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
import { expandQueryTerms, phoneticKey } from './translit.js';

const MANUFACTURER_REGEX =
  /\b(sopharma|accord|teva|stada|actavis|sandoz|krka|zentiva|alkaloid|mylan|viatris|tchaikapharma|adipharm|balkanpharma|genericon|polpharma|medochemie|unipharm|nobel|lek|aurobindo|ecopharm|danhson|inbiotech|chemax|antibiotic|berlin-?chemie|hexal|ratiopharm|sanofi|pfizer|bayer|novartis|roche|merck|servier|astrazeneca|abbott|glaxo|gsk|msd|lilly|boehringer|takeda|chiesi|menarini|ferrer|gedeon|richter|pharma)\b/gi;

export function cleanPharmacyQuery(drugName, strength = '', inn = '') {
  const raw = String(drugName || '').trim();
  let cleaned = raw
    .replace(MANUFACTURER_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 3 && inn) {
    cleaned = String(inn).split(/[+/,]/)[0].trim();
  }
  if (!cleaned) cleaned = raw;

  const doseMatch = String(strength || '').match(/\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|ml|iu|ui|%)/i);
  if (doseMatch && !cleaned.toLowerCase().includes(doseMatch[0].toLowerCase().replace(/\s+/g, ''))) {
    const cleanDose = doseMatch[0].replace(/\s+/g, ' ').trim();
    if (!cleaned.toLowerCase().includes(cleanDose.toLowerCase())) {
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
    {
      label: 'Remedium',
      url: `https://remedium.bg/catalogsearch/result/?q=${q}`,
      direct: true,
    },
    {
      label: 'Galen',
      url: `https://galen.bg/catalogsearch/result/?q=${q}`,
      direct: true,
    },
    {
      label: 'SOpharmacy',
      url: `https://www.google.com/search?q=${encodeURIComponent(`site:sopharmacy.bg ${clean}`)}`,
      direct: false,
    },
    {
      label: 'Аптеки Subra',
      url: `https://www.google.com/search?q=${encodeURIComponent(`site:subra.bg ${clean}`)}`,
      direct: false,
    },
    {
      label: 'Аптеки Framar',
      url: `https://www.google.com/search?q=${encodeURIComponent(`site:apteka.framar.bg ${clean}`)}`,
      direct: false,
    },
    {
      label: 'Аптеки 36.6',
      url: `https://www.google.com/search?q=${encodeURIComponent(`site:366.bg ${clean}`)}`,
      direct: false,
    },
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
  'случва', 'става', 'боли', 'имам', 'много', 'моля', 'дайте', 'покажи', 'mg', 'мг', 'ml', 'мл',
  'what', 'where', 'is', 'the', 'cheapest', 'for', 'price', 'in', 'stock', 'pharmacy', 'burgas',
]);

function extractTopicTerms(message) {
  const lower = String(message || '').toLowerCase();
  const rawTokens = lower
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w) && !/^\d+(?:[.,]\d+)?$/.test(w));

  return rawTokens;
}

function findMatchingDrugs(message, { otcOnly = false, rxOnly = false } = {}) {
  const tokens = extractTopicTerms(message);
  if (tokens.length === 0) return { matches: [], usedQuery: '' };

  const joined = tokens.join(' ');
  const allTerms = new Set();
  const addExpanded = (str) => {
    const { raw, lat, aliases } = expandQueryTerms(str);
    if (raw) allTerms.add(raw);
    if (lat) allTerms.add(lat);
    for (const a of aliases) allTerms.add(a);
  };
  addExpanded(joined);
  for (const tok of tokens) addExpanded(tok);
  const termList = Array.from(allTerms);

  const scored = [];
  for (const d of drugsList) {
    if (otcOnly && !d.is_otc) continue;
    if (rxOnly && d.is_otc) continue;

    let score = 0;
    const nameL = d.name.toLowerCase();
    const innL = d.inn.toLowerCase();
    const raw = d._search_raw;
    const pName = d._phonetic_name;
    const pInn = d._phonetic_inn;

    for (const t of termList) {
      if (t.length < 3) continue;
      if (nameL === t || innL === t) score += 120;
      else if (nameL.startsWith(t) || innL.startsWith(t)) score += 75;
      else if (nameL.includes(t) || innL.includes(t)) score += 50;
      else if (raw.includes(t)) score += 20;
      else {
        const pt = phoneticKey(t);
        if (pt.length >= 4 && (pName.includes(pt) || pInn.includes(pt))) score += 40;
      }
    }

    if (score > 0) {
      scored.push({ d, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (a.d.ceiling_price ?? 9999) - (b.d.ceiling_price ?? 9999);
  });

  // Deduplicate by brand+inn so user sees distinct medicines
  const seen = new Set();
  const deduped = [];
  for (const { d } of scored) {
    const key = `${d.name.toLowerCase()}|${d.inn_norm}|${d.is_otc ? '1' : '0'}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(d);
    if (deduped.length >= 12) break;
  }

  return { matches: deduped, usedQuery: joined };
}

function fmtEurBgn(eur) {
  return `${Number(eur).toFixed(2)} € (${(Number(eur) * BGN_PER_EUR).toFixed(2)} лв.)`;
}

export function runLocalAssistant(message, sanitizeDrug) {
  const msg = String(message || '').trim();
  const lower = msg.toLowerCase();

  if (!msg) {
    return {
      answer: 'Напиши име на лекарство, симптом или въпрос — например „Кое е най-евтиното за главоболие без рецепта?“ или „Платих 12 евро за Nurofen — законно ли е?“.',
      sources: ['НЗОК 16.11.2026', 'НСЦРЛП ОТС 02.11.2026'],
      drugs: [],
      pharmacy_links: [],
    };
  }

  const wantsOtc = /\b(без рецепта|отс|otc|свободна)\b/i.test(lower);
  const wantsRx = /\b(по нзок|с рецепта|рецептур)\b/i.test(lower);
  const wantsCheapest = /(най-?евтин|по-?евтин|аналог|генерик|заместител|надценк|евтино)/i.test(lower);
  const wantsDec1 = /(01\.12|1\s*декември|декември|заличав|отпада|поскъпв)/i.test(lower);
  const wantsShortage = /(дефицит|липсва|няма го|износ|забрана|сеспа)/i.test(lower);
  const wantsPharmacy = /(къде|аптек|наличност|налично|бургас|денонощ|24\/7|онлайн)/i.test(lower);
  const priceMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(€|евро|eur|лв\.?|лева|bgn)/i);
  const wantsPriceCheck = Boolean(priceMatch) || /(платих|касов|бон|законно ли|таван)/i.test(lower);

  const { matches } = findMatchingDrugs(msg, { otcOnly: wantsOtc, rxOnly: wantsRx });
  const topDrug = matches[0] || null;

  // 1. Price / Receipt Overcharge Check Intent
  if (wantsPriceCheck && priceMatch && topDrug) {
    const rawNum = Number(priceMatch[1].replace(',', '.'));
    const isBgn = /лв|лева|bgn/i.test(priceMatch[2]);
    const paidEur = isBgn ? Number((rawNum / BGN_PER_EUR).toFixed(2)) : Number(rawNum.toFixed(2));
    const useNhif = wantsRx && !topDrug.is_otc;
    const capEur = useNhif ? topDrug.patient_copay : topDrug.ceiling_price;
    const diffEur = Number((paidEur - capEur).toFixed(2));
    const cleanQ = cleanPharmacyQuery(topDrug.name, topDrug.strength, topDrug.inn);

    const verdictLine =
      diffEur > 0.05
        ? `⚠️ ВЪЗМОЖНО НАРУШЕНИЕ НА чл. 261а ЗЛПХМ! Платил си ${fmtEurBgn(paidEur)}, а ${
            useNhif ? 'макс. доплащане по НЗОК' : 'законовият таван'
          } за ${topDrug.name} (${topDrug.strength}) е ${fmtEurBgn(capEur)} — надценка от +${diffEur.toFixed(2)} €!`
        : `✅ Цената ${fmtEurBgn(paidEur)} е в рамките на законовия таван (${fmtEurBgn(capEur)}) за ${topDrug.name} (${topDrug.strength}).`;

    const altNote =
      topDrug.cheapest_alt && topDrug.cheapest_alt.savings_retail > 0.3
        ? ` Най-евтиният аналог със същата молекула (${topDrug.inn}) е ${topDrug.cheapest_alt.name} на таван ${fmtEurBgn(
            topDrug.cheapest_alt.ceiling_price
          )}.`
        : '';

    return {
      answer: `${verdictLine}${altNote}`,
      sources: [topDrug.is_otc ? 'НСЦРЛП ОТС 02.11.2026' : 'НЗОК 16.11.2026', 'чл. 261а ЗЛПХМ'],
      clean_query: cleanQ,
      drugs: matches.slice(0, 4).map(sanitizeDrug),
      pharmacy_links: buildPharmacyLinks(cleanQ),
      quick_action: {
        label: diffEur > 0.05 ? 'Генерирай сигнал до КЗП' : 'Отвори калкулатора',
        tab: 'checker',
        drug: sanitizeDrug(topDrug),
      },
    };
  }

  // 2. Dec 1, 2026 Price Changes Intent
  if (wantsDec1) {
    if (topDrug && topDrug.dec1_change) {
      const c = topDrug.dec1_change;
      const detail =
        c.type === 'delisted'
          ? `${topDrug.name} (${topDrug.strength}) се ЗАЛИЧАВА от списъка на НЗОК от 01.12.2026 г.! Консултирай се навреме с лекар за активен аналог със същата молекула (${topDrug.inn}).`
          : `От 01.12.2026 г. доплащането за ${topDrug.name} (${topDrug.strength}) се променя от ${fmtEurBgn(
              c.old_copay
            )} на ${fmtEurBgn(c.new_copay)} (${c.copay_diff > 0 ? '+' : ''}${Number(c.copay_diff || 0).toFixed(2)} €).`;

      const cleanQ = cleanPharmacyQuery(topDrug.name, topDrug.strength, topDrug.inn);
      return {
        answer: detail,
        sources: ['НЗОК 16.11.2026', 'Изменение ПЛС-НЗОК 01.12.2026'],
        clean_query: cleanQ,
        drugs: matches.slice(0, 4).map(sanitizeDrug),
        pharmacy_links: buildPharmacyLinks(cleanQ),
        quick_action: { label: 'Виж всички 36 промени от 01.12', tab: 'dec1' },
      };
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
    const shortageMatch = matches.find((m) => m.shortage) || null;
    if (shortageMatch) {
      const sh = shortageMatch.shortage;
      const cleanQ = cleanPharmacyQuery(shortageMatch.name, shortageMatch.strength, shortageMatch.inn);
      return {
        answer: `⚠️ ДА — ${shortageMatch.name} (${shortageMatch.inn}) е включено в официалния списък за недостиг (${sh.order_ref}): ${sh.status_bg} — недостиг в ${sh.regions_affected_pct}% от областите (${sh.pharmacies_affected}). ${sh.reason}`,
        sources: [sh.order_ref, 'ИАЛ / СЕСПА'],
        clean_query: cleanQ,
        drugs: matches.slice(0, 4).map(sanitizeDrug),
        pharmacy_links: buildPharmacyLinks(cleanQ),
        quick_action: { label: 'Подай сигнал за липса до ИАЛ', tab: 'checker', drug: sanitizeDrug(shortageMatch) },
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
    const is247Query = /(денонощ|24\/7|нощ)/i.test(lower);
    if (is247Query && !topDrug) {
      const open247 = pharmaciesList.filter((p) => p.is_247);
      const names = open247.map((p) => `${p.name} (${p.address})`).join('; ');
      return {
        answer: `В картата на Бургас има ${open247.length} маркирани денонощни аптеки (24/7): ${
          names || 'отвори картата и избери филтър „Денонощни 24/7“'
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
          : ' Все още няма граждански сигнал в Бургас за него — затова не гадаем наличност, а ти даваме директни линкове към 6-те големи БГ вериги по-долу.';

      return {
        answer: `За ${topDrug.name} (${topDrug.strength}, ${topDrug.is_otc ? 'без рецепта' : 'по НЗОК'}) законовият ценови таван е ${fmtEurBgn(
          topDrug.ceiling_price
        )}.${sightingText} Изчистихме производителя от заявката („${cleanQ}“), за да видиш всички налични марки в аптеките.`,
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
    if (matches.length > 0) {
      const sortedCheapest = [...matches].sort(
        (a, b) => (a.price_per_unit ?? a.ceiling_price) - (b.price_per_unit ?? b.ceiling_price)
      );
      const best = sortedCheapest[0];
      const cleanQ = cleanPharmacyQuery(best.name, best.strength, best.inn);

      // Check if user asked for an analog of a specific expensive brand
      const withCheaperAlt = topDrug && topDrug.cheapest_alt && topDrug.cheapest_alt.savings_retail > 0.3;
      const answer = withCheaperAlt
        ? `За ${topDrug.name} (${topDrug.strength}, таван ${fmtEurBgn(
            topDrug.ceiling_price
          )}) има по-евтин аналог със същата молекула (${topDrug.inn}): **${
            topDrug.cheapest_alt.name
          }** на таван ${fmtEurBgn(topDrug.cheapest_alt.ceiling_price)} (спестяване до ${topDrug.cheapest_alt.savings_retail.toFixed(
            2
          )} € / кутия, ${topDrug.cheapest_alt.markup_ratio}× разлика).`
        : `Най-достъпният вариант в официалния регистър е **${best.name}** (${best.strength}, ${
            best.is_otc ? 'без рецепта' : 'по НЗОК'
          }) с таван ${fmtEurBgn(best.ceiling_price)}${
            best.price_per_unit != null ? ` (${best.price_per_unit.toFixed(2)} € / бр.)` : ''
          }. Виж подбраните варианти и директните линкове към аптеките по-долу:`;

      return {
        answer,
        sources: [best.is_otc ? 'НСЦРЛП ОТС 02.11.2026' : 'НЗОК 16.11.2026'],
        clean_query: cleanQ,
        drugs: sortedCheapest.slice(0, 4).map(sanitizeDrug),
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
    if (topDrug.cheapest_alt && topDrug.cheapest_alt.savings_retail > 0.3) {
      notes.push(
        `По-евтин аналог (${topDrug.inn}): ${topDrug.cheapest_alt.name} — спестяваш до ${topDrug.cheapest_alt.savings_retail.toFixed(
          2
        )} €.`
      );
    }
    if (topDrug.dec1_change) {
      notes.push('⚠️ Има промяна по НЗОК от 01.12.2026 г.');
    }
    if (topDrug.shortage) {
      notes.push(`⚠️ В списъка за дефицит (${topDrug.shortage.regions_affected_pct}% области).`);
    }

    return {
      answer: `Намерихме ${matches.length}+ съвпадения. Топ резултат: ${topDrug.name} (${topDrug.strength}, ${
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

  return {
    answer: `Не открихме точно съвпадение в регистрите на НЗОК и НСЦРЛП за „${msg}“. Пробвай с име на лекарство (напр. Парацетамол, Нурофен, Аналгин, Bioprazol, Eliquis, Prolia) или симптом (главоболие, температура, кръвно, стомах).`,
    sources: ['НЗОК 16.11.2026', 'НСЦРЛП ОТС 02.11.2026'],
    drugs: [],
    pharmacy_links: buildPharmacyLinks(msg),
  };
}
