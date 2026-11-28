import { useEffect, useState } from 'react';
import { Calculator, FileWarning, Copy, Mail, Printer, CheckCircle2, AlertOctagon, Search } from 'lucide-react';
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
  // Drug picker
  const [searchQ, setSearchQ] = useState(initialDrug?.name || '');
  const [suggestions, setSuggestions] = useState<Drug[]>([]);
  const [selectedDrug, setSelectedDrug] = useState<Drug | null>(initialDrug);

  // Price checker state
  const [paidPrice, setPaidPrice] = useState('');
  const [currency, setCurrency] = useState<'EUR' | 'BGN'>('EUR');
  const [withNhif, setWithNhif] = useState(false);
  const [checkResult, setCheckResult] = useState<PriceCheckResult | null>(null);
  const [checkErr, setCheckErr] = useState('');

  // Complaint generator state
  const [complaintType, setComplaintType] = useState<'overcharge' | 'shortage' | 'delisting'>(initialMode);
  const [pharmacyName, setPharmacyName] = useState('');
  const [pharmacyCity, setPharmacyCity] = useState('Бургас');
  const [citizenName, setCitizenName] = useState('');
  const [citizenContact, setCitizenContact] = useState('');
  const [extraDetails, setExtraDetails] = useState('');
  const [complaint, setComplaint] = useState<ComplaintResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialDrug) {
      setSelectedDrug(initialDrug);
      setSearchQ(initialDrug.name);
      setComplaintType(initialMode);
    }
  }, [initialDrug, initialMode]);

  useEffect(() => {
    if (!searchQ.trim() || (selectedDrug && searchQ === selectedDrug.name)) {
      setSuggestions([]);
      return;
    }
    const t = setTimeout(() => {
      api.searchDrugs({ q: searchQ, limit: 8 }).then((res) => setSuggestions(res.items));
    }, 180);
    return () => clearTimeout(t);
  }, [searchQ, selectedDrug]);

  async function handleCheckPrice(e: React.FormEvent) {
    e.preventDefault();
    setCheckErr('');
    if (!selectedDrug) {
      setCheckErr('Първо избери лекарство от списъка.');
      return;
    }
    try {
      const res = await api.checkPrice({
        drugId: selectedDrug.id,
        paidPrice: Number(paidPrice),
        currency,
        withNhif,
      });
      setCheckResult(res);
      if (res.verdict === 'ILLEGAL_OVERCHARGE') {
        setComplaintType('overcharge');
      }
    } catch (err: unknown) {
      setCheckErr(err instanceof Error ? err.message : 'Грешка при проверката.');
    }
  }

  async function handleGenerateComplaint(e: React.FormEvent) {
    e.preventDefault();
    const res = await api.generateComplaint({
      type: complaintType,
      drugId: selectedDrug?.id,
      pharmacyName,
      pharmacyCity,
      paidPrice: paidPrice || undefined,
      currency,
      citizenName: citizenName || undefined,
      citizenContact: citizenContact || undefined,
      extraDetails,
    });
    setComplaint(res);
    setCopied(false);
    onComplaintGenerated();
  }

  function handleCopy() {
    if (!complaint) return;
    navigator.clipboard.writeText(`${complaint.subject}\n\n${complaint.body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="space-y-8">
      {/* Shared Drug Picker */}
      <section className="punk-card bg-[#111111] text-white p-6 space-y-4 no-print">
        <h2 className="text-2xl sm:text-3xl font-extrabold">
          „Прецакаха ли те в аптеката?“ + Генератор на законен сигнал
        </h2>
        <p className="text-sm text-white/80">
          Всяко лекарство по лекарско предписание има <strong>законов таван на цената (чл. 261а ЗЛПХМ)</strong>.
          Аптека няма право да те таксува и 1 цент над него. Провери касовия си бон и за 10 секунди генерирай сигнал до КЗП, ИАЛ или МЗ.
        </p>

        <div className="relative max-w-2xl">
          <label className="block text-xs font-mono-num uppercase text-[#C8FF00] mb-1">
            Стъпка 1: Избери лекарството от официалния регистър (2 227 продукта)
          </label>
          <div className="relative">
            <Search className="w-5 h-5 text-[#111111] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => {
                setSearchQ(e.target.value);
                if (selectedDrug && e.target.value !== selectedDrug.name) {
                  setSelectedDrug(null);
                }
              }}
              placeholder="Напиши име (напр. Bioprazol, Eliquis, Prolia, Concor, Carsil)..."
              className="w-full bg-white text-[#111111] font-bold pl-10 pr-4 py-3 border-2 border-[#C8FF00]"
            />
          </div>
          {suggestions.length > 0 && (
            <div className="absolute z-20 left-0 right-0 mt-1 bg-white text-[#111111] border-3 border-[#111111] shadow-xl max-h-64 overflow-y-auto">
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedDrug(s);
                    setSearchQ(s.name);
                    setSuggestions([]);
                    setCheckResult(null);
                  }}
                  className="w-full text-left px-3 py-2.5 border-b border-black/15 hover:bg-[#C8FF00] flex justify-between gap-2 text-sm cursor-pointer"
                >
                  <div>
                    <strong>{s.name}</strong> <span className="opacity-75">({s.strength}, {s.pack_text})</span>
                    <div className="text-xs opacity-65">INN: {s.inn}</div>
                  </div>
                  <div className="font-mono-num font-bold text-right shrink-0">
                    <div>Таван: {fmtShortPrice(s.ceiling_price)}</div>
                    <div className="text-xs opacity-70">НЗОК: {fmtShortPrice(s.patient_copay)}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {selectedDrug && (
          <div className="bg-[#C8FF00] text-[#111111] border-2 border-white p-3 flex flex-wrap items-center justify-between gap-3 text-sm">
            <div>
              <strong>Избрано: {selectedDrug.name}</strong> ({selectedDrug.strength}, {selectedDrug.pack_text}) · INN: {selectedDrug.inn}
              <div className="font-mono-num text-xs mt-0.5">
                Законов таван: <strong>{fmtPrice(selectedDrug.ceiling_price, showBgn)}</strong> · Макс. доплащане по НЗОК:{' '}
                <strong>{fmtPrice(selectedDrug.patient_copay, showBgn)}</strong>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectDrugModal(selectedDrug.id)}
              className="underline font-extrabold text-xs cursor-pointer"
            >
              Виж по-евтини генерици →
            </button>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Price Overcharge Checker */}
        <section className="punk-card bg-white p-5 space-y-4 no-print">
          <h3 className="text-xl font-extrabold flex items-center gap-2">
            <Calculator className="w-5 h-5" /> Стъпка 2А: Провери цената от касовия бон
          </h3>

          <form onSubmit={handleCheckPrice} className="space-y-4">
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-xs font-bold uppercase mb-1">Платена / поискана цена</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={paidPrice}
                  onChange={(e) => setPaidPrice(e.target.value)}
                  placeholder="напр. 25.50"
                  className="w-full border-2 border-[#111111] px-3 py-2.5 font-mono-num font-bold text-lg"
                />
              </div>
              <div className="w-28">
                <label className="block text-xs font-bold uppercase mb-1">Валута</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'EUR' | 'BGN')}
                  className="w-full border-2 border-[#111111] px-2 py-2.5 font-mono-num font-bold text-lg bg-white"
                >
                  <option value="EUR">€ EUR</option>
                  <option value="BGN">лв. BGN</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm font-bold cursor-pointer bg-[#F6F4EC] border-2 border-[#111111] p-3">
              <input
                type="checkbox"
                checked={withNhif}
                onChange={(e) => setWithNhif(e.target.checked)}
                className="w-5 h-5 accent-[#111111]"
              />
              Купено с рецепта по НЗОК (сравни с макс. доплащане вместо пълния таван)
            </label>

            {checkErr && <p className="text-sm font-bold text-[#FF2E4C]">{checkErr}</p>}

            <button
              type="submit"
              className="punk-btn w-full bg-[#FFE600] text-[#111111] py-3 font-extrabold text-base uppercase"
            >
              Провери за незаконна надценка
            </button>
          </form>

          {checkResult && (
            <div
              className={`punk-card p-4 space-y-2 ${
                checkResult.verdict === 'ILLEGAL_OVERCHARGE'
                  ? 'bg-[#FF2E4C] text-white'
                  : 'bg-[#C8FF00] text-[#111111]'
              }`}
            >
              <div className="flex items-start gap-3">
                {checkResult.verdict === 'ILLEGAL_OVERCHARGE' ? (
                  <AlertOctagon className="w-7 h-7 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-7 h-7 shrink-0" />
                )}
                <div>
                  <h4 className="text-lg font-extrabold uppercase">
                    {checkResult.verdict === 'ILLEGAL_OVERCHARGE'
                      ? `НЕЗАКОННА НАДЦЕНКА! (+${checkResult.overcharge_eur.toFixed(2)} € / +${checkResult.overcharge_pct}%)`
                      : checkResult.verdict === 'BELOW_CAP'
                      ? 'ЦЕНАТА Е ПОД ЗАКОНОВИЯ ТАВАН (В НОРМА)'
                      : 'ТОЧНО НА ЗАКОНОВИЯ ТАВАН (В НОРМА)'}
                  </h4>
                  <p className="text-sm mt-1">
                    Платено: <strong className="font-mono-num">{fmtPrice(checkResult.paid_eur, showBgn)}</strong> ·
                    Законов максимум: <strong className="font-mono-num">{fmtPrice(checkResult.legal_cap_eur, showBgn)}</strong>
                  </p>
                  {checkResult.verdict === 'ILLEGAL_OVERCHARGE' && (
                    <p className="text-xs mt-2 bg-black/25 p-2 font-semibold">
                      Нарушение на чл. 261а, ал. 1 от ЗЛПХМ! Запазете касовия бон и натиснете бутона вдясно, за да
                      генерирате готов сигнал до КЗП и НСЦРЛП.
                    </p>
                  )}
                </div>
              </div>

              {checkResult.cheaper_alternatives.length > 0 && (
                <div className="pt-2 border-t border-black/20 text-xs">
                  <p className="font-extrabold mb-1">По-евтини алтернативи със същата молекула ({checkResult.drug.inn}):</p>
                  <div className="flex flex-wrap gap-1.5">
                    {checkResult.cheaper_alternatives.slice(0, 3).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onSelectDrugModal(a.id)}
                        className="bg-white text-[#111111] border border-[#111111] px-2 py-1 font-bold cursor-pointer"
                      >
                        {a.name}: {fmtShortPrice(a.ceiling_price)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: Official Complaint Generator */}
        <section className="punk-card bg-white p-5 space-y-4 no-print">
          <h3 className="text-xl font-extrabold flex items-center gap-2">
            <FileWarning className="w-5 h-5 text-[#FF2E4C]" /> Стъпка 2Б: Генерирай официален сигнал
          </h3>

          <form onSubmit={handleGenerateComplaint} className="space-y-3">
            <div>
              <label className="block text-xs font-bold uppercase mb-1">За какво сигнализираш?</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'overcharge', label: 'Надценка → КЗП' },
                  { id: 'shortage', label: 'Липса → ИАЛ' },
                  { id: 'delisting', label: '01.12 → МЗ' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setComplaintType(opt.id as typeof complaintType)}
                    className={`border-2 border-[#111111] py-2 px-2 text-xs font-extrabold cursor-pointer ${
                      complaintType === opt.id ? 'bg-[#111111] text-[#C8FF00]' : 'bg-[#F6F4EC]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase mb-1">Аптека (име и улица)</label>
                <input
                  type="text"
                  value={pharmacyName}
                  onChange={(e) => setPharmacyName(e.target.value)}
                  placeholder="напр. Аптека Ирис, ул. Александровска"
                  className="w-full border-2 border-[#111111] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase mb-1">Град</label>
                <input
                  type="text"
                  value={pharmacyCity}
                  onChange={(e) => setPharmacyCity(e.target.value)}
                  className="w-full border-2 border-[#111111] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase mb-1">Трите ти имена (за АПК)</label>
                <input
                  type="text"
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  placeholder="Оставете празно за шаблон"
                  className="w-full border-2 border-[#111111] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase mb-1">Телефон / имейл</label>
                <input
                  type="text"
                  value={citizenContact}
                  onChange={(e) => setCitizenContact(e.target.value)}
                  placeholder="Не се записва на сървъра"
                  className="w-full border-2 border-[#111111] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase mb-1">Допълнителни детайли (по желание)</label>
              <textarea
                rows={2}
                value={extraDetails}
                onChange={(e) => setExtraDetails(e.target.value)}
                placeholder="напр. Фармацевтът потвърди, че складът отказва доставка от 3 седмици..."
                className="w-full border-2 border-[#111111] px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              className="punk-btn w-full bg-[#FF2E4C] text-white py-3 font-extrabold text-base uppercase"
            >
              Генерирай законен документ
            </button>
            <p className="text-[11px] opacity-70">
              🔒 Privacy-first: Личните ти данни НЕ се записват в базата данни — текстът се генерира директно за теб.
            </p>
          </form>
        </section>
      </div>

      {/* Generated Legal Document Output */}
      {complaint && (
        <section className="punk-card print-only-box bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 no-print">
            <div>
              <p className="text-xs font-mono-num font-extrabold uppercase text-[#FF2E4C]">
                АДРЕСИРАНО ДО: {complaint.authority.name} ({complaint.authority.email})
              </p>
              <h3 className="text-xl font-extrabold">{complaint.subject}</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleCopy}
                className="punk-btn bg-[#C8FF00] text-[#111111] px-3.5 py-2 text-xs font-extrabold flex items-center gap-1.5"
              >
                <Copy className="w-4 h-4" /> {copied ? 'Копирано!' : 'Копирай текста'}
              </button>
              <a
                href={complaint.mailtoUrl}
                className="punk-btn bg-[#111111] text-white px-3.5 py-2 text-xs font-extrabold flex items-center gap-1.5"
              >
                <Mail className="w-4 h-4" /> Отвори в Email
              </a>
              <button
                onClick={() => window.print()}
                className="punk-btn bg-[#FFE600] text-[#111111] px-3.5 py-2 text-xs font-extrabold flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Принтирай / PDF
              </button>
            </div>
          </div>

          <div className="bg-[#FFE600]/45 border-2 border-[#111111] p-3 text-xs font-bold no-print">
            ⚖️ {complaint.legalTip}
          </div>

          <pre className="whitespace-pre-wrap font-mono-num text-xs sm:text-sm bg-[#F6F4EC] border-2 border-[#111111] p-4 leading-relaxed overflow-x-auto">
            {complaint.body}
          </pre>
        </section>
      )}
    </div>
  );
}
