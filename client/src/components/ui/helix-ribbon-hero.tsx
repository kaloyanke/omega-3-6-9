"use client"

import * as React from "react"
import { Pill, Scale, Activity, Sparkles, ArrowDown, Github, ArrowRight } from "lucide-react"

export type HelixProject = {
  /** Снимка с пропорция около 3:2 */
  src: string
  /** Надпис под картата във финалната решетка */
  title: string
  /** Незадължителен таг (напр. целеви таб при клик) */
  tag?: string
}

export type HelixBadge = {
  label: string
  icon?: "pill" | "scale" | "activity"
}

export interface HelixRibbonHeroProps {
  /** Височина на сцената (дефинирана дължина, по подразбиране 100svh) */
  height?: string
  /** Брой екранни височини за скрол историята */
  screens?: number
  /** Първи ред на заглавието */
  greeting?: string
  /** Втори ред на заглавието */
  name?: string
  portrait?: string
  portraitAlt?: string
  /** До 12 кадъра в спиралата; първите 6 оформят финалната решетка */
  projects?: HelixProject[]
  /** 3 плаващи значки с паралакс при скрол */
  badges?: [HelixBadge, HelixBadge, HelixBadge]
  brand?: string
  links?: { label: string; href: string }[]
  cta?: { label: string; href: string; onClick?: () => void }
  /** Малък етикет до заглавието */
  count?: string
  /** Описание в долната част */
  bio?: string
  scrollHint?: string
  /** Цвят на фона */
  background?: string
  /** Цвят на текста */
  foreground?: string
  autoPlay?: boolean
  fontHref?: string | null
  onCardClick?: (project: HelixProject, index: number) => void
  className?: string
}

const FONT_HREF =
  "https://fonts.googleapis.com/css2?family=Oswald:wght@700&family=Inter+Tight:wght@500;600;700&display=swap"

// Тематични снимки на капсули, лекарства, аптеки и лаборатории (Unsplash)
export const MED_IMAGES = {
  portrait:
    "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=900&q=80",
  capsules1:
    "https://images.unsplash.com/photo-1550572017-edd951aa8f72?auto=format&fit=crop&w=1200&q=80",
  capsules2:
    "https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=1200&q=80",
  pharmacy:
    "https://images.unsplash.com/photo-1631549916768-4119b2e5f926?auto=format&fit=crop&w=1200&q=80",
  vitamins:
    "https://images.unsplash.com/photo-1471864190281-a93a3070b6de?auto=format&fit=crop&w=1200&q=80",
  labDrops:
    "https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=1200&q=80",
  wellness:
    "https://images.unsplash.com/photo-1505751172876-fa1923c5c528?auto=format&fit=crop&w=1200&q=80",
}

const DEFAULT_PROJECTS: HelixProject[] = [
  { src: MED_IMAGES.capsules1, title: "01 • Скрити надценки до 8.71×" },
  { src: MED_IMAGES.pharmacy, title: "02 • 4 177 лекарства (НЗОК + ОТС)" },
  { src: MED_IMAGES.capsules2, title: "03 • Шокът от 01.12.2026" },
  { src: MED_IMAGES.labDrops, title: "04 • Дефицити и забрани за износ" },
  { src: MED_IMAGES.wellness, title: "05 • Карта: 48 аптеки в Бургас" },
  { src: MED_IMAGES.vitamins, title: "06 • Сигнал до КЗП / ИАЛ за 10 сек" },
  { src: MED_IMAGES.capsules1, title: "Официален регистър НЗОК" },
  { src: MED_IMAGES.pharmacy, title: "Регистър ОТС без рецепта" },
  { src: MED_IMAGES.capsules2, title: "Обединени милиграми" },
  { src: MED_IMAGES.labDrops, title: "Заповед РД-01-392 МЗ" },
  { src: MED_IMAGES.wellness, title: "Честни цени и наличности" },
  { src: MED_IMAGES.vitamins, title: "MIT Open Source · LiberHack" },
]

const DEFAULT_BADGES: [HelixBadge, HelixBadge, HelixBadge] = [
  { label: "4 177 РЕАЛНИ ЛЕКАРСТВА", icon: "pill" },
  { label: "ДО 8.71× СКРИТА НАДЦЕНКА", icon: "scale" },
  { label: "48 АПТЕКИ В БУРГАС · MIT", icon: "activity" },
]

const DEFAULT_LINKS = [
  { label: "Начало", href: "#top" },
  { label: "6 Модула", href: "#pitch-grid" },
  { label: "Данни и архитектура", href: "#pitch-details" },
  { label: "GitHub", href: "https://github.com/kaloyanke/omega-3-6-9" },
]

// #region motion
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
export const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a))
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
export const easeSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t)

