import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TEST_PORT = 3456;
const BASE = `http://127.0.0.1:${TEST_PORT}`;

const child = spawn(process.execPath, [path.join(ROOT, 'server/index.js')], {
  env: { ...process.env, PORT: String(TEST_PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let stderr = '';
child.stderr.on('data', (d) => (stderr += d.toString()));

async function waitForReady() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/api/stats`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Server did not start. stderr: ${stderr}`);
}

try {
  await waitForReady();
  console.log('✓ Server booted & SQLite seeded cleanly');

  // 1. Frontend HTML + hero assets + security headers
  const homeRes = await fetch(`${BASE}/`);
  assert.equal(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.toLowerCase().includes('къде ми е лекарството'), 'Homepage HTML missing title');
  assert.equal(homeRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(homeRes.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(homeRes.headers.get('x-powered-by'), null);
  const heroW = await fetch(`${BASE}/hero/white.webp`);
  const heroR = await fetch(`${BASE}/hero/red.webp`);
  assert.equal(heroW.status, 200, 'Hero white.webp missing');
  assert.equal(heroR.status, 200, 'Hero red.webp missing');
  console.log('✓ Frontend HTML + Hero capsule assets served + Security headers verified');

  // 2. Stats
  const stats = await (await fetch(`${BASE}/api/stats`)).json();
  assert.equal(stats.total_active_drugs, 4177);
  assert.equal(stats.total_rx_drugs, 2227);
  assert.equal(stats.total_otc_drugs, 1950);
  assert.equal(stats.burgas_pharmacies_count, 48);
  assert.ok(stats.max_markup_ratio >= 8.0);
  console.log(`✓ Stats OK (${stats.total_active_drugs} active drugs: ${stats.total_rx_drugs} Rx + ${stats.total_otc_drugs} OTC, max markup ${stats.max_markup_ratio}x)`);

  // 3. Cyrillic + Latin + OTC + Symptom search + Grouped dosages
  for (const [q, expectedMin] of [
    ['Парацетамол', 3],
    ['Аналгин', 1],
    ['Нурофен', 2],
    ['Аспирин', 2],
    ['Омепразол', 1],
    ['Еликуис', 1],
    ['Пролиа', 1],
    ['кръвно', 10],
    ['Финастерид', 2],
  ]) {
    const res = await (await fetch(`${BASE}/api/drugs?q=${encodeURIComponent(q)}`)).json();
    assert.ok(res.total >= expectedMin, `Search "${q}" returned ${res.total}, expected >= ${expectedMin}`);
    console.log(`✓ Search "${q}" -> ${res.total} grouped matches (top: ${res.items[0].name}, variants: ${res.items[0].variants_count ?? 1})`);
  }

  // 3b. Verify dosage grouping consolidates variants and modal returns same_brand_variants
  const groupedConcor = await (await fetch(`${BASE}/api/drugs?q=Concor&grouped=1`)).json();
  const flatConcor = await (await fetch(`${BASE}/api/drugs?q=Concor&grouped=0`)).json();
  assert.ok(flatConcor.total > groupedConcor.total, `Expected grouped Concor (${groupedConcor.total}) < flat (${flatConcor.total})`);
  assert.ok(Array.isArray(groupedConcor.items[0].strengths) && groupedConcor.items[0].strengths.length >= 2);
  const concorDetail = await (await fetch(`${BASE}/api/drugs/${encodeURIComponent(groupedConcor.items[0].id)}`)).json();
  assert.ok(Array.isArray(concorDetail.same_brand_variants) && concorDetail.same_brand_variants.length >= 2);
  console.log(`✓ Dosage grouping OK (Concor: ${flatConcor.total} packs -> ${groupedConcor.total} grouped cards, ${concorDetail.same_brand_variants.length} modal variants)`);

  // 3c. Verify OTC filter
  const otcRes = await (await fetch(`${BASE}/api/drugs?q=Парацетамол&otc=1`)).json();
  assert.ok(otcRes.total >= 1 && otcRes.items.every((i) => i.is_otc === true));
  console.log(`✓ OTC filter OK (${otcRes.total} OTC Paracetamol groups)`);

  // 4. Ripoffs + Drug X-Ray
  const ripoffs = await (await fetch(`${BASE}/api/ripoffs`)).json();
  assert.ok(ripoffs.items.length >= 20);
  const topExpId = ripoffs.items[0].expensive.id;
  const detail = await (await fetch(`${BASE}/api/drugs/${encodeURIComponent(topExpId)}`)).json();
  assert.ok(detail.exact_alternatives.length >= 2, 'Expected multiple exact-dose generic alternatives');
  console.log(`✓ Drug X-Ray OK (${detail.drug.name} has ${detail.exact_alternatives.length} exact-dose alternatives)`);

  // 5. Dec 1 price changes & Shortages
  const dec1 = await (await fetch(`${BASE}/api/price-changes`)).json();
  assert.equal(dec1.total, 36);
  const shortages = await (await fetch(`${BASE}/api/shortages`)).json();
  assert.equal(shortages.total_groups, 8);
  console.log(`✓ Dec 1 Diff (${dec1.total} changes) & Shortages (${shortages.total_groups} groups) OK`);

  // 6. Overcharge Checker
  const overRes = await (
    await fetch(`${BASE}/api/check-price`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        drugId: detail.drug.id,
        paidPrice: detail.drug.ceiling_price + 10,
        currency: 'EUR',
        withNhif: false,
      }),
    })
  ).json();
  assert.equal(overRes.verdict, 'ILLEGAL_OVERCHARGE');
  assert.ok(overRes.overcharge_eur >= 9.9);
  console.log(`✓ Overcharge Checker detected +${overRes.overcharge_eur} EUR violation cleanly`);

  // 7. Complaint Generator
  const compRes = await (
    await fetch(`${BASE}/api/complaints/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'overcharge',
        drugId: detail.drug.id,
        pharmacyName: 'Тест Аптека',
        pharmacyCity: 'Бургас',
        paidPrice: String(detail.drug.ceiling_price + 10),
      }),
    })
  ).json();
  assert.ok(compRes.body.includes('чл. 261а'));
  assert.ok(compRes.mailtoUrl.startsWith('mailto:'));
  console.log(`✓ Complaint Generator OK (addressed to ${compRes.authority.email})`);

  // 8. Pharmacies + Sighting POST
  const pharms = await (await fetch(`${BASE}/api/pharmacies`)).json();
  assert.equal(pharms.total, 48);
  const postS = await fetch(`${BASE}/api/sightings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pharmacyId: pharms.pharmacies[0].id,
      drugId: detail.drug.id,
      drugName: detail.drug.name,
      status: 'in_stock',
      note: 'E2E verification check',
    }),
  });
  assert.equal(postS.status, 201);
  console.log('✓ Burgas Map & Sighting POST persisted in SQLite OK');

  // 9. Grounded Local Assistant + P0 Regression Suite (Cyrillic regex, Eliquis Dec1, Bioprazol analog, Nurofen 400mg, gibberish)
  const ast1 = await (
    await fetch(`${BASE}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Къде да проверя наличност за Парацетамол 500 mg?' }),
    })
  ).json();
  assert.ok(ast1.drugs.length >= 1, 'Assistant should find Paracetamol');
  assert.ok(ast1.pharmacy_links.length === 5, 'Assistant should return 5 direct BG pharmacy links');
  assert.ok(
    ast1.pharmacy_links.every((l) => !l.url.includes('google.com')),
    'All pharmacy links must open pharmacy websites directly (no Google)'
  );
  assert.ok(
    ast1.clean_query &&
      ast1.clean_query.toLowerCase().includes('paracetamol') &&
      !ast1.clean_query.toLowerCase().includes('sopharma'),
    `Expected clean_query with Paracetamol and without Sopharma, got: ${ast1.clean_query}`
  );

  // Cyrillic NHIF free drug overcharge check (previously broken by ASCII \b!)
  const astNhif = await (
    await fetch(`${BASE}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Платих 10 евро по НЗОК за Humalog Mix 25 — законно ли е?' }),
    })
  ).json();
  assert.ok(astNhif.answer.includes('0.00'), `Expected 0.00 EUR NHIF copay warning, got: ${astNhif.answer}`);

  // Eliquis Dec 1 headline +13.15 EUR increase must appear
  const astEliquis = await (
    await fetch(`${BASE}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Какво се случва с Eliquis на 1 декември?' }),
    })
  ).json();
  assert.ok(astEliquis.answer.includes('+13.15'), `Expected +13.15 EUR in Eliquis Dec 1 answer, got: ${astEliquis.answer}`);

  // Bioprazol analog must find cheaper Omeprazole (not itself!)
  const astBiop = await (
    await fetch(`${BASE}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Има ли по-евтин аналог на Bioprazol?' }),
    })
  ).json();
  assert.ok(astBiop.drugs.length >= 2 && astBiop.answer.toLowerCase().includes('omeprazole'), `Expected cheaper Omeprazole analog for Bioprazol, got: ${astBiop.answer}`);

  // Prolia shortage
  const ast2 = await (
    await fetch(`${BASE}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'В дефицит ли е Prolia?' }),
    })
  ).json();
  assert.ok(ast2.answer.includes('57%'), 'Assistant should cite 57% affected regions for Prolia');

  // Gibberish returns 0 pharmacy links
  const astGib = await (
    await fetch(`${BASE}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'asdfghjkl12345' }),
    })
  ).json();
  assert.equal(astGib.pharmacy_links.length, 0, 'Gibberish should not return pharmacy links');

  // Malformed JSON returns JSON 400 (not Express HTML)
  const badJsonRes = await fetch(`${BASE}/api/check-price`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{invalid',
  });
  assert.equal(badJsonRes.status, 400);
  const badJsonData = await badJsonRes.json();
  assert.ok(badJsonData.error, 'Malformed JSON should return structured JSON error');

  // OTC complaint cites NCPR OTC register, not NHIF PLS
  const otcDrug = (await (await fetch(`${BASE}/api/drugs?q=Nurofen&otc=1&grouped=0`)).json()).items[0];
  assert.ok(!otcDrug.strength.includes('mg mg'), `Double unit found: ${otcDrug.strength}`);
  const otcComp = await (
    await fetch(`${BASE}/api/complaints/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'overcharge', drugId: otcDrug.id, paidPrice: '99' }),
    })
  ).json();
  assert.ok(otcComp.body.includes('без лекарско предписание'), 'OTC complaint must cite OTC register, not Rx PLS');
  console.log(`✓ Grounded Assistant + P0 Red-Team Regression Suite OK (clean_query="${ast1.clean_query}")`);

  console.log('\n🎉 ALL E2E TESTS PASSED!');
} finally {
  child.kill();
}
