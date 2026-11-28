import { useEffect, useState } from 'react';
import { Search, ShieldAlert, TrendingUp, Sparkles, ArrowRight, Filter } from 'lucide-react';
import { api, fmtPrice, fmtShortPrice } from '../api';
import type { Drug, Stats, ActiveTab } from '../types';

const QUICK_CHIPS = [
  { label: 'кръвно', hint: 'Хипертония' },
  { label: 'диабет', hint: 'Диабет' },
  { label: 'Пролиа', hint: 'Дефицит 57%' },
  { label: 'Еликуис', hint: '+13€ от 1 дек' },
  { label: 'Салофалк', hint: 'Дефицит 50%' },
  { label: 'Финастерид', hint: '6.48× надценка' },
  { label: 'Есциталопрам', hint: '5.44× надценка' },
  { label: 'инсулин', hint: 'Забранен износ' },
  { label: 'Омепразол', hint: 'Стомах' },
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
          limit: 36,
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

  return (
    <div className="space-y-8">
      {/* Punk Hero */}
      <section className="punk-card bg-[#111111] text-white p-6 sm:p-10 relative overflow-hidden">
        <div className="relative z-10 max-w-4xl space-y-5">
          <div className="inline-flex flex-wrap items-center gap-2">
            <span className="bg-[#C8FF00] text-[#111111] font-mono-num font-bold text-xs px-2.5 py-1 uppercase border-2 border-[#111111]">
              РЕАЛНИ ДАННИ · НЗОК {stats?.dataset_effective_date || '16.11.2026'} + МЗ СЕСПА
            </span>
            <span className="bg-[#FF2E4C] text-white font-mono-num font-bold text-xs px-2.5 py-1 uppercase">
              0% КОРПОРАТИВЕН БУЛШИТ
            </span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold leading-[1.05] tracking-tight">
            Същата молекула.{' '}
            <span className="bg-[#C8FF00] text-[#111111] px-2 inline-block">До {stats?.max_markup_ratio || 6.48}× по-скъпа кутия.</span>{' '}
            Провери преди да платиш.
          </h1>

          <p className="text-base sm:text-lg text-white/85 max-w-2xl">
            Въведи лекарство (на <strong>кирилица или латиница</strong>) или симптом (<em>„кръвно“, „диабет“, „стомах“</em>).
            Виж законовия таван по <strong>чл. 261а ЗЛПХМ</strong>, най-евтиния генерик, забраните за износ и какво поскъпва след 3 дни.
          </p>

          {/* Big Accessible Search Box */}
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <div className="relative flex-1">
              <Search className="w-6 h-6 text-[#111111] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Търси: Омепразол, Еликуис, Пролиа, кръвно, диабет, AF156..."
                aria-label="Търсене на лекарство"
                className="w-full bg-white text-[#111111] font-bold text-base sm:text-lg pl-12 pr-4 py-4 border-3 border-[#C8FF00] focus:outline-none focus:ring-4 focus:ring-[#C8FF00]/50 placeholder:text-black/45"
              />
            </div>
            {query && (
              <button
                onClick={() => setQuery('')}
                className="punk-btn bg-[#FF2E4C] text-white font-extrabold px-5 py-3 text-sm uppercase"
              >
                Изчисти
              </button>
            )}
          </div>

          {/* Quick Chips */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-mono-num uppercase text-white/60 mr-1">Пробвай:</span>
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.label}
                onClick={() => setQuery(chip.label)}
                className="text-xs font-bold px-2.5 py-1.5 bg-white/10 hover:bg-[#C8FF00] hover:text-[#111111] border border-white/30 transition cursor-pointer"
              >
                {chip.label} <span className="opacity-65 font-normal">· {chip.hint}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Live KPI Shock Strip */}
      {stats && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            onClick={() => onSwitchTab('ripoffs')}
            className="punk-card punk-card-hover p-4 bg-[#C8FF00] text-left cursor-pointer"
          >
            <p className="text-xs font-extrabold uppercase tracking-wide flex items-center justify-between">
              Макс. надценка за същата молекула <ArrowRight className="w-4 h-4" />
            </p>
            <p className="text-3xl sm:text-4xl font-extrabold font-mono-num mt-1">{stats.max_markup_ratio}×</p>
            <p className="text-xs font-semibold mt-1">{stats.ripoff_pairs_found} доказани двойки марка/генерик</p>
          </button>

          <button
            onClick={() => onSwitchTab('dec1')}
            className="punk-card punk-card-hover p-4 bg-[#FFE600] text-left cursor-pointer"
          >
            <p className="text-xs font-extrabold uppercase tracking-wide flex items-center justify-between">
              Промени от 1 декември <ArrowRight className="w-4 h-4" />
            </p>
            <p className="text-3xl sm:text-4xl font-extrabold font-mono-num mt-1">{stats.dec1_delisted} заличени</p>
            <p className="text-xs font-semibold mt-1">
              +{stats.dec1_copay_increases} скок в доплащането · +{stats.dec1_added} нови
            </p>
          </button>

          <button
            onClick={() => onSwitchTab('shortages')}
            className="punk-card punk-card-hover p-4 bg-[#FF2E4C] text-white text-left cursor-pointer"
          >
            <p className="text-xs font-extrabold uppercase tracking-wide flex items-center justify-between">
              Дефицит / Забрана износ <ArrowRight className="w-4 h-4" />
            </p>
            <p className="text-3xl sm:text-4xl font-extrabold font-mono-num mt-1">{stats.shortage_flagged_drugs}</p>
            <p className="text-xs font-semibold mt-1">продукта в {stats.shortage_orders_groups} критични групи (СЕСПА)</p>
          </button>

          <button
            onClick={() => onSwitchTab('map')}
            className="punk-card punk-card-hover p-4 bg-white text-left cursor-pointer"
          >
            <p className="text-xs font-extrabold uppercase tracking-wide flex items-center justify-between">
              База данни + Карта Бургас <ArrowRight className="w-4 h-4" />
            </p>
            <p className="text-3xl sm:text-4xl font-extrabold font-mono-num mt-1">
              {stats.total_active_drugs.toLocaleString('bg-BG')}
            </p>
            <p className="text-xs font-semibold mt-1">
              активни лекарства · {stats.burgas_pharmacies_count} аптеки в Бургас
            </p>
          </button>
        </section>
      )}

      {/* Filters + Sort Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold uppercase flex items-center gap-1 mr-1">
            <Filter className="w-4 h-4" /> Филтри:
          </span>
          <button
            onClick={() => setShortageOnly((v) => !v)}
            className={`punk-btn px-3 py-1.5 text-xs font-extrabold ${
              shortageOnly ? 'bg-[#FF2E4C] text-white' : 'bg-white text-[#111111]'
            }`}
          >
            Само с дефицит / забрана износ
          </button>
          <button
            onClick={() => setDec1Only((v) => !v)}
            className={`punk-btn px-3 py-1.5 text-xs font-extrabold ${
              dec1Only ? 'bg-[#FFE600] text-[#111111]' : 'bg-white text-[#111111]'
            }`}
          >
            Промяна на 1 декември
          </button>
          <button
            onClick={() => setReimb100((v) => !v)}
            className={`punk-btn px-3 py-1.5 text-xs font-extrabold ${
              reimb100 ? 'bg-[#00E5FF] text-[#111111]' : 'bg-white text-[#111111]'
            }`}
          >
            100% по НЗОК
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold">
          <label htmlFor="sort-select" className="uppercase opacity-70">
            Подреди:
          </label>
          <select
            id="sort-select"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="border-2 border-[#111111] bg-white px-2.5 py-1.5 font-bold"
          >
            <option value="relevance">Най-подходящи</option>
            <option value="savings_desc">Най-голямо спестяване с генерик</option>
            <option value="copay_asc">Най-ниско доплащане</option>
            <option value="price_asc">Най-ниска пределна цена</option>
          </select>
        </div>
      </section>

      {/* Results Info */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
        <p>
          {loading ? 'Търсим в официалния списък на НЗОК...' : `Намерени: ${total} лекарства (показани ${items.length})`}
        </p>
        {aliases.length > 0 && (
          <p className="text-xs font-mono-num bg-[#00E5FF]/30 border border-[#111111] px-2 py-0.5">
            Разпозната група: {aliases.slice(0, 5).join(', ')}
          </p>
        )}
      </div>

      {/* Results Grid */}
      {!loading && items.length === 0 ? (
        <div className="punk-card bg-white p-10 text-center space-y-3">
          <p className="text-xl font-extrabold">Няма намерени активни лекарства по тази заявка.</p>
          <p className="text-sm opacity-75">
            Пробвайте с активното вещество (напр. <em>Омепразол</em>, <em>Метформин</em>) или изчистете филтрите.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((drug) => {
            const hasSavings = drug.cheapest_alt && drug.cheapest_alt.savings_retail >= 1 && drug.cheapest_alt.id !== drug.id;
            return (
              <article
                key={drug.id}
                onClick={() => onSelectDrug(drug.id)}
                className="punk-card punk-card-hover p-4 bg-white flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-2">
                  {/* Top Badges */}
                  <div className="flex flex-wrap gap-1.5">
                    <span className="font-mono-num text-[11px] font-bold bg-[#111111] text-white px-2 py-0.5">
                      НЗОК {drug.reimb_pct}%
                    </span>
                    {drug.shortage && (
                      <span className="font-mono-num text-[11px] font-extrabold bg-[#FF2E4C] text-white px-2 py-0.5 flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3" /> ДЕФИЦИТ / ЗАБРАНА
                      </span>
                    )}
                    {drug.dec1_change && (
                      <span className="font-mono-num text-[11px] font-extrabold bg-[#FFE600] text-[#111111] border border-[#111111] px-2 py-0.5 flex items-center gap-1">
                        <TrendingUp className="w-3 h-3" />
                        {drug.dec1_change.type === 'delisted' ? 'ЗАЛИЧЕН 01.12' : 'ПРОМЯНА 01.12'}
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-lg font-extrabold leading-snug">{drug.name}</h3>
                    <p className="text-xs font-bold text-black/70">
                      INN: <span className="text-[#111111]">{drug.inn}</span> · {drug.strength} · {drug.pack_text || drug.pack_qty}
                    </p>
                    <p className="text-[11px] text-black/55 truncate mt-0.5">{drug.mah}</p>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t-2 border-black/15">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-[#F6F4EC] border border-[#111111] p-2">
                      <p className="text-[10px] font-bold uppercase opacity-70">Таван в аптека</p>
                      <p className="font-mono-num font-extrabold text-base">{fmtShortPrice(drug.ceiling_price)}</p>
                      {showBgn && (
                        <p className="font-mono-num text-[10px] opacity-70">{fmtPrice(drug.ceiling_price, true).split('(')[1]?.replace(')', '')}</p>
                      )}
                    </div>
                    <div className="bg-[#C8FF00]/45 border border-[#111111] p-2">
                      <p className="text-[10px] font-bold uppercase opacity-80">Доплащаш по НЗОК</p>
                      <p className="font-mono-num font-extrabold text-base">{fmtShortPrice(drug.patient_copay)}</p>
                      {showBgn && (
                        <p className="font-mono-num text-[10px] opacity-75">{fmtPrice(drug.patient_copay, true).split('(')[1]?.replace(')', '')}</p>
                      )}
                    </div>
                  </div>

                  {hasSavings && drug.cheapest_alt ? (
                    <div className="bg-[#C8FF00] border-2 border-[#111111] px-2.5 py-1.5 text-xs font-extrabold flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1 truncate">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        По-евтин: {drug.cheapest_alt.name}
                      </span>
                      <span className="font-mono-num shrink-0">-{fmtShortPrice(drug.cheapest_alt.savings_retail)}</span>
                    </div>
                  ) : (
                    <div className="text-xs font-bold text-black/60 flex items-center justify-between">
                      <span>{drug.exact_generic_count} варианта със същата доза</span>
                      <span className="underline text-[#111111]">Отвори рентген →</span>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
