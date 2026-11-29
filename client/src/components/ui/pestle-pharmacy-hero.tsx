"use client"

import * as React from "react"

// Adapted Pestle Pharmacy Hero for "Къде ми е лекарството?" (LiberHack · Edition 2)
// Uses local /hero/white.webp & /hero/red.webp capsule assets and our soft civic-health palette.
// Sequence on one clock:
//   1. count runs while the two capsule pictures load;
//   2. closed capsule drops into the room and lands;
//   3. cap slides off the base and floats up behind the headline;
//   4. headline rises letter by letter between the two halves;
//   5. copy and CTA arrive last. Click, key, or wheel skips smoothly to the end.

const LOCAL_ASSETS = "/hero/"

export interface PestlePharmacyHeroProps {
  /** Any definite CSS length. Percentages need a sized parent. */
  height?: string
  word?: string
  description?: string
  ctaLabel?: string
  ctaHref?: string
  onCtaClick?: () => void
  /** Show internal header nav (off by default when embedded inside the app shell). */
  showNav?: boolean
  /** Play the loading intro (default) or start on the finished hero. */
  intro?: boolean
  className?: string
}

// #region timeline
/** Measured on the two pictures, as fractions of each picture's box. */
export const CAP = { pivot: [0.0957, 0.7199], sleeve: 130 / 760, length: 722.5 / 760, turn: 28.07 }
export const BASE = { mouth: [786 / 983, 287 / 486] }

export const T = {
  countMin: 450,
  countFade: [0, 220],
  drop: [0, 500],
  settle: [500, 690],
  split: [640, 1300],
  clipEnd: 0.42,
  swap: 0.62,
  word: [1020, 1620],
  letter: 55,
  letterDur: 480,
  ui: [1480, 2100],
  uiStep: 100,
  uiDur: 440,
}
export const TOTAL = T.ui[1]

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const win = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))
export const easeOut = (x: number) => 1 - Math.pow(1 - x, 3)
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
export const easeIn = (x: number) => x * x

export interface Geo {
  W: number; H: number; F: number
  bl: number; bt: number; bw: number; bh: number
  cl: number; ct: number; cw: number; ch: number
}
export interface Pose {
  base: { x: number; y: number; r: number; ox: number; oy: number }
  cap: { x: number; y: number; r: number; ox: number; oy: number; clip: number; front: boolean }
  contact: number; contactWide: number; capShadow: number
  count: number
  letters: number[]
  ui: number[]
}

export function pose(t: number, g: Geo, letterCount = 8, uiCount = 3): Pose {
  const bo = { x: BASE.mouth[0] * g.bw, y: BASE.mouth[1] * g.bh }
  const co = { x: CAP.pivot[0] * g.cw, y: CAP.pivot[1] * g.ch }
  const mouth = { x: g.bl + bo.x, y: g.bt + bo.y }
  const pivotRest = { x: g.cl + co.x, y: g.ct + co.y }
  const sleeve = CAP.sleeve * g.cw
  const capLen = (CAP.length - CAP.sleeve) * g.cw

  const lift = mouth.y + 0.45 * g.bh
  const d = win(t, T.drop[0], T.drop[1])
  const s = win(t, T.settle[0], T.settle[1])
  const bounce = Math.sin(Math.PI * s) * 0.06 * g.F * (1 - s)
  const y = -lift * (1 - easeIn(d)) - (d >= 1 ? bounce : 0)
  const r = -16 * (1 - easeOut(d)) + (d >= 1 ? 2.2 * Math.sin(Math.PI * s) * (1 - s) : 0)
  const rad = (r * Math.PI) / 180
  const W = { x: mouth.x, y: mouth.y + y }

  const q = easeInOut(win(t, T.split[0], T.split[1]))
  const closedPivot = { x: W.x - sleeve * Math.cos(rad), y: W.y - sleeve * Math.sin(rad) }
  const ctrl = { x: Math.max(closedPivot.x, pivotRest.x) + 0.25 * g.cw, y: closedPivot.y - 0.05 * g.F }
  const bez = (a: number, b: number, c: number) => (1 - q) * (1 - q) * a + 2 * (1 - q) * q * b + q * q * c
  const pv = { x: bez(closedPivot.x, ctrl.x, pivotRest.x), y: bez(closedPivot.y, ctrl.y, pivotRest.y) }
  const capR = (r + CAP.turn) * (1 - q)
  const clip = q >= T.clipEnd ? 0 : sleeve * (1 - q / T.clipEnd)

  const near = clamp01(1 + y / (0.9 * g.F))
  const letters = Array.from({ length: letterCount }, (_, i) =>
    easeOut(win(t, T.word[0] + i * T.letter, T.word[0] + i * T.letter + T.letterDur))
  )
  const ui = Array.from({ length: uiCount }, (_, i) =>
    easeOut(win(t, T.ui[0] + i * T.uiStep, T.ui[0] + i * T.uiStep + T.uiDur))
  )
  return {
    base: { x: W.x - mouth.x, y: W.y - mouth.y, r, ox: bo.x, oy: bo.y },
    cap: { x: pv.x - pivotRest.x, y: pv.y - pivotRest.y, r: capR, ox: co.x, oy: co.y, clip, front: q < T.swap },
    contact: near * near,
    contactWide: capLen * (1 - q),
    capShadow: q,
    count: 1 - easeOut(win(t, T.countFade[0], T.countFade[1])),
    letters,
    ui,
  }
}

