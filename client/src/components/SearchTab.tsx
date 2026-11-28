import { useEffect, useState } from 'react';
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
import { api, fmtShortPrice, BGN_RATE } from '../api';
import type { Drug, Stats, ActiveTab } from '../types';

const QUICK_CHIPS = [
  { label: 'кръвно', hint: 'Хипертония' },
  { label: 'диабет', hint: 'Диабет' },
  { label: 'Омепразол', hint: 'Стомах' },
  { label: 'Финастерид', hint: 'до 6.48× разлика' },
  { label: 'Еликуис', hint: 'промяна 1 дек' },
  { label: 'Пролиа', hint: 'дефицит' },
  { label: 'инсулин', hint: 'забрана износ' },
];

interface Props {
  stats: Stats | null;
  showBgn: boolean;
  onSelectDrug: (id: string) => void;
  onSwitchTab: (tab: ActiveTab) => void;
}

export function SearchTab({ stats, showBgn, onSelectDrug, onSwitchTab }: Props) {
  const [query, setQuery] = useState('');
  const [shortageOnly, setShortageOnly] = useState(false);
  const [dec1Only, setDec1Only] = useState(false);
  const [reimb100, setReimb100] = useState(false);
  const [sort, setSort] = useState('relevance');
  const [items, setItems] = useState<Drug[]>([]);
  const [total, setTotal] = useState(0);
  const [aliases, setAliases] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .searchDrugs({
          q: query,
          shortage: shortageOnly,
          dec1: dec1Only,
          reimb: reimb100 ? 100 : null,
          sort,
          limit: 30,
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
  }, [query, shortageOnly, dec1Only, reimb100, sort]);

  const isDefaultView = !query.trim() && !shortageOnly && !dec1Only && !reimb100;

  return (
    <div className="space-y-8">
      {/* Calm, Centered Search Hero — Single Clear Primary Action */}
      <section className="rounded-3xl bg-gradient-to-b from-teal-50/90 via-white to-white border border-teal-100/90 shadow-sm px-5 py-8 sm:px-10 sm:py-11 text-center">
        <div className="max-w-2xl mx-auto space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-white border border-teal-200/80 px-3.5 py-1 text-xs font-medium text-teal-800 shadow-xs">
            <span className="w-2 h-2 rounded-full bg-teal-500" />
            Официални данни от НЗОК ({stats?.dataset_effective_date || '16.11.2026'}) · {stats?.total_active_drugs.toLocaleString('bg-BG') || '2 227'} лекарства
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
            Намери по-евтино лекарство и провери законовата му цена
          </h1>

          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Напиши името от рецептата (на кирилица или латиница) или просто състояние — напр. <em>„кръвно“</em> или{' '}
            <em>„стомах“</em>. Ще видиш точния ценови таван и всички по-евтини аналози със същата молекула.
          </p>

          {/* Primary Search Input */}
          <div className="relative max-w-xl mx-auto pt-1">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Напиши лекарство или симптом (напр. Омепразол, кръвно)..."
              aria-label="Търсене на лекарство"
              className="w-full rounded-2xl bg-white text-slate-900 text-base pl-12 pr-12 py-4 border border-slate-300 shadow-sm focus:border-teal-600 focus:ring-4 focus:ring-teal-500/15 focus:outline-none placeholder:text-slate-400 transition"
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

          {/* Gentle Quick-Try Chips */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="text-xs text-slate-400 mr-1">Бързо търсене:</span>
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.label}
                onClick={() => setQuery(chip.label)}
                className="text-xs font-medium px-3 py-1.5 rounded-full bg-white text-slate-700 border border-slate-200 hover:border-teal-400 hover:bg-teal-50/70 hover:text-teal-900 transition cursor-pointer"
              >
                {chip.label}
                <span className="text-slate-400 ml-1">· {chip.hint}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Guided Onboarding: 3 Clear Things You Can Do (Shown prominently when landing) */}
      {isDefaultView && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Какво можеш да направиш тук?
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              onClick={() => onSwitchTab('map')}
              className="soft-card soft-card-interactive p-5 text-left flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-2.5">
                <span className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 border border-teal-100 flex items-center justify-center">
                  <MapPin className="w-5 h-5" />
                </span>
                <h3 className="font-bold text-base text-slate-900">1. Намери най-удобната аптека</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Избери дали искаш <strong>най-евтина цена</strong>, <strong>най-близка аптека</strong> или баланс
                  между двете сред {stats?.burgas_pharmacies_count || 48} реални аптеки в Бургас.
                </p>
              </div>
              <span className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1">
                Отвори картата <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              onClick={() => onSwitchTab('ripoffs')}
              className="soft-card soft-card-interactive p-5 text-left flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-2.5">
                <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center">
                  <Scale className="w-5 h-5" />
                </span>
                <h3 className="font-bold text-base text-slate-900">2. Спести от маркови надценки</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Открихме <strong>{stats?.ripoff_pairs_found || 65} лекарства</strong> с до{' '}
                  <strong>{stats?.max_markup_ratio || 6.48}× по-висока цена</strong> от генерик с абсолютно същата
                  молекула и доза.
                </p>
              </div>
              <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                Виж най-големите разлики <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              onClick={() => onSwitchTab('checker')}
              className="soft-card soft-card-interactive p-5 text-left flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-2.5">
                <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 border border-amber-100 flex items-center justify-center">
                  <ReceiptText className="w-5 h-5" />
                </span>
                <h3 className="font-bold text-base text-slate-900">3. Провери касов бон или подай сигнал</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Въведи колко плати в аптеката. Ако е над законовия таван по чл. 261а, генерирай готов сигнал до КЗП
                  или ИАЛ за 10 секунди.
                </p>
              </div>
              <span className="text-xs font-semibold text-amber-700 inline-flex items-center gap-1">
                Провери цена <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>

          {/* Calm Important Alerts Strip */}
          {stats && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                onClick={() => onSwitchTab('dec1')}
                className="rounded-2xl bg-amber-50/80 hover:bg-amber-50 border border-amber-200/80 px-4 py-3.5 text-left flex items-center justify-between gap-3 transition cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CalendarClock className="w-5 h-5 text-amber-700 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-amber-950">
                      Промени от 1 декември ({stats.dec1_delisted} заличени лекарства)
                    </p>
                    <p className="text-xs text-amber-800/80 truncate">
                      Провери предварително дали лекарството ти поскъпва или отпада от НЗОК
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-amber-700 shrink-0" />
              </button>

              <button
                onClick={() => onSwitchTab('shortages')}
                className="rounded-2xl bg-rose-50/80 hover:bg-rose-50 border border-rose-200/80 px-4 py-3.5 text-left flex items-center justify-between gap-3 transition cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AlertCircle className="w-5 h-5 text-rose-700 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-rose-950">
                      Дефицит и забрана за износ ({stats.shortage_flagged_drugs} продукта)
                    </p>
                    <p className="text-xs text-rose-800/80 truncate">
                      Официални данни от МЗ / СЕСПА за липсващи инсулини, Prolia, Salofalk и др.
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-rose-700 shrink-0" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Results Filter & Sort Bar */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 flex items-center gap-1.5 mr-1">
              <SlidersHorizontal className="w-3.5 h-3.5" /> Филтри:
            </span>
            <button
              onClick={() => setShortageOnly((v) => !v)}
              className={`soft-btn px-3 py-1.5 text-xs font-semibold border ${
                shortageOnly
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              С дефицит
            </button>
            <button
              onClick={() => setDec1Only((v) => !v)}
              className={`soft-btn px-3 py-1.5 text-xs font-semibold border ${
                dec1Only
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Промяна от 1 дек
            </button>
            <button
              onClick={() => setReimb100((v) => !v)}
              className={`soft-btn px-3 py-1.5 text-xs font-semibold border ${
                reimb100
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              100% по НЗОК
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="sort-select" className="text-slate-500 font-medium">
              Подреди по:
            </label>
            <select
              id="sort-select"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 shadow-xs"
            >
              <option value="relevance">Най-подходящи</option>
              <option value="savings_desc">Най-голямо спестяване</option>
              <option value="copay_asc">Най-ниско доплащане</option>
              <option value="price_asc">Най-ниска пределна цена</option>
            </select>
          </div>
        </div>

        {/* Status Count */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <p>
            {loading
              ? 'Зареждаме лекарствата...'
              : isDefaultView
              ? `Показани ${items.length} важни лекарства от общо ${total.toLocaleString('bg-BG')} · кликни на всяко за сравнение с генерици`
              : `Намерени ${total} лекарства (показани ${items.length})`}
          </p>
          {aliases.length > 0 && (
            <span className="rounded-full bg-teal-50 text-teal-800 border border-teal-200 px-2.5 py-0.5 font-medium">
              Търсим и по група: {aliases.slice(0, 4).join(', ')}
            </span>
          )}
        </div>

        {/* Clean, Scannable Cards Grid */}
        {!loading && items.length === 0 ? (
          <div className="soft-card p-10 text-center space-y-2">
            <p className="text-base font-semibold text-slate-800">Няма намерени лекарства по това търсене</p>
            <p className="text-sm text-slate-500">
              Пробвай с активното вещество (напр. <em>Омепразол</em>, <em>Метформин</em>) или изчисти филтрите.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((drug) => {
              const hasSavings =
                drug.cheapest_alt && drug.cheapest_alt.savings_retail >= 1 && drug.cheapest_alt.id !== drug.id;
              return (
                <article
                  key={drug.id}
                  onClick={() => onSelectDrug(drug.id)}
                  className="soft-card soft-card-interactive p-5 flex flex-col justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold px-2.5 py-0.5">
                        НЗОК {drug.reimb_pct}%
                      </span>
                      {drug.shortage && (
                        <span className="rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold px-2.5 py-0.5">
                          Дефицит
                        </span>
                      )}
                      {drug.dec1_change && (
                        <span className="rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold px-2.5 py-0.5">
                          {drug.dec1_change.type === 'delisted' ? 'Отпада 01.12' : 'Промяна 01.12'}
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="font-display font-bold text-lg text-slate-900 leading-snug">{drug.name}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {drug.inn} · {drug.strength} · {drug.pack_text || drug.pack_qty}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-[11px] text-slate-500">Законов таван</p>
                        <p className="font-mono-num font-bold text-base text-slate-900">
                          {fmtShortPrice(drug.ceiling_price)}
                        </p>
                        {showBgn && (
                          <p className="font-mono-num text-[11px] text-slate-400">
                            {(drug.ceiling_price * BGN_RATE).toFixed(2)} лв.
                          </p>
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">Доплащаш по НЗОК</p>
                        <p className="font-mono-num font-bold text-base text-teal-700">
                          {fmtShortPrice(drug.patient_copay)}
                        </p>
                        {showBgn && (
                          <p className="font-mono-num text-[11px] text-slate-400">
                            {(drug.patient_copay * BGN_RATE).toFixed(2)} лв.
                          </p>
                        )}
                      </div>
                    </div>

                    {hasSavings && drug.cheapest_alt ? (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 px-3 py-2 text-xs font-medium text-emerald-900 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 truncate">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate">По-евтин: <strong>{drug.cheapest_alt.name}</strong></span>
                        </span>
                        <span className="font-mono-num font-bold text-emerald-700 shrink-0">
                          -{fmtShortPrice(drug.cheapest_alt.savings_retail)}
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500 flex items-center justify-between pt-0.5">
                        <span>{drug.exact_generic_count} варианта със същата доза</span>
                        <span className="font-semibold text-teal-700">Детайли →</span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
