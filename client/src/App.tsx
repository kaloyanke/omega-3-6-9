import { useEffect, useState } from 'react';
import {
  Search,
  Flame,
  CalendarClock,
  ShieldAlert,
  Calculator,
  MapPin,
  Accessibility,
  Coins,
  ExternalLink,
  Pill,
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

export default function App() {
  const [tab, setTab] = useState<ActiveTab>('search');
  const [stats, setStats] = useState<Stats | null>(null);
  const [selectedDrugId, setSelectedDrugId] = useState<string | null>(null);
  const [checkerDrug, setCheckerDrug] = useState<Drug | null>(null);
  const [checkerMode, setCheckerMode] = useState<'overcharge' | 'shortage' | 'delisting'>('overcharge');
  const [mapDrug, setMapDrug] = useState<Drug | null>(null);

  // Accessibility & UX toggles
  const [elderMode, setElderMode] = useState(false);
  const [showBgn, setShowBgn] = useState(true);

  function loadStats() {
    api.getStats().then(setStats).catch(() => {});
  }

  useEffect(() => {
    loadStats();
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('elder-mode', elderMode);
  }, [elderMode]);

  const navItems: { id: ActiveTab; label: string; badge?: string | number; icon: typeof Search }[] = [
    { id: 'search', label: 'Търсачка', icon: Search },
    { id: 'ripoffs', label: 'Надценки', badge: stats ? `${stats.max_markup_ratio}×` : undefined, icon: Flame },
    { id: 'dec1', label: '1 декември', badge: stats?.dec1_delisted ? `${stats.dec1_delisted}!` : undefined, icon: CalendarClock },
    { id: 'shortages', label: 'Дефицит', badge: stats?.shortage_flagged_drugs, icon: ShieldAlert },
    { id: 'checker', label: 'Сигнал / Бон', icon: Calculator },
    { id: 'map', label: 'Карта Бургас', badge: stats?.burgas_pharmacies_count, icon: MapPin },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F4EC] text-[#111111]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-[#111111] text-white border-b-4 border-[#C8FF00]">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => setTab('search')}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <span className="bg-[#C8FF00] text-[#111111] p-2 border-2 border-white">
              <Pill className="w-6 h-6" />
            </span>
            <div>
              <div className="font-display font-extrabold text-lg sm:text-xl leading-none tracking-tight group-hover:text-[#C8FF00] transition">
                КЪДЕ МИ Е ЛЕКАРСТВОТО?
              </div>
              <div className="text-[11px] font-mono-num text-white/65">
                LIBERHACK ED.2 · ГРАЖДАНСКИ ПЪНК СРЕЩУ ДЕФИЦИТА И НАДЦЕНКИТЕ
              </div>
            </div>
          </button>

          {/* Accessibility & Currency Controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowBgn((v) => !v)}
              title="Покажи и еквивалент в лева (1 € = 1.95583 лв.)"
              className={`px-2.5 py-1.5 text-xs font-mono-num font-bold border-2 flex items-center gap-1.5 cursor-pointer transition ${
                showBgn
                  ? 'bg-[#FFE600] text-[#111111] border-[#FFE600]'
                  : 'bg-transparent text-white border-white/40 hover:border-white'
              }`}
            >
              <Coins className="w-3.5 h-3.5" /> {showBgn ? '€ + лв.' : 'Само €'}
            </button>
            <button
              onClick={() => setElderMode((v) => !v)}
              title="Увеличи шрифта за по-лесно четене"
              className={`px-2.5 py-1.5 text-xs font-bold border-2 flex items-center gap-1.5 cursor-pointer transition ${
                elderMode
                  ? 'bg-[#C8FF00] text-[#111111] border-[#C8FF00]'
                  : 'bg-transparent text-white border-white/40 hover:border-white'
              }`}
            >
              <Accessibility className="w-4 h-4" /> А+ {elderMode ? 'ВКЛ.' : 'Голям шрифт'}
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <nav aria-label="Основна навигация" className="bg-[#1C1C20] border-t border-white/15">
          <div className="max-w-7xl mx-auto px-4 flex overflow-x-auto gap-1.5 py-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`shrink-0 px-3.5 py-2 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 border-2 transition cursor-pointer ${
                    active
                      ? 'bg-[#C8FF00] text-[#111111] border-[#111111]'
                      : 'bg-transparent text-white/85 border-transparent hover:border-white/40 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`font-mono-num text-[10px] px-1.5 py-0.5 ${
                        active ? 'bg-[#111111] text-[#C8FF00]' : 'bg-white/15 text-white'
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

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 sm:py-8">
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

      {/* Footer with Real Official Sources + Open Source License */}
      <footer className="bg-[#111111] text-white border-t-4 border-[#111111] mt-12">
        <div className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
          <div className="space-y-2">
            <p className="font-display font-extrabold text-base text-[#C8FF00]">
              „Системата разчита на мълчанието ти. Вдигни шум!“
            </p>
            <p className="text-white/75 leading-relaxed">
              Създадено на <strong>LiberHack · Edition 2</strong> (27–29 ноември 2026, Бургас) под отворен{' '}
              <strong>MIT лиценз</strong>. Информацията не замества лекарска консултация — при смяна на лекарство с
              по-евтин генерик, винаги се консултирайте с лекар или фармацевт.
            </p>
            {stats?.community && (
              <p className="font-mono-num text-[#C8FF00]">
                Общност на живо: {stats.community.sightingsTotal} сигнала от аптеки · {stats.community.complaintsTotal}{' '}
                генерирани официални жалби
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="font-extrabold uppercase text-white/90">Официални публични източници (100% реални данни):</p>
            <ul className="space-y-1 text-white/75">
              {(stats?.sources || []).map((s) => (
                <li key={s.name}>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-[#C8FF00] underline inline-flex items-center gap-1"
                  >
                    {s.name} <ExternalLink className="w-3 h-3" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </footer>

      {/* Drug X-Ray Modal */}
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
    </div>
  );
}