export function countAt(elapsed: number, loaded: boolean): number {
  const p = clamp01(elapsed / T.countMin)
  return Math.floor(100 * (loaded ? p : Math.min(p, 0.92)))
}

export function capClip(k: number, cw: number, ch: number): string {
  if (k <= 0) return "none"
  const th = (-CAP.turn * Math.PI) / 180
  const u = { x: Math.cos(th), y: Math.sin(th) }
  const n = { x: -u.y, y: u.x }
  const p = { x: CAP.pivot[0] * cw + u.x * k, y: CAP.pivot[1] * ch + u.y * k }
  const L = 4 * (cw + ch)
  const pts = [
    [p.x + n.x * L, p.y + n.y * L],
    [p.x - n.x * L, p.y - n.y * L],
    [p.x - n.x * L + u.x * L, p.y - n.y * L + u.y * L],
    [p.x + n.x * L + u.x * L, p.y + n.y * L + u.y * L],
  ]
  return "polygon(" + pts.map(([x, y]) => x.toFixed(1) + "px " + y.toFixed(1) + "px").join(",") + ")"
}
// #endregion

const CSS =
  ".pph-root{--pph-wall:#e6f0ed;--pph-floor:#d2e4de;--pph-light:rgba(255,255,255,.82);--pph-green:#0f766e;--pph-text:#334155;--pph-on:#ffffff;--pph-shade:15,50,45;position:relative;width:100%;overflow:hidden;container-type:size;container-name:pph;isolation:isolate;background:var(--pph-wall);color:var(--pph-text);font-family:'Inter',system-ui,sans-serif}" +
  ".pph-in{position:absolute;inset:0;--g:clamp(20px,4cqw,46px);--nav:clamp(16px,3cqh,28px);--F:min(10.2cqw,calc((100cqh - 215px) / 1.9),110px);--rk:2.18;--wk:2.12;--rw:calc(var(--rk) * var(--F));--rh:calc(var(--rw) * 0.4944);--ww:calc(var(--wk) * var(--F));--wh:calc(var(--ww) * 0.8974);--floor:calc(100cqh - clamp(50px,13cqh,70px));--rx:23.5cqw;--wt:calc(var(--floor) - var(--rh) + 0.02 * var(--F));--wx:calc(100cqw - var(--g) - var(--ww));--wy:max(20px,calc(var(--floor) - var(--wh) - 0.50 * var(--F)))}" +
  ".pph-has-nav .pph-in{--nav:clamp(60px,8cqh,78px)}" +
  ".pph-room{position:absolute;inset:0;z-index:0;background:radial-gradient(60% 75% at 6% 0%,var(--pph-light),transparent 70%),linear-gradient(to bottom,var(--pph-wall) 0,var(--pph-wall) calc(var(--floor) - 0.42 * var(--F)),var(--pph-floor) calc(var(--floor) - 0.04 * var(--F)),var(--pph-floor) 100%)}" +
  ".pph-nav{position:absolute;left:var(--g);right:var(--g);top:0;height:var(--nav);z-index:6;display:flex;align-items:center;justify-content:space-between;gap:16px}" +
  ".pph-logo{color:var(--pph-green);text-decoration:none;font-family:'Plus Jakarta Sans','Inter',sans-serif;font-weight:800;font-size:clamp(18px,1.5cqw,24px);line-height:1}" +
  ".pph-links{display:flex;gap:clamp(16px,2.4cqw,32px)}" +
  ".pph-links a{color:var(--pph-text);text-decoration:none;font-size:clamp(13px,1cqw,15px);font-weight:600;line-height:1.2;padding:6px 0}" +
  ".pph-copy{position:absolute;left:var(--g);top:clamp(22px,6cqh,38px);width:min(510px,calc(var(--wx) - var(--g) - 24px));display:flex;flex-direction:column;align-items:flex-start;z-index:5;font-size:clamp(14px,1.4cqw,16px)}" +
  ".pph-badge{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;background:rgba(255,255,255,.84);border:1px solid rgba(15,118,110,.22);color:var(--pph-green);font-size:12px;font-weight:600;margin-bottom:12px}" +
  ".pph-copy p{margin:0;line-height:1.55;max-width:34em;color:var(--pph-text)}" +
  ".pph-cta{display:inline-flex;align-items:center;justify-content:center;gap:8px;margin-top:16px;min-height:44px;padding:0 22px;border-radius:999px;background:var(--pph-green);color:var(--pph-on);text-decoration:none;font-weight:700;font-size:0.95em;line-height:1;border:0;cursor:pointer;transition:transform .2s ease,box-shadow .2s ease,background-color .15s ease}" +
  ".pph-cta:hover{transform:translateY(-2px);background:#115e59;box-shadow:0 12px 22px -14px rgba(var(--pph-shade),.85)}" +
  ".pph-word{position:absolute;left:calc((var(--rx) + var(--rw) + var(--wx) + 0.06 * var(--ww)) / 2);transform:translateX(-50%);top:var(--wt);margin:0;z-index:3;font-family:'Plus Jakarta Sans','Inter',sans-serif;font-weight:800;font-size:var(--F);line-height:1;letter-spacing:-0.03em;color:var(--pph-green);white-space:nowrap}" +
  ".pph-l{display:inline-block}" +
  ".pph-part{position:absolute;margin:0;pointer-events:none}" +
  ".pph-part img{position:absolute;inset:0;display:block;width:100%;height:100%;max-width:none;object-fit:contain}" +
  ".pph-cap{left:var(--wx);top:var(--wy);width:var(--ww);height:var(--wh);z-index:2}" +
  ".pph-base{left:var(--rx);top:calc(var(--floor) - var(--rh));width:var(--rw);height:var(--rh);z-index:4}" +
  ".pph-shadow{position:absolute;pointer-events:none;z-index:1}" +
  ".pph-contact{left:calc(var(--rx) + 0.03 * var(--rw));width:calc(0.98 * var(--rw));top:calc(var(--floor) - 0.035 * var(--F));height:calc(0.07 * var(--F));background:radial-gradient(closest-side,rgba(var(--pph-shade),.52),rgba(var(--pph-shade),.22) 55%,rgba(var(--pph-shade),0))}" +
  ".pph-cast{left:calc(var(--rx) + 0.12 * var(--rw));width:calc(1.08 * var(--rw));top:calc(var(--floor) - 0.06 * var(--F));height:calc(0.2 * var(--F));background:radial-gradient(closest-side,rgba(var(--pph-shade),.16),rgba(var(--pph-shade),0))}" +
  ".pph-capshadow{left:calc(var(--wx) + 0.18 * var(--ww));width:calc(0.85 * var(--ww));top:calc(var(--floor) - 0.05 * var(--F));height:calc(0.13 * var(--F));background:radial-gradient(closest-side,rgba(var(--pph-shade),.14),rgba(var(--pph-shade),0))}" +
  ".pph-count{position:absolute;left:0;right:0;top:50%;z-index:7;margin:0;text-align:center;font-family:'Plus Jakarta Sans',sans-serif;font-weight:700;font-size:clamp(26px,3cqw,40px);line-height:1;color:var(--pph-green);font-variant-numeric:tabular-nums;pointer-events:none}" +
  ".pph-root[data-intro=wait] .pph-l,.pph-root[data-intro=wait] .pph-ui{opacity:0}" +
  ".pph-root[data-intro=wait] .pph-part{transform:translateY(-200cqh)}" +
  ".pph-root[data-intro=wait] .pph-shadow{opacity:0}" +
  ".pph-root[data-intro=done] .pph-count{display:none}" +
  "@container pph (max-width:700px){" +
  ".pph-in{--g:16px;--F:clamp(42px,calc((100cqw - 32px) / 7.2),74px);--rx:var(--g);--floor:calc(100cqh - 20px);--wy:calc(var(--floor) - var(--wh) - 0.45 * var(--F))}" +
  ".pph-copy{top:18px;left:var(--g);right:var(--g);width:auto;max-width:none;font-size:13.5px}" +
  ".pph-badge{margin-bottom:8px}" +
  ".pph-cta{margin-top:12px;min-height:40px}" +
  "}" +
  "@media (prefers-reduced-motion: reduce){.pph-cta{transition:none}.pph-cta:hover{transform:none}}"

