import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { phoneticKey } from './translit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const PROCESSED_DIR = path.join(DATA_DIR, 'processed');
const DB_PATH = path.join(DATA_DIR, 'app.db');

export const BGN_PER_EUR = 1.95583;

function readJson(filename) {
  return JSON.parse(fs.readFileSync(path.join(PROCESSED_DIR, filename), 'utf8'));
}

export const statsData = readJson('stats.json');
export const shortagesData = readJson('shortages.json');
export const ripoffsData = readJson('ripoffs.json');
export const priceChangesData = readJson('price_changes.json');
export const drugsList = readJson('drugs.json');
export const pharmaciesList = readJson('pharmacies.json');

// Pre-compute phonetic search fields on in-memory drugs for sub-ms fuzzy Cyrillic/Latin lookup
for (const d of drugsList) {
  d._search_raw = `${d.name} ${d.inn} ${d.nhif_code} ${d.atc} ${d.mah} ${d.strength} ${d.icd_codes}`.toLowerCase();
  d._phonetic_name = phoneticKey(d.name);
  d._phonetic_inn = phoneticKey(d.inn);
}

export const drugsById = new Map(drugsList.map((d) => [d.id, d]));
export const pharmaciesById = new Map(pharmaciesList.map((p) => [p.id, p]));

// Initialize SQLite database (Node 24 built-in node:sqlite)
export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS drugs (
    id TEXT PRIMARY KEY,
    nhif_code TEXT,
    atc TEXT,
    inn TEXT NOT NULL,
    inn_norm TEXT NOT NULL,
    name TEXT NOT NULL,
    form TEXT,
    strength TEXT,
    pack_qty REAL,
    mah TEXT,
    ceiling_price REAL NOT NULL,
    reimb_pct INTEGER NOT NULL,
    nhif_pays REAL NOT NULL,
    patient_copay REAL NOT NULL,
    has_shortage INTEGER NOT NULL DEFAULT 0,
    has_dec1_change INTEGER NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_drugs_inn ON drugs(inn_norm);
  CREATE INDEX IF NOT EXISTS idx_drugs_name ON drugs(name);

  CREATE TABLE IF NOT EXISTS pharmacies (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    brand TEXT,
    city TEXT NOT NULL,
    address TEXT NOT NULL,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    opening_hours TEXT,
    is_247 INTEGER NOT NULL DEFAULT 0,
    phone TEXT
  );

  CREATE TABLE IF NOT EXISTS sightings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pharmacy_id TEXT NOT NULL,
    drug_id TEXT,
    drug_name TEXT NOT NULL,
    drug_inn TEXT,
    status TEXT NOT NULL CHECK(status IN ('in_stock', 'out_of_stock', 'overcharged')),
    reported_price_eur REAL,
    ceiling_price_eur REAL,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (pharmacy_id) REFERENCES pharmacies(id)
  );

  CREATE INDEX IF NOT EXISTS idx_sightings_pharmacy ON sightings(pharmacy_id);
  CREATE INDEX IF NOT EXISTS idx_sightings_created ON sightings(created_at DESC);

  CREATE TABLE IF NOT EXISTS complaint_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    authority TEXT NOT NULL,
    drug_id TEXT,
    drug_name TEXT NOT NULL,
    overcharge_eur REAL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Sync official datasets into SQLite tables cleanly
function seedOfficialData() {
  const drugCount = db.prepare('SELECT COUNT(*) as c FROM drugs').get().c;
  if (drugCount !== drugsList.length) {
    db.exec('DELETE FROM drugs;');
    const insertDrug = db.prepare(`
      INSERT OR REPLACE INTO drugs
      (id, nhif_code, atc, inn, inn_norm, name, form, strength, pack_qty, mah, ceiling_price, reimb_pct, nhif_pays, patient_copay, has_shortage, has_dec1_change)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    db.exec('BEGIN;');
    for (const d of drugsList) {
      insertDrug.run(
        d.id, d.nhif_code, d.atc, d.inn, d.inn_norm, d.name, d.form, d.strength,
        d.pack_qty ?? null, d.mah, d.ceiling_price, d.reimb_pct, d.nhif_pays, d.patient_copay,
        d.shortage ? 1 : 0, d.dec1_change ? 1 : 0
      );
    }
    db.exec('COMMIT;');
  }

  const pharmCount = db.prepare('SELECT COUNT(*) as c FROM pharmacies').get().c;
  if (pharmCount !== pharmaciesList.length) {
    const insertPharm = db.prepare(`
      INSERT OR REPLACE INTO pharmacies
      (id, name, brand, city, address, lat, lon, opening_hours, is_247, phone)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    db.exec('BEGIN;');
    for (const p of pharmaciesList) {
      insertPharm.run(
        p.id, p.name, p.brand || '', p.city || 'Бургас', p.address || 'Бургас',
        p.lat, p.lon, p.opening_hours || '', p.is_247 ? 1 : 0, p.phone || ''
      );
    }
    db.exec('COMMIT;');
  }
}

seedOfficialData();

export function getLiveCommunityCounts() {
  const sightingsTotal = db.prepare('SELECT COUNT(*) as c FROM sightings').get().c;
  const overchargesTotal = db.prepare("SELECT COUNT(*) as c FROM sightings WHERE status = 'overcharged'").get().c;
  const complaintsTotal = db.prepare('SELECT COUNT(*) as c FROM complaint_events').get().c;
  return { sightingsTotal, overchargesTotal, complaintsTotal };
}