export const PHASE = {
  bio: [0, 0.06],
  split: [0.08, 0.36],
  helix: [0.02, 0.62],
  grid: [0.53, 0.63],
  gridStagger: 0.026,
  gridScroll: [0.8, 1],
  calmOut: [0.04, 0.2],
  calmIn: [0.42, 0.58],
}

export const HELIX = { perTurn: 7, slices: 4, pitch: 1.34, tiltZ: -17, tiltX: -9 }

export function headline(p: number) {
  const t = easeInOut(seg(p, PHASE.split[0], PHASE.split[1]))
  return { l1: t, l2: -t, gone: t >= 1 }
}

export function helix(p: number) {
  const t = seg(p, PHASE.helix[0], PHASE.helix[1])
  return { rise: easeSine(t) * 0.35 + t * 0.65, spin: -0.85 * Math.PI + t * 2.1 * Math.PI, t }
}

export function gridCard(p: number, i: number) {
  const a = PHASE.grid[0] + i * PHASE.gridStagger
  return easeOut(seg(p, a, a + (PHASE.grid[1] - PHASE.grid[0])))
}

export function gridScroll(p: number) {
  return easeInOut(seg(p, PHASE.gridScroll[0], PHASE.gridScroll[1]))
}

export const AUTO = { play: 10000, hold: 2400, rewind: 3400, rest: 1600 }
export function autoProgress(ms: number) {
  const cycle = AUTO.play + AUTO.hold + AUTO.rewind + AUTO.rest
  const m = ((ms % cycle) + cycle) % cycle
  if (m < AUTO.play) return easeSine(m / AUTO.play)
  if (m < AUTO.play + AUTO.hold) return 1
  if (m < AUTO.play + AUTO.hold + AUTO.rewind)
    return 1 - easeSine((m - AUTO.play - AUTO.hold) / AUTO.rewind)
  return 0
}
// #endregion