export function PestlePharmacyHero({
  height = "min(62svh, 490px)",
  word = "Цени",
  description = "Провери законовия ценови таван на 4 177 лекарства (с рецепта и без рецепта), намери до 8.7× по-евтин генерик и сравни аптеките около теб.",
  ctaLabel = "Търси лекарство",
  ctaHref = "#drug-search",
  onCtaClick,
  showNav = false,
  intro = true,
  className = "",
}: PestlePharmacyHeroProps) {
  const rootRef = React.useRef<HTMLElement | null>(null)
  const alreadyPlayed = React.useMemo(() => {
    try {
      return typeof window !== "undefined" && sessionStorage.getItem("pph_intro_played") === "1"
    } catch {
      return false
    }
  }, [])
  const shouldPlayIntro = intro && !alreadyPlayed
  const [introState, setIntroState] = React.useState<"wait" | "play" | "done">(shouldPlayIntro ? "wait" : "done")

  React.useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const q = (s: string) => root.querySelector(s) as HTMLElement
    const inner = q(".pph-in"), base = q(".pph-base"), cap = q(".pph-cap"), wordEl = q(".pph-word")
    const count = q(".pph-count"), contact = q(".pph-contact"), cast = q(".pph-cast"), capShadow = q(".pph-capshadow")
    const letters = Array.from(root.querySelectorAll(".pph-l")) as HTMLElement[]
    const ui = Array.from(root.querySelectorAll(".pph-ui")) as HTMLElement[]
    const imgs = Array.from(root.querySelectorAll("img"))

    const finish = () => {
      for (const el of [base, cap, contact, cast, capShadow, ...letters, ...ui]) {
        el.style.transform = ""
        el.style.opacity = ""
        el.style.clipPath = ""
        el.style.zIndex = ""
        el.style.transformOrigin = ""
        el.style.width = ""
      }
      root.dataset.intro = "done"
      setIntroState("done")
      try {
        sessionStorage.setItem("pph_intro_played", "1")
      } catch {}
    }
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
    if (!shouldPlayIntro || reduce) {
      finish()
      return
    }

    let raf = 0, gone = false, loaded = false, gateAt = -1, skip = false
    const start = performance.now()
    Promise.all(
      imgs.map((im) =>
        im.complete && im.naturalWidth > 0
          ? Promise.resolve()
          : new Promise((r) => {
              im.addEventListener("load", r, { once: true })
              im.addEventListener("error", r, { once: true })
            })
      )
    ).then(() => {
      loaded = true
    })
    const failsafe = window.setTimeout(() => {
      loaded = true
    }, 3500)
    const onSkip = () => {
      skip = true
    }
    const rootEvents = ["pointerdown", "wheel", "touchstart"]
    for (const e of rootEvents) root.addEventListener(e, onSkip, { passive: true })
    window.addEventListener("keydown", onSkip, { passive: true })

    const apply = (t: number) => {
      const F = parseFloat(getComputedStyle(wordEl).fontSize)
      const g: Geo = {
        W: inner.clientWidth, H: inner.clientHeight, F,
        bl: base.offsetLeft, bt: base.offsetTop, bw: base.offsetWidth, bh: base.offsetHeight,
        cl: cap.offsetLeft, ct: cap.offsetTop, cw: cap.offsetWidth, ch: cap.offsetHeight,
      }
      const p = pose(t, g, letters.length, ui.length)
      const move = (el: HTMLElement, x: number, y: number, r: number, ox: number, oy: number) => {
        if (Math.abs(x) < 0.05 && Math.abs(y) < 0.05 && Math.abs(r) < 0.005) {
          el.style.transform = ""
          el.style.transformOrigin = ""
          return
        }
        el.style.transformOrigin = ox + "px " + oy + "px"
        el.style.transform = "translate(" + x.toFixed(2) + "px," + y.toFixed(2) + "px) rotate(" + r.toFixed(3) + "deg)"
      }
      move(base, p.base.x, p.base.y, p.base.r, p.base.ox, p.base.oy)
      move(cap, p.cap.x, p.cap.y, p.cap.r, p.cap.ox, p.cap.oy)
      const clip = capClip(p.cap.clip, g.cw, g.ch)
      cap.style.clipPath = clip === "none" ? "" : clip
      cap.style.zIndex = p.cap.front ? "5" : ""
      contact.style.opacity = p.contact >= 0.999 ? "" : String(p.contact)
      contact.style.width = p.contactWide < 0.05 ? "" : "calc(0.98 * var(--rw) + " + p.contactWide.toFixed(1) + "px)"
      cast.style.opacity = p.contact >= 0.999 ? "" : String(p.contact)
      capShadow.style.opacity = p.capShadow >= 0.999 ? "" : String(p.capShadow)
      count.style.opacity = String(p.count)
      const place = (el: HTMLElement, o: number, dy: number) => {
        if (o >= 0.999 && Math.abs(dy) < 0.05) {
          el.style.opacity = ""
          el.style.transform = ""
          return
        }
        el.style.opacity = String(o)
        el.style.transform = "translateY(" + dy.toFixed(2) + "px)"
      }
      letters.forEach((el, i) => {
        const v = p.letters[i]
        place(el, Math.min(1, v * 1.6), (1 - v) * 0.32 * F)
      })
      ui.forEach((el, i) => {
        const v = p.ui[i]
        place(el, v, (1 - v) * 14)
      })
    }

    const tick = (now: number) => {
      if (gone) return
      const elapsed = now - start
      if (gateAt < 0) {
        if (skip) loaded = true
        count.textContent = countAt(elapsed, loaded) + "%"
        if (loaded && (skip || elapsed >= T.countMin)) {
          gateAt = now
          root.dataset.intro = "play"
          setIntroState("play")
          count.textContent = "100%"
        }
      }
      if (gateAt >= 0) {
        const t = skip ? TOTAL : now - gateAt
        if (t >= TOTAL) {
          finish()
          return
        }
        apply(t)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      gone = true
      cancelAnimationFrame(raf)
      window.clearTimeout(failsafe)
      for (const e of rootEvents) root.removeEventListener(e, onSkip)
      window.removeEventListener("keydown", onSkip)
    }
  }, [shouldPlayIntro, word])

  return (
    <section
      ref={rootRef}
      className={`pph-root ${showNav ? "pph-has-nav" : ""} ${className}`}
      style={{ height }}
      data-intro={introState}
      aria-labelledby="pph-title"
    >
      <style>{CSS}</style>
      <div className="pph-in">
        <div className="pph-room" aria-hidden="true" />
        {showNav && (
          <header className="pph-nav pph-ui">
            <a className="pph-logo" href="#">Къде ми е лекарството?</a>
            <nav className="pph-links" aria-label="Main">
              <a href="#drug-search">Търсене</a>
              <a href="#pharmacies">Аптеки</a>
            </nav>
          </header>
        )}

        <div className="pph-copy">
          <div className="pph-badge pph-ui">НЗОК + НСЦРЛП ОТС · Реални данни 11.2026</div>
          <p className="pph-ui">{description}</p>
          {onCtaClick ? (
            <button type="button" className="pph-cta pph-ui" onClick={onCtaClick}>
              {ctaLabel} ↓
            </button>
          ) : (
            <a className="pph-cta pph-ui" href={ctaHref}>
              {ctaLabel} ↓
            </a>
          )}
        </div>

        <span className="pph-shadow pph-capshadow" aria-hidden="true" />
        <span className="pph-shadow pph-cast" aria-hidden="true" />
        <span className="pph-shadow pph-contact" aria-hidden="true" />
        <figure className="pph-part pph-cap" aria-hidden="true">
          <img src={LOCAL_ASSETS + "white.webp"} alt="" width={760} height={682} decoding="async" />
        </figure>
        <h1 id="pph-title" className="pph-word" aria-label={word}>
          {Array.from(word).map((c, i) => (
            <span key={i} className="pph-l" aria-hidden="true">
              {c}
            </span>
          ))}
        </h1>
        <figure className="pph-part pph-base">
          <img
            src={LOCAL_ASSETS + "red.webp"}
            alt="Отворена капсула: червената основа лежи на пода, а бялата капачка се издига над заглавието"
            width={983}
            height={486}
            decoding="async"
          />
        </figure>
        <p className="pph-count" aria-hidden="true">0%</p>
      </div>
    </section>
  )
}

export default PestlePharmacyHero
