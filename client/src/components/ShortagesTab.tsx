import { useEffect, useState } from 'react';
import { ShieldAlert, FileWarning, ExternalLink } from 'lucide-react';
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
      <div className="punk-card bg-[#FF2E4C] text-white p-6 space-y-3">
        <div className="inline-flex items-center gap-2 bg-[#111111] text-[#C8FF00] px-3 py-1 text-xs font-mono-num font-extrabold uppercase">
          <ShieldAlert className="w-4 h-4" /> ОФИЦИАЛЕН ДОКЛАД · ЗАПОВЕД № РД-01-392/27.05.2026 + ИАЛ ЧЛ. 54
        </div>
        <h2 className="text-2xl sm:text-4xl font-extrabold">
          Къде изчезват лекарствата? Паралелен износ и откази от складове.
        </h2>
        <p className="text-sm sm:text-base text-white/90 max-w-3xl">
          Данните по-долу са извлечени директно от подписаната заповед на Министъра на здравеопазването (по чл. 217а, ал. 3 от ЗЛПХМ),
          проверките на РЗИ в аптеките и регистъра на ИАЛ за преустановени продажби. СЕСПА е затворена черна кутия за обикновения пациент —
          ние я правим публична и четима.
        </p>
        <a
          href="https://www.mh.government.bg/bg/normativni-aktove/zapovedi-pravilnitsi-instruktsii/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-extrabold underline text-[#FFE600]"
        >
          Официален регистър на заповедите на МЗ <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {loading ? (
        <div className="py-12 text-center font-bold">Зареждаме официалните групи с недостиг...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {groups.map((g) => (
            <div key={g.id} className="punk-card bg-white p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-mono-num font-bold uppercase text-[#FF2E4C]">{g.category}</p>
                    <h3 className="text-xl font-extrabold mt-0.5">{g.inn}</h3>
                  </div>
                  <span
                    className={`px-2.5 py-1 text-xs font-mono-num font-extrabold border-2 border-[#111111] shrink-0 ${
                      g.severity === 'critical' ? 'bg-[#FF2E4C] text-white' : 'bg-[#FFE600] text-[#111111]'
                    }`}
                  >
                    {g.regions_affected_pct}% ОБЛАСТИ
                  </span>
                </div>

                {/* Progress Bar of Affected Regions */}
                <div>
                  <div className="flex justify-between text-[11px] font-bold mb-1">
                    <span>Засегната територия / недостиг (данни РЗИ/ИАЛ)</span>
                    <span className="font-mono-num">{g.regions_affected_pct}%</span>
                  </div>
                  <div className="w-full h-3.5 bg-black/10 border-2 border-[#111111]">
                    <div
                      className="h-full bg-[#FF2E4C]"
                      style={{ width: `${Math.min(100, g.regions_affected_pct)}%` }}
                    />
                  </div>
                </div>

                <p className="text-sm font-bold">{g.status_bg}</p>
                <p className="text-xs text-black/75">{g.reason}</p>
                <p className="text-xs font-mono-num bg-[#F6F4EC] border border-[#111111] p-2">
                  <strong>Констатация:</strong> {g.pharmacies_affected}
                </p>

                {/* Matching Active NHIF Drugs */}
                {g.drugs.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-xs font-extrabold uppercase opacity-70">
                      Засегнати продукти в активния списък на НЗОК ({g.drugs.length}):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {g.drugs.map((d) => (
                        <button
                          key={d.id}
                          onClick={() => onSelectDrug(d.id)}
                          className="text-xs font-bold px-2.5 py-1 border-2 border-[#111111] bg-[#F6F4EC] hover:bg-[#C8FF00] transition cursor-pointer"
                        >
                          {d.name} ({d.strength}) · {fmtShortPrice(d.ceiling_price)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t-2 border-black/15 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono-num opacity-65">{g.order_ref}</span>
                {g.drugs[0] && (
                  <button
                    onClick={() => onReportShortage(g.drugs[0])}
                    className="punk-btn bg-[#111111] text-[#C8FF00] px-3 py-1.5 text-xs font-extrabold flex items-center gap-1.5"
                  >
                    <FileWarning className="w-3.5 h-3.5" /> Подай сигнал до ИАЛ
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
