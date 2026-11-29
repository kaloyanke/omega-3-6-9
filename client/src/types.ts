export interface ShortageInfo {
  id: string;
  severity: 'critical' | 'high';
  status_bg: string;
  regions_affected_pct: number;
  pharmacies_affected: string;
  order_ref: string;
  reason: string;
}

export interface Dec1Change {
  type: 'delisted' | 'copay_up' | 'copay_down' | 'price_up' | 'price_down' | 'added';
  old_ceiling: number | null;
  new_ceiling: number | null;
  old_copay: number | null;
  new_copay: number | null;
  copay_diff?: number | null;
  price_diff?: number | null;
}

export interface CheapestAlt {
  id: string;
  name: string;
  mah: string;
  ceiling_price: number;
  patient_copay: number;
  pack_qty: number | null;
  price_per_unit: number;
  savings_retail: number;
  savings_copay: number;
  markup_ratio: number;
}

export interface DrugStrengthOption {
  strength: string;
  drugId: string;
}

export interface Drug {
  id: string;
  nhif_code: string;
  national_number: string;
  atc: string;
  inn: string;
  name: string;
  form: string;
  strength: string;
  pack_qty: number | null;
  pack_text: string;
  mah: string;
  ceiling_price: number;
  max_retail_price: number | null;
  wholesale_price: number | null;
  reimb_pct: number;
  nhif_pays: number;
  patient_copay: number;
  price_per_unit: number | null;
  copay_per_unit: number | null;
  is_retail: boolean;
  is_otc?: boolean;
  source_register?: string;
  prescription: string;
  icd_codes: string;
  indications?: string;
  protocol?: string;
  same_inn_count: number;
  exact_generic_count: number;
  cheapest_alt: CheapestAlt | null;
  shortage: ShortageInfo | null;
  dec1_change: Dec1Change | null;
  // Grouped card metadata (when grouped=1)
  variants_count?: number;
  strengths?: DrugStrengthOption[];
  min_ceiling_price?: number;
  max_ceiling_price?: number;
  min_copay?: number;
  max_copay?: number;
  best_savings_retail?: number;
  best_markup_ratio?: number;
}

export interface Sighting {
  id: number;
  pharmacy_id: string;
  pharmacy_name?: string;
  pharmacy_address?: string;
  lat?: number;
  lon?: number;
  drug_id: string | null;
  drug_name: string;
  drug_inn: string | null;
  status: 'in_stock' | 'out_of_stock' | 'overcharged';
  reported_price_eur: number | null;
  ceiling_price_eur: number | null;
  note: string | null;
  created_at: string;
}

export interface DrugDetailResponse {
  drug: Drug;
  same_brand_variants: Drug[];
  exact_alternatives: Drug[];
  other_inn_alternatives: Drug[];
  sightings: Sighting[];
}

export interface RipoffPair {
  inn: string;
  strength: string;
  form: string;
  is_otc?: boolean;
  expensive: {
    id: string;
    name: string;
    mah: string;
    ceiling_price: number;
    patient_copay: number;
    pack_qty: number | null;
    price_per_unit: number;
  };
  cheapest: {
    id: string;
    name: string;
    mah: string;
    ceiling_price: number;
    patient_copay: number;
    pack_qty: number | null;
    price_per_unit: number;
  };
  markup_ratio: number;
  retail_savings_eur: number;
  copay_savings_eur: number;
  alternatives_count: number;
}

export interface PriceChangeItem {
  id: string;
  name: string;
  inn: string;
  strength: string;
  pack_text: string;
  type: 'delisted' | 'copay_up' | 'copay_down' | 'price_up' | 'price_down' | 'added';
  old_ceiling: number | null;
  new_ceiling: number | null;
  old_copay: number | null;
  new_copay: number | null;
  copay_diff: number | null;
  price_diff: number | null;
  reimb_pct: number;
}

export interface ShortageGroup extends ShortageInfo {
  inn: string;
  category: string;
  matched_count: number;
  drugs: Drug[];
}

export interface Pharmacy {
  id: string;
  name: string;
  named: boolean;
  brand: string;
  city: string;
  address: string;
  lat: number;
  lon: number;
  opening_hours: string;
  is_247: boolean;
  phone: string;
  reports_count: number;
  latest_status: 'in_stock' | 'out_of_stock' | 'overcharged' | null;
  recent_reports: Sighting[];
}

export interface Stats {
  dataset_effective_date: string;
  otc_effective_date?: string;
  next_effective_date: string;
  total_active_drugs: number;
  total_rx_drugs?: number;
  total_otc_drugs?: number;
  total_delisted_drugs: number;
  unique_molecules: number;
  shortage_flagged_drugs: number;
  shortage_orders_groups: number;
  ripoff_pairs_found: number;
  max_markup_ratio: number;
  dec1_changes_total: number;
  dec1_copay_increases: number;
  dec1_delisted: number;
  dec1_added: number;
  burgas_pharmacies_count: number;
  currency: string;
  bgn_rate: number;
  sources: { name: string; url: string }[];
  community: {
    sightingsTotal: number;
    overchargesTotal: number;
    complaintsTotal: number;
  };
}

export interface PriceCheckResult {
  drug: Drug;
  paid_eur: number;
  paid_bgn: number;
  legal_cap_eur: number;
  legal_cap_bgn: number;
  with_nhif: boolean;
  overcharge_eur: number;
  overcharge_bgn: number;
  overcharge_pct: number | null;
  verdict: 'ILLEGAL_OVERCHARGE' | 'BELOW_CAP' | 'AT_LEGAL_CAP';
  cheaper_alternatives: Drug[];
}

export interface ComplaintResult {
  authority: {
    id: string;
    name: string;
    email: string;
    cc?: string;
    address: string;
    portal: string;
    role: string;
  };
  subject: string;
  body: string;
  mailtoUrl: string;
  legalTip: string;
}

export interface PharmacyLink {
  label: string;
  url: string;
  direct?: boolean;
}

export interface AssistantResponse {
  answer: string;
  sources: string[];
  clean_query?: string;
  drugs: Drug[];
  pharmacy_links: PharmacyLink[];
  quick_action?: {
    label: string;
    tab: ActiveTab;
    mode?: 'overcharge' | 'shortage' | 'delisting';
    drug?: Drug;
  };
}

export type ActiveTab = 'search' | 'ripoffs' | 'dec1' | 'shortages' | 'checker' | 'map';
