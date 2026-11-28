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
import { api, fmtPrice, fmtShortPrice } from '../api';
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
  score: number; // 0..100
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

  // Ranking & Location state
  const [rankMode, setRankMode] = useState<RankMode>('balanced');
  // 0 = 100% distance, 50 = balanced 50/50, 100 = 100% price
  const [priceWeightPct, setPriceWeightPct] = useState<number>(50);
  const [userLoc, setUserLoc] = useState<UserLoc>(BURGAS_PRESETS[0]);
  const [pickOnMapMode, setPickOnMapMode] = useState(false);
  const [geoStatus, setGeoStatus] = useState('');

  // Target drug for searching/comparing & posting sighting
  const [drugQuery, setDrugQuery] = useState(initialDrug?.name || '');
  const [drugSuggestions, setDrugSuggestions] = useState<Drug[]>([]);
  const [chosenDrug, setChosenDrug] = useState<Drug | null>(initialDrug);

  // Sighting form state
  const [status, setStatus] = useState<'in_stock' | 'out_of_stock' | 'overcharged'>('in_stock');
  const [reportedPrice, setReportedPrice] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function refreshData() {
    const [pRes, sRes] = await Promise.all([api.getPharmacies(), api.getSightings()]);
    setPharmacies(pRes.pharmacies);
    setSightings(sRes.sightings);
    if (selectedPharm) {
      const updated = pRes.pharmacies.find((p) => p.id === selectedPharm.id);
      if (updated) setSelectedPharm(updated);
    }
  }

  useEffect(() => {
    refreshData();
  }, []);

  useEffect(() => {
    if (initialDrug) {
      setChosenDrug(initialDrug);
      setDrugQuery(initialDrug.name);
    }
  }, [initialDrug]);

  useEffect(() => {
    if (!drugQuery.trim() || (chosenDrug && drugQuery === chosenDrug.name)) {
      setDrugSuggestions([]);
      return;
    }
    const t = setTimeout(() => {
      api.searchDrugs({ q: drugQuery, limit: 6 }).then((res) => setDrugSuggestions(res.items));
    }, 180);
    return () => clearTimeout(t);
  }, [drugQuery, chosenDrug]);

  function requestGpsLocation() {
    if (!navigator.geolocation) {
      setGeoStatus('Браузърът не поддържа GPS геолокация. Изберете квартал или кликнете на картата.');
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
        setGeoStatus('GPS локацията е активна!');
        mapRef.current?.setView([next.lat, next.lon], 14);
      },
      () => {
        setGeoStatus('Няма достъп до GPS. Изберете квартал от бутоните или кликнете директно на картата.');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  }

  // Compute ranked pharmacies based on mode: cheapest | closest | balanced (price vs distance)
  const rankedList = useMemo<RankedPharmacy[]>(() => {
    const filtered = pharmacies.filter((p) => {
      if (filterMode === '247') return p.is_247;
      if (filterMode === 'reported') return p.reports_count > 0;
      return true;
    });

    const queryLower = drugQuery.trim().toLowerCase();

    const base = filtered.map((p) => {
      const distanceKm = haversineKm(userLoc.lat, userLoc.lon, p.lat, p.lon);

      // Find most relevant live sighting for the chosen drug (or latest with price if no drug chosen)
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
      const isOvercharged =
        matchedSighting?.status === 'overcharged' ||
        (matchedSighting?.reported_price_eur != null &&
          chosenDrug != null &&
          matchedSighting.reported_price_eur > chosenDrug.ceiling_price + 0.05);

      let effectivePriceEur: number | null = null;
      let priceSource: 'reported' | 'nhif_ceiling' | 'none' = 'none';

      if (matchedSighting?.reported_price_eur != null) {
        effectivePriceEur = matchedSighting.reported_price_eur;
        priceSource = 'reported';
      } else if (chosenDrug) {
        effectivePriceEur = chosenDrug.ceiling_price;
        priceSource = 'nhif_ceiling';
      }

      // Realistic round-trip travel friction in EUR (walking < 0.8km ≈ 0.35€/km effort; > 0.8km ≈ bus/fuel ~0.65€/km round-trip)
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

    // Normalize distance (0 = closest, 1 = farthest) & price (0 = cheapest, 1 = most expensive)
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
              ? 0.0 // Slight bonus for confirmed live price
              : 0.15
            : (item.effectivePriceEur - minPrice) / priceSpan
          : 0.5;

      let rawScore = (1 - (wPrice * priceNorm + wDist * distNorm)) * 100;

      // Confirmed in-stock bonus & out-of-stock / illegal overcharge penalties
      if (item.matchedSighting?.status === 'in_stock') rawScore += 6;
      if (item.isOvercharged) rawScore -= 18;
      if (item.isOutOfStock) rawScore -= 45;

      item.score = Math.max(1, Math.min(100, Math.round(rawScore)));
    }

    base.sort((a, b) => {
      // Out-of-stock always goes below available/unknown
      if (a.isOutOfStock !== b.isOutOfStock) return a.isOutOfStock ? 1 : -1;

      if (rankMode === 'closest') {
        return a.distanceKm - b.distanceKm;
      }
      if (rankMode === 'cheapest') {
        const pa = a.effectivePriceEur ?? 999999;
        const pb = b.effectivePriceEur ?? 999999;
        if (Math.abs(pa - pb) > 0.01) return pa - pb;
        // Prefer confirmed reported price at same price, then closest
        if (a.priceSource !== b.priceSource) return a.priceSource === 'reported' ? -1 : 1;
        return a.distanceKm - b.distanceKm;
      }
      // Balanced mode: highest composite score first, then lowest totalWithTravelEur, then closest
      if (b.score !== a.score) return b.score - a.score;
      return a.distanceKm - b.distanceKm;
    });

    return base;
  }, [pharmacies, filterMode, userLoc, chosenDrug, drugQuery, rankMode, priceWeightPct]);

  // Auto-select top recommended pharmacy on initial load
  useEffect(() => {
    if (!selectedPharm && rankedList.length > 0) {
      setSelectedPharm(rankedList[0].pharmacy);
    }
  }, [rankedList, selectedPharm]);

  // Initialize Leaflet Map once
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

  // Handle map click when user enables "Постави моята точка"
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
      setGeoStatus('Твоята точка на картата е обновена!');
    };
    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [pickOnMapMode]);

  // Render markers + User location + dashed route line to #1 recommended pharmacy
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    // User Location Marker
    const userMarker = L.circleMarker([userLoc.lat, userLoc.lon], {
      radius: 10,
      fillColor: '#7C3AED',
      color: '#FFFFFF',
      weight: 3,
      fillOpacity: 1,
    });
    userMarker.bindTooltip(`<strong>📍 ТИ СИ ТУК</strong><br/>${userLoc.label}`, { direction: 'top' });
    userMarker.addTo(layer);

    // Line from user to top recommendation (or selected pharmacy)
    const targetItem =
      rankedList.find((r) => r.pharmacy.id === selectedPharm?.id) || rankedList[0];
    if (targetItem) {
      L.polyline(
        [
          [userLoc.lat, userLoc.lon],
          [targetItem.pharmacy.lat, targetItem.pharmacy.lon],
        ],
        {
          color: '#111111',
          weight: 3,
          dashArray: '6 8',
          opacity: 0.85,
        }
      ).addTo(layer);
    }

    const topId = rankedList[0]?.pharmacy.id;

    for (const item of rankedList) {
      const p = item.pharmacy;
      const isSelected = selectedPharm?.id === p.id;
      const isTop = p.id === topId;

      const fillColor =
        item.isOutOfStock
          ? '#FF2E4C'
          : item.isOvercharged
          ? '#FFE600'
          : item.matchedSighting?.status === 'in_stock' || isTop
          ? '#C8FF00'
          : p.is_247
          ? '#00E5FF'
          : '#111111';

      const marker = L.circleMarker([p.lat, p.lon], {
        radius: isSelected ? 13 : isTop ? 11 : p.reports_count > 0 ? 9 : 7,
        fillColor,
        color: '#111111',
        weight: isSelected || isTop ? 3.5 : 2,
        fillOpacity: 0.95,
      });

      marker.bindTooltip(
        `${isTop ? '<strong>🏆 #1 ПРЕПОРЪЧАН</strong><br/>' : ''}<strong>${p.name}</strong>${
          p.is_247 ? ' (24/7)' : ''
        }<br/>📍 ${fmtDistance(item.distanceKm)} (${fmtWalkTime(item.distanceKm)})${
          item.effectivePriceEur != null ? `<br/>💰 ${fmtShortPrice(item.effectivePriceEur)}` : ''
        }`,
        { direction: 'top' }
      );

      marker.on('click', () => {
        setSelectedPharm(p);
      });

      marker.addTo(layer);
    }
  }, [rankedList, selectedPharm, userLoc]);

  async function handleSubmitSighting(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPharm) return;
    setSubmitting(true);
    setFeedback('');
    try {
      await api.postSighting({
        pharmacyId: selectedPharm.id,
        drugId: chosenDrug?.id,
        drugName: chosenDrug?.name || drugQuery,
        status,
        reportedPrice: reportedPrice || undefined,
        currency: 'EUR',
        note,
      });
      setFeedback('Записано! Класацията и картата се обновиха в реално време.');
      setReportedPrice('');
      setNote('');
      await refreshData();
      onSightingPosted();
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : 'Грешка при запис.');
    } finally {
      setSubmitting(false);
    }
  }

  const topPick = rankedList[0] || null;
  const selectedRanked = rankedList.find((r) => r.pharmacy.id === selectedPharm?.id) || null;

  return (
    <div className="space-y-6">
      {/* Header + Smart Mode Selector */}
      <section className="punk-card bg-[#111111] text-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono-num text-xs text-[#C8FF00] uppercase font-bold">
              УМЕН ИЗБОР НА АПТЕКА · БУРГАС ({pharmacies.length} РЕАЛНИ АПТЕКИ ОТ OSM)
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold">
              Избери как да подредим аптеките около теб
            </h2>
            <p className="text-sm text-white/80 max-w-2xl">
              Превключвай между <strong>най-евтина цена</strong>, <strong>най-близка аптека</strong> или{' '}
              <strong>баланс между цена и разстояние</strong>, за да не даваш повече пари за път, отколкото пестиш от лекарството.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: `Всички (${pharmacies.length})` },
              { id: '247', label: 'Денонощни 24/7' },
              { id: 'reported', label: `Със сигнали (${pharmacies.filter((p) => p.reports_count > 0).length})` },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilterMode(f.id as typeof filterMode)}
                className={`punk-btn px-3 py-1.5 text-xs font-extrabold ${
                  filterMode === f.id ? 'bg-[#C8FF00] text-[#111111]' : 'bg-white text-[#111111]'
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
            className={`p-3.5 border-2 text-left transition cursor-pointer ${
              rankMode === 'cheapest'
                ? 'bg-[#C8FF00] text-[#111111] border-white shadow-[4px_4px_0_#fff]'
                : 'bg-white/10 text-white border-white/30 hover:border-[#C8FF00]'
            }`}
          >
            <div className="flex items-center gap-2 font-extrabold text-base">
              <Coins className="w-5 h-5" /> Най-евтин резултат
            </div>
            <p className={`text-xs mt-1 ${rankMode === 'cheapest' ? 'text-black/80 font-semibold' : 'text-white/70'}`}>
              Приоритет на най-ниската цена (по реални сигнали или таван НЗОК).
            </p>
          </button>

          <button
            type="button"
            onClick={() => setRankMode('closest')}
            className={`p-3.5 border-2 text-left transition cursor-pointer ${
              rankMode === 'closest'
                ? 'bg-[#00E5FF] text-[#111111] border-white shadow-[4px_4px_0_#fff]'
                : 'bg-white/10 text-white border-white/30 hover:border-[#00E5FF]'
            }`}
          >
            <div className="flex items-center gap-2 font-extrabold text-base">
              <Navigation className="w-5 h-5" /> Най-близко до мен
            </div>
            <p className={`text-xs mt-1 ${rankMode === 'closest' ? 'text-black/80 font-semibold' : 'text-white/70'}`}>
              Подрежда аптеките строго по разстояние (метри / минути пеша).
            </p>
          </button>

          <button
            type="button"
            onClick={() => setRankMode('balanced')}
            className={`p-3.5 border-2 text-left transition cursor-pointer ${
              rankMode === 'balanced'
                ? 'bg-[#FFE600] text-[#111111] border-white shadow-[4px_4px_0_#fff]'
                : 'bg-white/10 text-white border-white/30 hover:border-[#FFE600]'
            }`}
          >
            <div className="flex items-center gap-2 font-extrabold text-base">
              <Scale className="w-5 h-5" /> Съотношение цена / разстояние
            </div>
            <p className={`text-xs mt-1 ${rankMode === 'balanced' ? 'text-black/80 font-semibold' : 'text-white/70'}`}>
              Оптимален баланс + сметка на реалната цена с разхода за път.
            </p>
          </button>
        </div>

        {/* Fine-tune Slider when Balanced Mode is Active */}
        {rankMode === 'balanced' && (
          <div className="bg-white/10 border-2 border-[#FFE600] p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
              <span className="font-bold text-[#00E5FF]">📍 По-близо ({100 - priceWeightPct}%)</span>
              <span className="font-extrabold text-[#FFE600] uppercase">Настрой тежестта на баланса</span>
              <span className="font-bold text-[#C8FF00]">💰 По-евтино ({priceWeightPct}%)</span>
            </div>
            <input
              type="range"
              min={10}
              max={90}
              step={5}
              value={priceWeightPct}
              onChange={(e) => setPriceWeightPct(Number(e.target.value))}
              aria-label="Съотношение между разстояние и цена"
              className="w-full accent-[#FFE600] cursor-pointer"
            />
          </div>
        )}

        {/* User Location + Target Drug Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1">
          {/* Location Controls */}
          <div className="lg:col-span-7 bg-white/5 border border-white/25 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono-num font-bold text-[#C8FF00]">
                📍 ТВОЯТА ТОЧКА: {userLoc.label}
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={requestGpsLocation}
                  className="bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-extrabold px-2.5 py-1 border border-white flex items-center gap-1 cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5" /> GPS локация
                </button>
                <button
                  type="button"
                  onClick={() => setPickOnMapMode((v) => !v)}
                  className={`text-xs font-extrabold px-2.5 py-1 border cursor-pointer ${
                    pickOnMapMode
                      ? 'bg-[#FFE600] text-[#111111] border-[#FFE600]'
                      : 'bg-white/15 text-white border-white/40 hover:bg-white/25'
                  }`}
                >
                  {pickOnMapMode ? 'Кликни на картата сега...' : 'Посочи на картата'}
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
                  className={`text-[11px] font-bold px-2 py-1 border cursor-pointer ${
                    userLoc.label === preset.label
                      ? 'bg-white text-[#111111] border-white'
                      : 'bg-transparent text-white/80 border-white/25 hover:border-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            {geoStatus && <p className="text-[11px] text-[#FFE600] font-semibold">{geoStatus}</p>}
          </div>

          {/* Target Medicine Picker */}
          <div className="lg:col-span-5 bg-white/5 border border-white/25 p-3 space-y-1.5 relative">
            <label className="block text-xs font-mono-num font-bold text-[#C8FF00]">
              💊 ЗА КОЕ ЛЕКАРСТВО ТЪРСИШ? (по желание)
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#111111] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={drugQuery}
                onChange={(e) => {
                  setDrugQuery(e.target.value);
                  if (chosenDrug && e.target.value !== chosenDrug.name) setChosenDrug(null);
                }}
                placeholder="напр. Prolia, Eliquis, Омепразол..."
                className="w-full bg-white text-[#111111] font-bold text-xs sm:text-sm pl-8 pr-3 py-2 border-2 border-[#C8FF00]"
              />
            </div>
            {drugSuggestions.length > 0 && (
              <div className="absolute z-30 left-3 right-3 mt-1 bg-white text-[#111111] border-2 border-[#111111] max-h-48 overflow-y-auto shadow-xl">
                {drugSuggestions.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setChosenDrug(d);
                      setDrugQuery(d.name);
                      setDrugSuggestions([]);
                    }}
                    className="w-full text-left px-3 py-2 text-xs border-b border-black/10 hover:bg-[#C8FF00] flex justify-between gap-2 cursor-pointer"
                  >
                    <span>
                      <strong>{d.name}</strong> ({d.strength})
                    </span>
                    <span className="font-mono-num font-bold">{fmtShortPrice(d.ceiling_price)}</span>
                  </button>
                ))}
              </div>
            )}
            {chosenDrug && (
              <p className="text-[11px] text-white/80 font-mono-num">
                Таван НЗОК: <strong>{fmtPrice(chosenDrug.ceiling_price, showBgn)}</strong>
                {chosenDrug.cheapest_alt && chosenDrug.cheapest_alt.id !== chosenDrug.id && (
                  <>
                    {' '}· По-евтин генерик:{' '}
                    <span className="text-[#C8FF00] font-bold">
                      {chosenDrug.cheapest_alt.name} ({fmtShortPrice(chosenDrug.cheapest_alt.ceiling_price)})
                    </span>
                  </>
                )}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* #1 Top Recommendation Banner */}
      {topPick && (
        <section className="punk-card bg-[#C8FF00] text-[#111111] p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-[#111111] text-[#C8FF00] text-xs font-mono-num font-extrabold px-2 py-0.5 uppercase">
                🏆 #1 ПРЕПОРЪЧАН ИЗБОР (
                {rankMode === 'cheapest'
                  ? 'НАЙ-ЕВТИН'
                  : rankMode === 'closest'
                  ? 'НАЙ-БЛИЗЪК'
                  : `БАЛАНС ${topPick.score}/100`}
                )
              </span>
              {topPick.pharmacy.is_247 && (
                <span className="bg-[#00E5FF] border border-[#111111] text-[11px] font-extrabold px-1.5 py-0.5">
                  24/7
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold">
              {topPick.pharmacy.name} — {topPick.pharmacy.address}
            </h3>
            <p className="text-xs sm:text-sm font-bold font-mono-num">
              📍 {fmtDistance(topPick.distanceKm)} ({fmtWalkTime(topPick.distanceKm)})
              {topPick.effectivePriceEur != null && (
                <>
                  {' '}· 💰 {fmtPrice(topPick.effectivePriceEur, showBgn)}{' '}
                  <span className="font-sans font-semibold opacity-75">
                    ({topPick.priceSource === 'reported' ? 'реална цена от сигнал' : 'таван по НЗОК'})
                  </span>
                </>
              )}
              {rankMode === 'balanced' && topPick.totalWithTravelEur != null && (
                <> · ⚖️ Реално с пътя: {fmtShortPrice(topPick.totalWithTravelEur)}</>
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
              className="punk-btn bg-white text-[#111111] px-3.5 py-2 text-xs font-extrabold"
            >
              Покажи на картата
            </button>
            <a
              href={`https://www.google.com/maps/dir/?api=1&origin=${userLoc.lat},${userLoc.lon}&destination=${topPick.pharmacy.lat},${topPick.pharmacy.lon}&travelmode=walking`}
              target="_blank"
              rel="noreferrer"
              className="punk-btn bg-[#111111] text-[#C8FF00] px-3.5 py-2 text-xs font-extrabold flex items-center gap-1.5"
            >
              Маршрут <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </section>
      )}

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs font-bold">
        <span className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-full bg-[#7C3AED] border-2 border-[#111111] inline-block" /> Ти си тук
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-full bg-[#C8FF00] border-2 border-[#111111] inline-block" /> #1 Избор / Налично
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-full bg-[#FF2E4C] border-2 border-[#111111] inline-block" /> Няма го
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-full bg-[#FFE600] border-2 border-[#111111] inline-block" /> Надценка
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-full bg-[#00E5FF] border-2 border-[#111111] inline-block" /> Денонощна 24/7
        </span>
      </div>

      {/* Main Split: Map + Ranked List + Selected Pharmacy Report Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Leaflet Map + Ranked List */}
        <div className="lg:col-span-7 space-y-4">
          <div className="punk-card overflow-hidden bg-white relative">
            {pickOnMapMode && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[500] bg-[#FFE600] text-[#111111] border-2 border-[#111111] px-3 py-1.5 text-xs font-extrabold shadow-md">
                Кликни където искаш на картата, за да зададеш местоположението си
              </div>
            )}
            <div ref={mapContainerRef} className="w-full h-[420px] sm:h-[460px]" />
          </div>

          {/* Ranked Pharmacies List */}
          <div className="punk-card bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-extrabold text-sm uppercase">
                Класация на аптеките ({rankedList.length}) — по{' '}
                {rankMode === 'cheapest'
                  ? 'НАЙ-НИСКА ЦЕНА'
                  : rankMode === 'closest'
                  ? 'НАЙ-МАЛКО РАЗСТОЯНИЕ'
                  : `БАЛАНС (${priceWeightPct}% ЦЕНА / ${100 - priceWeightPct}% РАЗСТОЯНИЕ)`}
              </h3>
            </div>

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
                    className={`border-2 border-[#111111] p-3 flex flex-wrap items-center justify-between gap-3 cursor-pointer transition ${
                      isSelected
                        ? 'bg-[#FFE600]/45'
                        : idx === 0
                        ? 'bg-[#C8FF00]/30 hover:bg-[#C8FF00]/50'
                        : 'bg-[#F6F4EC] hover:bg-white'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono-num text-xs font-extrabold bg-[#111111] text-white px-1.5 py-0.5">
                          #{idx + 1}
                        </span>
                        <span className="font-extrabold text-sm">{item.pharmacy.name}</span>
                        {item.pharmacy.is_247 && (
                          <span className="bg-[#00E5FF] border border-[#111111] text-[10px] font-extrabold px-1">
                            24/7
                          </span>
                        )}
                        {item.isOutOfStock && (
                          <span className="bg-[#FF2E4C] text-white text-[10px] font-extrabold px-1.5">НЯМА ГО</span>
                        )}
                        {item.isOvercharged && (
                          <span className="bg-[#FFE600] border border-[#111111] text-[10px] font-extrabold px-1.5">
                            НАДЦЕНКА
                          </span>
                        )}
                      </div>
                      <p className="text-xs opacity-75 truncate">{item.pharmacy.address}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 font-mono-num text-right">
                      <div>
                        <div className="text-xs font-extrabold">📍 {fmtDistance(item.distanceKm)}</div>
                        <div className="text-[10px] opacity-70">{fmtWalkTime(item.distanceKm)}</div>
                      </div>
                      {item.effectivePriceEur != null && (
                        <div className="border-l-2 border-black/15 pl-3">
                          <div className="text-xs font-extrabold">{fmtShortPrice(item.effectivePriceEur)}</div>
                          <div className="text-[10px] opacity-70">
                            {item.priceSource === 'reported' ? 'от сигнал' : 'таван НЗОК'}
                          </div>
                        </div>
                      )}
                      {rankMode === 'balanced' && (
                        <span className="bg-[#111111] text-[#C8FF00] text-xs font-extrabold px-2 py-1">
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

        {/* Right Panel: Selected Pharmacy + Live Report Form */}
        <div className="lg:col-span-5 space-y-4">
          {selectedPharm ? (
            <div className="punk-card bg-white p-5 space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono-num font-bold uppercase text-black/60">ИЗБРАНА АПТЕКА</span>
                  {selectedRanked && (
                    <span className="bg-[#C8FF00] border border-[#111111] px-2 py-0.5 text-[11px] font-mono-num font-extrabold">
                      {fmtDistance(selectedRanked.distanceKm)} · {fmtWalkTime(selectedRanked.distanceKm)}
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-extrabold mt-1 flex items-center gap-1.5">
                  <MapPin className="w-5 h-5 text-[#FF2E4C] shrink-0" /> {selectedPharm.name}
                </h3>
                <p className="text-sm font-semibold opacity-80">
                  {selectedPharm.address}, {selectedPharm.city}
                </p>
                <div className="flex flex-wrap gap-3 text-xs opacity-75 mt-1.5">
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
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&origin=${userLoc.lat},${userLoc.lon}&destination=${selectedPharm.lat},${selectedPharm.lon}&travelmode=walking`}
                      target="_blank"
                      rel="noreferrer"
                      className="punk-btn bg-[#00E5FF] text-[#111111] px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5"
                    >
                      Упътване в Google Maps <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>

              <form onSubmit={handleSubmitSighting} className="space-y-3 pt-3 border-t-2 border-black/15">
                <p className="text-xs font-extrabold uppercase flex items-center gap-1">
                  <Plus className="w-4 h-4" /> Отбележи реална цена / наличност тук
                </p>

                <input
                  type="text"
                  required
                  value={drugQuery}
                  onChange={(e) => {
                    setDrugQuery(e.target.value);
                    if (chosenDrug && e.target.value !== chosenDrug.name) setChosenDrug(null);
                  }}
                  placeholder="Лекарство (напр. Prolia, Salofalk, Bioprazol)..."
                  className="w-full border-2 border-[#111111] px-3 py-2 text-sm font-bold"
                />

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setStatus('in_stock')}
                    className={`border-2 border-[#111111] py-2 text-xs font-extrabold flex flex-col items-center gap-1 cursor-pointer ${
                      status === 'in_stock' ? 'bg-[#C8FF00]' : 'bg-[#F6F4EC]'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" /> Намерих го
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('out_of_stock')}
                    className={`border-2 border-[#111111] py-2 text-xs font-extrabold flex flex-col items-center gap-1 cursor-pointer ${
                      status === 'out_of_stock' ? 'bg-[#FF2E4C] text-white' : 'bg-[#F6F4EC]'
                    }`}
                  >
                    <XCircle className="w-4 h-4" /> Няма го
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('overcharged')}
                    className={`border-2 border-[#111111] py-2 text-xs font-extrabold flex flex-col items-center gap-1 cursor-pointer ${
                      status === 'overcharged' ? 'bg-[#FFE600]' : 'bg-[#F6F4EC]'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" /> Надценка
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={reportedPrice}
                    onChange={(e) => setReportedPrice(e.target.value)}
                    placeholder="Реална цена в €"
                    className="border-2 border-[#111111] px-2.5 py-2 text-xs font-mono-num font-bold"
                  />
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Бележка (напр. 2 бр.)"
                    className="border-2 border-[#111111] px-2.5 py-2 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="punk-btn w-full bg-[#111111] text-[#C8FF00] py-2.5 text-sm font-extrabold uppercase"
                >
                  {submitting ? 'Записваме...' : 'Публикувай на картата'}
                </button>

                {feedback && (
                  <p className="text-xs font-bold bg-[#C8FF00]/40 border border-[#111111] p-2">{feedback}</p>
                )}
              </form>

              {/* Recent reports for this pharmacy */}
              <div className="pt-3 border-t-2 border-black/15 space-y-2">
                <p className="text-xs font-extrabold uppercase opacity-70">
                  Последни сигнали за тази аптека ({selectedPharm.recent_reports.length})
                </p>
                {selectedPharm.recent_reports.length === 0 ? (
                  <p className="text-xs opacity-65">
                    Още няма подадени сигнали тук. Добави реална цена, за да я сравним с другите аптеки!
                  </p>
                ) : (
                  selectedPharm.recent_reports.map((r) => (
                    <div
                      key={r.id}
                      className="border-2 border-[#111111] p-2 text-xs flex justify-between gap-2 bg-[#F6F4EC]"
                    >
                      <div>
                        <strong>{r.drug_name}</strong>
                        {r.note && <p className="opacity-75">{r.note}</p>}
                      </div>
                      <span className="font-mono-num font-extrabold shrink-0">
                        {r.status === 'in_stock'
                          ? `✅ ${r.reported_price_eur ? fmtShortPrice(r.reported_price_eur) : 'НАЛИЧНО'}`
                          : r.status === 'out_of_stock'
                          ? '❌ НЯМА'
                          : `⚠️ ${fmtShortPrice(r.reported_price_eur)}`}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="punk-card bg-white p-6 text-sm font-bold">
              Кликнете на точка на картата или от класацията, за да изберете аптека.
            </div>
          )}

          {/* Live Community Feed */}
          {sightings.length > 0 && (
            <div className="punk-card bg-white p-4 space-y-2">
              <p className="text-xs font-extrabold uppercase">Последно от общността в Бургас ({sightings.length})</p>
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {sightings.slice(0, 8).map((s) => (
                  <div key={s.id} className="text-xs border-b border-black/10 pb-1.5 flex justify-between gap-2">
                    <div>
                      <strong>{s.drug_name}</strong> @ {s.pharmacy_name}
                    </div>
                    <span className="font-mono-num font-bold shrink-0">
                      {s.reported_price_eur ? `${fmtShortPrice(s.reported_price_eur)} ` : ''}
                      {s.status === 'in_stock' ? '✅' : s.status === 'out_of_stock' ? '❌' : '⚠️'}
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
