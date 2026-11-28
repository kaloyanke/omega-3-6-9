import { useEffect, useState } from 'react';
import { X, AlertTriangle, ArrowDownCircle, ShieldAlert, MapPin, Calculator, FileWarning, CheckCircle2 } from 'lucide-react';
import { api, fmtPrice, fmtShortPrice, BGN_RATE } from '../api';
import type { Drug, DrugDetailResponse } from '../types';

interface Props {
  drugId: string | null;
  showBgn: boolean;
  onClose: () => void;
  onSelectDrug: (id: string) => void;
  onOpenChecker: (drug: Drug, mode: 'overcharge' | 'shortage' | 'delisting') => void;
  onOpenMapWithDrug: (drug: Drug) => void;
}

export function DrugModal({ drugId, showBgn, onClose, onSelectDrug, onOpenChecker, onOpenMapWithDrug }: Props) {
  const [data, setData] = useState<DrugDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!drugId) return;
    let active = true;
    setLoading(true);
    setErr('');
    api
      .getDrugDetail(drugId)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((e) => {
        if (active) setErr(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [drugId]);

  if (!drugId) return null;

  const d = data?.drug;
  const cheapest = data?.exact_alternatives?.[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="punk-card w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#F6F4EC] relative">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 bg-[#111111] text-white px-5 py-4 border-b-3 border-[#111111]">
          <div className="min-w-0">
            <p className="text-xs font-mono-num uppercase tracking-widest text-[#C8FF00]">
              РЕНТГЕН НА ЛЕКАРСТВО · НЗОК ПЛС 16.11.2026
            </p>
            <h2 className="text-xl sm:text-2xl font-bold truncate">
              {d ? `${d.name} (${d.strength})` : 'Зареждане...'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Затвори"
            className="punk-btn bg-[#FF2E4C] text-white p-2 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {loading && <div className="py-16 text-center font-bold text-lg">Зареждаме официалните данни...</div>}
          {err && <div className="punk-card bg-[#FF2E4C] text-white p-4 font-bold">{err}</div>}

          {!loading && d && data && (
            <>
              {/* Shortage Banner */}
              {d.shortage && (
                <div className="punk-card bg-[#FF2E4C] text-white p-4 space-y-2">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="w-7 h-7 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-mono-num text-xs uppercase tracking-wider bg-black/30 inline-block px-2 py-0.5 mb-1">
                        {d.shortage.order_ref}
                      </p>
                      <h3 className="text-lg font-extrabold">{d.shortage.status_bg}</h3>
                      <p className="text-sm opacity-95 mt-1">{d.shortage.reason}</p>
                      <p className="text-xs font-mono-num mt-2 bg-black/25 inline-block px-2 py-1">
                        Засегнати области: {d.shortage.regions_affected_pct}% · {d.shortage.pharmacies_affected}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Dec 1 Change Banner */}
              {d.dec1_change && (
                <div className="punk-card bg-[#FFE600] text-[#111111] p-4 flex items-start gap-3">
                  <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-extrabold uppercase text-sm">
                      ПРОМЯНА ОТ 1 ДЕКЕМВРИ 2026 (СЛЕД 3 ДНИ!)
                    </p>
                    {d.dec1_change.type === 'delisted' ? (
                      <p className="text-sm mt-1 font-semibold">
                        Този продукт се <strong>ЗАЛИЧАВА от НЗОК</strong> на 01.12.2026 г. Проверете активните генерични
                        алтернативи по-долу и говорете с лекаря си навреме!
                      </p>
                    ) : (
                      <p className="text-sm mt-1 font-semibold">
                        Доплащането на пациента се променя от{' '}
                        <span className="font-mono-num underline">{fmtPrice(d.dec1_change.old_copay, showBgn)}</span> на{' '}
                        <span className="font-mono-num bg-[#FF2E4C] text-white px-1.5 py-0.5">
                          {fmtPrice(d.dec1_change.new_copay, showBgn)}
                        </span>
                        .
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Core Official Numbers */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="punk-card p-4 bg-white">
                  <p className="text-xs font-bold uppercase opacity-70">Законов таван (чл. 261а ЗЛПХМ)</p>
                  <p className="text-2xl sm:text-3xl font-extrabold font-mono-num mt-1">
                    {fmtShortPrice(d.ceiling_price)}
                  </p>
                  {showBgn && (
                    <p className="text-xs font-mono-num opacity-75">
                      ≈ {(d.ceiling_price * BGN_RATE).toFixed(2)} лв. · макс. цена в аптека
                    </p>
                  )}
                </div>

                <div className="punk-card p-4 bg-[#00E5FF]/25">
                  <p className="text-xs font-bold uppercase opacity-80">НЗОК заплаща ({d.reimb_pct}%)</p>
                  <p className="text-2xl sm:text-3xl font-extrabold font-mono-num mt-1">
                    {fmtShortPrice(d.nhif_pays)}
                  </p>
                  {showBgn && (
                    <p className="text-xs font-mono-num opacity-75">≈ {(d.nhif_pays * BGN_RATE).toFixed(2)} лв.</p>
                  )}
                </div>

                <div className="punk-card p-4 bg-[#C8FF00]">
                  <p className="text-xs font-bold uppercase">Твоето макс. доплащане</p>
                  <p className="text-2xl sm:text-3xl font-extrabold font-mono-num mt-1">
                    {fmtShortPrice(d.patient_copay)}
                  </p>
                  {showBgn && (
                    <p className="text-xs font-mono-num font-semibold">
                      ≈ {(d.patient_copay * BGN_RATE).toFixed(2)} лв. с рецепта по НЗОК
                    </p>
                  )}
                </div>
              </div>

              {/* Metadata */}
              <div className="punk-card p-4 bg-white grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="font-bold opacity-70">Активно вещество (INN): </span>
                  <span className="font-extrabold">{d.inn}</span>
                </div>
                <div>
                  <span className="font-bold opacity-70">Форма и опаковка: </span>
                  <span>
                    {d.form} · {d.pack_text || d.pack_qty}
                  </span>
                </div>
                <div>
                  <span className="font-bold opacity-70">Производител / ПРУ: </span>
                  <span>{d.mah || '—'}</span>
                </div>
                <div>
                  <span className="font-bold opacity-70">НЗОК код / ATC: </span>
                  <span className="font-mono-num font-bold">
                    {d.nhif_code || '—'} · {d.atc}
                  </span>
                </div>
                {d.icd_codes && (
                  <div className="sm:col-span-2">
                    <span className="font-bold opacity-70">МКБ диагнози: </span>
                    <span className="font-mono-num text-xs bg-black/5 px-1.5 py-0.5">{d.icd_codes}</span>
                  </div>
                )}
              </div>

              {/* Action Weapons */}
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => {
                    onClose();
                    onOpenChecker(d, 'overcharge');
                  }}
                  className="punk-btn bg-[#FFE600] text-[#111111] px-4 py-2.5 font-bold text-sm flex items-center gap-2"
                >
                  <Calculator className="w-4 h-4" />
                  Провери касов бон / надценка
                </button>
                <button
                  onClick={() => {
                    onClose();
                    onOpenChecker(d, d.dec1_change?.type === 'delisted' ? 'delisting' : 'shortage');
                  }}
                  className="punk-btn bg-[#FF2E4C] text-white px-4 py-2.5 font-bold text-sm flex items-center gap-2"
                >
                  <FileWarning className="w-4 h-4" />
                  Генерирай официален сигнал (ИАЛ / КЗП)
                </button>
                <button
                  onClick={() => {
                    onClose();
                    onOpenMapWithDrug(d);
                  }}
                  className="punk-btn bg-[#111111] text-[#C8FF00] px-4 py-2.5 font-bold text-sm flex items-center gap-2"
                >
                  <MapPin className="w-4 h-4" />
                  Намери най-близка / най-евтина аптека
                </button>
              </div>

              {/* Same-Molecule Exact Generic Alternatives */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold flex items-center gap-2">
                    <ArrowDownCircle className="w-5 h-5" />
                    Същата молекула ({d.inn} · {d.strength}) — {data.exact_alternatives.length} варианта
                  </h3>
                  {cheapest && cheapest.id !== d.id && d.cheapest_alt && d.cheapest_alt.savings_retail > 0.5 && (
                    <span className="bg-[#C8FF00] border-2 border-[#111111] px-3 py-1 font-mono-num font-extrabold text-xs">
                      СПЕСТЯВАШ ДО {fmtPrice(d.cheapest_alt.savings_retail, showBgn)} / КУТИЯ
                    </span>
                  )}
                </div>

                {data.exact_alternatives.length <= 1 ? (
                  <div className="punk-card p-4 bg-white text-sm">
                    Няма друг регистриран продукт в ПЛС със същата точна доза ({d.strength}) и форма. Вижте другите дозировки по-долу, ако има.
                  </div>
                ) : (
                  <div className="punk-card overflow-x-auto bg-white">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className="bg-[#111111] text-white text-xs uppercase">
                          <th className="p-3">Търговско име</th>
                          <th className="p-3">Опаковка</th>
                          <th className="p-3">Пределна цена</th>
                          <th className="p-3">Доплащане</th>
                          <th className="p-3">Цена / бр.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.exact_alternatives.map((alt, i) => {
                          const isCurrent = alt.id === d.id;
                          const isBest = i === 0;
                          return (
                            <tr
                              key={alt.id}
                              onClick={() => !isCurrent && onSelectDrug(alt.id)}
                              className={`border-t-2 border-[#111111] ${
                                isCurrent
                                  ? 'bg-[#FFE600]/40 font-bold'
                                  : isBest
                                  ? 'bg-[#C8FF00]/35 hover:bg-[#C8FF00]/60 cursor-pointer'
                                  : 'hover:bg-black/5 cursor-pointer'
                              }`}
                            >
                              <td className="p-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-bold">{alt.name}</span>
                                  {isBest && (
                                    <span className="bg-[#C8FF00] border border-[#111111] text-[10px] font-extrabold px-1.5 py-0.5 uppercase">
                                      НАЙ-ЕВТИН
                                    </span>
                                  )}
                                  {isCurrent && (
                                    <span className="bg-[#111111] text-white text-[10px] font-bold px-1.5 py-0.5 uppercase">
                                      ИЗБРАН
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs opacity-70 truncate max-w-[240px]">{alt.mah}</div>
                              </td>
                              <td className="p-3 font-mono-num">{alt.pack_text || alt.pack_qty}</td>
                              <td className="p-3 font-mono-num font-bold">{fmtPrice(alt.ceiling_price, showBgn)}</td>
                              <td className="p-3 font-mono-num font-bold">{fmtPrice(alt.patient_copay, showBgn)}</td>
                              <td className="p-3 font-mono-num text-xs">
                                {alt.price_per_unit != null ? `${alt.price_per_unit.toFixed(3)} €` : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {data.other_inn_alternatives.length > 0 && (
                  <details className="punk-card bg-white p-3">
                    <summary className="cursor-pointer font-bold text-sm">
                      Други дозировки / форми на {d.inn} ({data.other_inn_alternatives.length})
                    </summary>
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {data.other_inn_alternatives.map((o) => (
                        <button
                          key={o.id}
                          onClick={() => onSelectDrug(o.id)}
                          className="text-left border-2 border-[#111111] p-2.5 hover:bg-[#C8FF00]/30 transition"
                        >
                          <div className="font-bold text-sm">
                            {o.name} · <span className="font-mono-num">{o.strength}</span>
                          </div>
                          <div className="text-xs opacity-75">
                            {o.pack_text} · таван {fmtShortPrice(o.ceiling_price)} · доплащане {fmtShortPrice(o.patient_copay)}
                          </div>
                        </button>
                      ))}
                    </div>
                  </details>
                )}
              </div>

              {/* Live Pharmacy Sightings for this Drug */}
              {data.sightings.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-extrabold text-sm uppercase flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Последни сигнали от аптеки в Бургас
                  </h4>
                  <div className="space-y-2">
                    {data.sightings.map((s) => (
                      <div key={s.id} className="punk-card p-3 bg-white flex flex-wrap justify-between gap-2 text-sm">
                        <div>
                          <span className="font-bold">{s.pharmacy_name}</span>{' '}
                          <span className="opacity-70">({s.pharmacy_address})</span>
                          {s.note && <p className="text-xs opacity-80 mt-0.5">{s.note}</p>}
                        </div>
                        <span
                          className={`px-2 py-0.5 text-xs font-extrabold border-2 border-[#111111] self-start ${
                            s.status === 'in_stock'
                              ? 'bg-[#C8FF00]'
                              : s.status === 'overcharged'
                              ? 'bg-[#FFE600]'
                              : 'bg-[#FF2E4C] text-white'
                          }`}
                        >
                          {s.status === 'in_stock'
                            ? 'НАЛИЧНО'
                            : s.status === 'overcharged'
                            ? `НАДЦЕНКА (${fmtShortPrice(s.reported_price_eur)})`
                            : 'НЯМА ГО'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
