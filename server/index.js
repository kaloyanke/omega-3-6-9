import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  db,
  BGN_PER_EUR,
  statsData,
  shortagesData,
  ripoffsData,
  priceChangesData,
  drugsList,
  drugsById,
  pharmaciesList,
  pharmaciesById,
  getLiveCommunityCounts,
} from './db.js';
import { expandQueryTerms } from './translit.js';
import { generateOfficialComplaint } from './complaints.js';
import { runLocalAssistant } from './assistant.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.resolve(__dirname, '../client/dist');
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

// Clean JSON error response for malformed JSON request bodies (never Express HTML stack)
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Невалиден JSON формат на заявката.' });
  }
  next(err);
});

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self)');
  next();
});

const rateBuckets = new Map();
function rateLimit(req, res, next) {
  const ip = req.ip || 'local';
  const now = Date.now();
  if (rateBuckets.size > 500) {
    for (const [k, v] of rateBuckets.entries()) {
      if (now > v.resetAt) rateBuckets.delete(k);
    }
  }
  const entry = rateBuckets.get(ip) || { count: 0, resetAt: now + 60_000 };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + 60_000;
  }
  entry.count += 1;
  rateBuckets.set(ip, entry);
  if (entry.count > 40) {
    return res.status(429).json({ error: 'Твърде много заявки. Опитайте след минута.' });
  }
  next();
}

function parseLocalePrice(val) {
  if (val === undefined || val === null) return NaN;
  const s = String(val).trim().replace(',', '.');
  if (!s) return NaN;
  return Number(s);
}

function strengthSortValue(strengthStr) {
  const m = String(strengthStr || '').replace(',', '.').match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 999999;
}

