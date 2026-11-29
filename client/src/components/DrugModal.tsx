import { useEffect, useState } from 'react';
import {
  X,
  AlertTriangle,
  Sparkles,
  AlertCircle,
  MapPin,
  ReceiptText,
  FileText,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { api, fmtPrice, fmtShortPrice, BGN_RATE, pharmacySearchLinks, cleanPharmacyQuery } from '../api';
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
    if (!drugId) {
      setData(null);
      setErr('');
      setLoading(false);
      return;
    }
    let active = true;
    setData(null);
    setLoading(true);
    setErr('');
    api
      .getDrugDetail(drugId)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((e) => {
        if (active) setErr(e.message || 'Грешка при зареждане.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [drugId]);

  useEffect(() => {
    if (!drugId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [drugId, onClose]);

  if (!drugId) return null;

  const d = data?.drug && data.drug.id === drugId ? data.drug : null;
  const cheapest = d ? data?.exact_alternatives?.[0] : undefined;
  const variants = d ? data?.same_brand_variants || [] : [];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drug-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white border border-slate-200 shadow-2xl relative">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <p className="text-xs font-medium text-teal-700">
              {d
                ? d.is_otc
                  ? 'Без рецепта · Държавен ценови регистър (НСЦРЛП, 02.11.2026)'
                  : 'По рецепта · Официален списък на НЗОК (16.11.2026)'
                : 'Официален регистър'}
            </p>
            <h2 id="drug-modal-title" className="font-display text-xl sm:text-2xl font-bold text-slate-900 truncate">
              {d ? `${d.name}${d.strength ? ` (${d.strength})` : ''}` : 'Зареждане...'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Затвори"
            className="soft-btn p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {loading && <div className="py-16 text-center text-slate-500 font-medium">Зареждаме официалните данни...</div>}
          {err && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 p-4 text-sm font-medium">
              {err}
            </div>
          )}

          {!loading && !err && d && data && (
            <>
              {/* Unified Dosage / Pack Switcher */}
              {variants.length > 1 && (
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-600">
                    Избери дозировка / опаковка на {d.name} ({variants.length} варианта):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {variants.map((v) => {
                      const active = v.id === d.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => !active && onSelectDrug(v.id)}
                          className={`soft-btn px-3 py-1.5 text-xs font-mono-num font-semibold border ${
                            active
                              ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-teal-400'
                          }`}
                        >
                          {v.strength || v.form} {v.pack_text ? `· ${v.pack_text}` : ''} · {fmtShortPrice(v.ceiling_price)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Shortage Callout */}
              {d.shortage && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-rose-700">{d.shortage.order_ref}</p>
                    <h3 className="text-sm sm:text-base font-bold text-rose-950">{d.shortage.status_bg}</h3>
                    <p className="text-xs sm:text-sm text-rose-900/80">{d.shortage.reason}</p>
                    <p className="text-xs font-mono-num text-rose-800 pt-1">
                      Засегнати области: {d.shortage.regions_affected_pct}% · {d.shortage.pharmacies_affected}
                    </p>
                  </div>
                </div>
              )}

              {/* Dec 1 Callout */}
              {d.dec1_change && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-amber-950">Промяна от 1 декември 2026 г.</p>
                    {d.dec1_change.type === 'delisted' ? (
                      <p className="text-xs sm:text-sm text-amber-900">
                        Този продукт се <strong>заличава от НЗОК</strong> на 01.12.2026 г. Проверете активните
                        алтернативи по-долу и се консултирайте с лекаря си навреме.
                      </p>
                    ) : (
                      <p className="text-xs sm:text-sm text-amber-900">
                        Доплащането на пациента се променя от{' '}
                        <span className="font-mono-num font-semibold">{fmtPrice(d.dec1_change.old_copay, showBgn)}</span>{' '}
                        на{' '}
                        <span
                          className={`font-mono-num font-bold ${
                            d.dec1_change.type === 'copay_down' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {fmtPrice(d.dec1_change.new_copay, showBgn)}
                        </span>
                        .
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Price Summary Cards (tailored for OTC vs NHIF) */}
              {d.is_otc ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-teal-50 border border-teal-200 p-4">
                    <p className="text-xs font-medium text-teal-800">Макс. продажна цена по закон (НСЦРЛП)</p>
                    <p className="text-2xl font-bold font-mono-num text-teal-950 mt-1">
                      {fmtShortPrice(d.ceiling_price)}
                    </p>
                    {showBgn && (
                      <p className="text-xs font-mono-num text-teal-800/80 mt-0.5">
                        ≈ {(d.ceiling_price * BGN_RATE).toFixed(2)} лв. · аптеката няма право да иска повече
                      </p>
                    )}
                  </div>
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
                    <p className="text-xs font-medium text-slate-500">Цена на 1 единица / опаковка</p>
                    <p className="text-2xl font-bold font-mono-num text-slate-900 mt-1">
                      {d.price_per_unit != null ? `${d.price_per_unit.toFixed(2)} € / бр.` : '—'}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Опаковка: {d.pack_text || d.pack_qty || '—'} · Без лекарско предписание
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
                    <p className="text-xs font-medium text-slate-500">Законов таван (чл. 261а)</p>
                    <p className="text-2xl font-bold font-mono-num text-slate-900 mt-1">
                      {fmtShortPrice(d.ceiling_price)}
                    </p>
                    {showBgn && (
                      <p className="text-xs font-mono-num text-slate-500 mt-0.5">
                        ≈ {(d.ceiling_price * BGN_RATE).toFixed(2)} лв. · макс. цена
                      </p>
                    )}
                  </div>

                  <div className="rounded-2xl bg-sky-50/70 border border-sky-200/80 p-4">
                    <p className="text-xs font-medium text-sky-800">НЗОК покрива ({d.reimb_pct}%)</p>
                    <p className="text-2xl font-bold font-mono-num text-sky-950 mt-1">
                      {fmtShortPrice(d.nhif_pays)}
                    </p>
                    {showBgn && (
                      <p className="text-xs font-mono-num text-sky-700/80 mt-0.5">
                        ≈ {(d.nhif_pays * BGN_RATE).toFixed(2)} лв.
                      </p>
                    )}
                  </div>

                  <div className="rounded-2xl bg-teal-50 border border-teal-200 p-4">
                    <p className="text-xs font-medium text-teal-800">Твоето макс. доплащане</p>
                    <p className="text-2xl font-bold font-mono-num text-teal-950 mt-1">
                      {fmtShortPrice(d.patient_copay)}
                    </p>
                    {showBgn && (
                      <p className="text-xs font-mono-num text-teal-800/80 mt-0.5">
                        ≈ {(d.patient_copay * BGN_RATE).toFixed(2)} лв. с рецепта
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Product Specs */}
              <div className="rounded-2xl bg-slate-50/70 border border-slate-200/80 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-slate-500">Активно вещество (INN): </span>
                  <span className="font-semibold text-slate-900">{d.inn}</span>
                </div>
                <div>
                  <span className="text-slate-500">Форма и опаковка: </span>
                  <span className="text-slate-800">
                    {d.form} {d.pack_text ? `· ${d.pack_text}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Производител / ПРУ: </span>
                  <span className="text-slate-800">{d.mah || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500">{d.is_otc ? 'Нац. номер: ' : 'НЗОК код / ATC: '}</span>
                  <span className="font-mono-num font-medium text-slate-800">
                    {d.is_otc ? d.national_number || '—' : `${d.nhif_code || '—'} · ${d.atc}`}
                  </span>
                </div>
              </div>

              {/* Action Buttons + Live Online Chain Check */}
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2.5">
                  <button
                    onClick={() => {
                      onClose();
                      onOpenMapWithDrug(d);
                    }}
                    className="soft-btn bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 font-semibold text-sm flex items-center gap-2 shadow-xs"
                  >
                    <MapPin className="w-4 h-4" />
                    Аптеки в Бургас (карта + сигнали)
                  </button>
                  <button
                    onClick={() => {
                      onClose();
                      onOpenChecker(d, 'overcharge');
                    }}
                    className="soft-btn bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-4 py-2.5 font-semibold text-sm flex items-center gap-2"
                  >
                    <ReceiptText className="w-4 h-4 text-amber-600" />
                    Провери касов бон
                  </button>
                  <button
                    onClick={() => {
                      onClose();
                      onOpenChecker(d, d.dec1_change?.type === 'delisted' ? 'delisting' : 'shortage');
                    }}
                    className="soft-btn bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 px-4 py-2.5 font-semibold text-sm flex items-center gap-2"
                  >
                    <FileText className="w-4 h-4" />
                    Подай сигнал
                  </button>
                </div>

                {/* Live Online Pharmacy Price & Stock Check Links (clean query without manufacturer suffix) */}
                <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-3.5 space-y-2 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {d.is_otc ? (
                        <>
                          Провери жива цена и наличност за{' '}
                          <strong className="text-slate-900">„{cleanPharmacyQuery(d.name, d.strength, d.inn)}“</strong>:
                        </>
                      ) : (
                        <>
                          Провери информация за{' '}
                          <strong className="text-slate-900">„{cleanPharmacyQuery(d.name, d.strength, d.inn)}“</strong>{' '}
                          (по рецепта се продава само на място в аптека):
                        </>
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {pharmacySearchLinks(d.name, d.strength, d.inn).map((link) => (
                      <a
                        key={link.label}
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg bg-white hover:bg-teal-50 text-slate-700 hover:text-teal-800 border border-slate-200 hover:border-teal-300 px-2.5 py-1.5 font-semibold inline-flex items-center gap-1 transition"
                      >
                        {link.label} <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>

              {/* Exact-Molecule Generic Alternatives Table */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    Същата молекула и доза ({d.inn}{d.strength ? ` · ${d.strength}` : ''}) — {data.exact_alternatives.length} варианта
                  </h3>
                  {cheapest && cheapest.id !== d.id && d.cheapest_alt && d.cheapest_alt.savings_retail > 0.5 && (
                    <span className="rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-1 font-mono-num font-semibold text-xs">
                      Спестяваш до {fmtPrice(d.cheapest_alt.savings_retail, showBgn)} / кутия
                    </span>
                  )}
                </div>

                {data.exact_alternatives.length <= 1 ? (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-600">
                    Няма друг регистриран продукт в този регистър със същата точна доза и форма.
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 overflow-x-auto bg-white">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className="bg-slate-50 text-slate-500 text-xs font-semibold border-b border-slate-200">
                          <th className="px-4 py-3">Лекарство</th>
                          <th className="px-4 py-3">Опаковка</th>
                          <th className="px-4 py-3">Макс. цена</th>
                          {!d.is_otc && <th className="px-4 py-3">Доплащане</th>}
                          <th className="px-4 py-3">Цена / бр.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.exact_alternatives.map((alt, i) => {
                          const isCurrent = alt.id === d.id;
                          const isBest = i === 0;
                          return (
                            <tr
                              key={alt.id}
                              onClick={() => !isCurrent && onSelectDrug(alt.id)}
                              className={
                                isCurrent
                                  ? 'bg-teal-50/70 font-semibold'
                                  : isBest
                                  ? 'bg-emerald-50/50 hover:bg-emerald-50 cursor-pointer'
                                  : 'hover:bg-slate-50 cursor-pointer'
                              }
                            >
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-slate-900">{alt.name}</span>
                                  {isBest && (
                                    <span className="rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-semibold px-2 py-0.5">
                                      Най-евтин
                                    </span>
                                  )}
                                  {isCurrent && (
                                    <span className="rounded-full bg-teal-700 text-white text-[10px] font-semibold px-2 py-0.5">
                                      Избран
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-500 truncate max-w-[240px]">{alt.mah}</div>
                              </td>
                              <td className="px-4 py-3 font-mono-num text-slate-600">{alt.pack_text || alt.pack_qty}</td>
                              <td className="px-4 py-3 font-mono-num font-semibold text-slate-900">
                                {fmtPrice(alt.ceiling_price, showBgn)}
                              </td>
                              {!d.is_otc && (
                                <td className="px-4 py-3 font-mono-num font-semibold text-teal-700">
                                  {fmtPrice(alt.patient_copay, showBgn)}
                                </td>
                              )}
                              <td className="px-4 py-3 font-mono-num text-xs text-slate-500">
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
                  <details className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
                    <summary className="cursor-pointer font-semibold text-sm text-slate-700">
                      Други дозировки / форми на {d.inn} ({data.other_inn_alternatives.length})
                    </summary>
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {data.other_inn_alternatives.map((o) => (
                        <button
                          key={o.id}
                          onClick={() => onSelectDrug(o.id)}
                          className="text-left rounded-xl bg-white border border-slate-200 p-3 hover:border-teal-400 transition cursor-pointer"
                        >
                          <div className="font-semibold text-sm text-slate-900">
                            {o.name} · <span className="font-mono-num text-slate-600">{o.strength}</span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {o.pack_text} · макс. {fmtShortPrice(o.ceiling_price)}
                          </div>
                        </button>
                      ))}
                    </div>
                  </details>
                )}
              </div>

              {data.sightings.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="font-semibold text-sm text-slate-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-teal-600" /> Последни потвърдени сигнали от аптеки в Бургас
                  </h4>
                  <div className="space-y-2">
                    {data.sightings.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-xl border border-slate-200 p-3 bg-slate-50/60 flex flex-wrap justify-between gap-2 text-sm"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{s.pharmacy_name}</span>{' '}
                          <span className="text-slate-500">({s.pharmacy_address})</span>
                          {s.note && <p className="text-xs text-slate-500 mt-0.5">{s.note}</p>}
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold self-start ${
                            s.status === 'in_stock'
                              ? 'bg-emerald-100 text-emerald-800'
                              : s.status === 'overcharged'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {s.status === 'in_stock'
                            ? s.reported_price_eur
                              ? `Налично · ${fmtShortPrice(s.reported_price_eur)}`
                              : 'Налично'
                            : s.status === 'overcharged'
                            ? `Надценка (${fmtShortPrice(s.reported_price_eur)})`
                            : 'Няма го'}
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
