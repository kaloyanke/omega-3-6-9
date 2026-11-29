import { useEffect, useState } from 'react';
import {
  Search,
  MapPin,
  ReceiptText,
  Scale,
  AlertCircle,
  CalendarClock,
  Type,
  Coins,
  ExternalLink,
  Pill,
  Presentation,
} from 'lucide-react';
import { api } from './api';
import type { ActiveTab, Drug, Stats } from './types';
import { SearchTab } from './components/SearchTab';
import { RipoffsTab } from './components/RipoffsTab';
import { Dec1Tab } from './components/Dec1Tab';
import { ShortagesTab } from './components/ShortagesTab';
import { CheckerComplaintTab } from './components/CheckerComplaintTab';
import { MapTab } from './components/MapTab';
import { DrugModal } from './components/DrugModal';
import { PresentationPage } from './components/PresentationPage';
import { AssistantPanel } from './components/AssistantPanel';

function isPresentationPath() {
  return typeof window !== 'undefined' && window.location.pathname.startsWith('/presentation');
}

export default function App() {
  const [showPresentation, setShowPresentation] = useState<boolean>(isPresentationPath);
  const [tab, setTab] = useState<ActiveTab>('search');
  const [stats, setStats] = useState<Stats | null>(null);
  const [selectedDrugId, setSelectedDrugId] = useState<string | null>(null);
  const [checkerDrug, setCheckerDrug] = useState<Drug | null>(null);
  const [checkerMode, setCheckerMode] = useState<'overcharge' | 'shortage' | 'delisting'>('overcharge');
  const [mapDrug, setMapDrug] = useState<Drug | null>(null);

  // Accessibility & Currency toggles (persisted in localStorage)
  const [elderMode, setElderMode] = useState(() => {
    try {
      return localStorage.getItem('kml_elder') === '1';
    } catch {
      return false;
    }
  });
  const [showBgn, setShowBgn] = useState(() => {
    try {
      const saved = localStorage.getItem('kml_bgn');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  function loadStats() {
    api.getStats().then(setStats).catch(() => {});
  }

  useEffect(() => {
    loadStats();
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('elder-mode', elderMode);
    try {
      localStorage.setItem('kml_elder', elderMode ? '1' : '0');
    } catch {}
  }, [elderMode]);

  useEffect(() => {
    try {
      localStorage.setItem('kml_bgn', showBgn ? '1' : '0');
    } catch {}
  }, [showBgn]);

  useEffect(() => {
    const onPop = () => setShowPresentation(isPresentationPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function openPresentation() {
    window.history.pushState({}, '', '/presentation');
    setShowPresentation(true);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }

  function enterApp(targetTab: ActiveTab = 'search') {
    window.history.pushState({}, '', '/');
    setTab(targetTab);
    setShowPresentation(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }

  if (showPresentation) {
    return <PresentationPage stats={stats} onEnterApp={enterApp} />;
  }

  const navItems: { id: ActiveTab; label: string; badge?: string | number; icon: typeof Search }[] = [
    { id: 'search', label: 'Търси лекарство', icon: Search },
    { id: 'map', label: 'Аптеки около мен', badge: stats?.burgas_pharmacies_count, icon: MapPin },
    { id: 'checker', label: 'Провери бон / Сигнал', icon: ReceiptText },
    { id: 'ripoffs', label: 'Скрити надценки', badge: stats ? `до ${stats.max_markup_ratio}×` : undefined, icon: Scale },
    { id: 'shortages', label: 'Дефицит', badge: stats?.shortage_flagged_drugs, icon: AlertCircle },
    { id: 'dec1', label: 'От 1 декември', badge: stats?.dec1_delisted, icon: CalendarClock },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#EEF2F6] text-slate-900">
      {/* Calm, Sticky Translucent Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => setTab('search')}
            className="flex items-center gap-3 text-left cursor-pointer group"
          >
            <span className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center group-hover:bg-teal-600 group-hover:text-white transition-colors">
              <Pill className="w-5 h-5" />
            </span>
            <div>
              <div className="font-display font-bold text-base sm:text-lg text-slate-900 leading-tight">
                Къде ми е лекарството?
              </div>
              <div className="text-xs text-slate-500">
                Реални цени на НЗОК, генерици и аптеки в България
              </div>
            </div>
          </button>

          {/* Soft Accessibility, Currency & Presentation Controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={openPresentation}
              title="Отвори интерактивната презентация на проекта"
              className="soft-btn px-3 py-1.5 text-xs font-medium border bg-white text-slate-700 border-slate-200 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-900 flex items-center gap-1.5"
            >
              <Presentation className="w-3.5 h-3.5 text-teal-600" /> Презентация
            </button>
            <button
              onClick={() => setShowBgn((v) => !v)}
              aria-pressed={showBgn}
              title="Покажи и еквивалент в лева (1 € = 1.95583 лв.)"
              className={`soft-btn px-3 py-1.5 text-xs font-medium border flex items-center gap-1.5 ${
                showBgn
                  ? 'bg-teal-50 text-teal-800 border-teal-200'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Coins className="w-3.5 h-3.5" /> {showBgn ? '€ и лв.' : 'Само €'}
            </button>
            <button
              onClick={() => setElderMode((v) => !v)}
              aria-pressed={elderMode}
              title="Увеличи шрифта за по-лесно четене"
              className={`soft-btn px-3 py-1.5 text-xs font-medium border flex items-center gap-1.5 ${
                elderMode
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Type className="w-3.5 h-3.5" /> {elderMode ? 'А+ Вкл.' : 'Голям шрифт'}
            </button>
          </div>
        </div>

        {/* Clean Pill Navigation Bar */}
        <nav aria-label="Основна навигация" className="border-t border-slate-100 bg-slate-50/70">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex overflow-x-auto gap-1.5 py-2 no-scrollbar">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`soft-btn shrink-0 px-3.5 py-2 text-xs sm:text-sm font-semibold flex items-center gap-2 ${
                    active
                      ? 'bg-teal-700 text-white shadow-sm'
                      : 'bg-transparent text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`font-mono-num text-xs px-1.5 py-0.5 rounded-full ${
                        active ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-9">
        {tab === 'search' && (
          <SearchTab
            stats={stats}
            showBgn={showBgn}
            onSelectDrug={(id) => setSelectedDrugId(id)}
            onSwitchTab={(t) => setTab(t)}
          />
        )}
        {tab === 'ripoffs' && (
          <RipoffsTab showBgn={showBgn} onSelectDrug={(id) => setSelectedDrugId(id)} />
        )}
        {tab === 'dec1' && (
          <Dec1Tab showBgn={showBgn} onSelectDrug={(id) => setSelectedDrugId(id)} />
        )}
        {tab === 'shortages' && (
          <ShortagesTab
            onSelectDrug={(id) => setSelectedDrugId(id)}
            onReportShortage={(drug) => {
              setCheckerDrug(drug);
              setCheckerMode('shortage');
              setTab('checker');
            }}
          />
        )}
        {tab === 'checker' && (
          <CheckerComplaintTab
            initialDrug={checkerDrug}
            initialMode={checkerMode}
            showBgn={showBgn}
            onSelectDrugModal={(id) => setSelectedDrugId(id)}
            onComplaintGenerated={loadStats}
          />
        )}
        {tab === 'map' && (
          <MapTab initialDrug={mapDrug} showBgn={showBgn} onSightingPosted={loadStats} />
        )}
      </main>

      {/* Calm, Transparent Footer */}
      <footer className="bg-white border-t border-slate-200 mt-14 pb-20 sm:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 md:grid-cols-2 gap-8 text-xs text-slate-600">
          <div className="space-y-2.5">
            <p className="font-display font-bold text-sm text-slate-900">
              Къде ми е лекарството? · Отворен граждански проект (LiberHack Ed.2)
            </p>
            <p className="leading-relaxed">
              Създадено под свободен <strong>MIT лиценз</strong> с официални публични данни, за да могат пациентите да
              сравняват цени, да откриват по-евтини генерици и да реагират при дефицит или надценка. Информацията не
              замества консултация с лекар или фармацевт.
            </p>
            {stats?.community && (
              <p className="font-mono-num text-teal-700 font-medium">
                Общност на живо: {stats.community.sightingsTotal} сигнала от аптеки · {stats.community.complaintsTotal}{' '}
                генерирани сигнала
              </p>
            )}
          </div>

          <div className="space-y-2">
            <p className="font-semibold text-slate-800">Официални източници на данните:</p>
            <ul className="space-y-1.5">
              {(stats?.sources || []).map((s) => (
                <li key={s.name}>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-teal-700 underline decoration-slate-300 underline-offset-2 inline-flex items-center gap-1 transition-colors"
                  >
                    {s.name} <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </footer>

      {/* Drug Detail Modal */}
      <DrugModal
        drugId={selectedDrugId}
        showBgn={showBgn}
        onClose={() => setSelectedDrugId(null)}
        onSelectDrug={(id) => setSelectedDrugId(id)}
        onOpenChecker={(drug, mode) => {
          setCheckerDrug(drug);
          setCheckerMode(mode);
          setTab('checker');
        }}
        onOpenMapWithDrug={(drug) => {
          setMapDrug(drug);
          setTab('map');
        }}
      />
      {/* Grounded Local Smart Assistant */}
      <AssistantPanel
        showBgn={showBgn}
        totalDrugs={stats?.total_active_drugs}
        onSelectDrug={(id) => setSelectedDrugId(id)}
        onQuickAction={(targetTab, drug, mode) => {
          if (drug && targetTab === 'checker') {
            setCheckerDrug(drug);
            setCheckerMode(mode ?? (drug.shortage ? 'shortage' : 'overcharge'));
          } else if (targetTab === 'checker' && mode) {
            setCheckerMode(mode);
          }
          if (drug && targetTab === 'map') {
            setMapDrug(drug);
          }
          setTab(targetTab);
        }}
      />
    </div>
  );
}
