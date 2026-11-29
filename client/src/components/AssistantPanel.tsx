import { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  X,
  Send,
  ExternalLink,
  ArrowRight,
  ShieldCheck,
  Loader2,
  MessageSquareText,
} from 'lucide-react';
import { api, fmtPrice, fmtShortPrice } from '../api';
import type { ActiveTab, AssistantResponse, Drug } from '../types';

interface Props {
  showBgn?: boolean;
  totalDrugs?: number;
  onSelectDrug: (id: string) => void;
  onQuickAction: (tab: ActiveTab, drug?: Drug, mode?: 'overcharge' | 'shortage' | 'delisting') => void;
}

interface ChatTurn {
  id: number;
  question: string;
  response?: AssistantResponse;
  error?: string;
  loading?: boolean;
}

const STARTER_QUESTIONS = [
  'Кое е най-евтиното за главоболие без рецепта?',
  'Къде да проверя наличност за Парацетамол 500 mg?',
  'Има ли по-евтин аналог на Bioprazol?',
  'Какво се случва с Eliquis на 1 декември?',
  'В дефицит ли е Prolia?',
  'Платих 12 евро за Nurofen — законно ли е?',
];

export function AssistantPanel({ showBgn = true, totalDrugs, onSelectDrug, onQuickAction }: Props) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => inputRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  async function ask(questionText: string) {
    const q = questionText.trim();
    if (!q) return;
    const id = Date.now();
    setInput('');
    setTurns((prev) => [...prev, { id, question: q, loading: true }]);
    setTimeout(() => {
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
    }, 30);

    try {
      const response = await api.askAssistant(q);
      setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, loading: false, response } : t)));
    } catch (err: unknown) {
      setTurns((prev) =>
        prev.map((t) =>
          t.id === id
            ? { ...t, loading: false, error: err instanceof Error ? err.message : 'Грешка при заявката.' }
            : t
        )
      );
    } finally {
      setTimeout(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
      }, 40);
    }
  }

  return (
    <>
      {/* Floating Launch Button (hidden on print) */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="no-print fixed bottom-5 right-5 z-40 rounded-full bg-teal-700 hover:bg-teal-800 text-white shadow-xl shadow-teal-900/25 px-5 py-3.5 text-sm font-bold flex items-center gap-2.5 cursor-pointer transition-transform hover:-translate-y-0.5 border border-teal-500/40"
        >
          <Sparkles className="w-4 h-4 text-teal-200" />
          <span>Попитай асистента</span>
        </button>
      )}

      {/* Grounded Assistant Drawer */}
      {open && (
        <div
          role="dialog"
          aria-label="Умен асистент за лекарства"
          className="no-print fixed bottom-4 right-4 left-4 sm:left-auto z-50 sm:w-[440px] max-h-[82vh] flex flex-col rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="bg-teal-800 text-white px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <MessageSquareText className="w-4 h-4 text-teal-200" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display font-bold text-sm leading-tight">
                  Умен асистент за лекарства
                </h2>
                <p className="text-xs text-teal-100 truncate">
                  Официални регистри ({totalDrugs ? totalDrugs.toLocaleString('bg-BG') : '4 177'} лекарства)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Затвори асистента"
              className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages / Starter Chips */}
          <div ref={listRef} className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/70">
            {turns.length === 0 ? (
              <div className="space-y-3">
                <div className="rounded-2xl bg-white border border-slate-200 p-4 text-xs sm:text-sm text-slate-600 leading-relaxed space-y-2">
                  <p className="font-semibold text-slate-900">
                    Попитай на български — отговарям директно от официалните данни на НЗОК, НСЦРЛП и МЗ:
                  </p>
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    Не гадая наличности — давам директни линкове към 5 БГ аптечни вериги без производителя в заявката.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1">
                    Пробвай с 1 клик:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {STARTER_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => ask(q)}
                        className="text-left text-xs font-medium px-3 py-2 rounded-xl bg-white hover:bg-teal-50 text-slate-700 hover:text-teal-900 border border-slate-200 hover:border-teal-300 transition cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              turns.map((turn) => (
                <div key={turn.id} className="space-y-2.5">
                  {/* User Bubble */}
                  <div className="flex justify-end">
                    <div className="rounded-2xl rounded-tr-sm bg-teal-700 text-white px-3.5 py-2 text-xs sm:text-sm max-w-[88%]">
                      {turn.question}
                    </div>
                  </div>

                  {/* Assistant Bubble */}
                  {turn.loading ? (
                    <div className="rounded-2xl bg-white border border-slate-200 p-3.5 text-xs text-slate-500 flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-teal-600" /> Проверявам официалните регистри...
                    </div>
                  ) : turn.error ? (
                    <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-700">
                      {turn.error}
                    </div>
                  ) : (
                    turn.response && (
                      <div className="rounded-2xl rounded-tl-sm bg-white border border-slate-200 p-4 space-y-3 text-xs sm:text-sm text-slate-700 shadow-2xs">
                        <p className="leading-relaxed whitespace-pre-line">
                          {turn.response.answer.replace(/\*\*/g, '')}
                        </p>

                        {/* Official Source Pills */}
                        {turn.response.sources.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {turn.response.sources.map((src) => (
                              <span
                                key={src}
                                className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-[10px] font-semibold"
                              >
                                {src}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Clickable Real Drug Cards */}
                        {turn.response.drugs.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            {turn.response.drugs.map((d) => (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() => {
                                  setOpen(false);
                                  onSelectDrug(d.id);
                                }}
                                className="w-full text-left rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/50 px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-900 text-xs truncate">
                                    {d.name}{' '}
                                    <span className="font-normal text-slate-500">({d.strength})</span>
                                  </div>
                                  <div className="text-xs text-slate-600 truncate">
                                    {d.inn} · {d.is_otc ? 'Без рецепта' : `НЗОК ${d.reimb_pct}%`}
                                  </div>
                                </div>
                                <div className="font-mono-num text-right shrink-0">
                                  <div className="text-xs font-bold text-teal-800">
                                    {showBgn
                                      ? fmtPrice(d.is_otc ? d.ceiling_price : d.patient_copay, true)
                                      : fmtShortPrice(d.is_otc ? d.ceiling_price : d.patient_copay)}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {d.is_otc ? 'таван' : 'доплащ.'}
                                  </div>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Clean 5-Chain Pharmacy Links */}
                        {turn.response.pharmacy_links.length > 0 && (
                          <div className="pt-2 border-t border-slate-100 space-y-1.5">
                            <p className="text-xs font-semibold text-slate-600">
                              Провери жива цена / наличност
                              {turn.response.clean_query ? ` за „${turn.response.clean_query}“` : ''}:
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {turn.response.pharmacy_links.map((link) => (
                                <a
                                  key={link.label}
                                  href={link.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-lg bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-800 border border-slate-200 px-2.5 py-1 text-xs font-medium inline-flex items-center gap-1 transition"
                                >
                                  {link.label} <ExternalLink className="w-3 h-3" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Quick Action Jump */}
                        {turn.response.quick_action && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpen(false);
                              onQuickAction(
                                turn.response!.quick_action!.tab,
                                turn.response!.quick_action!.drug,
                                turn.response!.quick_action!.mode
                              );
                            }}
                            className="w-full rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 px-3 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                          >
                            {turn.response.quick_action.label} <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )
                  )}
                </div>
              ))
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Попитай за лекарство, цена или наличност..."
              className="flex-1 rounded-xl bg-slate-50 focus:bg-white border border-slate-300 focus:border-teal-600 focus:outline-none px-3.5 py-2.5 text-xs sm:text-sm"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Изпрати въпрос"
              className="rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white p-2.5 cursor-pointer transition"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
