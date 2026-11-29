import { useEffect, useState } from 'react';
import {
  ReceiptText,
  FileText,
  Copy,
  Mail,
  Printer,
  CheckCircle2,
  AlertOctagon,
  Search,
  Lock,
} from 'lucide-react';
import { api, fmtPrice, fmtShortPrice } from '../api';
import type { Drug, PriceCheckResult, ComplaintResult } from '../types';

interface Props {
  initialDrug: Drug | null;
  initialMode: 'overcharge' | 'shortage' | 'delisting';
  showBgn: boolean;
  onSelectDrugModal: (id: string) => void;
  onComplaintGenerated: () => void;
}

export function CheckerComplaintTab({
  initialDrug,
  initialMode,
  showBgn,
  onSelectDrugModal,
  onComplaintGenerated,
}: Props) {
  const [searchQ, setSearchQ] = useState(initialDrug?.name || '');
  const [suggestions, setSuggestions] = useState<Drug[]>([]);
  const [selectedDrug, setSelectedDrug] = useState<Drug | null>(initialDrug);

  const [paidPrice, setPaidPrice] = useState('');
  const [currency, setCurrency] = useState<'EUR' | 'BGN'>('EUR');
  const [withNhif, setWithNhif] = useState(false);
  const [checkResult, setCheckResult] = useState<PriceCheckResult | null>(null);
  const [checkErr, setCheckErr] = useState('');

  const [complaintType, setComplaintType] = useState<'overcharge' | 'shortage' | 'delisting'>(initialMode);
  const [pharmacyName, setPharmacyName] = useState('');
  const [pharmacyCity, setPharmacyCity] = useState('Бургас');
  const [citizenName, setCitizenName] = useState('');
  const [citizenContact, setCitizenContact] = useState('');
  const [extraDetails, setExtraDetails] = useState('');
  const [complaint, setComplaint] = useState<ComplaintResult | null>(null);
  const [complaintErr, setComplaintErr] = useState('');
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setComplaintType(initialMode);
    if (initialDrug) {
      setSelectedDrug(initialDrug);
      setSearchQ(initialDrug.name);
      setSuggestions([]);
      setCheckResult(null);
      setCheckErr('');
      setComplaint(null);
      setComplaintErr('');
      if (initialDrug.is_otc) setWithNhif(false);
    }
  }, [initialDrug, initialMode]);

  useEffect(() => {
    if (!searchQ.trim() || (selectedDrug && searchQ === selectedDrug.name)) {
      setSuggestions([]);
      return;
    }
    let active = true;
    const t = setTimeout(() => {
      api
        .searchDrugs({ q: searchQ, grouped: false, limit: 10 })
        .then((res) => {
          if (active) setSuggestions(res.items);
        })
        .catch(() => {
          if (active) setSuggestions([]);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [searchQ, selectedDrug]);

  async function handleCheckPrice(e: React.FormEvent) {
    e.preventDefault();
    setCheckErr('');
    if (!selectedDrug) {
      setCheckResult(null);
      setCheckErr('Първо избери лекарство от Стъпка 1.');
      return;
    }
    try {
      const res = await api.checkPrice({
        drugId: selectedDrug.id,
        paidPrice: Number(String(paidPrice).replace(',', '.')),
        currency,
        withNhif: selectedDrug.is_otc ? false : withNhif,
      });
      setCheckResult(res);
      if (res.verdict === 'ILLEGAL_OVERCHARGE') {
        setComplaintType('overcharge');
      }
    } catch (err: unknown) {
      setCheckResult(null);
      setCheckErr(err instanceof Error ? err.message : 'Грешка при проверката.');
    }
  }

  async function handleGenerateComplaint(e: React.FormEvent) {
    e.preventDefault();
    setComplaintErr('');
    setGenerating(true);
    try {
      const res = await api.generateComplaint({
        type: complaintType,
        drugId: selectedDrug?.id,
        pharmacyName,
        pharmacyCity,
        paidPrice: paidPrice || undefined,
        currency,
        withNhif: selectedDrug?.is_otc ? false : withNhif,
        citizenName: citizenName || undefined,
        citizenContact: citizenContact || undefined,
        extraDetails,
      });
      setComplaint(res);
      setCopied(false);
      onComplaintGenerated();
    } catch (err: unknown) {
      setComplaintErr(err instanceof Error ? err.message : 'Грешка при генериране на сигнала.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopy() {
    if (!complaint) return;
    const text = `${complaint.subject}\n\n${complaint.body}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setComplaintErr('Браузърът не разреши автоматично копиране — маркирай текста по-долу с Ctrl+C.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Step 1: Guided Drug Selection */}
      <section className="rounded-3xl bg-white border border-slate-200/90 shadow-xs p-6 sm:p-8 space-y-4 no-print">
        <div className="space-y-1.5">
          <span className="inline-block rounded-full bg-teal-50 border border-teal-200 text-teal-800 px-3 py-0.5 text-xs font-semibold">
            Стъпка 1 от 2 · Избери лекарството
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Провери касовия бон и подай официален сигнал
          </h2>
          <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
            Аптеките нямат право да продават лекарства по рецепта над пределната цена по <strong>чл. 261а ЗЛПХМ</strong>.
            Избери лекарството по-долу, провери дали има надценка и при нужда генерирай готов законен сигнал.
          </p>
        </div>

        <div className="relative max-w-2xl">
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => {
              setSearchQ(e.target.value);
              if (selectedDrug && e.target.value !== selectedDrug.name) {
                setSelectedDrug(null);
                setCheckResult(null);
                setCheckErr('');
                setComplaint(null);
              }
            }}
            placeholder="Напиши име на лекарство (напр. Парацетамол, Аналгин, Нурофен, Bioprazol, Eliquis)..."
            className="w-full rounded-2xl bg-slate-50 focus:bg-white text-slate-900 font-medium pl-11 pr-4 py-3.5 border border-slate-300 focus:border-teal-600 focus:ring-4 focus:ring-teal-500/15 focus:outline-none transition"
          />
          {suggestions.length > 0 && (
            <div className="absolute z-20 left-0 right-0 mt-1.5 rounded-2xl bg-white text-slate-900 border border-slate-200 shadow-xl max-h-64 overflow-y-auto divide-y divide-slate-100">
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedDrug(s);
                    setSearchQ(s.name);
                    setSuggestions([]);
                    setCheckResult(null);
                    setCheckErr('');
                    setComplaint(null);
                    setComplaintErr('');
                    if (s.is_otc) setWithNhif(false);
                  }}
                  className="w-full text-left px-4 py-3 hover:bg-teal-50/70 flex justify-between gap-2 text-sm cursor-pointer transition"
                >
                  <div>
                    <strong className="text-slate-900">{s.name}</strong>{' '}
                    <span className="text-slate-500">({s.strength}, {s.pack_text})</span>
                    <div className="text-xs text-slate-400">
                      INN: {s.inn} {s.is_otc ? '· Без рецепта' : '· По НЗОК'}
                    </div>
                  </div>
                  <div className="font-mono-num text-right shrink-0 text-xs">
                    <div className="font-semibold text-slate-800">Таван: {fmtShortPrice(s.ceiling_price)}</div>
                    {s.is_otc ? (
                      <div className="text-sky-700">ОТС (без рецепта)</div>
                    ) : (
                      <div className="text-teal-700">НЗОК: {fmtShortPrice(s.patient_copay)}</div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {selectedDrug && (
          <div className="rounded-2xl bg-teal-50 border border-teal-200 p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
            <div>
              <p className="font-semibold text-teal-950">
                Избрано: {selectedDrug.name} ({selectedDrug.strength}, {selectedDrug.pack_text})
              </p>
              <p className="font-mono-num text-xs text-teal-800 mt-0.5">
                {selectedDrug.is_otc ? (
                  <>
                    Лекарство без рецепта (ОТС) · Законов таван (НСЦРЛП):{' '}
                    <strong>{fmtPrice(selectedDrug.ceiling_price, showBgn)}</strong>
                  </>
                ) : (
                  <>
                    Законов таван: <strong>{fmtPrice(selectedDrug.ceiling_price, showBgn)}</strong> · Макс. доплащане по НЗОК:{' '}
                    <strong>{fmtPrice(selectedDrug.patient_copay, showBgn)}</strong>
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectDrugModal(selectedDrug.id)}
              className="text-xs font-semibold text-teal-800 underline underline-offset-2 cursor-pointer"
            >
              Виж по-евтини генерици →
            </button>
          </div>
        )}
      </section>

      {/* Step 2: Two Clear Side-by-Side Tools */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 2A: Price Overcharge Checker */}
        <section className="soft-card p-6 space-y-5 no-print">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-amber-700">Стъпка 2А · Проверка на цена</span>
            <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <ReceiptText className="w-5 h-5 text-amber-600" /> Сравни с касовия бон
            </h3>
          </div>

          <form onSubmit={handleCheckPrice} className="space-y-4">
            <div className="flex gap-2.5">
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Платена / поискана цена</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={paidPrice}
                  onChange={(e) => setPaidPrice(e.target.value)}
                  placeholder="напр. 25.50"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono-num font-semibold text-base bg-white"
                />
              </div>
              <div className="w-28">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Валута</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'EUR' | 'BGN')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono-num font-semibold text-base bg-white"
                >
                  <option value="EUR">€ EUR</option>
                  <option value="BGN">лв. BGN</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Как е купено лекарството?</label>
              {selectedDrug?.is_otc ? (
                <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
                  <strong>Лекарство без рецепта (ОТС)</strong> · Сравнява се с максималната продажна цена по регистъра
                  на НСЦРЛП (<span className="font-mono-num font-bold">{fmtShortPrice(selectedDrug.ceiling_price)}</span>).
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setWithNhif(false);
                      setCheckResult(null);
                    }}
                    className={`soft-btn border p-3 text-left ${
                      !withNhif
                        ? 'bg-teal-50 border-teal-500 text-teal-950 ring-2 ring-teal-500/15'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <div className="text-xs font-bold">Без НЗОК (свободна продажба)</div>
                    <div className="text-[11px] font-mono-num text-slate-500 mt-0.5">
                      Таван: {selectedDrug ? fmtShortPrice(selectedDrug.ceiling_price) : 'избери лекарство'}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWithNhif(true);
                      setCheckResult(null);
                    }}
                    className={`soft-btn border p-3 text-left ${
                      withNhif
                        ? 'bg-teal-50 border-teal-500 text-teal-950 ring-2 ring-teal-500/15'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <div className="text-xs font-bold">С рецепта по НЗОК</div>
                    <div className="text-[11px] font-mono-num text-slate-500 mt-0.5">
                      Макс. доплащане: {selectedDrug ? fmtShortPrice(selectedDrug.patient_copay) : 'избери лекарство'}
                    </div>
                  </button>
                </div>
              )}
            </div>

            {checkErr && <p className="text-xs font-medium text-rose-600">{checkErr}</p>}

            <button
              type="submit"
              className="soft-btn w-full bg-teal-700 hover:bg-teal-800 text-white py-3 font-semibold text-sm shadow-xs"
            >
              Провери за незаконна надценка
            </button>
          </form>

          {checkResult && (
            <div
              className={`rounded-2xl border p-4 space-y-2.5 ${
                checkResult.verdict === 'ILLEGAL_OVERCHARGE'
                  ? 'bg-rose-50 border-rose-200 text-rose-950'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-950'
              }`}
            >
              <div className="flex items-start gap-3">
                {checkResult.verdict === 'ILLEGAL_OVERCHARGE' ? (
                  <AlertOctagon className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <h4 className="font-bold text-base">
                    {checkResult.verdict === 'ILLEGAL_OVERCHARGE'
                      ? checkResult.with_nhif && checkResult.legal_cap_eur === 0
                        ? `Неправомерно доплащане: +${checkResult.overcharge_eur.toFixed(2)} € (по НЗОК е безплатно!)`
                        : `Установена надценка над ${checkResult.with_nhif ? 'доплащането по НЗОК' : 'тавана'}: +${checkResult.overcharge_eur.toFixed(2)} €${
                            checkResult.overcharge_pct != null ? ` (+${checkResult.overcharge_pct}%)` : ''
                          }`
                      : checkResult.verdict === 'BELOW_CAP'
                      ? `Цената е под ${checkResult.with_nhif ? 'макс. доплащане по НЗОК' : 'законовия таван'} (в норма)`
                      : `Цената е точно на ${checkResult.with_nhif ? 'макс. доплащане по НЗОК' : 'законовия таван'} (в норма)`}
                  </h4>
                  <p className="text-xs sm:text-sm mt-1 opacity-90">
                    Платено: <strong className="font-mono-num">{fmtPrice(checkResult.paid_eur, showBgn)}</strong> ·{' '}
                    {checkResult.with_nhif ? 'Макс. доплащане по НЗОК' : 'Законов таван'}:{' '}
                    <strong className="font-mono-num">{fmtPrice(checkResult.legal_cap_eur, showBgn)}</strong>
                  </p>
                  {checkResult.with_nhif && checkResult.verdict === 'ILLEGAL_OVERCHARGE' && (
                    <p className="text-xs mt-1.5 text-rose-800/80">
                      (Ако си го купил <strong>без рецепта по НЗОК</strong>, превключи горе на „Без НЗОК“ — пълният
                      таван е <span className="font-mono-num font-semibold">{fmtShortPrice(checkResult.drug.ceiling_price)}</span>.)
                    </p>
                  )}
                  {checkResult.verdict === 'ILLEGAL_OVERCHARGE' && (
                    <p className="text-xs mt-2 bg-white/70 rounded-xl p-2.5 text-rose-900">
                      Нарушение на чл. 261а от ЗЛПХМ. Запази касовия бон и използвай формата за сигнал (Стъпка 2Б), за да
                      генерираш готов сигнал до КЗП и НСЦРЛП.
                    </p>
                  )}
                </div>
              </div>

              {checkResult.cheaper_alternatives.length > 0 && (
                <div className="pt-2 border-t border-black/10 text-xs">
                  <p className="font-semibold mb-1.5">По-евтини аналози със същата молекула ({checkResult.drug.inn}):</p>
                  <div className="flex flex-wrap gap-1.5">
                    {checkResult.cheaper_alternatives.slice(0, 3).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onSelectDrugModal(a.id)}
                        className="rounded-lg bg-white text-slate-800 border border-slate-200 px-2.5 py-1 font-medium hover:border-teal-400 cursor-pointer"
                      >
                        {a.name}: <span className="font-mono-num">{fmtShortPrice(a.ceiling_price)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 2B: Official Complaint Generator */}
        <section className="soft-card p-6 space-y-5 no-print">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-rose-700">Стъпка 2Б · Официален документ</span>
            <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-rose-600" /> Генерирай сигнал до институция
            </h3>
          </div>

          <form onSubmit={handleGenerateComplaint} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Причина за сигнала</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'overcharge', label: 'Надценка → КЗП' },
                  { id: 'shortage', label: 'Липса → ИАЛ' },
                  { id: 'delisting', label: '01.12 → МЗ' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setComplaintType(opt.id as typeof complaintType)}
                    className={`soft-btn border py-2 px-2 text-xs font-semibold ${
                      complaintType === opt.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Аптека (име и адрес)</label>
                <input
                  type="text"
                  value={pharmacyName}
                  onChange={(e) => setPharmacyName(e.target.value)}
                  placeholder="напр. Аптека Ирис, ул. Александровска"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Град</label>
                <input
                  type="text"
                  value={pharmacyCity}
                  onChange={(e) => setPharmacyCity(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Трите ти имена (изисква се по АПК)</label>
                <input
                  type="text"
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  placeholder="Остави празно за шаблон"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Телефон / имейл за отговор</label>
                <input
                  type="text"
                  value={citizenContact}
                  onChange={(e) => setCitizenContact(e.target.value)}
                  placeholder="Не се записва на сървъра"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Допълнителни детайли (по желание)</label>
              <textarea
                rows={2}
                value={extraDetails}
                onChange={(e) => setExtraDetails(e.target.value)}
                placeholder="напр. Фармацевтът потвърди, че складът отказва доставка от 3 седмици..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              />
            </div>

            {complaintErr && <p className="text-xs font-medium text-rose-600">{complaintErr}</p>}

            <button
              type="submit"
              disabled={generating}
              className="soft-btn w-full bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white py-3 font-semibold text-sm shadow-xs"
            >
              {generating ? 'Генерираме документа...' : 'Генерирай готов сигнал'}
            </button>

            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              Личните ти данни не се записват в базата данни — текстът се генерира само за теб.
            </p>
          </form>
        </section>
      </div>

      {/* Generated Document Output */}
      {complaint && (
        <section className="soft-card print-only-box p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 no-print">
            <div>
              <p className="text-xs font-semibold text-teal-700">
                Адресирано до: {complaint.authority.name} ({complaint.authority.email})
              </p>
              <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">{complaint.subject}</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleCopy}
                className="soft-btn bg-teal-700 hover:bg-teal-800 text-white px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" /> {copied ? 'Копирано!' : 'Копирай текста'}
              </button>
              <a
                href={complaint.mailtoUrl}
                className="soft-btn bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5" /> Отвори в Email
              </a>
              <button
                onClick={() => window.print()}
                className="soft-btn bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Принтирай / PDF
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 no-print">
            <strong>Полезно:</strong> {complaint.legalTip}
          </div>

          <pre className="whitespace-pre-wrap font-mono-num text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-2xl p-5 leading-relaxed overflow-x-auto text-slate-800">
            {complaint.body}
          </pre>
        </section>
      )}
    </div>
  );
}