function brandGroupKey(d) {
  const nameNorm = String(d.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `${nameNorm}||${d.inn_norm}||${d.is_otc ? 'otc' : 'rx'}`;
}

function sanitizeDrugForList(d) {
  return {
    id: d.id,
    nhif_code: d.nhif_code,
    national_number: d.national_number,
    atc: d.atc,
    inn: d.inn,
    name: d.name,
    form: d.form,
    strength: d.strength,
    pack_qty: d.pack_qty,
    pack_text: d.pack_text,
    mah: d.mah,
    ceiling_price: d.ceiling_price,
    max_retail_price: d.max_retail_price,
    wholesale_price: d.wholesale_price,
    reimb_pct: d.reimb_pct,
    nhif_pays: d.nhif_pays,
    patient_copay: d.patient_copay,
    price_per_unit: d.price_per_unit,
    copay_per_unit: d.copay_per_unit,
    is_retail: d.is_retail,
    is_otc: Boolean(d.is_otc),
    source_register: d.source_register || (d.is_otc ? 'NCPR_OTC' : 'NHIF_PLS'),
    prescription: d.prescription,
    icd_codes: d.icd_codes,
    same_inn_count: d.same_inn_count,
    exact_generic_count: d.exact_generic_count,
    cheapest_alt: d.cheapest_alt,
    shortage: d.shortage,
    dec1_change: d.dec1_change || null,
  };
}

// 1. Live stats
app.get('/api/stats', (req, res) => {
  res.json({
    ...statsData,
    community: getLiveCommunityCounts(),
  });
});

// 2. Smart Cyrillic + Latin + Symptom search across all 4,177 official active drugs (NHIF Rx + NCPR OTC)
// Supports grouped=1 (default) to combine different milligrams/packs of the same medicine into ONE card!
app.get('/api/drugs', (req, res) => {
  const q = String(req.query.q || '').trim();
  const shortageOnly = req.query.shortage === '1';
  const dec1Only = req.query.dec1 === '1';
  const otcFilter = req.query.otc; // '1' = OTC only, '0' = NHIF Rx only, undefined = all
  const reimbFilter = req.query.reimb ? Number(req.query.reimb) : null;
  const grouped = req.query.grouped !== '0';
  const sort = String(req.query.sort || 'relevance');
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 24));

  const { raw, lat, phonetic, aliases } = expandQueryTerms(q);
  const scored = [];

  for (const d of drugsList) {
    if (shortageOnly && !d.shortage) continue;
    if (dec1Only && !d.dec1_change) continue;
    if (otcFilter === '1' && !d.is_otc) continue;
    if (otcFilter === '0' && d.is_otc) continue;
    if (reimbFilter !== null && !Number.isNaN(reimbFilter) && d.reimb_pct !== reimbFilter) continue;

    let score = 0;
    if (!raw) {
      // Showcase a balanced mix of high-impact Rx + well-known OTC medicines on default view
      const wellKnownOtc =
        d.is_otc &&
        /^(paracetamol|analgin|nurofen|aspirin|spasmalgon|benalgin|no-spa|olynth|smecta|espumisan|voltaren|mucosolvan)/i.test(
          d.name
        );
      score =
        (wellKnownOtc ? 42 : 0) +
        (d.shortage ? 34 : 0) +
        (d.dec1_change ? 28 : 0) +
        (d.cheapest_alt?.markup_ratio > 2.5 ? 22 : 0) +
        (d.is_retail ? 8 : 0);
    } else {
      const nl = d.name.toLowerCase();
      const il = d.inn_norm;
      if (nl === raw || nl === lat) score += 130;
      else if (nl.startsWith(raw) || nl.startsWith(lat)) score += 95;
      else if (il.startsWith(raw) || il.startsWith(lat)) score += 88;
      else if (d._search_raw.includes(raw) || (lat && d._search_raw.includes(lat))) score += 65;

      if (phonetic.length >= 3) {
        if (d._phonetic_name.startsWith(phonetic)) score += 85;
        else if (d._phonetic_inn.startsWith(phonetic)) score += 78;
        else if (d._phonetic_name.includes(phonetic) || d._phonetic_inn.includes(phonetic)) score += 50;
      }

      if (aliases.length > 0) {
        for (const a of aliases) {
          if (nl.includes(a) || il.includes(a)) {
            score += 72;
            break;
          }
        }
      }

      if (score === 0) continue;
      if (d.is_retail) score += 5;
      if (d.shortage) score += 4;
    }

    scored.push({ d, score });
  }

  if (!grouped) {
    if (sort === 'price_asc') scored.sort((a, b) => a.d.ceiling_price - b.d.ceiling_price);
    else if (sort === 'copay_asc') scored.sort((a, b) => a.d.patient_copay - b.d.patient_copay);
    else if (sort === 'savings_desc')
      scored.sort((a, b) => (b.d.cheapest_alt?.savings_retail || 0) - (a.d.cheapest_alt?.savings_retail || 0));
    else scored.sort((a, b) => b.score - a.score || (b.d.cheapest_alt?.markup_ratio || 0) - (a.d.cheapest_alt?.markup_ratio || 0));

    return res.json({
      total: scored.length,
      query: q,
      expanded_aliases: aliases,
      grouped: false,
      items: scored.slice(0, limit).map((x) => sanitizeDrugForList(x.d)),
    });
  }

  // Group all dosages (mg) and pack sizes of the same medicine into ONE unified card
  const groupMap = new Map();
  for (const { d, score } of scored) {
    const k = brandGroupKey(d);
    let g = groupMap.get(k);
    if (!g) {
      g = { key: k, bestScore: score, rawVariants: [] };
      groupMap.set(k, g);
    }
    if (score > g.bestScore) g.bestScore = score;
    g.rawVariants.push(d);
  }

  const groupedItems = [];
  for (const g of groupMap.values()) {
    // Sort variants cleanly by numeric dosage (mg), then pack qty, then price
    g.rawVariants.sort(
      (a, b) =>
        strengthSortValue(a.strength) - strengthSortValue(b.strength) ||
        (a.pack_qty ?? 9999) - (b.pack_qty ?? 9999) ||
        a.ceiling_price - b.ceiling_price
    );

    const variants = g.rawVariants.map(sanitizeDrugForList);
    // If query mentions a numeric dose (e.g. "500 mg"), prefer matching dose as the primary card variant!
    const qDoseMatch = q.toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*(?:mg|мг|mcg|мкг|ml|мл|g|%)/i);
    const qDoseNum = qDoseMatch ? qDoseMatch[1].replace(',', '.') : null;
    const doseMatched = qDoseNum
      ? variants.find((v) => String(v.strength || '').toLowerCase().includes(qDoseNum))
      : null;
    // Representative primary: prefer requested dose, else shortage/dec1/first tablet
    const primary =
      doseMatched ||
      variants.find((v) => v.shortage) ||
      variants.find((v) => v.dec1_change) ||
      variants.find((v) => /tablet|capsule|film-coated/i.test(v.form || '')) ||
      variants[0];

    const uniqueStrengths = [];
    const seenS = new Set();
    for (const v of variants) {
      const s = v.strength || v.form;
      if (s && !seenS.has(s)) {
        seenS.add(s);
        uniqueStrengths.push({ strength: s, drugId: v.id });
      }
    }

    const minCeiling = Math.min(...variants.map((v) => v.ceiling_price));
    const maxCeiling = Math.max(...variants.map((v) => v.ceiling_price));
    const minCopay = Math.min(...variants.map((v) => v.patient_copay));
    const maxCopay = Math.max(...variants.map((v) => v.patient_copay));
    const bestSavings = Math.max(0, ...variants.map((v) => v.cheapest_alt?.savings_retail || 0));
    const bestMarkup = Math.max(1, ...variants.map((v) => v.cheapest_alt?.markup_ratio || 1));

    groupedItems.push({
      ...primary,
      variants_count: variants.length,
      strengths: uniqueStrengths,
      min_ceiling_price: minCeiling,
      max_ceiling_price: maxCeiling,
      min_copay: minCopay,
      max_copay: maxCopay,
      best_savings_retail: bestSavings,
      best_markup_ratio: bestMarkup,
      _score: g.bestScore,
    });
  }

  if (sort === 'price_asc') {
    groupedItems.sort((a, b) => a.min_ceiling_price - b.min_ceiling_price);
  } else if (sort === 'copay_asc') {
    groupedItems.sort((a, b) => a.min_copay - b.min_copay);
  } else if (sort === 'savings_desc') {
    groupedItems.sort((a, b) => b.best_savings_retail - a.best_savings_retail);
  } else {
    groupedItems.sort((a, b) => b._score - a._score || b.best_markup_ratio - a.best_markup_ratio);
  }

  res.json({
    total: groupedItems.length,
    total_variants: scored.length,
    query: q,
    expanded_aliases: aliases,
    grouped: true,
    items: groupedItems.slice(0, limit).map(({ _score, ...rest }) => rest),
  });
});

