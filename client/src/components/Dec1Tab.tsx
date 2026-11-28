import { useEffect, useState } from 'react';
import { CalendarClock, Trash2, TrendingUp, PlusCircle, ArrowRight } from 'lucide-react';
import { api, fmtPrice } from '../api';
import type { PriceChangeItem } from '../types';

interface Props {
  showBgn: boolean;
  onSelectDrug: (id: string) => void;
}

export function Dec1Tab({ showBgn, onSelectDrug }: Props) {
  const [filter, setFilter] = useState<'all' | 'delisted' | 'copay_up' | 'added'>('all');
  const [items, setItems] = useState<PriceChangeItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getPriceChanges(filter)
      .then((res) => {
        if (active) setItems(res.items);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filter]);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-br from-amber-50/90 via-white to-white border border-amber-200/80 shadow-xs p-6 sm:p-8 space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full bg-white border border-amber-200 text-amber-900 px-3 py-1 text-xs font-semibold">
          <CalendarClock className="w-3.5 h-3.5 text-amber-600" /> Сравнение НЗОК: 16.11.2026 → 01.12.2026
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
          Какво се променя от вторник, 1 декември?
        </h2>
        <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
          Автоматично сравнихме двата официални списъка на НЗОК. Тук виждаш предварително кои лекарства отпадат от
          реимбурсация, къде доплащането се увеличава и кои нови терапии се добавят.
        </p>
      </section>

      {/* Soft Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: 'Всички промени (36)' },
          { id: 'delisted', label: 'Отпадат от НЗОК (7)' },
          { id: 'copay_up', label: 'Поскъпващо доплащане' },
          { id: 'added', label: 'Новодобавени (26)' },
        ].map((btn) => (
          <button
            key={btn.id}
            onClick={() => setFilter(btn.id as typeof filter)}
            className={`soft-btn px-4 py-2 text-xs sm:text-sm font-semibold border ${
              filter === btn.id
                ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-500 font-medium">Сравняваме официалните списъци...</div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isDelisted = item.type === 'delisted';
            const isUp = item.type === 'copay_up' || item.type === 'price_up';
            const isAdded = item.type === 'added';
            return (
              <div
                key={`${item.id}-${item.type}`}
                className="soft-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {isDelisted && (
                      <span className="rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-2.5 py-0.5 inline-flex items-center gap-1">
                        <Trash2 className="w-3 h-3" /> Отпада от НЗОК (01.12)
                      </span>
                    )}
                    {isUp && (
                      <span className="rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold px-2.5 py-0.5 inline-flex items-center gap-1">
                        <TrendingUp className="w-3 h-3" /> По-високо доплащане
                      </span>
                    )}
                    {isAdded && (
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold px-2.5 py-0.5 inline-flex items-center gap-1">
                        <PlusCircle className="w-3 h-3" /> Нов продукт в НЗОК
                      </span>
                    )}
                    {!isDelisted && !isUp && !isAdded && (
                      <span className="rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-xs font-semibold px-2.5 py-0.5">
                        Корекция / поевтиняване
                      </span>
                    )}
                    <span className="text-xs text-slate-400 font-mono-num">НЗОК {item.reimb_pct}%</span>
                  </div>

                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {item.name}{' '}
                    <span className="font-normal text-slate-500 text-sm">
                      ({item.strength} · {item.pack_text})
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">Активно вещество: {item.inn}</p>
                </div>

                <div className="flex flex-wrap sm:flex-col items-end gap-2 shrink-0">
                  {isDelisted ? (
                    <div className="text-right">
                      <p className="text-xs font-semibold text-rose-700">Губи покритие от 01.12.2026</p>
                      <p className="text-xs font-mono-num text-slate-500">
                        Беше доплащане: {fmtPrice(item.old_copay, showBgn)}
                      </p>
                    </div>
                  ) : isAdded ? (
                    <div className="text-right">
                      <p className="text-xs text-slate-500">Нова пределна цена</p>
                      <p className="font-mono-num font-bold text-sm text-slate-900">
                        {fmtPrice(item.new_ceiling, showBgn)}
                      </p>
                      <p className="text-xs font-mono-num text-teal-700">
                        Доплащане: {fmtPrice(item.new_copay, showBgn)}
                      </p>
                    </div>
                  ) : (
                    <div className="text-right font-mono-num">
                      <p className="text-xs text-slate-500">
                        <span className="line-through">{fmtPrice(item.old_copay, showBgn)}</span> →{' '}
                        <strong className={isUp ? 'text-rose-700' : 'text-emerald-700'}>
                          {fmtPrice(item.new_copay, showBgn)}
                        </strong>
                      </p>
                      {item.copay_diff !== null && (
                        <p className={`text-sm font-bold ${item.copay_diff > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {item.copay_diff > 0
                            ? `+${item.copay_diff.toFixed(2)} € / кутия`
                            : `${item.copay_diff.toFixed(2)} € / кутия`}
                        </p>
                      )}
                    </div>
                  )}

                  {!isAdded && (
                    <button
                      onClick={() => onSelectDrug(item.id)}
                      className="soft-btn bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      Виж алтернативи <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
