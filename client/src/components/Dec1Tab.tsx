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
      <div className="punk-card bg-[#FFE600] text-[#111111] p-6 space-y-3">
        <div className="inline-flex items-center gap-2 bg-[#111111] text-[#FFE600] px-3 py-1 text-xs font-mono-num font-extrabold uppercase">
          <CalendarClock className="w-4 h-4" /> DIFF: НЗОК 16.11.2026 → 01.12.2026 (ВЛИЗА В СИЛА СЛЕД 3 ДНИ!)
        </div>
        <h2 className="text-2xl sm:text-4xl font-extrabold">
          Какво тихо изчезва или поскъпва във вторник, 1 декември?
        </h2>
        <p className="text-sm sm:text-base font-semibold max-w-3xl">
          Автоматично сравнихме двата официални Excel файла на НЗОК (активния от 16.11.2026 и новия от 01.12.2026).
          Пациентите обикновено разбират чак на гишето в аптеката, че лекарството им е заличено или доплащането е скочило.
          Ето пълния списък предварително.
        </p>
      </div>

      {/* Filter buttons */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: 'Всички промени (36)' },
          { id: 'delisted', label: '🚨 Заличени от НЗОК (7)' },
          { id: 'copay_up', label: '📈 Поскъпващо доплащане' },
          { id: 'added', label: '✨ Новодобавени в НЗОК (26)' },
        ].map((btn) => (
          <button
            key={btn.id}
            onClick={() => setFilter(btn.id as typeof filter)}
            className={`punk-btn px-4 py-2 text-xs sm:text-sm font-extrabold ${
              filter === btn.id ? 'bg-[#111111] text-[#C8FF00]' : 'bg-white text-[#111111]'
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 text-center font-bold">Сравняваме списъците на НЗОК...</div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isDelisted = item.type === 'delisted';
            const isUp = item.type === 'copay_up' || item.type === 'price_up';
            const isAdded = item.type === 'added';
            return (
              <div
                key={`${item.id}-${item.type}`}
                className={`punk-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isDelisted ? 'bg-[#FF2E4C]/10' : isUp ? 'bg-[#FFE600]/30' : isAdded ? 'bg-[#C8FF00]/25' : 'bg-white'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {isDelisted && (
                      <span className="bg-[#FF2E4C] text-white text-xs font-extrabold px-2 py-0.5 flex items-center gap-1">
                        <Trash2 className="w-3.5 h-3.5" /> ЗАЛИЧЕН ОТ 01.12.2026
                      </span>
                    )}
                    {isUp && (
                      <span className="bg-[#111111] text-[#FFE600] text-xs font-extrabold px-2 py-0.5 flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5" /> СКОК В ДОПЛАЩАНЕТО
                      </span>
                    )}
                    {isAdded && (
                      <span className="bg-[#C8FF00] text-[#111111] border border-[#111111] text-xs font-extrabold px-2 py-0.5 flex items-center gap-1">
                        <PlusCircle className="w-3.5 h-3.5" /> НОВ ПРОДУКТ В НЗОК
                      </span>
                    )}
                    {!isDelisted && !isUp && !isAdded && (
                      <span className="bg-[#00E5FF] text-[#111111] text-xs font-extrabold px-2 py-0.5">
                        ПОЕВТИНЯВАНЕ / КОРЕКЦИЯ
                      </span>
                    )}
                    <span className="font-mono-num text-xs opacity-65">НЗОК {item.reimb_pct}%</span>
                  </div>

                  <h3 className="text-lg font-extrabold">
                    {item.name} <span className="font-normal opacity-75">({item.strength} · {item.pack_text})</span>
                  </h3>
                  <p className="text-xs font-bold opacity-75">Активно вещество (INN): {item.inn}</p>
                </div>

                <div className="flex flex-wrap sm:flex-col items-end gap-2 shrink-0">
                  {isDelisted ? (
                    <div className="text-right">
                      <p className="text-xs font-bold text-[#FF2E4C]">Губи покритие от НЗОК</p>
                      <p className="text-xs font-mono-num opacity-75">
                        Беше: доплащане {fmtPrice(item.old_copay, showBgn)}
                      </p>
                    </div>
                  ) : isAdded ? (
                    <div className="text-right">
                      <p className="text-xs font-bold">Нова пределна цена:</p>
                      <p className="font-mono-num font-extrabold text-sm">{fmtPrice(item.new_ceiling, showBgn)}</p>
                      <p className="text-xs font-mono-num opacity-75">Доплащане: {fmtPrice(item.new_copay, showBgn)}</p>
                    </div>
                  ) : (
                    <div className="text-right font-mono-num">
                      <p className="text-xs opacity-70">
                        Доплащане: <span className="line-through">{fmtPrice(item.old_copay, showBgn)}</span> →{' '}
                        <strong className={isUp ? 'text-[#FF2E4C]' : 'text-green-800'}>
                          {fmtPrice(item.new_copay, showBgn)}
                        </strong>
                      </p>
                      {item.copay_diff !== null && (
                        <p className={`text-sm font-extrabold ${item.copay_diff > 0 ? 'text-[#FF2E4C]' : 'text-green-800'}`}>
                          {item.copay_diff > 0 ? `+${item.copay_diff.toFixed(2)} € / кутия` : `${item.copay_diff.toFixed(2)} € / кутия`}
                        </p>
                      )}
                    </div>
                  )}

                  {!isAdded && (
                    <button
                      onClick={() => onSelectDrug(item.id)}
                      className="punk-btn bg-white px-3 py-1.5 text-xs font-extrabold flex items-center gap-1"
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