// 3. Detailed Drug X-Ray + Same-brand dosage switcher + ALL same-molecule generic alternatives
app.get('/api/drugs/:id', (req, res) => {
  const drug = drugsById.get(req.params.id);
  if (!drug) {
    return res.status(404).json({ error: 'Лекарственият продукт не е намерен.' });
  }

  const key = brandGroupKey(drug);
  const sameBrandVariants = drugsList
    .filter((d) => brandGroupKey(d) === key)
    .sort(
      (a, b) =>
        strengthSortValue(a.strength) - strengthSortValue(b.strength) ||
        (a.pack_qty ?? 9999) - (b.pack_qty ?? 9999) ||
        a.ceiling_price - b.ceiling_price
    )
    .map(sanitizeDrugForList);

  const exactAlts = drugsList
    .filter(
      (d) =>
        d.inn_norm === drug.inn_norm &&
        d.strength_norm === drug.strength_norm &&
        d.form_bucket === drug.form_bucket &&
        Boolean(d.is_otc) === Boolean(drug.is_otc)
    )
    .sort((a, b) => (a.price_per_unit ?? 99999) - (b.price_per_unit ?? 99999))
    .map(sanitizeDrugForList);

  const otherInnAlts = drugsList
    .filter(
      (d) =>
        d.inn_norm === drug.inn_norm &&
        !(d.strength_norm === drug.strength_norm && d.form_bucket === drug.form_bucket && Boolean(d.is_otc) === Boolean(drug.is_otc))
    )
    .sort((a, b) => a.ceiling_price - b.ceiling_price)
    .slice(0, 20)
    .map(sanitizeDrugForList);

  const sightings = db
    .prepare(`
      SELECT s.*, p.name as pharmacy_name, p.address as pharmacy_address, p.lat, p.lon
      FROM sightings s
      JOIN pharmacies p ON p.id = s.pharmacy_id
      WHERE s.drug_id = ? OR lower(s.drug_inn) = ?
      ORDER BY s.created_at DESC
      LIMIT 15
    `)
    .all(drug.id, drug.inn_norm);

  res.json({
    drug: {
      ...sanitizeDrugForList(drug),
      indications: drug.indications,
      protocol: drug.protocol,
    },
    same_brand_variants: sameBrandVariants,
    exact_alternatives: exactAlts,
    other_inn_alternatives: otherInnAlts,
    sightings,
  });
});

