import { useEffect, useState } from 'react';
import { Scale, ArrowRight, Search } from 'lucide-react';
import { api, fmtPrice, fmtShortPrice } from '../api';
import type { RipoffPair } from '../types';

interface Props {
  showBgn: boolean;
  onSelectDrug: (id: string) => void;
}

export function RipoffsTab({ showBgn, onSelectDrug }: Props) {
  const [items, setItems] = useState<RipoffPair[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getRipoffs(q)
      .then((res) => {
        if (active) setItems(res.items);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [q]);

  return (
    <div className="space-y-6">
      {/* Calm Explanatory Header */}
      <section className="rounded-3xl bg-white border border-slate-200/90 shadow-xs p-6 sm:p-8 space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-1 text-xs font-semibold">
          <Scale className="w-3.5 h-3.5" /> Сравнение на идентична молекула и доза (НЗОК 16.11.2026)
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
          Къде плащаш най-много само за марката?
        </h2>
        <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
          Всяка карта сравнява <strong>най-скъпото</strong> и <strong>най-евтиното</strong> лекарство с абсолютно
          същото активно вещество (INN), доза и форма, нормирано за 1 таблетка/капсула. Кликни на лекарство, за да
          видиш всички междинни варианти.
        </p>

        <div className="relative max-w-md pt-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Филтрирай по молекула или име (напр. Escitalopram)..."
            className="w-full rounded-xl bg-slate-50 focus:bg-white text-slate-900 text-sm pl-10 pr-4 py-2.5 border border-slate-200 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none transition"
          />
        </div>
      </section>

      {loading ? (
        <div className="py-12 text-center text-slate-500 font-medium">Изчисляваме ценовите разлики...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {items.map((r, idx) => {
            const cheapWidthPct = Math.max(12, Math.round((1 / r.markup_ratio) * 100));
            const yearlySavings = r.retail_savings_eur * 12;
            return (
              <div key={`${r.expensive.id}-${r.cheapest.id}`} className="soft-card p-6 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-teal-700 flex flex-wrap items-center gap-1.5">
                      <span>#{idx + 1} · {r.inn} · {r.strength}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] ${
                          r.is_otc ? 'bg-teal-50 text-teal-800 border border-teal-200' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {r.is_otc ? 'Без рецепта' : 'По НЗОК'}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {r.form} · {r.alternatives_count} варианта
                    </p>
                  </div>
                  <span className="rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-mono-num font-bold text-base px-3 py-1 shrink-0">
                    {r.markup_ratio}×
                  </span>
                </div>

                {/* Soft Progress Comparison */}
                <div className="space-y-3">
                  <div onClick={() => onSelectDrug(r.expensive.id)} className="cursor-pointer group space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="font-semibold text-slate-800 group-hover:text-teal-700 transition">
                        {r.expensive.name}{' '}
                        <span className="text-slate-400 font-normal">(x{r.expensive.pack_qty})</span>
                      </span>
                      <span className="font-mono-num font-bold text-rose-700">
                        {fmtPrice(r.expensive.ceiling_price, showBgn)}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-rose-100 overflow-hidden">
                      <div className="h-full w-full rounded-full bg-rose-400" />
                    </div>
                    <p className="text-[11px] font-mono-num text-slate-400 truncate">
                      {r.expensive.price_per_unit.toFixed(3)} € / бр. · {r.expensive.mah}
                    </p>
                  </div>

                  <div onClick={() => onSelectDrug(r.cheapest.id)} className="cursor-pointer group space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="font-semibold text-slate-900 group-hover:text-teal-700 transition">
                        {r.cheapest.name}{' '}
                        <span className="text-slate-400 font-normal">(x{r.cheapest.pack_qty})</span>
                      </span>
                      <span className="font-mono-num font-bold text-emerald-700">
                        {fmtPrice(r.cheapest.ceiling_price, showBgn)}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${cheapWidthPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] font-mono-num text-slate-400 truncate">
                      {r.cheapest.price_per_unit.toFixed(3)} € / бр. · {r.cheapest.mah}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <div className="text-xs flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 px-2.5 py-0.5 font-mono-num font-semibold">
                      Спестяваш {fmtShortPrice(r.retail_savings_eur)} / кутия
                    </span>
                    <span className="text-slate-500 font-mono-num">
                      ≈ {fmtPrice(yearlySavings, showBgn)} / год.
                    </span>
                  </div>
                  <button
                    onClick={() => onSelectDrug(r.expensive.id)}
                    className="text-xs font-semibold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    Всички варианти <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
