import type {
  Stats,
  Drug,
  DrugDetailResponse,
  RipoffPair,
  PriceChangeItem,
  ShortageGroup,
  Pharmacy,
  Sighting,
  PriceCheckResult,
  ComplaintResult,
  AssistantResponse,
  PharmacyLink,
} from './types';

export const BGN_RATE = 1.95583;

const MANUFACTURER_WORDS =
  /\b(sopharma|accord|teva|stada|actavis|sandoz|krka|zentiva|alkaloid|mylan|viatris|tchaikapharma|adipharm|balkanpharma|genericon|polpharma|medochemie|unipharm|nobel|lek|aurobindo|ecopharm|danhson|inbiotech|chemax|antibiotic|berlin-?chemie|hexal|ratiopharm|sanofi|pfizer|bayer|novartis|roche|merck|servier|astrazeneca|abbott|glaxo|gsk|msd|lilly|boehringer|takeda|chiesi|menarini|ferrer|gedeon|richter|pharma)\b/gi;

export function fmtPrice(eur: number | null | undefined, showBgn = true): string {
  if (eur === null || eur === undefined || Number.isNaN(eur)) return '—';
  const e = `${eur.toFixed(2)} €`;
  if (!showBgn) return e;
  return `${e} (${(eur * BGN_RATE).toFixed(2)} лв.)`;
}

export function fmtShortPrice(eur: number | null | undefined): string {
  if (eur === null || eur === undefined || Number.isNaN(eur)) return '—';
  return `${eur.toFixed(2)} €`;
}

/** Strips manufacturer suffixes like "Sopharma", "Accord", "Teva" and adds clean numeric strength (e.g. "Paracetamol 500 mg"). */
export function cleanPharmacyQuery(drugName: string, strength = '', inn = ''): string {
  const raw = drugName.trim();
  let cleaned = raw.replace(MANUFACTURER_WORDS, ' ').replace(/\s+/g, ' ').trim();
  if (cleaned.length < 3 && inn) {
    cleaned = inn.split(/[+/,]/)[0].trim();
  }
  if (!cleaned) cleaned = raw;

  const doseMatch = strength.match(/\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|ml|iu|ui|%)/i);
  if (doseMatch) {
    const cleanDose = doseMatch[0].replace(/\s+/g, ' ').trim();
    if (!cleaned.toLowerCase().includes(cleanDose.toLowerCase())) {
      cleaned = `${cleaned} ${cleanDose}`;
    }
  }
  return cleaned;
}

export function pharmacySearchLinks(drugName: string, strength = '', inn = ''): PharmacyLink[] {
  const clean = cleanPharmacyQuery(drugName, strength, inn);
  const q = encodeURIComponent(clean);
  return [
    { label: 'Remedium', url: `https://remedium.bg/catalogsearch/result/?q=${q}`, direct: true },
    { label: 'Galen', url: `https://galen.bg/catalogsearch/result/?q=${q}`, direct: true },
    { label: 'SOpharmacy', url: `https://www.google.com/search?q=${encodeURIComponent(`site:sopharmacy.bg ${clean}`)}` },
    { label: 'Subra', url: `https://www.google.com/search?q=${encodeURIComponent(`site:subra.bg ${clean}`)}` },
    { label: 'Framar', url: `https://www.google.com/search?q=${encodeURIComponent(`site:apteka.framar.bg ${clean}`)}` },
    { label: 'Аптеки 36.6', url: `https://www.google.com/search?q=${encodeURIComponent(`site:366.bg ${clean}`)}` },
  ];
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Грешка ${res.status}`);
  }
  return data as T;
}

export const api = {
  getStats: () => fetchJson<Stats>('/api/stats'),

  searchDrugs: (params: {
    q?: string;
    shortage?: boolean;
    dec1?: boolean;
    otc?: '1' | '0' | null;
    reimb?: number | null;
    grouped?: boolean;
    sort?: string;
    limit?: number;
  }) => {
    const usp = new URLSearchParams();
    if (params.q) usp.set('q', params.q);
    if (params.shortage) usp.set('shortage', '1');
    if (params.dec1) usp.set('dec1', '1');
    if (params.otc) usp.set('otc', params.otc);
    if (params.reimb !== undefined && params.reimb !== null) usp.set('reimb', String(params.reimb));
    if (params.grouped === false) usp.set('grouped', '0');
    if (params.sort) usp.set('sort', params.sort);
    if (params.limit) usp.set('limit', String(params.limit));
    return fetchJson<{ total: number; total_variants?: number; query: string; expanded_aliases: string[]; items: Drug[] }>(
      `/api/drugs?${usp.toString()}`
    );
  },

  getDrugDetail: (id: string) => fetchJson<DrugDetailResponse>(`/api/drugs/${encodeURIComponent(id)}`),

  getRipoffs: (q = '') =>
    fetchJson<{ total: number; items: RipoffPair[] }>(`/api/ripoffs${q ? `?q=${encodeURIComponent(q)}` : ''}`),

  getPriceChanges: (type = 'all') =>
    fetchJson<{ effective_from: string; effective_next: string; total: number; items: PriceChangeItem[] }>(
      `/api/price-changes?type=${encodeURIComponent(type)}`
    ),

  getShortages: () => fetchJson<{ total_groups: number; groups: ShortageGroup[] }>('/api/shortages'),

  checkPrice: (payload: { drugId: string; paidPrice: number; currency: 'EUR' | 'BGN'; withNhif: boolean }) =>
    fetchJson<PriceCheckResult>('/api/check-price', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getPharmacies: () => fetchJson<{ total: number; pharmacies: Pharmacy[] }>('/api/pharmacies'),

  getSightings: () => fetchJson<{ total: number; sightings: Sighting[] }>('/api/sightings'),

  postSighting: (payload: {
    pharmacyId: string;
    drugId?: string;
    drugName: string;
    status: 'in_stock' | 'out_of_stock' | 'overcharged';
    reportedPrice?: string;
    currency?: 'EUR' | 'BGN';
    note?: string;
  }) =>
    fetchJson<{ sighting: Sighting }>('/api/sightings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  generateComplaint: (payload: {
    type: 'overcharge' | 'shortage' | 'delisting';
    drugId?: string;
    pharmacyName?: string;
    pharmacyCity?: string;
    paidPrice?: string;
    currency?: 'EUR' | 'BGN';
    incidentDate?: string;
    citizenName?: string;
    citizenContact?: string;
    extraDetails?: string;
  }) =>
    fetchJson<ComplaintResult>('/api/complaints/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  askAssistant: (message: string) =>
    fetchJson<AssistantResponse>('/api/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    }),
};