// 4. Brand-vs-Generic Hall of Shame (real markups up to 8.71x across Rx + OTC)
app.get('/api/ripoffs', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const items = q
    ? ripoffsData.filter(
        (r) =>
          r.inn.toLowerCase().includes(q) ||
          r.expensive.name.toLowerCase().includes(q) ||
          r.cheapest.name.toLowerCase().includes(q)
      )
    : ripoffsData;
  res.json({ total: items.length, items });
});

// 5. Dec 1, 2026 Price Shock & Delistings Diff
app.get('/api/price-changes', (req, res) => {
  const type = String(req.query.type || 'all');
  const items = type === 'all' ? priceChangesData : priceChangesData.filter((c) => c.type === type);
  res.json({
    effective_from: statsData.dataset_effective_date,
    effective_next: statsData.next_effective_date,
    total: items.length,
    items,
  });
});

// 6. Official Ministry of Health / SESPA Shortage Groups
app.get('/api/shortages', (req, res) => {
  const groups = shortagesData.map((rule) => {
    const matched = drugsList
      .filter((d) => d.shortage && d.shortage.id === rule.id)
      .map(sanitizeDrugForList);
    return {
      ...rule,
      matched_count: matched.length,
      drugs: matched,
    };
  });
  res.json({ total_groups: groups.length, groups });
});