const CSS = [
  ".hrh-root{position:relative;width:100%;isolation:isolate}",
  ".hrh-root img{max-width:none;display:block}",
  ".hrh-stage{position:sticky;top:0;overflow:hidden;color:var(--hrh-fg);background:radial-gradient(circle at 20% 20%, rgba(255,255,255,0.14), transparent 45%), radial-gradient(circle at 85% 75%, rgba(0,0,0,0.32), transparent 55%), var(--hrh-bg);--hrh-g:clamp(16px,2.2vw,32px);font-family:'Inter Tight',Inter,ui-sans-serif,system-ui,sans-serif}",
  ".hrh-progress{position:absolute;left:0;top:0;height:3px;width:100%;transform-origin:0 50%;transform:scaleX(0);background:linear-gradient(90deg,#5eead4,#ffffff,#fcd34d);z-index:20;box-shadow:0 0 12px rgba(255,255,255,0.7)}",
  ".hrh-floater{position:absolute;z-index:2;pointer-events:none;display:flex;align-items:center;gap:8px;padding:8px 13px;border-radius:999px;background:rgba(10,20,24,0.52);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,0.2);font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#fff;will-change:transform,opacity}",
  ".hrh-view{position:absolute;inset:0;perspective-origin:50% 50%}",
  ".hrh-scene{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d}",
  ".hrh-screw,.hrh-group{position:absolute;left:0;top:0;width:0;height:0;transform-style:preserve-3d}",
  ".hrh-slice{position:absolute;left:0;top:0;transform-origin:0 0;background-repeat:no-repeat;backface-visibility:hidden;border-radius:4px}",
  ".hrh-line{position:absolute;left:0;top:0;white-space:nowrap;font-family:'Oswald',Impact,'Arial Narrow',sans-serif;font-weight:700;line-height:1;letter-spacing:-0.01em;text-transform:uppercase;text-shadow:0 12px 32px rgba(0,0,0,0.28)}",
  ".hrh-ch{display:inline-block}",
  ".hrh-port{position:absolute;left:0;top:0;overflow:hidden;background:#132a28;border-radius:10px;box-shadow:0 18px 40px rgba(0,0,0,0.35);border:1px solid rgba(255,255,255,0.18)}",
  ".hrh-root:not([data-ready=true]) .hrh-view,.hrh-root:not([data-ready=true]) .hrh-count,.hrh-root:not([data-ready=true]) .hrh-fade{visibility:hidden}",
  ".hrh-root[data-ready=true] .hrh-ch{animation:hrh-rise .7s cubic-bezier(.2,.75,.2,1) both}",
  ".hrh-root[data-ready=true] .hrh-port{animation:hrh-port .8s cubic-bezier(.2,.75,.2,1) .32s both}",
  ".hrh-port img{width:100%;height:100%;object-fit:cover}",
  ".hrh-root[data-ready=true] .hrh-fade{animation:hrh-fade .7s ease-out .55s both}",
  ".hrh-nav{position:absolute;left:0;right:0;top:0;z-index:6;display:flex;align-items:center;justify-content:space-between;padding:var(--hrh-g);padding-top:calc(var(--hrh-g) * .65);padding-bottom:calc(var(--hrh-g) * .65);background:rgba(10,20,24,0.26);backdrop-filter:blur(10px);border-bottom:1px solid rgba(255,255,255,0.12);font-size:13px;font-weight:700;letter-spacing:.02em;text-transform:uppercase;line-height:1}",
  ".hrh-nav a,.hrh-nav button{color:inherit;text-decoration:none;display:inline-flex;align-items:center;gap:6px;transition:transform .2s ease, opacity .2s ease;background:none;border:0;cursor:pointer;font:inherit;text-transform:inherit;letter-spacing:inherit}",
  ".hrh-nav a:hover,.hrh-nav button:hover{opacity:.82;transform:translateY(-1px)}",
  ".hrh-cta-pill{padding:8px 14px !important;border-radius:999px;background:rgba(255,255,255,0.18) !important;border:1px solid rgba(255,255,255,0.3) !important}",
  ".hrh-cta-pill:hover{background:rgba(255,255,255,0.28) !important;opacity:1 !important}",
  ".hrh-links{position:absolute;left:50%;transform:translateX(-50%);display:flex;gap:.75em;white-space:nowrap}",
  ".hrh-links span{opacity:.55}",
  ".hrh-foot{position:absolute;left:0;right:0;bottom:0;z-index:4;display:flex;align-items:flex-end;justify-content:space-between;gap:24px;padding:var(--hrh-g)}",
  ".hrh-bio{margin:0;max-width:30em;font-size:clamp(14px,1.3vw,18px);font-weight:600;line-height:1.35;letter-spacing:-0.01em}",
  ".hrh-hint{font-size:13px;font-weight:700;letter-spacing:.02em;text-transform:uppercase;line-height:1;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}",
  ".hrh-count{position:absolute;left:0;top:0;z-index:3;font-size:13px;font-weight:700;letter-spacing:.02em;text-transform:uppercase;line-height:1;white-space:nowrap}",
  ".hrh-grid{position:absolute;inset:0;z-index:5;pointer-events:none}",
  ".hrh-card{position:absolute;left:0;top:0;opacity:0}",
  ".hrh-card[data-interactive=true]{pointer-events:auto;cursor:pointer}",
  ".hrh-card-img{position:relative;overflow:hidden;background:#132a28;border-radius:12px;box-shadow:0 16px 36px rgba(0,0,0,0.34);border:1px solid rgba(255,255,255,0.2);transition:border-color .2s ease,box-shadow .2s ease}",
  ".hrh-card[data-interactive=true]:hover .hrh-card-img{border-color:rgba(94,234,212,0.85);box-shadow:0 20px 44px rgba(0,0,0,0.45)}",
  ".hrh-card-img img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover}",
  ".hrh-cap{display:flex;justify-content:space-between;gap:8px;padding-top:10px;font-size:12px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;line-height:1.15;text-shadow:0 2px 10px rgba(0,0,0,0.48)}",
  "@keyframes hrh-rise{from{transform:translateY(60%);filter:blur(12px);opacity:0}60%{opacity:1}to{transform:none;filter:blur(0);opacity:1}}",
  "@keyframes hrh-port{from{clip-path:inset(0 0 100% 0);filter:blur(8px)}to{clip-path:inset(0 0 0 0);filter:blur(0)}}",
  "@keyframes hrh-fade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}",
  "@media (max-width:1120px){.hrh-links{display:none}.hrh-floater{display:none}}",
  "@media (prefers-reduced-motion:reduce){.hrh-root[data-ready=true] .hrh-ch,.hrh-root[data-ready=true] .hrh-port,.hrh-root[data-ready=true] .hrh-fade{animation:none}}",
].join("\n")

const px = (v: number) => v.toFixed(2) + "px"

