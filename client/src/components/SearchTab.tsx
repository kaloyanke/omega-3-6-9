import { useEffect, useRef, useState } from 'react';
import {
  Search,
  AlertCircle,
  CalendarClock,
  Sparkles,
  ArrowRight,
  MapPin,
  ReceiptText,
  Scale,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { PestlePharmacyHero } from '@/components/ui/pestle-pharmacy-hero';
import { api, fmtShortPrice, BGN_RATE } from '../api';
import type { Drug, Stats, ActiveTab } from '../types';

const QUICK_CHIPS = [
  'Парацетамол',
  'Аналгин',
  'Нурофен',
  'кръвно',
  'диабет',
  'Омепразол',
  'Еликуис',
  'Пролиа',
];

interface Props {
  stats: Stats | null;
  showBgn: boolean;
  onSelectDrug: (id: string) => void;
  onSwitchTab: (tab: ActiveTab) => void;
}

export function SearchTab({ stats, showBgn, onSelectDrug, onSwitchTab }: Props) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'otc' | 'rx'>('all');
  const [shortageOnly, setShortageOnly] = useState(false);
  const [dec1Only, setDec1Only] = useState(false);
  const [sort, setSort] = useState('relevance');
  const [visibleLimit, setVisibleLimit] = useState(12);
  const [items, setItems] = useState<Drug[]>([]);
  const [total, setTotal] = useState(0);
  const [aliases, setAliases] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setVisibleLimit(12);
  }, [query, categoryFilter, shortageOnly, dec1Only, sort]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .searchDrugs({
          q: query,
          otc: categoryFilter === 'otc' ? '1' : categoryFilter === 'rx' ? '0' : null,
          shortage: shortageOnly,
          dec1: dec1Only,
          grouped: true,
          sort,
          limit: visibleLimit,
        })
        .then((res) => {
          if (!active) return;
          setItems(res.items);
          setTotal(res.total);
          setAliases(res.expanded_aliases || []);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, categoryFilter, shortageOnly, dec1Only, sort, visibleLimit]);

  const isDefaultView = !query.trim() && categoryFilter === 'all' && !shortageOnly && !dec1Only;

  function scrollToSearch() {
    const el = document.getElementById('drug-search');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => searchInputRef.current?.focus(), 350);
  }

  return (
    <div className="space-y-10">
      {/* Adapted Animated Capsule Hero */}
      <div className="rounded-3xl overflow-hidden border border-teal-200/70 shadow-sm">
        <PestlePharmacyHero
          height="clamp(430px, 56svh, 490px)"
          word="Цени."
          description={`Официални ценови тавани за ${
            stats?.total_active_drugs.toLocaleString('bg-BG') || '4 177'
          } лекарства — и с рецепта (НЗОК), и без рецепта (ОТС). Намери до ${
            stats?.max_markup_ratio || 8.71
          }× по-евтин аналог със същата молекула.`}
          ctaLabel="Провери лекарство"
          onCtaClick={scrollToSearch}
        />
      </div>

      {/* Focused Search Panel */}
      <section
        id="drug-search"
        className="rounded-3xl bg-white border border-slate-200/90 shadow-sm px-6 py-7 sm:px-10 sm:py-8 text-center"
      >
        <div className="max-w-xl mx-auto space-y-4">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Напиши лекарство или симптом
          </h2>

          <div className="relative">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="напр. Парацетамол, Аналгин, Нурофен, кръвно, Омепразол..."
              aria-label="Търсене на лекарство"
              className="w-full rounded-2xl bg-slate-50 focus:bg-white text-slate-900 text-base pl-12 pr-11 py-4 border border-slate-300 focus:border-teal-600 focus:ring-4 focus:ring-teal-500/15 focus:outline-none placeholder:text-slate-400 transition"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                aria-label="Изчисти търсенето"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {QUICK_CHIPS.map((label) => (
              <button
                key={label}
                onClick={() => setQuery(label)}
                className="text-xs font-medium px-3 py-1.5 rounded-full bg-slate-50 text-slate-600 border border-slate-200 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-900 transition cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 3 Clear Action Cards */}
      {isDefaultView && (
        <section className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <button
              onClick={() => onSwitchTab('map')}
              className="soft-card soft-card-interactive p-6 text-left flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-2">
                <span className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                  <MapPin className="w-5 h-5" />
                </span>
                <h3 className="font-bold text-base text-slate-900">Аптеки около мен</h3>
                <p className="text-sm text-slate-500">
                  Избери най-евтина, най-близка или баланс ({stats?.burgas_pharmacies_count || 48} в Бургас).
                </p>
              </div>
              <span className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1">
                Към картата <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              onClick={() => onSwitchTab('ripoffs')}
              className="soft-card soft-card-interactive p-6 text-left flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-2">
                <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Scale className="w-5 h-5" />
                </span>
                <h3 className="font-bold text-base text-slate-900">Скрити надценки</h3>
                <p className="text-sm text-slate-500">
                  До {stats?.max_markup_ratio || 8.71}× разлика — вкл. при Парацетамол, Аспирин и Ибупрофен.
                </p>
              </div>
              <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                Виж разликите <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              onClick={() => onSwitchTab('checker')}
              className="soft-card soft-card-interactive p-6 text-left flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-2">
                <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <ReceiptText className="w-5 h-5" />
                </span>
                <h3 className="font-bold text-base text-slate-900">Провери бон / Сигнал</h3>
                <p className="text-sm text-slate-500">
                  Провери за незаконна надценка и генерирай сигнал до КЗП или ИАЛ.
                </p>
              </div>
              <span className="text-xs font-semibold text-amber-700 inline-flex items-center gap-1">
                Провери цена <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>

          {stats && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <button
                onClick={() => onSwitchTab('dec1')}
                className="rounded-2xl bg-amber-50/90 hover:bg-amber-50 border border-amber-200 px-5 py-4 text-left flex items-center justify-between gap-3 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <CalendarClock className="w-5 h-5 text-amber-700 shrink-0" />
                  <span className="text-sm font-semibold text-amber-950">
                    От 1 декември: {stats.dec1_delisted} лекарства отпадат от НЗОК
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-amber-700 shrink-0" />
              </button>

              <button
                onClick={() => onSwitchTab('shortages')}
                className="rounded-2xl bg-rose-50/90 hover:bg-rose-50 border border-rose-200 px-5 py-4 text-left flex items-center justify-between gap-3 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <AlertCircle className="w-5 h-5 text-rose-700 shrink-0" />
                  <span className="text-sm font-semibold text-rose-950">
                    Дефицит (СЕСПА): {stats.shortage_flagged_drugs} лекарства със забрана за износ
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-rose-700 shrink-0" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Spacious Grouped Medicine Catalog */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 flex items-center gap-1.5 mr-1">
              <SlidersHorizontal className="w-3.5 h-3.5" /> Покажи:
            </span>
            {[
              { id: 'all', label: 'Всички' },
              { id: 'otc', label: `Без рецепта (${stats?.total_otc_drugs || 1950})` },
              { id: 'rx', label: `По НЗОК (${stats?.total_rx_drugs || 2227})` },
            ].map((c) => (
              <button
                key={c.id}
                onClick={() => setCategoryFilter(c.id as typeof categoryFilter)}
                className={`soft-btn px-3.5 py-1.5 text-xs font-semibold border ${
                  categoryFilter === c.id
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {c.label}
              </button>
            ))}

            <button
              onClick={() => setShortageOnly((v) => !v)}
              className={`soft-btn px-3.5 py-1.5 text-xs font-semibold border ${
                shortageOnly
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              С дефицит
            </button>
            <button
              onClick={() => setDec1Only((v) => !v)}
              className={`soft-btn px-3.5 py-1.5 text-xs font-semibold border ${
                dec1Only
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Промяна 01.12
            </button>
          </div>

          <select
            id="sort-select"
            aria-label="Подреди лекарствата"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-xs"
          >
            <option value="relevance">Най-подходящи</option>
            <option value="savings_desc">Най-голямо спестяване</option>
            <option value="copay_asc">Най-ниска цена / доплащане</option>
            <option value="price_asc">Най-нисък ценови таван</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <p>
            {loading
              ? 'Зареждане...'
              : `Показани ${items.length} от ${total.toLocaleString('bg-BG')} лекарства (различните милиграми са обединени в една карта)`}
          </p>
          {aliases.length > 0 && (
            <span className="rounded-full bg-teal-50 text-teal-800 border border-teal-200 px-2.5 py-0.5 font-medium">
              Група: {aliases.slice(0, 3).join(', ')}
            </span>
          )}
        </div>

        {!loading && items.length === 0 ? (
          <div className="soft-card p-12 text-center space-y-2">
            <p className="text-base font-semibold text-slate-800">Няма намерени лекарства</p>
            <p className="text-sm text-slate-500">Опитай с друго име или изчисти филтрите.</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {items.map((drug) => {
                const bestSavings = drug.best_savings_retail ?? drug.cheapest_alt?.savings_retail ?? 0;
                const hasSavings = bestSavings >= 1;
                const minPay = drug.min_copay ?? drug.patient_copay;
                const maxPay = drug.max_copay ?? drug.patient_copay;
                const minCap = drug.min_ceiling_price ?? drug.ceiling_price;
                const hasRange = maxPay - minPay > 0.05;
                const strengths = drug.strengths || (drug.strength ? [{ strength: drug.strength, drugId: drug.id }] : []);

                const primaryBadge = drug.shortage
                  ? { label: 'Дефицит', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
                  : drug.dec1_change?.type === 'delisted'
                  ? { label: 'Отпада 01.12', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
                  : drug.is_otc
                  ? { label: 'Без рецепта', cls: 'bg-teal-50 text-teal-800 border-teal-200' }
                  : { label: `НЗОК ${drug.reimb_pct}%`, cls: 'bg-slate-100 text-slate-600 border-slate-200' };

                return (
                  <article
                    key={drug.id}
                    onClick={() => onSelectDrug(drug.id)}
                    className="soft-card soft-card-interactive p-6 flex flex-col justify-between gap-5 cursor-pointer"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-lg text-slate-900 truncate">{drug.name}</h3>
                          <p className="text-sm text-slate-500 mt-0.5 truncate">{drug.inn}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border text-xs font-semibold px-3 py-1 ${primaryBadge.cls}`}
                        >
                          {primaryBadge.label}
                        </span>
                      </div>

                      {/* Unified Milligrams / Dosages Selector Pills */}
                      {strengths.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {strengths.slice(0, 5).map((s) => (
                            <button
                              key={s.drugId}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectDrug(s.drugId);
                              }}
                              className="rounded-lg bg-slate-50 hover:bg-teal-50 border border-slate-200 hover:border-teal-400 text-slate-700 hover:text-teal-900 font-mono-num text-xs font-medium px-2.5 py-1 transition cursor-pointer"
                            >
                              {s.strength}
                            </button>
                          ))}
                          {strengths.length > 5 && (
                            <span className="text-xs text-slate-400 px-1">+{strengths.length - 5} дози</span>
                          )}
                          {(drug.variants_count ?? 1) > strengths.length && (
                            <span className="text-[11px] text-slate-400 ml-1">
                              · {drug.variants_count} опаковки
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-end justify-between gap-4 pt-4 border-t border-slate-100">
                      <div>
                        <p className="text-xs text-slate-400">
                          {drug.is_otc ? 'Макс. цена (без рецепта)' : 'Доплащане по НЗОК'}
                        </p>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="font-mono-num font-bold text-xl text-teal-700">
                            {hasRange ? `от ${fmtShortPrice(minPay)}` : fmtShortPrice(minPay)}
                          </span>
                          {showBgn && (
                            <span className="font-mono-num text-xs text-slate-400">
                              ({(minPay * BGN_RATE).toFixed(2)} лв.)
                            </span>
                          )}
                        </div>
                        {!drug.is_otc && (
                          <p className="text-xs text-slate-400 mt-1 font-mono-num">
                            Таван: от {fmtShortPrice(minCap)}
                          </p>
                        )}
                      </div>

                      {hasSavings ? (
                        <span className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-800 inline-flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                          Спести до {fmtShortPrice(bestSavings)}
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1">
                          Отвори <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {items.length < total && (
              <div className="text-center pt-2">
                <button
                  onClick={() => setVisibleLimit((n) => n + 12)}
                  className="soft-btn bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-6 py-2.5 text-sm font-semibold shadow-xs"
                >
                  Покажи още лекарства ({total - items.length} оставащи)
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
