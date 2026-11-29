import { useEffect, useRef, useState, type ReactNode } from 'react';
import HelixRibbonHero, { MED_IMAGES, type HelixProject } from '@/components/ui/helix-ribbon-hero';
import {
  ArrowRight,
  Database,
  ShieldCheck,
  Scale,
  MapPin,
  CalendarClock,
  ReceiptText,
  AlertCircle,
  Github,
  Sparkles,
  Search,
  FileWarning,
  Lock,
  Cpu,
  HeartHandshake,
  Type,
  Coins,
  CheckCircle2,
  EyeOff,
  Clock,
  HelpCircle,
} from 'lucide-react';
import type { ActiveTab, Stats } from '../types';

interface Props {
  stats: Stats | null;
  onEnterApp: (tab?: ActiveTab) => void;
}

/** Lightweight scroll-reveal wrapper using IntersectionObserver (respects reduced motion) */
function Reveal({
  children,
  delayMs = 0,
  className = '',
}: {
  children: ReactNode;
  delayMs?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.14, rootMargin: '0px 0px -40px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transition-all duration-700 ease-out will-change-transform ${
        shown ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function PresentationPage({ stats, onEnterApp }: Props) {
  const totalDrugs = stats?.total_active_drugs?.toLocaleString('bg-BG') || '4 177';
  const rxCount = stats?.total_rx_drugs?.toLocaleString('bg-BG') || '2 227';
  const otcCount = stats?.total_otc_drugs?.toLocaleString('bg-BG') || '1 950';
  const uniqueMolecules = stats?.unique_molecules?.toLocaleString('bg-BG') || '875';
  const maxMarkup = stats?.max_markup_ratio
    ? String(stats.max_markup_ratio).replace('.', ',')
    : '8,71';
  const pharmaciesCount = stats?.burgas_pharmacies_count || 48;
  const dec1Total = stats?.dec1_changes_total || 36;
  const dec1Delisted = stats?.dec1_delisted || 7;
  const dec1Added = stats?.dec1_added || 26;

  // Slide 3 ("Един интерфейс. Шест полезни действия.") mapped straight into the 3D Helix + clickable 6-card grid
  const sixActionSlides: HelixProject[] = [
    {
      src: MED_IMAGES.pharmacy,
      title: '01 • ТЪРСИ — лекарство, молекула или симптом',
      tag: 'search',
    },
    {
      src: MED_IMAGES.capsules1,
      title: '02 • СРАВНИ — генерици, цени и доплащане',
      tag: 'ripoffs',
    },
    {
      src: MED_IMAGES.vitamins,
      title: '03 • ПРОВЕРИ — касов бон срещу законов таван',
      tag: 'checker',
    },
    {
      src: MED_IMAGES.labDrops,
      title: '04 • ПОДАЙ СИГНАЛ — КЗП, ИАЛ или МЗ',
      tag: 'checker',
    },
    {
      src: MED_IMAGES.wellness,
      title: `05 • ОТКРИЙ — ${pharmaciesCount} аптеки и сигнали`,
      tag: 'map',
    },
    {
      src: MED_IMAGES.capsules2,
      title: '06 • ПЛАНИРАЙ — промени 01.12 и дефицити',
      tag: 'dec1',
    },
    { src: MED_IMAGES.capsules1, title: 'Данни НЗОК · 2 227 продукта' },
    { src: MED_IMAGES.pharmacy, title: 'НСЦРЛП ОТС · 1 950 продукта' },
    { src: MED_IMAGES.capsules2, title: '875 уникални молекули (INN)' },
    { src: MED_IMAGES.labDrops, title: 'Ранно предупреждение · МЗ' },
    { src: MED_IMAGES.wellness, title: 'Бургас · OpenStreetMap' },
    { src: MED_IMAGES.vitamins, title: 'MIT Open Source · LiberHack' },
  ];

  const sixActions = [
    {
      num: '01',
      title: 'ТЪРСИ',
      desc: 'По лекарство, активна молекула или симптом.',
      icon: Search,
      tab: 'search' as ActiveTab,
      accent: 'text-teal-300',
    },
    {
      num: '02',
      title: 'СРАВНИ',
      desc: 'Виж генерични варианти, цени и доплащане.',
      icon: Scale,
      tab: 'ripoffs' as ActiveTab,
      accent: 'text-amber-300',
    },
    {
      num: '03',
      title: 'ПРОВЕРИ',
      desc: 'Свери платеното със законовия таван.',
      icon: ReceiptText,
      tab: 'checker' as ActiveTab,
      accent: 'text-sky-300',
    },
    {
      num: '04',
      title: 'ПОДАЙ СИГНАЛ',
      desc: 'Подготви проект на жалба към компетентен орган.',
      icon: FileWarning,
      tab: 'checker' as ActiveTab,
      accent: 'text-rose-300',
    },
    {
      num: '05',
      title: 'ОТКРИЙ',
      desc: 'Провери карта на аптеките и граждански сигнали.',
      icon: MapPin,
      tab: 'map' as ActiveTab,
      accent: 'text-emerald-300',
    },
    {
      num: '06',
      title: 'ПЛАНИРАЙ',
      desc: 'Виж очаквани промени и предупреждения за дефицит.',
      icon: CalendarClock,
      tab: 'dec1' as ActiveTab,
      accent: 'text-violet-300',
    },
  ];

  return (
    <main className="w-full bg-slate-950 text-white selection:bg-teal-400 selection:text-slate-950">
      {/* SLIDE 1 + 3D HELIX ANIMATION + SLIDE 3 (6 ACTIONS GRID) */}
      <HelixRibbonHero
        screens={4}
        greeting="КЪДЕ МИ Е"
        name="ЛЕКАРСТВОТО?"
        count="( LIBERHACK · EDITION 2 · НОЕМВРИ 2026 )"
        bio="Данните за лекарствата стават разбираеми. Правата на пациентите — видими. Граждански инструмент за прозрачност: сравнение · дефицити · надценки · аптеки."
        scrollHint="Скролни за презентацията"
        background="#0b4f4a"
        foreground="#f8fafc"
        brand="LiberHack Ed.2 · omega-3-6-9"
        links={[
          { label: 'Проблемът', href: '#slide-problem' },
          { label: 'Решението', href: '#slide-solution' },
          { label: 'Данните', href: '#slide-data' },
          { label: 'Предупреждение', href: '#slide-warning' },
          { label: 'Действие', href: '#slide-action' },
          { label: 'Бургас', href: '#slide-burgas' },
          { label: 'Продуктът', href: '#slide-product' },
        ]}
        badges={[
          { label: 'ГРАЖДАНСКИ ИНСТРУМЕНТ ЗА ПРОЗРАЧНОСТ', icon: 'pill' },
          { label: `${totalDrugs} ЛЕКАРСТВА · ДО ${maxMarkup}× РАЗЛИКА`, icon: 'scale' },
          { label: `${pharmaciesCount} АПТЕКИ В БУРГАС · MIT`, icon: 'activity' },
        ]}
        projects={sixActionSlides}
        cta={{
          label: 'Към живото демо',
          href: '/',
          onClick: () => onEnterApp('search'),
        }}
        onCardClick={(project) => {
          onEnterApp((project.tag as ActiveTab) || 'search');
        }}
      />

      {/* SLIDE 2: ПРОБЛЕМЪТ */}
      <section
        id="slide-problem"
        className="relative border-t border-white/10 bg-gradient-to-b from-slate-950 via-slate-950 to-slate-900/80"
      >
        <div className="mx-auto max-w-6xl px-6 py-24 sm:py-28 space-y-12">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-rose-400/30 bg-rose-400/10 px-3.5 py-1 text-xs font-bold text-rose-300 uppercase tracking-widest">
              02 · Проблемът
            </span>
            <h2 className="mt-4 font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white max-w-4xl leading-tight">
              За пациента аптечният пазар често е черна кутия
            </h2>
            <p className="mt-3 text-base sm:text-lg text-slate-300 max-w-3xl leading-relaxed">
              Цената, наличността и промените в реимбурсацията са разпръснати в различни източници.
            </p>
          </Reveal>

          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                icon: EyeOff,
                color: 'text-amber-300',
                title: 'Еднаква молекула, различна цена',
                text: 'Марковото име трудно показва дали съществува по-достъпен генерик. Сравнението отнема време.',
              },
              {
                icon: Clock,
                color: 'text-rose-300',
                title: 'Дефицитът се усеща късно',
                text: 'Официалните уведомления и забраните за износ са трудни за свързване с конкретно лекарство и регион.',
              },
              {
                icon: HelpCircle,
                color: 'text-sky-300',
                title: 'Трудно е да реагираш',
                text: 'Касовият бон не обяснява сам по себе си законовия таван или към коя институция да подадеш сигнал.',
              },
            ].map((card, i) => {
              const Icon = card.icon;
              return (
                <Reveal key={card.title} delayMs={i * 110}>
                  <div className="h-full rounded-2xl border border-white/10 bg-white/[0.04] p-7 backdrop-blur transition-transform duration-300 hover:-translate-y-1 hover:border-white/20">
                    <Icon className={`mb-4 h-7 w-7 ${card.color}`} />
                    <h3 className="font-display text-xl font-bold text-white">{card.title}</h3>
                    <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">{card.text}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>

          <Reveal delayMs={260}>
            <div className="rounded-2xl border border-teal-400/30 bg-teal-500/10 px-6 py-5 text-base sm:text-lg font-semibold text-teal-100 flex items-center gap-3">
              <Sparkles className="w-5 h-5 text-teal-300 shrink-0" />
              <span>Нужен е превод от „официални регистри“ към „какво означава това за мен?“</span>
            </div>
          </Reveal>
        </div>
      </section>

      {/* SLIDE 3: РЕШЕНИЕТО */}
      <section
        id="slide-solution"
        className="relative border-t border-white/10 bg-slate-900/60"
      >
        <div className="mx-auto max-w-6xl px-6 py-24 sm:py-28 space-y-12">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-400/10 px-3.5 py-1 text-xs font-bold text-teal-300 uppercase tracking-widest">
              03 · Решението
            </span>
            <h2 className="mt-4 font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
              Един интерфейс. Шест полезни действия.
            </h2>
            <p className="mt-3 text-base sm:text-lg text-slate-300 max-w-3xl leading-relaxed">
              Приложението събира публични данни и превръща проверката в следваща стъпка. Кликни на всяко действие, за
              да го отвориш директно в живото приложение.
            </p>
          </Reveal>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {sixActions.map((act, i) => {
              const Icon = act.icon;
              return (
                <Reveal key={act.num} delayMs={i * 75}>
                  <button
                    type="button"
                    onClick={() => onEnterApp(act.tab)}
                    className="group w-full h-full text-left rounded-2xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] hover:border-teal-300/40 p-6 transition-all duration-300 hover:-translate-y-1 cursor-pointer flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num text-xs font-bold tracking-widest text-slate-400">
                          {act.num}
                        </span>
                        <Icon className={`w-5 h-5 ${act.accent}`} />
                      </div>
                      <h3 className="font-display text-xl font-extrabold tracking-wide text-white group-hover:text-teal-200 transition-colors">
                        {act.title}
                      </h3>
                      <p className="text-sm text-slate-300 leading-relaxed">{act.desc}</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300 opacity-80 group-hover:opacity-100">
                      Отвори модула <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  </button>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* SLIDE 4: ДАННИТЕ */}
      <section
        id="slide-data"
        className="relative border-t border-white/10 bg-slate-950"
      >
        <div className="mx-auto max-w-6xl px-6 py-24 sm:py-28 space-y-12">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-400/10 px-3.5 py-1 text-xs font-bold text-sky-300 uppercase tracking-widest">
              04 · Данните
            </span>
            <h2 className="mt-4 font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
              От публичните регистри — към сравним избор
            </h2>
            <p className="mt-3 text-base sm:text-lg text-slate-300 max-w-3xl leading-relaxed">
              Обхватът на проекта обединява рецептурни и безрецептурни продукти в единна, проверима база.
            </p>
          </Reveal>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                val: totalDrugs,
                color: 'text-teal-300',
                label: 'лекарствени продукта',
                sub: `${rxCount} по рецепта · ${otcCount} без рецепта`,
              },
              {
                val: uniqueMolecules,
                color: 'text-sky-300',
                label: 'уникални молекули',
                sub: 'INN помага да сравняваш същността',
              },
              {
                val: `${maxMarkup}×`,
                color: 'text-amber-300',
                label: 'до толкова разлика',
                sub: 'най-висока открита надценка в данните',
              },
              {
                val: '€ + лв.',
                color: 'text-emerald-300',
                label: 'двойно показване',
                sub: 'курсът в приложението: 1,95583',
              },
            ].map((kpi, i) => (
              <Reveal key={kpi.label} delayMs={i * 90}>
                <div className="h-full rounded-2xl border border-white/10 bg-white/[0.04] p-7">
                  <div className={`font-mono-num text-4xl sm:text-5xl font-extrabold ${kpi.color}`}>{kpi.val}</div>
                  <div className="mt-3 text-base font-bold text-white">{kpi.label}</div>
                  <div className="mt-1.5 text-xs sm:text-sm text-slate-400 leading-relaxed">{kpi.sub}</div>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal delayMs={280}>
            <div className="rounded-2xl border border-white/10 bg-gradient-to-r from-teal-950/70 to-slate-900 p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-teal-300">
                  Търсенето е направено за хората
                </p>
                <p className="mt-1 text-base sm:text-lg font-semibold text-white">
                  Кирилица и латиница · търсене по симптоми · групиране по сила и форма
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEnterApp('search')}
                className="inline-flex items-center gap-2 rounded-full bg-teal-400 hover:bg-teal-300 text-slate-950 font-bold px-5 py-2.5 text-xs sm:text-sm cursor-pointer transition"
              >
                Тествай търсачката <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </Reveal>
        </div>
      </section>

      {/* SLIDE 5: РАННО ПРЕДУПРЕЖДЕНИЕ */}
      <section
        id="slide-warning"
        className="relative border-t border-white/10 bg-slate-900/60"
      >
        <div className="mx-auto max-w-6xl px-6 py-24 sm:py-28 space-y-12">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3.5 py-1 text-xs font-bold text-amber-300 uppercase tracking-widest">
              05 · Ранно предупреждение
            </span>
            <h2 className="mt-4 font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white max-w-4xl leading-tight">
              Промяната е по-лесна за посрещане, когато я видиш навреме
            </h2>
            <p className="mt-3 text-base sm:text-lg text-slate-300 max-w-3xl leading-relaxed">
              Сравнение на списъците на НЗОК и сигнали за недостиг от официални източници.
            </p>
          </Reveal>

          <div className="grid gap-6 md:grid-cols-2">
            <Reveal delayMs={80}>
              <div className="h-full rounded-3xl border border-amber-400/25 bg-gradient-to-br from-amber-500/10 via-slate-900/80 to-slate-900 p-8 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-widest text-amber-300">
                      Промени от 1 декември
                    </span>
                    <CalendarClock className="w-6 h-6 text-amber-300" />
                  </div>
                  <div className="font-mono-num text-5xl sm:text-6xl font-extrabold text-white">{dec1Total}</div>
                  <div className="text-lg font-bold text-amber-100">промени в списъка на НЗОК</div>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    <strong className="text-white">{dec1Delisted} заличени</strong> ·{' '}
                    <strong className="text-white">{dec1Added} добавени</strong> · промени в доплащането (напр. Eliquis
                    +13,15 €).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterApp('dec1')}
                  className="self-start inline-flex items-center gap-2 text-sm font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                >
                  Виж списъка за 01.12 <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </Reveal>

            <Reveal delayMs={180}>
              <div className="h-full rounded-3xl border border-rose-400/25 bg-gradient-to-br from-rose-500/10 via-slate-900/80 to-slate-900 p-8 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-widest text-rose-300">
                      Сигнали за недостиг
                    </span>
                    <AlertCircle className="w-6 h-6 text-rose-300" />
                  </div>
                  <div className="font-mono-num text-5xl sm:text-6xl font-extrabold text-white">57%</div>
                  <div className="text-lg font-bold text-rose-100">засегнати области</div>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    Примерът в проекта: <strong className="text-white">Prolia</strong> (57% от областите). За{' '}
                    <strong className="text-white">Salofalk</strong> е посочено <strong className="text-white">50%</strong>{' '}
                    (по Заповед № РД-01-392 МЗ).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterApp('shortages')}
                  className="self-start inline-flex items-center gap-2 text-sm font-bold text-rose-300 hover:text-rose-200 cursor-pointer"
                >
                  Виж дефицитните групи <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </Reveal>
          </div>

          <Reveal delayMs={240}>
            <p className="text-xs sm:text-sm text-slate-400 border-l-2 border-slate-700 pl-4">
              Сигналите са ориентир, не гаранция за наличност в конкретна аптека. Проверявай дата и източник.
            </p>
          </Reveal>
        </div>
      </section>

      {/* SLIDE 6: ОТ ПРОВЕРКА КЪМ ДЕЙСТВИЕ */}
      <section
        id="slide-action"
        className="relative border-t border-white/10 bg-slate-950"
      >
        <div className="mx-auto max-w-6xl px-6 py-24 sm:py-28 space-y-12">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3.5 py-1 text-xs font-bold text-emerald-300 uppercase tracking-widest">
              06 · От проверка към действие
            </span>
            <h2 className="mt-4 font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white max-w-4xl leading-tight">
              Разбираем отговор на въпроса: „Платих ли повече?“
            </h2>
            <p className="mt-3 text-base sm:text-lg text-slate-300 max-w-3xl leading-relaxed">
              Калкулаторът сравнява касовата бележка с приложимия законов таван по чл. 261а ЗЛПХМ.
            </p>
          </Reveal>

          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'ВЪВЕДИ',
                text: 'Избери лекарството и въведи платената сума (в € или лв.).',
              },
              {
                step: '02',
                title: 'СРАВНИ',
                text: 'Виж мигновен резултат спрямо максималната законова цена.',
              },
              {
                step: '03',
                title: 'РЕАГИРАЙ',
                text: 'Генерирай готов проект на сигнал до КЗП, ИАЛ или МЗ.',
              },
            ].map((s, i) => (
              <Reveal key={s.step} delayMs={i * 110}>
                <div className="h-full rounded-2xl border border-white/10 bg-white/[0.04] p-7 space-y-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-400/15 border border-teal-400/30 font-mono-num text-sm font-extrabold text-teal-300">
                    {s.step}
                  </span>
                  <h3 className="font-display text-2xl font-extrabold text-white">{s.title}</h3>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">{s.text}</p>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal delayMs={260}>
            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 max-w-3xl">
                <Lock className="w-6 h-6 text-emerald-300 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-bold text-base text-emerald-100">Поверителност по замисъл (Privacy by Design)</h3>
                  <p className="text-sm text-emerald-200/85 mt-1 leading-relaxed">
                    Личните данни за проекта на жалба не се записват на сървъра; потребителят преглежда текста преди
                    изпращане.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onEnterApp('checker')}
                className="inline-flex items-center gap-2 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold px-5 py-2.5 text-xs sm:text-sm cursor-pointer transition"
              >
                Провери касов бон <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </Reveal>
        </div>
      </section>

      {/* SLIDE 7: В КВАРТАЛА */}
      <section
        id="slide-burgas"
        className="relative border-t border-white/10 bg-slate-900/60"
      >
        <div className="mx-auto max-w-6xl px-6 py-24 sm:py-28 space-y-12">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-400/10 px-3.5 py-1 text-xs font-bold text-teal-300 uppercase tracking-widest">
              07 · В квартала
            </span>
            <h2 className="mt-4 font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white max-w-4xl leading-tight">
              Официални цени, местна информация, по-добра достъпност
            </h2>
            <p className="mt-3 text-base sm:text-lg text-slate-300 max-w-3xl leading-relaxed">
              Картата свързва данните за аптеките с информация от общността и директни връзки за онлайн проверка.
            </p>
          </Reveal>

          <div className="grid gap-6 md:grid-cols-3">
            <Reveal delayMs={60}>
              <div className="h-full rounded-2xl border border-teal-400/30 bg-teal-500/10 p-7 space-y-3">
                <MapPin className="w-7 h-7 text-teal-300" />
                <div className="text-xs font-bold uppercase tracking-widest text-teal-300">Бургас</div>
                <div className="font-mono-num text-4xl font-extrabold text-white">{pharmaciesCount} аптеки</div>
                <p className="text-sm text-slate-200 leading-relaxed">
                  {pharmaciesCount} реални аптеки в картата (OpenStreetMap) с подредба по цена, разстояние или баланс
                  между двете.
                </p>
              </div>
            </Reveal>

            <Reveal delayMs={150}>
              <div className="h-full rounded-2xl border border-white/10 bg-white/[0.04] p-7 space-y-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-300" />
                <h3 className="font-display text-xl font-bold text-white">Ясно е кое е потвърдено</h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  <strong>Законова цена ≠ наличност.</strong> Гражданските сигнали са отделно обозначени от официалния
                  ценови таван.
                </p>
              </div>
            </Reveal>

            <Reveal delayMs={240}>
              <div className="h-full rounded-2xl border border-white/10 bg-white/[0.04] p-7 space-y-3">
                <div className="flex items-center gap-2 text-sky-300">
                  <Type className="w-6 h-6" />
                  <Coins className="w-6 h-6" />
                </div>
                <h3 className="font-display text-xl font-bold text-white">По-достъпно за повече хора</h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Режим за <strong>голям шрифт (А+)</strong>, търсене по кирилица и латиница и двоен показ в{' '}
                  <strong>евро и лева</strong>.
                </p>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* SLIDE 8: ПРОДУКТЪТ + LIVE DEMO LAUNCHER */}
      <section
        id="slide-product"
        className="relative border-t border-white/10 bg-slate-950"
      >
        <div className="mx-auto max-w-6xl px-6 py-24 sm:py-28 space-y-14">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-400/10 px-3.5 py-1 text-xs font-bold text-teal-300 uppercase tracking-widest">
              08 · Продуктът
            </span>
            <h2 className="mt-4 font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white max-w-4xl leading-tight">
              Отворен код. Проверими източници. Полезна следваща стъпка.
            </h2>
            <p className="mt-3 text-base sm:text-lg text-slate-300 max-w-3xl leading-relaxed">
              Създаден като граждански проект, който поставя пациента в центъра.
            </p>
          </Reveal>

          <div className="grid gap-6 md:grid-cols-3">
            <Reveal delayMs={60}>
              <div className="h-full rounded-2xl border border-white/10 bg-white/[0.04] p-7 space-y-3">
                <Database className="h-7 w-7 text-teal-300" />
                <div className="text-xs font-bold uppercase tracking-widest text-teal-300">Източници</div>
                <p className="text-base font-semibold text-white leading-relaxed">
                  НЗОК · НСЦРЛП · Министерство на здравеопазването · OpenStreetMap
                </p>
              </div>
            </Reveal>

            <Reveal delayMs={150}>
              <div className="h-full rounded-2xl border border-white/10 bg-white/[0.04] p-7 space-y-3">
                <Cpu className="h-7 w-7 text-sky-300" />
                <div className="text-xs font-bold uppercase tracking-widest text-sky-300">Технология</div>
                <p className="text-base font-semibold text-white leading-relaxed">
                  React + TypeScript · Node.js + Express · SQLite · Python ETL
                </p>
              </div>
            </Reveal>

            <Reveal delayMs={240}>
              <div className="h-full rounded-2xl border border-white/10 bg-white/[0.04] p-7 space-y-3">
                <HeartHandshake className="h-7 w-7 text-emerald-300" />
                <div className="text-xs font-bold uppercase tracking-widest text-emerald-300">Принципи</div>
                <p className="text-base font-semibold text-white leading-relaxed">
                  MIT лиценз · ясно разграничение на данните · лични данни извън сървъра
                </p>
              </div>
            </Reveal>
          </div>

          {/* Roadmap Strip (Honest Next Steps for LiberHack Q&A) */}
          <Reveal delayMs={180}>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-7 space-y-4">
              <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
                Следващи стъпки (Roadmap)
              </div>
              <div className="grid gap-4 md:grid-cols-3 text-sm">
                <div className="space-y-1">
                  <div className="font-bold text-white">1. Локален асистент (вече активен)</div>
                  <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                    Отговаря на български директно от официалните 4 177 лекарства и генерира чисти линкове към 6 БГ
                    вериги — без халюцинации.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="font-bold text-white">2. AI + OCR на касов бон</div>
                  <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                    Снимка на касовата бележка автоматично разпознава лекарството, цената и аптеката и проверява чл. 261а
                    ЗЛПХМ за 2 секунди.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="font-bold text-white">3. Отворено СЕСПА API</div>
                  <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                    Готова архитектура за мигновена интеграция на живи наличности, щом държавата отвори публично данните
                    на СЕСПА за гражданите.
                  </p>
                </div>
              </div>
            </div>
          </Reveal>

          {/* Closing Punchline & Live Demo Launcher */}
          <Reveal delayMs={200}>
            <div className="rounded-3xl border border-teal-400/35 bg-gradient-to-br from-teal-950/90 via-slate-900 to-slate-900 p-8 sm:p-12 space-y-8">
              <div className="space-y-3">
                <p className="font-display text-2xl sm:text-4xl font-extrabold text-white leading-tight">
                  Информираният пациент задава по-добри въпроси.
                </p>
                <p className="text-sm sm:text-base text-teal-200/90 italic">
                  Къде ми е лекарството? · „Не просто поправяй — разобличавай, иронизирай и преобразявай.“
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onEnterApp('search')}
                  className="inline-flex items-center gap-2 rounded-full bg-teal-400 hover:bg-teal-300 text-slate-950 font-extrabold px-7 py-3.5 text-sm sm:text-base cursor-pointer transition shadow-lg shadow-teal-500/20"
                >
                  Отвори живото приложение <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="https://github.com/kaloyanke/omega-3-6-9"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold px-5 py-3.5 text-sm transition"
                >
                  <Github className="w-4 h-4" /> GitHub (MIT)
                </a>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
                {[
                  { id: 'ripoffs' as ActiveTab, label: `Скрити надценки до ${maxMarkup}×`, icon: Scale },
                  { id: 'map' as ActiveTab, label: `Карта: ${pharmaciesCount} аптеки в Бургас`, icon: MapPin },
                  { id: 'dec1' as ActiveTab, label: `Промени 01.12 (${dec1Total})`, icon: CalendarClock },
                  { id: 'shortages' as ActiveTab, label: 'Дефицити (МЗ)', icon: AlertCircle },
                  { id: 'checker' as ActiveTab, label: 'Провери бон / Сигнал КЗП', icon: ReceiptText },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onEnterApp(item.id)}
                      className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-teal-400/20 hover:border-teal-300/50 px-3.5 py-2 text-xs font-semibold text-slate-100 cursor-pointer transition"
                    >
                      <Icon className="w-3.5 h-3.5 text-teal-300" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-slate-400 flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                Числата и функционалностите са базирани на официалните публични регистри; актуалността им зависи от
                обновяването на източниците.
              </p>
            </div>
          </Reveal>
        </div>
      </section>
    </main>
  );
}