function prefersReduced() {
  return (
    typeof window !== "undefined" &&
    !!window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
}

function BadgeIcon({ kind }: { kind?: "pill" | "scale" | "activity" }) {
  if (kind === "scale") return <Scale className="h-3.5 w-3.5 text-amber-300" />
  if (kind === "activity") return <Activity className="h-3.5 w-3.5 text-emerald-300" />
  return <Pill className="h-3.5 w-3.5 text-teal-300" />
}

export default function HelixRibbonHero({
  height = "100svh",
  screens = 4,
  greeting = "КЪДЕ МИ Е",
  name = "ЛЕКАРСТВОТО?",
  portrait = MED_IMAGES.portrait,
  portraitAlt = "Къде ми е лекарството? — Реални цени и аптеки в България",
  projects = DEFAULT_PROJECTS,
  badges = DEFAULT_BADGES,
  brand = "omega-3-6-9 · LiberHack",
  links = DEFAULT_LINKS,
  cta = { label: "Отвори приложението", href: "/" },
  count = "( 4 177 РЕАЛНИ ЛЕКАРСТВА • 6 МОДУЛА )",
  bio = "Гражданска платформа със 100% официални български регистри (НЗОК, НСЦРЛП, МЗ, OpenStreetMap) — разобличава до 8.71× маркови надценки, предупреждава за шока от 01.12 и генерира сигнали до КЗП за 10 секунди.",
  scrollHint = "Скролни за презентацията",
  background = "#0b4f4a",
  foreground = "#f8fafc",
  autoPlay = false,
  fontHref = FONT_HREF,
  onCardClick,
  className,
}: HelixRibbonHeroProps) {
  const rootRef = React.useRef<HTMLElement | null>(null)
  const stageRef = React.useRef<HTMLDivElement | null>(null)
  const viewRef = React.useRef<HTMLDivElement | null>(null)
  const groupRef = React.useRef<HTMLDivElement | null>(null)
  const screwRef = React.useRef<HTMLDivElement | null>(null)
  const l1Ref = React.useRef<HTMLDivElement | null>(null)
  const l2Ref = React.useRef<HTMLDivElement | null>(null)
  const portRef = React.useRef<HTMLDivElement | null>(null)
  const countRef = React.useRef<HTMLDivElement | null>(null)
  const footRef = React.useRef<HTMLDivElement | null>(null)
  const gridRef = React.useRef<HTMLDivElement | null>(null)
  const progressRef = React.useRef<HTMLDivElement | null>(null)
  const badge1Ref = React.useRef<HTMLDivElement | null>(null)
  const badge2Ref = React.useRef<HTMLDivElement | null>(null)
  const badge3Ref = React.useRef<HTMLDivElement | null>(null)
  const onCardClickRef = React.useRef(onCardClick)
  onCardClickRef.current = onCardClick
  const hasCardClick = Boolean(onCardClick)

  const ribbon = projects.slice(0, 12).reverse()
  const tiles = projects.slice(0, 6)
  const [ready, setReady] = React.useState(false)
  const [reduced, setReduced] = React.useState(false)

  React.useEffect(() => {
    setReduced(prefersReduced())
    let live = true
    const go = () => live && setReady(true)
    const fonts = typeof document !== "undefined" ? document.fonts : undefined
    const t = window.setTimeout(go, 2200)
    if (fonts) {
      Promise.all([fonts.load("700 100px Oswald"), fonts.load("700 13px 'Inter Tight'")])
        .catch(() => undefined)
        .then(go)
    } else go()
    return () => {
      live = false
      window.clearTimeout(t)
    }
  }, [])

  React.useEffect(() => {
    const root = rootRef.current
    const stage = stageRef.current
    const view = viewRef.current
    const group = groupRef.current
    const screw = screwRef.current
    const l1 = l1Ref.current
    const l2 = l2Ref.current
    const port = portRef.current
    const countEl = countRef.current
    const foot = footRef.current
    const grid = gridRef.current
    if (
      !ready ||
      !root ||
      !stage ||
      !view ||
      !group ||
      !screw ||
      !l1 ||
      !l2 ||
      !port ||
      !countEl ||
      !foot ||
      !grid
    )
      return

    const slices = Array.from(screw.children) as HTMLDivElement[]
    const cards = Array.from(grid.children) as HTMLDivElement[]
    const n = ribbon.length
    const S = HELIX.slices

    const L = {
      W: 0,
      H: 0,
      R: 0,
      cw: 0,
      ch: 0,
      pitch: 0,
      dTheta: 0,
      persp: 0,
      zHead: 0,
      cols: 3,
      slot: [] as { x: number; y: number }[],
      tw: 0,
      th: 0,
      gridH: 0,
      top: 0,
      g: 0,
    }

    const layout = () => {
      const W = stage.clientWidth
      const H = stage.clientHeight
      if (!W || !H) return
      L.W = W
      L.H = H
      const mobile = W < 720
      const g = parseFloat(getComputedStyle(foot).paddingLeft) || 24
      L.g = g

      const U = Math.max(Math.min(W, H * 1.6), H * 0.62)
      L.cw = U * 0.4
      L.ch = L.cw / 1.5
      L.dTheta = (Math.PI * 2) / HELIX.perTurn
      L.R = L.cw / L.dTheta
      L.pitch = L.ch * HELIX.pitch
      L.persp = U * 1.05
      view.style.perspective = px(L.persp)
      const sw = 2 * L.R * Math.sin(L.dTheta / S / 2)
      const dy = (L.pitch * (L.dTheta / S)) / (Math.PI * 2)
      const skew = (Math.atan2(dy, sw) * 180) / Math.PI

      for (let k = 0; k < slices.length; k++) {
        const back = k % 2
        const i = Math.floor(k / (2 * S))
        const j = Math.floor(k / 2) % S
        const a = i * L.dTheta + (j + 0.5) * (L.dTheta / S)
        const y = -(L.pitch * a) / (Math.PI * 2)
        const el = slices[k]
        el.style.width = px(sw + 2)
        el.style.height = px(L.ch)
        el.style.backgroundSize = px(sw * S) + " " + px(L.ch)
        el.style.backgroundPosition = px(1 - (back ? S - 1 - j : j) * sw) + " 0px"
        el.style.transform =
          "rotateY(" +
          ((a * 180) / Math.PI).toFixed(3) +
          "deg) translate3d(" +
          px(-sw / 2 - 1) +
          "," +
          px(y - L.ch / 2 + dy / 2) +
          "," +
          px(L.R) +
          ") skewY(" +
          (-skew).toFixed(3) +
          "deg)" +
          (back ? " translateX(" + px(sw + 2) + ") rotateY(180deg)" : "")
      }

      L.zHead = -L.R * 0.45
      const s = L.persp / (L.persp - L.zHead)
      l1.style.fontSize = "100px"
      l2.style.fontSize = "100px"
      const w1 = l1.offsetWidth
      const w2 = l2.offsetWidth
      const cap = 0.86
      const base = 0.925
      const lead1 = l1.querySelector("[data-lead]") as HTMLElement | null
      const o2 = lead1 ? lead1.offsetWidth / 100 : 0.5
      const pw = cap * 0.8
      const gap = 0.06
      const lg = cap * 0.1
      const bw = Math.max(w1 / 100 + gap + pw, o2 + w2 / 100)
      const bh = cap * 2 + lg
      const f = Math.min(((mobile ? 0.9 : 0.8) * W) / bw, ((mobile ? 0.36 : 0.47) * H) / bh)
      const capH = cap * f
      const left = -(bw * f) / 2 + (mobile ? 0 : W * 0.015)
      const topY = H * (mobile ? -0.08 : -0.06) - (bh * f) / 2

      const place = (el: HTMLElement, x: number, capTop: number) => {
        el.style.fontSize = px(f / s)
        el.dataset.x = String(x / s)
        el.dataset.y = String((capTop - base * f + capH) / s)
      }
      place(l1, left, topY)
      place(l2, left + o2 * f, topY + capH + lg * f)

      port.style.width = px((pw * f) / s)
      port.style.height = px(capH / s)
      port.dataset.x = String((left + (w1 / 100 + gap) * f) / s)
      port.dataset.y = String(topY / s)

      const ch = countEl.offsetHeight
      const baseline2 = topY + capH * 2 + lg * f
      if (mobile) {
        countEl.style.left = px(W / 2 + left)
        countEl.style.top = px(H / 2 + baseline2 + 22)
      } else {
        countEl.style.left = px(W / 2 + left)
        countEl.style.top = px(H / 2 + baseline2 - ch)
      }

      const cols = mobile ? 2 : 3
      const gx = mobile ? 12 : Math.round(g * 0.9)
      const gy = mobile ? 22 : Math.round(g * 1.2)
      const navH = (stage.querySelector(".hrh-nav") as HTMLElement).offsetHeight
      L.cols = cols
      L.tw = (W - 2 * g - (cols - 1) * gx) / cols
      L.th = L.tw / 1.5
      const capRow = 26
      const rows = Math.ceil(tiles.length / cols)
      L.gridH = rows * (L.th + capRow) + (rows - 1) * gy
      L.top = navH + (mobile ? 12 : g * 0.6)
      L.slot = tiles.map((_, i) => ({
        x: g + (i % cols) * (L.tw + gx),
        y: Math.floor(i / cols) * (L.th + capRow + gy),
      }))
      cards.forEach((c) => {
        const img = c.firstElementChild as HTMLElement
        img.style.width = px(L.tw)
        img.style.height = px(L.th)
        c.style.width = px(L.tw)
      })
      draw(true)
    }

    let cur = 0
    let goal = 0
    const shade = new Float32Array(slices.length).fill(-1)

    const draw = (force?: boolean) => {
      const p = cur
      const { W, H } = L
      if (!W) return
      const calm = reduced

      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${p.toFixed(4)})`
      }

      // Плаващи тематични чипове, които се движат паралаксно при скрол
      const floaterFade = 1 - seg(p, 0.35, 0.65)
      if (badge1Ref.current) {
        badge1Ref.current.style.transform = `translate3d(${px(p * 110)}, ${px(-p * 140)}, 0) rotate(${(p * 14).toFixed(1)}deg)`
        badge1Ref.current.style.opacity = String(floaterFade)
      }
      if (badge2Ref.current) {
        badge2Ref.current.style.transform = `translate3d(${px(-p * 130)}, ${px(-p * 90)}, 0) rotate(${(-p * 18).toFixed(1)}deg)`
        badge2Ref.current.style.opacity = String(floaterFade)
      }
      if (badge3Ref.current) {
        badge3Ref.current.style.transform = `translate3d(${px(p * 85)}, ${px(-p * 180)}, 0) rotate(${(p * 22).toFixed(1)}deg)`
        badge3Ref.current.style.opacity = String(floaterFade)
      }

      const hd = headline(p)
      const out = calm ? 1 - seg(p, PHASE.calmOut[0], PHASE.calmOut[1]) : 1
      const shift = W * 0.95
      const z = L.zHead
      const s = L.persp / (L.persp - z)
      const setHead = (el: HTMLElement, dx: number) => {
        const x = Number(el.dataset.x) + dx / s
        const y = Number(el.dataset.y)
        el.style.transform = "translate3d(" + px(x) + "," + px(y) + "," + px(z) + ")"
        el.style.opacity = calm ? String(out) : hd.gone ? "0" : "1"
      }
      setHead(l1, calm ? 0 : hd.l1 * shift)
      setHead(port, calm ? 0 : hd.l1 * shift)
      setHead(l2, calm ? 0 : hd.l2 * shift)

      const bioT = calm ? 1 - out : seg(p, PHASE.bio[0], PHASE.bio[1])
      foot.style.opacity = String(1 - bioT)
      foot.style.transform = "translateY(" + px(bioT * 40) + ")"
      const cT = calm ? 1 - out : seg(p, PHASE.split[0], PHASE.split[0] + 0.08)
      countEl.style.opacity = String(1 - cT)
      countEl.style.transform = "translateX(" + px(-cT * 30) + ")"

      const hx = helix(p)
      if (calm || hx.t <= 0 || hx.t >= 1) {
        group.style.visibility = "hidden"
      } else {
        group.style.visibility = "visible"
        const span = (L.pitch * ((n - 1) * L.dTheta)) / (Math.PI * 2)
        const reach = H / 2 + span / 2 + L.ch * 1.6
        const rise = reach - hx.rise * 2 * reach
        const phi = hx.spin
        const screwY = -(L.pitch * phi) / (Math.PI * 2)
        const centre = -(span / 2) + screwY
        group.style.transform =
          "translate3d(" +
          px(-W * 0.04) +
          "," +
          px(rise - centre) +
          "," +
          px(-L.R) +
          ") rotateZ(" +
          HELIX.tiltZ +
          "deg) rotateX(" +
          HELIX.tiltX +
          "deg)"
        screw.style.transform =
          "rotateY(" + ((phi * 180) / Math.PI).toFixed(3) + "deg) translateY(" + px(screwY) + ")"

        for (let k = 0; k < slices.length; k++) {
          const i = Math.floor(k / (2 * S))
          const j = Math.floor(k / 2) % S
          const a = i * L.dTheta + (j + 0.5) * (L.dTheta / S) + phi
          const c = k % 2 ? -Math.cos(a) : Math.cos(a)
          if (c < -0.05) continue
          const b = 0.66 + 0.34 * Math.max(0, c)
          if (force || Math.abs(b - shade[k]) > 0.015) {
            shade[k] = b
            slices[k].style.filter = "brightness(" + b.toFixed(3) + ")"
          }
        }
      }

      const scrollY = gridScroll(p)
      const avail = H - L.top - L.g
      const landY = H * 0.4
      const endY = L.gridH <= avail ? L.top + (avail - L.gridH) / 2 : H - L.g - L.gridH
      const baseY = landY + (endY - landY) * scrollY

      for (let i = 0; i < cards.length; i++) {
        const el = cards[i]
        const slot = L.slot[i]
        const t = calm ? seg(p, PHASE.calmIn[0], PHASE.calmIn[1]) : gridCard(p, i)
        el.dataset.interactive = t > 0.88 && hasCardClick ? "true" : "false"
        if (t <= 0) {
          el.style.opacity = "0"
          continue
        }
        const img = el.firstElementChild as HTMLElement
        const cap = el.lastElementChild as HTMLElement
        if (calm) {
          el.style.opacity = String(t)
          el.style.transform = "translate(" + px(slot.x) + "," + px(baseY + slot.y) + ")"
          img.style.width = px(L.tw)
          img.style.height = px(L.th)
          cap.style.opacity = "1"
          continue
        }
        const k = 1 - t
        const grow = 1 + 0.4 * k
        const w = L.tw * grow
        const h = L.th * grow
        const row = Math.floor(i / L.cols)
        const col = i % L.cols
        const sx = slot.x - (w - L.tw) / 2
        const sy = baseY + slot.y
        let fromX = sx
        let fromY = sy
        if (row > 0) fromY = H + h * 0.1
        else if (col === 0) fromX = -w * 1.05
        else if (col === L.cols - 1) fromX = W + w * 0.05
        else fromY = -h * 1.05
        const x = sx + (fromX - sx) * k
        const y = sy + (fromY - sy) * k
        img.style.width = px(w)
        img.style.height = px(h)
        el.style.width = px(w)
        el.style.opacity = String(Math.min(1, t * 3))
        img.style.filter = k > 0.01 ? "blur(" + (k * 7).toFixed(2) + "px)" : ""
        el.style.transform =
          "translate(" +
          px(x) +
          "," +
          px(y) +
          ") perspective(" +
          px(L.persp) +
          ") rotateX(" +
          (k * 16).toFixed(2) +
          "deg)"
        cap.style.opacity = String(seg(t, 0.8, 1))
      }
    }

    const target = () => {
      const r = root.getBoundingClientRect()
      const run = r.height - stage.offsetHeight
      return run > 0 ? clamp01(-r.top / run) : 0
    }

    let auto = autoPlay && !reduced && target() < 0.002
    let autoT0 = -1
    const INTRO = 1400
    const stop = () => {
      if (!auto) return
      auto = false
      goal = target()
    }

    let raf = 0
    let last = performance.now()
    const start = last
    const tick = (now: number) => {
      const dt = Math.min(64, now - last)
      last = now
      if (auto) {
        if (now - start > INTRO) {
          if (autoT0 < 0) autoT0 = now
          goal = autoProgress(now - autoT0)
        } else goal = 0
      } else goal = target()
      if (reduced) cur = goal
      else {
        const k = 1 - Math.exp(-dt / (auto ? 40 : 110))
        cur += (goal - cur) * k
        if (Math.abs(goal - cur) < 0.00005) cur = goal
      }
      draw()
      raf = visible ? requestAnimationFrame(tick) : 0
    }

    let visible = true
    const io = new IntersectionObserver((es) => {
      visible = es[es.length - 1].isIntersecting
      if (visible && !raf) {
        last = performance.now()
        raf = requestAnimationFrame(tick)
      }
    })
    io.observe(root)

    const onUser = () => stop()
    const onScroll = () => {
      if (auto && Math.abs(target() - 0) > 0.002) stop()
    }
    window.addEventListener("wheel", onUser, { passive: true })
    window.addEventListener("touchstart", onUser, { passive: true })
    window.addEventListener("keydown", onUser)
    window.addEventListener("scroll", onScroll, { passive: true })

    const ro = new ResizeObserver(() => layout())
    ro.observe(stage)
    layout()
    cur = auto ? 0 : target()
    draw(true)
    root.setAttribute("data-ready", "true")
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      window.removeEventListener("wheel", onUser)
      window.removeEventListener("touchstart", onUser)
      window.removeEventListener("keydown", onUser)
      window.removeEventListener("scroll", onScroll)
    }
  }, [ready, reduced, autoPlay, greeting, name, ribbon.length, tiles.length, hasCardClick])

  const letters = (text: string, delay0: number) =>
    Array.from(text).map((c, i) => (
      <span key={i} className="hrh-ch" style={{ animationDelay: delay0 + i * 0.045 + "s" }}>
        {c === " " ? <span style={{ display: "inline-block", width: "0.14em" }} /> : c}
      </span>
    ))

  const firstWord = greeting.split(" ")[0]
  const restWords = greeting.slice(firstWord.length)

  return (
    <section
      id="top"
      ref={rootRef}
      className={"hrh-root" + (className ? " " + className : "")}
      style={{
        height: "calc(" + height + " * " + (screens + 1) + ")",
        ["--hrh-bg" as string]: background,
        ["--hrh-fg" as string]: foreground,
      }}
      aria-label={greeting + " " + name}
    >
      {fontHref && <link rel="stylesheet" href={fontHref} />}
      <style>{CSS}</style>

      <div ref={stageRef} className="hrh-stage" style={{ height, width: "100%" }}>
        <div ref={progressRef} className="hrh-progress" aria-hidden="true" />

        {/* Скрол-активирани тематични значки */}
        <div
          ref={badge1Ref}
          className="hrh-floater"
          style={{ left: "5%", top: "20%" }}
          aria-hidden="true"
        >
          <BadgeIcon kind={badges[0].icon} />
          <span>{badges[0].label}</span>
        </div>
        <div
          ref={badge2Ref}
          className="hrh-floater"
          style={{ right: "6%", top: "26%" }}
          aria-hidden="true"
        >
          <BadgeIcon kind={badges[1].icon} />
          <span>{badges[1].label}</span>
        </div>
        <div
          ref={badge3Ref}
          className="hrh-floater"
          style={{ left: "7%", bottom: "22%" }}
          aria-hidden="true"
        >
          <BadgeIcon kind={badges[2].icon} />
          <span>{badges[2].label}</span>
        </div>

        <div ref={viewRef} className="hrh-view">
          <div className="hrh-scene">
            <h1 ref={l1Ref} className="hrh-line" style={{ margin: 0 }} aria-label={greeting + " " + name}>
              <span data-lead="" style={{ display: "inline-block" }}>
                {letters(firstWord + " ", 0.08)}
              </span>
              {letters(restWords.trimStart(), 0.08 + (firstWord.length + 1) * 0.045)}
            </h1>
            <div ref={portRef} className="hrh-port">
              <img
                src={portrait}
                alt={portraitAlt}
                width={480}
                height={600}
                style={{ maxWidth: "none" }}
                draggable={false}
              />
            </div>
            <div ref={l2Ref} className="hrh-line" aria-hidden="true">
              {letters(name, 0.3)}
            </div>
            <div
              ref={groupRef}
              className="hrh-group"
              aria-hidden="true"
              style={{ visibility: "hidden" }}
            >
              <div ref={screwRef} className="hrh-screw">
                {ribbon.flatMap((pr, i) =>
                  Array.from({ length: HELIX.slices * 2 }, (_, j) => (
                    <div
                      key={i + "-" + j}
                      className="hrh-slice"
                      style={{ backgroundImage: "url(" + JSON.stringify(pr.src) + ")" }}
                    />
                  )),
                )}
              </div>
            </div>
          </div>
        </div>

        <div ref={countRef} className="hrh-count">
          <span className="hrh-fade" style={{ display: "block" }}>
            {count}
          </span>
        </div>

        <div id="pitch-grid" ref={gridRef} className="hrh-grid">
          {tiles.map((pr, i) => (
            <div
              key={i}
              className="hrh-card"
              onClick={() => onCardClickRef.current?.(pr, i)}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && onCardClickRef.current) {
                  e.preventDefault()
                  onCardClickRef.current(pr, i)
                }
              }}
              role={hasCardClick ? "button" : undefined}
              tabIndex={hasCardClick ? 0 : undefined}
            >
              <div className="hrh-card-img">
                <img
                  src={pr.src}
                  alt={pr.title}
                  width={720}
                  height={480}
                  style={{ maxWidth: "none" }}
                  loading="lazy"
                  draggable={false}
                />
              </div>
              <div className="hrh-cap" style={{ opacity: 0 }}>
                <span>{pr.title}</span>
                <span>
                  {i + 1}/{tiles.length}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div ref={footRef} className="hrh-foot">
          <p className="hrh-bio hrh-fade">{bio}</p>
          <span className="hrh-hint hrh-fade">
            <Sparkles className="h-3.5 w-3.5" />
            {scrollHint}
            <ArrowDown className="h-3.5 w-3.5 animate-bounce" />
          </span>
        </div>

        <nav className="hrh-nav hrh-fade" aria-label="Основна навигация на презентацията">
          <a href="#top">
            <Pill className="h-4 w-4 text-teal-300" />
            <span>{brand}</span>
          </a>
          <div className="hrh-links">
            {links.map((l, i) => (
              <React.Fragment key={l.label}>
                {i > 0 && <span aria-hidden="true">/</span>}
                <a
                  href={l.href}
                  target={l.href.startsWith("http") ? "_blank" : undefined}
                  rel={l.href.startsWith("http") ? "noreferrer" : undefined}
                >
                  {l.label}
                </a>
              </React.Fragment>
            ))}
          </div>
          {cta.onClick ? (
            <button type="button" className="hrh-cta-pill" onClick={cta.onClick}>
              <span>{cta.label}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <a
              className="hrh-cta-pill"
              href={cta.href}
              target={cta.href.startsWith("http") ? "_blank" : undefined}
              rel={cta.href.startsWith("http") ? "noreferrer" : undefined}
            >
              {cta.href.includes("github.com") ? (
                <Github className="h-3.5 w-3.5" />
              ) : (
                <ArrowRight className="h-3.5 w-3.5" />
              )}
              <span>{cta.label}</span>
            </a>
          )}
        </nav>
      </div>
    </section>
  )
}
