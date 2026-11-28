import { useEffect, useState } from 'react';
import { Flame, ArrowRight, Search } from 'lucide-react';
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
      <div className="punk-card bg-[#111111] text-white p-6 space-y-3">
        <div className="inline-flex items-center gap-2 bg-[#C8FF00] text-[#111111] px-3 py-1 text-xs font-extrabold uppercase">
          <Flame className="w-4 h-4" /> СТЕНА НА НАДЦЕНКИТЕ · 100% ИДЕНТИЧНА МОЛЕКУЛА И ДОЗА
        </div>
        <h2 className="text-2xl sm:text-4xl font-extrabold">
          Защо плащаш до 6.48× повече за същото хапче?
        </h2>
        <p className="text-sm sm:text-base text-white/80 max-w-3xl">
          Всички двойки по-долу са изчислени директно от официалния Позитивен лекарствен списък на НЗОК (16.11.2026 г.) —
          сравняваме <strong>само продукти с абсолютно еднакво активно вещество (INN), еднаква доза и еднаква форма</strong>,
          нормирани за цена на 1 таблетка/капсула.
        </p>

        <div className="relative max-w-md pt-2">
          <Search className="w-4 h-4 text-[#111111] absolute left-3 top-1/2 translate-y-[-25%]" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Филтрирай по молекула или име (напр. Escitalopram)..."
            className="w-full bg-white text-[#111111] font-bold text-sm pl-9 pr-3 py-2.5 border-2 border-[#C8FF00]"
          />
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center font-bold">Изчисляваме разликите в цените...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {items.map((r, idx) => {
            const cheapWidthPct = Math.max(10, Math.round((1 / r.markup_ratio) * 100));
            const yearlySavings = r.retail_savings_eur * 12;
            return (
              <div key={`${r.expensive.id}-${r.cheapest.id}`} className="punk-card bg-white p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono-num text-xs font-bold uppercase text-black/60">
                      #{idx + 1} · {r.inn} · {r.strength}
                    </p>
                    <p className="text-xs text-black/55">{r.form} · {r.alternatives_count} варианта в НЗОК</p>
                  </div>
                  <span className="bg-[#FF2E4C] text-white font-mono-num font-extrabold text-lg px-3 py-1 border-2 border-[#111111] shrink-0">
                    {r.markup_ratio}×
                  </span>
                </div>

                {/* Visual Bar Comparison */}
                <div className="space-y-3">
                  {/* Expensive */}
                  <div
                    onClick={() => onSelectDrug(r.expensive.id)}
                    className="cursor-pointer group"
                  >
                    <div className="flex justify-between text-sm font-extrabold">
                      <span className="group-hover:underline">💸 {r.expensive.name} (x{r.expensive.pack_qty})</span>
                      <span className="font-mono-num text-[#FF2E4C]">{fmtPrice(r.expensive.ceiling_price, showBgn)}</span>
                    </div>
                    <div className="w-full h-5 bg-[#FF2E4C] border-2 border-[#111111] mt-1 flex items-center px-2">
                      <span className="text-[10px] font-mono-num font-bold text-white truncate">
                        {r.expensive.price_per_unit.toFixed(3)} € / бр. · {r.expensive.mah}
                      </span>
                    </div>
                  </div>

                  {/* Cheapest */}
                  <div
                    onClick={() => onSelectDrug(r.cheapest.id)}
                    className="cursor-pointer group"
                  >
                    <div className="flex justify-between text-sm font-extrabold">
                      <span className="group-hover:underline">✅ {r.cheapest.name} (x{r.cheapest.pack_qty})</span>
                      <span className="font-mono-num text-[#111111]">{fmtPrice(r.cheapest.ceiling_price, showBgn)}</span>
                    </div>
                    <div className="w-full h-5 bg-black/10 border-2 border-[#111111] mt-1 relative overflow-hidden">
                      <div
                        className="h-full bg-[#C8FF00] border-r-2 border-[#111111]"
                        style={{ width: `${cheapWidthPct}%` }}
                      />
                      <span className="absolute inset-0 flex items-center px-2 text-[10px] font-mono-num font-extrabold text-[#111111] truncate">
                        {r.cheapest.price_per_unit.toFixed(3)} € / бр. · {r.cheapest.mah}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t-2 border-black/15">
                  <div className="text-xs font-bold">
                    <span className="bg-[#C8FF00] border border-[#111111] px-2 py-0.5 font-mono-num font-extrabold">
                      Спестяваш {fmtShortPrice(r.retail_savings_eur)} / кутия
                    </span>{' '}
                    <span className="opacity-75 font-mono-num">
                      (≈ {fmtPrice(yearlySavings, showBgn)} / год.)
                    </span>
                  </div>
                  <button
                    onClick={() => onSelectDrug(r.expensive.id)}
                    className="text-xs font-extrabold underline flex items-center gap-1 cursor-pointer"
                  >
                    Виж всички алтернативи <ArrowRight className="w-3.5 h-3.5" />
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