// 7. Overcharge Checker ("Провери касов бон")
app.post('/api/check-price', (req, res) => {
  const { drugId, paidPrice, currency = 'EUR', withNhif = false } = req.body || {};
  const drug = drugsById.get(String(drugId || ''));
  if (!drug) {
    return res.status(404).json({ error: 'Изберете валидно лекарство от списъка.' });
  }
  const numPaid = parseLocalePrice(paidPrice);
  if (!Number.isFinite(numPaid) || numPaid <= 0 || numPaid > 100000) {
    return res.status(400).json({ error: 'Въведете валидна сума (по-голяма от 0).' });
  }

  const paidEur = currency === 'BGN' ? Number((numPaid / BGN_PER_EUR).toFixed(2)) : Number(numPaid.toFixed(2));
  const useNhifCap = Boolean(withNhif) && !drug.is_otc;
  const legalCapEur = useNhifCap ? drug.patient_copay : drug.ceiling_price;
  const diffEur = Number((paidEur - legalCapEur).toFixed(2));
  const isIllegalOvercharge = legalCapEur === 0 ? diffEur > 0.005 : diffEur > 0.05;
  const rawPct = isIllegalOvercharge && legalCapEur > 0 ? Math.round((diffEur / legalCapEur) * 100) : null;
  const overchargePct = rawPct !== null && rawPct >= 1 ? rawPct : null;

  const exactAlts = drugsList
    .filter(
      (d) =>
        d.inn_norm === drug.inn_norm &&
        d.strength_norm === drug.strength_norm &&
        d.form_bucket === drug.form_bucket &&
        Boolean(d.is_otc) === Boolean(drug.is_otc) &&
        d.id !== drug.id
    )
    .sort((a, b) => (a.price_per_unit ?? 99999) - (b.price_per_unit ?? 99999))
    .slice(0, 5)
    .map(sanitizeDrugForList);

  res.json({
    drug: sanitizeDrugForList(drug),
    paid_eur: paidEur,
    paid_bgn: Number((paidEur * BGN_PER_EUR).toFixed(2)),
    legal_cap_eur: legalCapEur,
    legal_cap_bgn: Number((legalCapEur * BGN_PER_EUR).toFixed(2)),
    with_nhif: useNhifCap,
    overcharge_eur: isIllegalOvercharge ? diffEur : 0,
    overcharge_bgn: isIllegalOvercharge ? Number((diffEur * BGN_PER_EUR).toFixed(2)) : 0,
    overcharge_pct: overchargePct,
    verdict: isIllegalOvercharge ? 'ILLEGAL_OVERCHARGE' : diffEur < -0.05 ? 'BELOW_CAP' : 'AT_LEGAL_CAP',
    cheaper_alternatives: exactAlts,
  });
});

// 8. Real Burgas Pharmacies + Live Sightings
app.get('/api/pharmacies', (req, res) => {
  const recentSightings = db.prepare('SELECT * FROM sightings ORDER BY created_at DESC LIMIT 300').all();

  const byPharm = new Map();
  for (const s of recentSightings) {
    if (!byPharm.has(s.pharmacy_id)) byPharm.set(s.pharmacy_id, []);
    byPharm.get(s.pharmacy_id).push(s);
  }

  const enriched = pharmaciesList.map((p) => {
    const reports = byPharm.get(p.id) || [];
    return {
      ...p,
      reports_count: reports.length,
      latest_status: reports[0]?.status || null,
      recent_reports: reports.slice(0, 25),
    };
  });

  res.json({ total: enriched.length, pharmacies: enriched });
});

app.get('/api/sightings', (req, res) => {
  const rows = db
    .prepare(`
      SELECT s.*, p.name as pharmacy_name, p.address as pharmacy_address, p.lat, p.lon
      FROM sightings s
      JOIN pharmacies p ON p.id = s.pharmacy_id
      ORDER BY s.created_at DESC
      LIMIT 50
    `)
    .all();
  res.json({ total: rows.length, sightings: rows });
});

