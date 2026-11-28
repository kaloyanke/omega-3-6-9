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
} from './types';

export const BGN_RATE = 1.95583;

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

export function pharmacySearchLinks(drugName: string) {
  const q = encodeURIComponent(drugName.trim());
  return [
    { label: 'SOpharmacy', url: `https://sopharmacy.bg/bg/search/?text=${q}` },
    { label: 'Аптеки Subra', url: `https://subra.bg/bg/product-search-listings?search=${q}` },
    { label: 'Аптеки Framar', url: `https://apteka.framar.bg/search?q=${q}` },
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
};
