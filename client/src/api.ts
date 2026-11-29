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
  /(?:^|[\s\-–—/])(sopharma|софарма|accord|акорд|teva|тева|stada|стада|actavis|актавис|sandoz|сандоз|krka|крка|zentiva|зентива|alkaloid|алкалоид|mylan|майлан|viatris|tchaikapharma|чайкафарма|adipharm|адифарм|balkanpharma|балканфарма|genericon|polpharma|полфарма|medochemie|unipharm|nobel|lek|aurobindo|ecopharm|екофарм|danhson|дансон|inbiotech|chemax|antibiotic|berlin-?chemie|hexal|ratiopharm|sanofi|pfizer|bayer|novartis|roche|merck|servier|astrazeneca|abbott|glaxo|gsk|msd|lilly|boehringer|takeda|chiesi|menarini|ferrer|gedeon|richter|pharma)(?=$|[\s\-–—/])/giu;

function normalizeUnits(str: string): string {
  return String(str || '')
    .replace(/mсg/gi, 'mcg')
    .replace(/мкг/gi, 'mcg')
    .replace(/мг/gi, 'mg')
    .replace(/мл/gi, 'ml')
    .replace(/г(?=\b|[\s/]|$)/gi, 'g');
}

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

/** Strips manufacturer suffixes like "Sopharma", "Accord", "Teva", handles combo doses & Cyrillic units cleanly. */
export function cleanPharmacyQuery(drugName: string, strength = '', inn = ''): string {
  const raw = String(drugName || '').replace(/[®™]/g, '').trim();
  let cleaned = raw
    .replace(MANUFACTURER_WORDS, ' ')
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
    const alreadyHasNum =
      primaryNum && new RegExp(`(?:^|\\D)${primaryNum.replace('.', '\\.')}(?:\\D|$)`).test(cleaned);
    if (!alreadyHasNum && !cleaned.toLowerCase().includes(cleanDose.toLowerCase())) {
      cleaned = `${cleaned} ${cleanDose}`;
    }
  }
  return cleaned;
}

export function pharmacySearchLinks(drugName: string, strength = '', inn = ''): PharmacyLink[] {
  const clean = cleanPharmacyQuery(drugName, strength, inn);
  const q = encodeURIComponent(clean);
  return [
    { label: 'Subra', url: `https://subra.bg/bg/-base-/5/1?search=${q}`, direct: true },
    { label: 'BENU', url: `https://benu.bg/search?term=${q}`, direct: true },
    { label: 'Remedium', url: `https://remedium.bg/catalogsearch/result/?q=${q}`, direct: true },
    { label: 'Аптеки 36.6', url: `https://366.bg/search?q=${q}`, direct: true },
    { label: 'Galen', url: `https://galen.bg/catalogsearch/result/?q=${q}`, direct: true },
  ];
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error(res.ok ? 'Неочакван отговор от сървъра.' : `Сървърна грешка (${res.status}).`);
  }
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
    withNhif?: boolean;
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
