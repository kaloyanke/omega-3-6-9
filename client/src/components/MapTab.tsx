import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  MapPin,
  Clock,
  Phone,
  Plus,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Navigation,
  Crosshair,
  Coins,
  Scale,
  ExternalLink,
  Search,
} from 'lucide-react';
import { api, fmtPrice, fmtShortPrice, pharmacySearchLinks, cleanPharmacyQuery } from '../api';
import type { Pharmacy, Drug, Sighting } from '../types';

type RankMode = 'cheapest' | 'closest' | 'balanced';

interface UserLoc {
  lat: number;
  lon: number;
  label: string;
}

const BURGAS_PRESETS: UserLoc[] = [
  { lat: 42.4906, lon: 27.4796, label: 'Конгресен център (LiberHack)' },
  { lat: 42.4976, lon: 27.47, label: 'Център · пл. Тройката' },
  { lat: 42.5078, lon: 27.4742, label: 'ж.к. Лазур' },
  { lat: 42.5175, lon: 27.4565, label: 'ж.к. Славейков' },
  { lat: 42.4608, lon: 27.4165, label: 'ж.к. Меден рудник (IYC)' },
];

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} м`;
  return `${km.toFixed(2)} км`;
}

function fmtWalkTime(km: number): string {
  const mins = Math.max(1, Math.round((km / 4.8) * 60));
  if (mins < 60) return `~${mins} мин пеша`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `~${h}ч ${m}м пеша`;
}

interface RankedPharmacy {
  pharmacy: Pharmacy;
  distanceKm: number;
  matchedSighting: Sighting | null;
  effectivePriceEur: number | null;
  priceSource: 'reported' | 'nhif_ceiling' | 'none';
  isOutOfStock: boolean;
  isOvercharged: boolean;
  travelPenaltyEur: number;
  totalWithTravelEur: number | null;
  score: number;
}

interface Props {
  initialDrug: Drug | null;
  showBgn: boolean;
  onSightingPosted: () => void;
}

export function MapTab({ initialDrug, showBgn, onSightingPosted }: Props) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
  const [sightings, setSightings] = useState<Sighting[]>([]);
  const [selectedPharm, setSelectedPharm] = useState<Pharmacy | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | '247' | 'reported'>('all');

  const [rankMode, setRankMode] = useState<RankMode>('balanced');
  const [priceWeightPct, setPriceWeightPct] = useState<number>(50);
  const [userLoc, setUserLoc] = useState<UserLoc>(BURGAS_PRESETS[0]);
  const [pickOnMapMode, setPickOnMapMode] = useState(false);
  const [geoStatus, setGeoStatus] = useState('');

  const [drugQuery, setDrugQuery] = useState(initialDrug?.name || '');
  const [drugSuggestions, setDrugSuggestions] = useState<Drug[]>([]);
  const [chosenDrug, setChosenDrug] = useState<Drug | null>(initialDrug);

  const [reportDrugQuery, setReportDrugQuery] = useState(initialDrug?.name || '');
  const [reportDrugSuggestions, setReportDrugSuggestions] = useState<Drug[]>([]);
  const [reportChosenDrug, setReportChosenDrug] = useState<Drug | null>(initialDrug);

  const [status, setStatus] = useState<'in_stock' | 'out_of_stock' | 'overcharged'>('in_stock');
  const [reportedPrice, setReportedPrice] = useState('');
  const [reportedCurrency, setReportedCurrency] = useState<'EUR' | 'BGN'>('EUR');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  async function refreshData() {
    try {
      const [pRes, sRes] = await Promise.all([api.getPharmacies(), api.getSightings()]);
      setPharmacies(pRes.pharmacies);
      setSightings(sRes.sightings);
      if (selectedPharm) {
        const updated = pRes.pharmacies.find((p) => p.id === selectedPharm.id);
        if (updated) setSelectedPharm(updated);
      }
    } catch {
      // ignore transient network errors on background refresh
    }
  }

  useEffect(() => {
    refreshData();
  }, []);

  useEffect(() => {
    if (initialDrug) {
      setChosenDrug(initialDrug);
      setDrugQuery(initialDrug.name);
      setDrugSuggestions([]);
      setReportChosenDrug(initialDrug);
      setReportDrugQuery(initialDrug.name);
      setReportDrugSuggestions([]);
      setFeedback(null);
    }
  }, [initialDrug]);

  useEffect(() => {
    if (!drugQuery.trim() || (chosenDrug && drugQuery === chosenDrug.name)) {
      setDrugSuggestions([]);
      return;
    }
    let active = true;
    const t = setTimeout(() => {
      api
        .searchDrugs({ q: drugQuery, grouped: false, limit: 8 })
        .then((res) => {
          if (active) setDrugSuggestions(res.items);
        })
        .catch(() => {
          if (active) setDrugSuggestions([]);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [drugQuery, chosenDrug]);

  useEffect(() => {
    if (!reportDrugQuery.trim() || (reportChosenDrug && reportDrugQuery === reportChosenDrug.name)) {
      setReportDrugSuggestions([]);
      return;
    }
    let active = true;
    const t = setTimeout(() => {
      api
        .searchDrugs({ q: reportDrugQuery, grouped: false, limit: 8 })
        .then((res) => {
          if (active) setReportDrugSuggestions(res.items);
        })
        .catch(() => {
          if (active) setReportDrugSuggestions([]);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [reportDrugQuery, reportChosenDrug]);

  function requestGpsLocation() {
    if (!navigator.geolocation) {
      setGeoStatus('Браузърът не поддържа GPS. Избери квартал или кликни на картата.');
      return;
    }
    setGeoStatus('Определяме локацията ти...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next: UserLoc = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lon: Number(pos.coords.longitude.toFixed(6)),
          label: 'Моята GPS локация',
        };
        setUserLoc(next);
        setGeoStatus('GPS локацията е активна.');
        mapRef.current?.setView([next.lat, next.lon], 14);
      },
      () => {
        setGeoStatus('Няма достъп до GPS. Избери квартал или кликни директно на картата.');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  }

  const rankedList = useMemo<RankedPharmacy[]>(() => {
    const filtered = pharmacies.filter((p) => {
      if (filterMode === '247') return p.is_247;
      if (filterMode === 'reported') return p.reports_count > 0;
      return true;
    });

    const queryLower = drugQuery.trim().toLowerCase();

    const base = filtered.map((p) => {
      const distanceKm = haversineKm(userLoc.lat, userLoc.lon, p.lat, p.lon);

      let matchedSighting: Sighting | null = null;
      if (chosenDrug || queryLower.length >= 2) {
        matchedSighting =
          p.recent_reports.find(
            (r) =>
              (chosenDrug && r.drug_id === chosenDrug.id) ||
              (chosenDrug && r.drug_inn && r.drug_inn.toLowerCase() === chosenDrug.inn.toLowerCase()) ||
              (queryLower.length >= 2 && r.drug_name.toLowerCase().includes(queryLower))
          ) || null;
      } else {
        matchedSighting = p.recent_reports.find((r) => r.reported_price_eur != null) || p.recent_reports[0] || null;
      }

      const isOutOfStock = matchedSighting?.status === 'out_of_stock';
      const comparisonCap =
        matchedSighting?.drug_id && chosenDrug && matchedSighting.drug_id === chosenDrug.id
          ? chosenDrug.ceiling_price
          : matchedSighting?.ceiling_price_eur ?? null;
      const isOvercharged =
        matchedSighting?.status === 'overcharged' ||
        (matchedSighting?.reported_price_eur != null &&
          comparisonCap != null &&
          matchedSighting.reported_price_eur > comparisonCap + 0.05);

      let effectivePriceEur: number | null = null;
      let priceSource: 'reported' | 'nhif_ceiling' | 'none' = 'none';

      if (matchedSighting?.reported_price_eur != null) {
        effectivePriceEur = matchedSighting.reported_price_eur;
        priceSource = 'reported';
      } else if (chosenDrug) {
        effectivePriceEur = chosenDrug.ceiling_price;
        priceSource = 'nhif_ceiling';
      }

      const travelPenaltyEur = Number((distanceKm <= 0.8 ? distanceKm * 0.35 : distanceKm * 0.65).toFixed(2));
      const totalWithTravelEur =
        effectivePriceEur != null ? Number((effectivePriceEur + travelPenaltyEur).toFixed(2)) : null;

      return {
        pharmacy: p,
        distanceKm,
        matchedSighting,
        effectivePriceEur,
        priceSource,
        isOutOfStock,
        isOvercharged,
        travelPenaltyEur,
        totalWithTravelEur,
        score: 0,
      };
    });

    if (base.length === 0) return [];

    const minDist = Math.min(...base.map((x) => x.distanceKm));
    const maxDist = Math.max(...base.map((x) => x.distanceKm));
    const distSpan = Math.max(0.05, maxDist - minDist);

    const prices = base.map((x) => x.effectivePriceEur).filter((v): v is number => v !== null);
    const minPrice = prices.length ? Math.min(...prices) : 0;
    const maxPrice = prices.length ? Math.max(...prices) : 0;
    const priceSpan = Math.max(0.01, maxPrice - minPrice);

    const wPrice = rankMode === 'cheapest' ? 0.92 : rankMode === 'closest' ? 0.05 : priceWeightPct / 100;
    const wDist = 1 - wPrice;

    for (const item of base) {
      const distNorm = (item.distanceKm - minDist) / distSpan;
      const priceNorm =
        item.effectivePriceEur !== null
          ? maxPrice === minPrice
            ? item.priceSource === 'reported'
              ? 0.0
              : 0.15
            : (item.effectivePriceEur - minPrice) / priceSpan
          : 0.5;

      let rawScore = (1 - (wPrice * priceNorm + wDist * distNorm)) * 100;

      if (item.matchedSighting?.status === 'in_stock') rawScore += 6;
      if (item.isOvercharged) rawScore -= 18;
      if (item.isOutOfStock) rawScore -= 45;

      item.score = Math.max(1, Math.min(100, Math.round(rawScore)));
    }

    base.sort((a, b) => {
      if (a.isOutOfStock !== b.isOutOfStock) return a.isOutOfStock ? 1 : -1;
      if (rankMode === 'closest') return a.distanceKm - b.distanceKm;
      if (rankMode === 'cheapest') {
        const pa = a.effectivePriceEur ?? 999999;
        const pb = b.effectivePriceEur ?? 999999;
        if (Math.abs(pa - pb) > 0.01) return pa - pb;
        if (a.priceSource !== b.priceSource) return a.priceSource === 'reported' ? -1 : 1;
        return a.distanceKm - b.distanceKm;
      }
      if (b.score !== a.score) return b.score - a.score;
      return a.distanceKm - b.distanceKm;
    });

    return base;
  }, [pharmacies, filterMode, userLoc, chosenDrug, drugQuery, rankMode, priceWeightPct]);

  useEffect(() => {
    if (rankedList.length === 0) {
      setSelectedPharm(null);
      return;
    }
    if (!selectedPharm || !rankedList.some((r) => r.pharmacy.id === selectedPharm.id)) {
      setSelectedPharm(rankedList[0].pharmacy);
    }
  }, [rankedList, selectedPharm]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current).setView([userLoc.lat, userLoc.lon], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const onClick = (e: L.LeafletMouseEvent) => {
      if (!pickOnMapMode) return;
      setUserLoc({
        lat: Number(e.latlng.lat.toFixed(6)),
        lon: Number(e.latlng.lng.toFixed(6)),
        label: 'Избрана точка на картата',
      });
      setPickOnMapMode(false);
      setGeoStatus('Позицията ти на картата е обновена.');
    };
    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [pickOnMapMode]);

  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    const userMarker = L.circleMarker([userLoc.lat, userLoc.lon], {
      radius: 9,
      fillColor: '#6366F1',
      color: '#FFFFFF',
      weight: 3,
      fillOpacity: 1,
    });
    userMarker.bindTooltip(`<strong>Ти си тук</strong><br/>${escapeHtml(userLoc.label)}`, { direction: 'top' });
    userMarker.addTo(layer);

    const targetItem =
      rankedList.find((r) => r.pharmacy.id === selectedPharm?.id) || rankedList[0];
    if (targetItem) {
      L.polyline(
        [
          [userLoc.lat, userLoc.lon],
          [targetItem.pharmacy.lat, targetItem.pharmacy.lon],
        ],
        {
          color: '#0F766E',
          weight: 2.5,
          dashArray: '6 7',
          opacity: 0.75,
        }
      ).addTo(layer);
    }

    const topId = rankedList[0]?.pharmacy.id;

    for (const item of rankedList) {
      const p = item.pharmacy;
      const isSelected = selectedPharm?.id === p.id;
      const isTop = p.id === topId;

      const fillColor = item.isOutOfStock
        ? '#E11D48'
        : item.isOvercharged
        ? '#D97706'
        : item.matchedSighting?.status === 'in_stock' || isTop
        ? '#059669'
        : p.is_247
        ? '#0284C7'
        : '#334155';

      const marker = L.circleMarker([p.lat, p.lon], {
        radius: isSelected ? 12 : isTop ? 10 : p.reports_count > 0 ? 8.5 : 6.5,
        fillColor,
        color: '#FFFFFF',
        weight: isSelected || isTop ? 3 : 2,
        fillOpacity: 0.92,
      });

      marker.bindTooltip(
        `${isTop ? '<strong>#1 Препоръчан избор</strong><br/>' : ''}<strong>${escapeHtml(p.name)}</strong>${
          p.is_247 ? ' (24/7)' : ''
        }<br/>${fmtDistance(item.distanceKm)} (${fmtWalkTime(item.distanceKm)})${
          item.effectivePriceEur != null ? `<br/>${fmtShortPrice(item.effectivePriceEur)}` : ''
        }`,
        { direction: 'top' }
      );

      marker.on('click', () => setSelectedPharm(p));
      marker.addTo(layer);
    }
  }, [rankedList, selectedPharm, userLoc]);

  async function handleSubmitSighting(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPharm) return;
    const cleanDrugName = (reportChosenDrug?.name || reportDrugQuery).trim();
    if (cleanDrugName.length < 2) {
      setFeedback({ text: 'Въведи поне 2 символа за име на лекарство.', kind: 'error' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await api.postSighting({
        pharmacyId: selectedPharm.id,
        drugId: reportChosenDrug?.id,
        drugName: cleanDrugName,
        status,
        reportedPrice: status === 'out_of_stock' ? undefined : reportedPrice || undefined,
        currency: reportedCurrency,
        note,
      });
      setFeedback({ text: 'Записано! Класацията и картата се обновиха.', kind: 'success' });
      setReportedPrice('');
      setNote('');
      await refreshData();
      onSightingPosted();
    } catch (err: unknown) {
      setFeedback({ text: err instanceof Error ? err.message : 'Грешка при запис.', kind: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  const topPick = rankedList[0] || null;
  const selectedRanked = rankedList.find((r) => r.pharmacy.id === selectedPharm?.id) || null;

  return (
    <div className="space-y-6">
      {/* Calm Guided Control Card */}
      <section className="rounded-3xl bg-white border border-slate-200/90 shadow-xs p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-block rounded-full bg-teal-50 border border-teal-200 text-teal-800 px-3 py-0.5 text-xs font-semibold">
              {pharmacies.length} реални аптеки в Бургас (OpenStreetMap)
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
              Намери най-удобната аптека около теб
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Избери приоритет — <strong>най-ниска цена</strong>, <strong>най-близка дистанция</strong> или{' '}
              <strong>баланс между двете</strong> — и задай къде се намираш.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: `Всички (${pharmacies.length})` },
              { id: '247', label: 'Денонощни 24/7' },
              { id: 'reported', label: `Със сигнали (${pharmacies.filter((p) => p.reports_count > 0).length})` },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilterMode(f.id as typeof filterMode)}
                className={`soft-btn px-3 py-1.5 text-xs font-semibold border ${
                  filterMode === f.id
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* 3-Way Priority Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setRankMode('cheapest')}
            className={`soft-btn p-4 border text-left ${
              rankMode === 'cheapest'
                ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-500/20'
                : 'bg-slate-50/70 border-slate-200 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <Coins className="w-4 h-4 text-emerald-600" /> Най-евтин резултат
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Приоритет на най-ниската цена (по сигнали или ценови таван НЗОК).
            </p>
          </button>

          <button
            type="button"
            onClick={() => setRankMode('closest')}
            className={`soft-btn p-4 border text-left ${
              rankMode === 'closest'
                ? 'bg-sky-50 border-sky-400 ring-2 ring-sky-500/20'
                : 'bg-slate-50/70 border-slate-200 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <Navigation className="w-4 h-4 text-sky-600" /> Най-близко до мен
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Подрежда аптеките строго по разстояние и минути пеша.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setRankMode('balanced')}
            className={`soft-btn p-4 border text-left ${
              rankMode === 'balanced'
                ? 'bg-teal-50 border-teal-500 ring-2 ring-teal-500/20'
                : 'bg-slate-50/70 border-slate-200 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <Scale className="w-4 h-4 text-teal-700" /> Съотношение цена / разстояние
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Оптимален баланс между цената и разхода/времето за път.
            </p>
          </button>
        </div>

        {/* Soft Balance Slider */}
        {rankMode === 'balanced' && (
          <div className="rounded-2xl bg-teal-50/60 border border-teal-200/80 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-sky-800">По-близо ({100 - priceWeightPct}%)</span>
              <span className="font-semibold text-teal-900">Настрой кое ти е по-важно</span>
              <span className="font-semibold text-emerald-800">По-евтино ({priceWeightPct}%)</span>
            </div>
            <input
              type="range"
              min={10}
              max={90}
              step={5}
              value={priceWeightPct}
              onChange={(e) => setPriceWeightPct(Number(e.target.value))}
              aria-label="Съотношение между разстояние и цена"
              className="w-full accent-teal-700 cursor-pointer"
            />
          </div>
        )}

        {/* Location & Medicine Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Твоята позиция: <strong className="text-indigo-700">{userLoc.label}</strong>
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={requestGpsLocation}
                  className="soft-btn bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3 py-1.5 inline-flex items-center gap-1"
                >
                  <Crosshair className="w-3.5 h-3.5" /> Моят GPS
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPickOnMapMode((v) => {
                      const next = !v;
                      if (next) {
                        setTimeout(() => {
                          mapContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }, 60);
                      }
                      return next;
                    });
                  }}
                  className={`soft-btn text-xs font-semibold px-3 py-1.5 border ${
                    pickOnMapMode
                      ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {pickOnMapMode ? 'Кликни на картата...' : 'Посочи на картата'}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {BURGAS_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setUserLoc(preset);
                    setGeoStatus('');
                    mapRef.current?.setView([preset.lat, preset.lon], 14);
                  }}
                  className={`text-xs font-medium px-2.5 py-1 rounded-full border transition cursor-pointer ${
                    userLoc.label === preset.label
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            {geoStatus && <p className="text-xs text-teal-700 font-medium">{geoStatus}</p>}
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2 relative">
            <label className="block text-xs font-semibold text-slate-700">
              За кое лекарство търсиш? (по желание)
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={drugQuery}
                onChange={(e) => {
                  setDrugQuery(e.target.value);
                  if (chosenDrug && e.target.value !== chosenDrug.name) setChosenDrug(null);
                }}
                placeholder="напр. Prolia, Eliquis, Омепразол..."
                className="w-full rounded-xl bg-white text-slate-900 text-sm pl-9 pr-3 py-2 border border-slate-300 focus:border-teal-600 focus:outline-none"
              />
            </div>
            {drugSuggestions.length > 0 && (
              <div className="absolute z-30 left-4 right-4 mt-1 rounded-xl bg-white text-slate-900 border border-slate-200 max-h-48 overflow-y-auto shadow-lg divide-y divide-slate-100">
                {drugSuggestions.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setChosenDrug(d);
                      setDrugQuery(d.name);
                      setDrugSuggestions([]);
                    }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-teal-50 flex justify-between gap-2 cursor-pointer"
                  >
                    <span>
                      <strong>{d.name}</strong> ({d.strength})
                    </span>
                    <span className="font-mono-num font-semibold text-slate-700">{fmtShortPrice(d.ceiling_price)}</span>
                  </button>
                ))}
              </div>
            )}
            {chosenDrug && (
              <p className="text-xs text-slate-600 font-mono-num">
                Таван НЗОК: <strong className="text-slate-900">{fmtPrice(chosenDrug.ceiling_price, showBgn)}</strong>
                {chosenDrug.cheapest_alt && chosenDrug.cheapest_alt.id !== chosenDrug.id && (
                  <>
                    {' '}· По-евтин:{' '}
                    <span className="text-emerald-700 font-semibold">
                      {chosenDrug.cheapest_alt.name} ({fmtShortPrice(chosenDrug.cheapest_alt.ceiling_price)})
                    </span>
                  </>
                )}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* #1 Recommended Pharmacy Highlight */}
      {topPick && (
        <section
          className={`rounded-2xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 ${
            topPick.isOutOfStock
              ? 'bg-rose-50/90 border-rose-200'
              : topPick.isOvercharged
              ? 'bg-amber-50/90 border-amber-200'
              : 'bg-emerald-50/90 border-emerald-200'
          }`}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full text-white text-xs font-semibold px-2.5 py-0.5 ${
                  topPick.isOutOfStock ? 'bg-rose-700' : topPick.isOvercharged ? 'bg-amber-700' : 'bg-emerald-700'
                }`}
              >
                {topPick.isOutOfStock
                  ? 'Внимание: няма наличност'
                  : `#1 Препоръчан избор (${
                      rankMode === 'cheapest'
                        ? 'най-евтин'
                        : rankMode === 'closest'
                        ? 'най-близък'
                        : `баланс ${topPick.score}/100`
                    })`}
              </span>
              {topPick.priceSource === 'reported' ? (
                <span className="rounded-full bg-white border border-emerald-300 text-emerald-800 text-xs font-semibold px-2.5 py-0.5">
                  Потвърдено от потребител
                </span>
              ) : (
                <span className="rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold px-2.5 py-0.5">
                  Непотвърдена наличност
                </span>
              )}
              {topPick.pharmacy.is_247 && (
                <span className="rounded-full bg-sky-100 text-sky-800 text-xs font-semibold px-2 py-0.5">
                  Денонощна 24/7
                </span>
              )}
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              {topPick.pharmacy.name} — <span className="font-normal text-slate-600">{topPick.pharmacy.address}</span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-700 font-mono-num">
              {fmtDistance(topPick.distanceKm)} ({fmtWalkTime(topPick.distanceKm)})
              {topPick.effectivePriceEur != null && (
                <>
                  {' '}·{' '}
                  {topPick.priceSource === 'reported' ? (
                    <strong className="text-emerald-800">
                      Потвърдена цена: {fmtPrice(topPick.effectivePriceEur, showBgn)}
                    </strong>
                  ) : (
                    <span>
                      Таван по закон: ≤ {fmtPrice(topPick.effectivePriceEur, showBgn)}{' '}
                      <span className="font-sans text-slate-500">(няма подадена конкретна цена)</span>
                    </span>
                  )}
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedPharm(topPick.pharmacy);
                mapRef.current?.setView([topPick.pharmacy.lat, topPick.pharmacy.lon], 15);
              }}
              className="soft-btn bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-3.5 py-2 text-xs font-semibold"
            >
              Покажи на картата
            </button>
            <a
              href={`https://www.google.com/maps/dir/?api=1&origin=${userLoc.lat},${userLoc.lon}&destination=${topPick.pharmacy.lat},${topPick.pharmacy.lon}&travelmode=walking`}
              target="_blank"
              rel="noreferrer"
              className="soft-btn bg-teal-700 hover:bg-teal-800 text-white px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              Упътване <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </section>
      )}

      {/* Compact Honest Data Transparency Notice */}
      <section className="rounded-2xl bg-sky-50/80 border border-sky-200/80 px-4 py-3 text-xs sm:text-sm text-sky-950 space-y-2">
        <details className="group">
          <summary className="cursor-pointer font-medium list-none flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>За цените и наличностите:</strong> без граждански сигнал показваме законовия таван (≤ макс.), а
              потвърдените цени са маркирани в зелено.
            </span>
            <span className="text-xs font-semibold text-sky-700 underline underline-offset-2 shrink-0">
              Защо?
            </span>
          </summary>
          <p className="mt-2 pt-2 border-t border-sky-200/60 text-xs leading-relaxed text-sky-900">
            В България аптеките нямат публично API с актуални цени и наличности, а държавната система СЕСПА е затворена
            за граждани. Реалната цена в аптеката може да е по-ниска от законовия таван — провери директно във веригите
            или сподели реална цена от касовия бон.
          </p>
        </details>
        {(chosenDrug || drugQuery.trim().length >= 2) && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span className="font-semibold text-sky-900">
              Провери онлайн наличност за „
              {cleanPharmacyQuery(chosenDrug?.name || drugQuery.trim(), chosenDrug?.strength || '', chosenDrug?.inn || '')}“:
            </span>
            {pharmacySearchLinks(chosenDrug?.name || drugQuery.trim(), chosenDrug?.strength || '', chosenDrug?.inn || '').map(
              (link) => (
                <a
                  key={link.label}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg bg-white hover:bg-sky-100 text-sky-900 border border-sky-200 px-2.5 py-1 font-semibold inline-flex items-center gap-1 transition"
                >
                  {link.label} <ExternalLink className="w-3 h-3" />
                </a>
              )
            )}
          </div>
        )}
      </section>

      {/* Subtle Map Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-indigo-500 inline-block" /> Ти си тук
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" /> #1 Избор / Налично
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-rose-600 inline-block" /> Няма го
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-amber-600 inline-block" /> Надценка
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-sky-600 inline-block" /> Денонощна 24/7
        </span>
      </div>

      {/* Main Split: Map + Ranked List | Selected Pharmacy Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-4">
          <div className="soft-card overflow-hidden relative isolate">
            {pickOnMapMode && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[15] rounded-full bg-amber-500 text-white px-4 py-1.5 text-xs font-semibold shadow-md">
                Кликни на картата, за да зададеш местоположението си
              </div>
            )}
            <div ref={mapContainerRef} className="w-full h-[410px] sm:h-[450px]" />
          </div>

          {/* Ranked Pharmacies List */}
          <div className="soft-card p-5 space-y-3">
            <h3 className="font-semibold text-sm text-slate-800">
              Класация ({rankedList.length}) — по{' '}
              {rankMode === 'cheapest'
                ? 'най-ниска цена'
                : rankMode === 'closest'
                ? 'най-малко разстояние'
                : `баланс (${priceWeightPct}% цена / ${100 - priceWeightPct}% разстояние)`}
            </h3>

            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {rankedList.slice(0, 15).map((item, idx) => {
                const isSelected = selectedPharm?.id === item.pharmacy.id;
                return (
                  <div
                    key={item.pharmacy.id}
                    onClick={() => {
                      setSelectedPharm(item.pharmacy);
                      mapRef.current?.setView([item.pharmacy.lat, item.pharmacy.lon], 15);
                    }}
                    className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 cursor-pointer transition ${
                      isSelected
                        ? 'bg-teal-50/90 border-teal-400'
                        : idx === 0
                        ? 'bg-emerald-50/50 border-emerald-200 hover:bg-emerald-50'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono-num text-[11px] font-semibold bg-slate-100 text-slate-700 rounded-md px-1.5 py-0.5">
                          #{idx + 1}
                        </span>
                        <span className="font-semibold text-sm text-slate-900">{item.pharmacy.name}</span>
                        {item.pharmacy.is_247 && (
                          <span className="rounded-full bg-sky-100 text-sky-800 text-[10px] font-semibold px-2 py-0.5">
                            24/7
                          </span>
                        )}
                        {item.isOutOfStock && (
                          <span className="rounded-full bg-rose-100 text-rose-700 text-[10px] font-semibold px-2 py-0.5">
                            Няма го
                          </span>
                        )}
                        {item.isOvercharged && (
                          <span className="rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold px-2 py-0.5">
                            Надценка
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">{item.pharmacy.address}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 font-mono-num text-right">
                      <div>
                        <div className="text-xs font-semibold text-slate-800">{fmtDistance(item.distanceKm)}</div>
                        <div className="text-[10px] text-slate-400">{fmtWalkTime(item.distanceKm)}</div>
                      </div>
                      {item.effectivePriceEur != null && (
                        <div className="border-l border-slate-200 pl-3">
                          {item.priceSource === 'reported' ? (
                            <>
                              <div className="text-xs font-bold text-emerald-700">
                                {fmtShortPrice(item.effectivePriceEur)}
                              </div>
                              <div className="text-[10px] text-emerald-600 font-semibold">потвърдена</div>
                            </>
                          ) : (
                            <>
                              <div className="text-xs font-medium text-slate-500">
                                ≤ {fmtShortPrice(item.effectivePriceEur)}
                              </div>
                              <div className="text-[10px] text-slate-400">непотвърдена</div>
                            </>
                          )}
                        </div>
                      )}
                      {rankMode === 'balanced' && (
                        <span className="rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold px-2 py-1">
                          {item.score}/100
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Panel: Selected Pharmacy & Report Form */}
        <div className="lg:col-span-5 space-y-4">
          {selectedPharm ? (
            <div className="soft-card p-5 sm:p-6 space-y-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">Избрана аптека</span>
                  {selectedRanked && (
                    <span className="rounded-full bg-teal-50 border border-teal-200 text-teal-800 px-2.5 py-0.5 text-xs font-mono-num font-medium">
                      {fmtDistance(selectedRanked.distanceKm)} · {fmtWalkTime(selectedRanked.distanceKm)}
                    </span>
                  )}
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 mt-1 flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-teal-600 shrink-0" /> {selectedPharm.name}
                </h3>
                <p className="text-sm text-slate-600 mt-0.5">
                  {selectedPharm.address}, {selectedPharm.city}
                </p>
                <div className="flex flex-wrap gap-3 text-xs text-slate-500 mt-2">
                  {selectedPharm.opening_hours && (
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {selectedPharm.opening_hours}
                    </span>
                  )}
                  {selectedPharm.phone && (
                    <span className="flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" /> {selectedPharm.phone}
                    </span>
                  )}
                </div>

                {selectedRanked && (
                  <div className="mt-3">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&origin=${userLoc.lat},${userLoc.lon}&destination=${selectedPharm.lat},${selectedPharm.lon}&travelmode=walking`}
                      target="_blank"
                      rel="noreferrer"
                      className="soft-btn bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      Отвори маршрут в Google Maps <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>

              <form onSubmit={handleSubmitSighting} className="space-y-3.5 pt-4 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                  <Plus className="w-4 h-4 text-teal-600" /> Сподели реална цена или наличност тук
                </p>

                <div className="relative">
                  <input
                    type="text"
                    required
                    value={reportDrugQuery}
                    onChange={(e) => {
                      setReportDrugQuery(e.target.value);
                      if (reportChosenDrug && e.target.value !== reportChosenDrug.name) {
                        setReportChosenDrug(null);
                      }
                    }}
                    placeholder="Лекарство (напр. Парацетамол, Prolia, Bioprazol)..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
                  />
                  {reportDrugSuggestions.length > 0 && (
                    <div className="absolute z-30 left-0 right-0 mt-1 rounded-xl bg-white text-slate-900 border border-slate-200 max-h-48 overflow-y-auto shadow-lg divide-y divide-slate-100">
                      {reportDrugSuggestions.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            setReportChosenDrug(d);
                            setReportDrugQuery(d.name);
                            setReportDrugSuggestions([]);
                          }}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-teal-50 flex justify-between gap-2 cursor-pointer"
                        >
                          <span>
                            <strong>{d.name}</strong> ({d.strength})
                          </span>
                          <span className="font-mono-num font-semibold text-slate-700">
                            {fmtShortPrice(d.ceiling_price)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setStatus('in_stock')}
                    className={`soft-btn border py-2 text-xs font-semibold flex flex-col items-center gap-1 ${
                      status === 'in_stock'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-400'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" /> Намерих го
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('out_of_stock')}
                    className={`soft-btn border py-2 text-xs font-semibold flex flex-col items-center gap-1 ${
                      status === 'out_of_stock'
                        ? 'bg-rose-50 text-rose-800 border-rose-400'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    <XCircle className="w-4 h-4" /> Няма го
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('overcharged')}
                    className={`soft-btn border py-2 text-xs font-semibold flex flex-col items-center gap-1 ${
                      status === 'overcharged'
                        ? 'bg-amber-50 text-amber-800 border-amber-400'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" /> Надценка
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {status !== 'out_of_stock' && (
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={reportedPrice}
                        onChange={(e) => setReportedPrice(e.target.value)}
                        placeholder={`Цена (${reportedCurrency === 'EUR' ? '€' : 'лв.'})`}
                        className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono-num bg-white"
                      />
                      <select
                        value={reportedCurrency}
                        onChange={(e) => setReportedCurrency(e.target.value as 'EUR' | 'BGN')}
                        aria-label="Валута"
                        className="rounded-xl border border-slate-300 px-2 py-2 text-xs font-mono-num bg-white"
                      >
                        <option value="EUR">€</option>
                        <option value="BGN">лв.</option>
                      </select>
                    </div>
                  )}
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Бележка (напр. 2 бр.)"
                    className={`rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white ${
                      status === 'out_of_stock' ? 'sm:col-span-2' : ''
                    }`}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="soft-btn w-full bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white py-2.5 text-sm font-semibold shadow-xs"
                >
                  {submitting ? 'Записваме...' : 'Публикувай на картата'}
                </button>

                {feedback && (
                  <p
                    className={`text-xs font-medium rounded-xl p-2.5 border ${
                      feedback.kind === 'error'
                        ? 'text-rose-800 bg-rose-50 border-rose-200'
                        : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}
              </form>

              <div className="pt-4 border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold text-slate-500">
                  Последни сигнали за тази аптека ({selectedPharm.recent_reports.length})
                </p>
                {selectedPharm.recent_reports.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Все още няма сигнали тук. Добави реална цена, за да помогнеш на следващия пациент.
                  </p>
                ) : (
                  selectedPharm.recent_reports.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-slate-200 p-2.5 text-xs flex justify-between gap-2 bg-slate-50/70"
                    >
                      <div>
                        <strong className="text-slate-800">{r.drug_name}</strong>
                        {r.note && <p className="text-slate-500">{r.note}</p>}
                      </div>
                      <span className="font-mono-num font-semibold shrink-0 text-slate-700">
                        {r.status === 'in_stock'
                          ? r.reported_price_eur
                            ? fmtShortPrice(r.reported_price_eur)
                            : 'Налично'
                          : r.status === 'out_of_stock'
                          ? 'Няма го'
                          : `Надценка ${fmtShortPrice(r.reported_price_eur)}`}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="soft-card p-6 text-sm text-slate-500">
              Кликни на аптека на картата или от списъка, за да видиш детайли.
            </div>
          )}

          {sightings.length > 0 && (
            <div className="soft-card p-4 space-y-2">
              <p className="text-xs font-semibold text-slate-600">Последно от общността ({sightings.length})</p>
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {sightings.slice(0, 8).map((s) => (
                  <div key={s.id} className="text-xs border-b border-slate-100 pb-1.5 flex justify-between gap-2">
                    <span className="text-slate-700">
                      <strong>{s.drug_name}</strong> · {s.pharmacy_name}
                    </span>
                    <span className="font-mono-num font-medium shrink-0 text-slate-600">
                      {s.reported_price_eur
                        ? `${fmtShortPrice(s.reported_price_eur)}`
                        : s.status === 'in_stock'
                        ? 'Налично'
                        : s.status === 'overcharged'
                        ? 'Надценка'
                        : 'Няма'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