app.post('/api/sightings', rateLimit, (req, res) => {
  const { pharmacyId, drugId, drugName, status, reportedPrice, currency = 'EUR', note = '' } = req.body || {};

  const pharmacy = pharmaciesById.get(String(pharmacyId || ''));
  if (!pharmacy) {
    return res.status(400).json({ error: 'Изберете реална аптека от картата.' });
  }
  if (!['in_stock', 'out_of_stock', 'overcharged'].includes(status)) {
    return res.status(400).json({ error: 'Невалиден статус.' });
  }

  const drug = drugId ? drugsById.get(String(drugId)) : null;
  const cleanName = String(drug?.name || drugName || '').trim().slice(0, 120);
  if (cleanName.length < 2) {
    return res.status(400).json({ error: 'Въведете или изберете име на лекарство.' });
  }

  let priceEur = null;
  if (status !== 'out_of_stock' && reportedPrice !== undefined && reportedPrice !== null && String(reportedPrice).trim() !== '') {
    const n = parseLocalePrice(reportedPrice);
    if (!Number.isFinite(n) || n <= 0 || n > 100000) {
      return res.status(400).json({ error: 'Невалидна цена.' });
    }
    priceEur = currency === 'BGN' ? Number((n / BGN_PER_EUR).toFixed(2)) : Number(n.toFixed(2));
  }

  const cleanNote = String(note || '').trim().slice(0, 240);

  const info = db
    .prepare(`
      INSERT INTO sightings (pharmacy_id, drug_id, drug_name, drug_inn, status, reported_price_eur, ceiling_price_eur, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      pharmacy.id,
      drug?.id || null,
      cleanName,
      drug?.inn || null,
      status,
      priceEur,
      drug?.ceiling_price ?? null,
      cleanNote
    );

  const created = db
    .prepare(`
      SELECT s.*, p.name as pharmacy_name, p.address as pharmacy_address, p.lat, p.lon
      FROM sightings s JOIN pharmacies p ON p.id = s.pharmacy_id
      WHERE s.id = ?
    `)
    .get(info.lastInsertRowid);

  res.status(201).json({ sighting: created });
});

// 9. Official Legal Complaint Generator (ИАЛ / КЗП / МЗ)
app.post('/api/complaints/generate', rateLimit, (req, res) => {
  const {
    type = 'shortage',
    drugId,
    pharmacyName = '',
    pharmacyCity = 'Бургас',
    paidPrice = null,
    currency = 'EUR',
    withNhif = false,
    incidentDate,
    citizenName,
    citizenContact,
    extraDetails = '',
  } = req.body || {};

  if (!['overcharge', 'shortage', 'delisting'].includes(type)) {
    return res.status(400).json({ error: 'Невалиден тип сигнал.' });
  }

  const drug = drugId ? drugsById.get(String(drugId)) : null;
  let paidPriceEur = null;
  if (paidPrice !== null && paidPrice !== undefined && String(paidPrice).trim() !== '') {
    const p = parseLocalePrice(paidPrice);
    if (Number.isFinite(p) && p > 0) {
      paidPriceEur = currency === 'BGN' ? Number((p / BGN_PER_EUR).toFixed(2)) : Number(p.toFixed(2));
    }
  }

  const useNhifCap = Boolean(withNhif) && drug && !drug.is_otc;
  const result = generateOfficialComplaint({
    type,
    drug,
    pharmacyName: String(pharmacyName || '').slice(0, 120),
    pharmacyCity: String(pharmacyCity || 'Бургас').slice(0, 60),
    paidPriceEur,
    withNhif: Boolean(useNhifCap),
    incidentDate: incidentDate ? String(incidentDate).slice(0, 20) : undefined,
    citizenName: citizenName ? String(citizenName).slice(0, 100) : undefined,
    citizenContact: citizenContact ? String(citizenContact).slice(0, 120) : undefined,
    extraDetails: String(extraDetails || '').slice(0, 600),
  });

  const applicableCap = drug ? (useNhifCap ? drug.patient_copay : drug.ceiling_price) : null;
  const overcharge =
    paidPriceEur != null && applicableCap != null ? Math.max(0, Number((paidPriceEur - applicableCap).toFixed(2))) : null;
  db.prepare(
    'INSERT INTO complaint_events (type, authority, drug_id, drug_name, overcharge_eur) VALUES (?, ?, ?, ?, ?)'
  ).run(type, result.authority.id, drug?.id || null, drug?.name || 'Друго', overcharge);

  res.json(result);
});

// 10. Grounded Local Smart Assistant (100% real data, zero external API keys, zero hallucinations)
app.post('/api/assistant', rateLimit, (req, res) => {
  const message = String(req.body?.message || '').slice(0, 400);
  const reply = runLocalAssistant(message, sanitizeDrugForList);
  res.json(reply);
});

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(
    `[Къде ми е лекарството?] API listening on http://localhost:${PORT} (${drugsList.length} active Rx+OTC drugs, ${pharmaciesList.length} Burgas pharmacies)`
  );
});
