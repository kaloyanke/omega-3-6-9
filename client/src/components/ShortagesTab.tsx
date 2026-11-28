import { useEffect, useState } from 'react';
import { AlertCircle, FileText, ExternalLink } from 'lucide-react';
import { api, fmtShortPrice } from '../api';
import type { ShortageGroup, Drug } from '../types';

interface Props {
  onSelectDrug: (id: string) => void;
  onReportShortage: (drug: Drug) => void;
}

export function ShortagesTab({ onSelectDrug, onReportShortage }: Props) {
  const [groups, setGroups] = useState<ShortageGroup[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getShortages()
      .then((res) => setGroups(res.groups))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-br from-rose-50/90 via-white to-white border border-rose-200/80 shadow-xs p-6 sm:p-8 space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full bg-white border border-rose-200 text-rose-800 px-3 py-1 text-xs font-semibold">
          <AlertCircle className="w-3.5 h-3.5 text-rose-600" /> Заповед № РД-01-392/27.05.2026 на МЗ + Регистър ИАЛ чл. 54
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
          Лекарства с официален дефицит и забрана за износ
        </h2>
        <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
          Системата СЕСПА е затворена за обикновените граждани. Тук обобщаваме данните от подписаната заповед на
          Министъра на здравеопазването, проверките на РЗИ и уведомленията за преустановени продажби. Кликни на продукт,
          за да видиш аналози, или подай официален сигнал до ИАЛ.
        </p>
        <a
          href="https://www.mh.government.bg/bg/normativni-aktove/zapovedi-pravilnitsi-instruktsii/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-900 underline underline-offset-2"
        >
          Отвори официалния регистър на заповедите на МЗ <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </section>

      {loading ? (
        <div className="py-12 text-center text-slate-500 font-medium">Зареждаме данните за дефицит...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {groups.map((g) => (
            <div key={g.id} className="soft-card p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-rose-700">{g.category}</p>
                    <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">{g.inn}</h3>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-mono-num font-semibold border shrink-0 ${
                      g.severity === 'critical'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {g.regions_affected_pct}% области
                  </span>
                </div>

                {/* Soft Progress Bar */}
                <div>
                  <div className="flex justify-between text-xs text-slate-500 mb-1.5">
                    <span>Засегнати области според РЗИ / ИАЛ</span>
                    <span className="font-mono-num font-semibold text-slate-700">{g.regions_affected_pct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${g.severity === 'critical' ? 'bg-rose-500' : 'bg-amber-400'}`}
                      style={{ width: `${Math.min(100, g.regions_affected_pct)}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-800">{g.status_bg}</p>
                  <p className="text-xs text-slate-600 leading-relaxed">{g.reason}</p>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs text-slate-700">
                  <strong className="text-slate-900">Официална констатация:</strong> {g.pharmacies_affected}
                </div>

                {g.drugs.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-semibold text-slate-500">
                      Засегнати продукти в НЗОК ({g.drugs.length}):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {g.drugs.map((d) => (
                        <button
                          key={d.id}
                          onClick={() => onSelectDrug(d.id)}
                          className="text-xs font-medium px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:border-teal-400 hover:bg-teal-50/70 text-slate-700 transition cursor-pointer"
                        >
                          {d.name} ({d.strength}) · <span className="font-mono-num">{fmtShortPrice(d.ceiling_price)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">{g.order_ref}</span>
                {g.drugs[0] && (
                  <button
                    onClick={() => onReportShortage(g.drugs[0])}
                    className="soft-btn bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" /> Подай сигнал до ИАЛ
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
