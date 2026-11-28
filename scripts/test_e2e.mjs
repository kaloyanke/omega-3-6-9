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

  // 1. Frontend HTML + security headers
  const homeRes = await fetch(`${BASE}/`);
  assert.equal(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes('КЪДЕ МИ Е ЛЕКАРСТВОТО'), 'Homepage HTML missing title');
  assert.equal(homeRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(homeRes.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(homeRes.headers.get('x-powered-by'), null);
  console.log('✓ Frontend HTML served + Security headers verified');

  // 2. Stats
  const stats = await (await fetch(`${BASE}/api/stats`)).json();
  assert.equal(stats.total_active_drugs, 2227);
  assert.equal(stats.burgas_pharmacies_count, 48);
  assert.ok(stats.max_markup_ratio >= 6.0);
  console.log(`✓ Stats OK (${stats.total_active_drugs} active drugs, max markup ${stats.max_markup_ratio}x)`);

  // 3. Cyrillic + Latin + Symptom search
  for (const [q, expectedMin] of [
    ['Омепразол', 1],
    ['Еликуис', 1],
    ['Пролиа', 1],
    ['кръвно', 10],
    ['Финастерид', 2],
  ]) {
    const res = await (await fetch(`${BASE}/api/drugs?q=${encodeURIComponent(q)}`)).json();
    assert.ok(res.total >= expectedMin, `Search "${q}" returned ${res.total}, expected >= ${expectedMin}`);
    console.log(`✓ Search "${q}" -> ${res.total} real matches (top: ${res.items[0].name})`);
  }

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

  console.log('\n🎉 ALL E2E TESTS PASSED!');
} finally {
  child.kill();
}
