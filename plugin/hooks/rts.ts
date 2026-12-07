import type { House, Villager } from '../types'
import { ACTIVITY_OF, WHAT } from './rts-themes'
import { chatLevel, SAY_MS, speaks } from './say'
import type { Chat } from './say'
import type { Activity, RtsTheme, Sprite, Zone } from './rts-themes'
export type { Sprite }

// The RTS look: a painted map (drawn beneath as a picture) and, over it, one SVG
// of units: selection rings, themed characters doing their activity, names,
// progress bars, and a small HUD. Units walk between zones by SMIL, timed from
// when the walk began, so a redraw picks up where the last one was.

export const MAP_W = 1376
export const MAP_H = 768
/** Drawn on every board, so a screenshot says what it is and where to get it. */
export const MARK = { name: 'Agent Dimensions', url: 'agentdimensions.com' }
const SPEED = 230 // map px a second
const SUB_K = 1.25 // helper units' extra scale
const ROOMY = 12 // units a zone holds at full spacing; more pack closer
const ACTIVITIES: Activity[] = ['read', 'edit', 'run', 'web', 'plan', 'idle']

export const RING: Record<Activity, string> = {
  read: '#3bb8ff',
  edit: '#3bff6e',
  run: '#ff8a3b',
  web: '#ffd23b',
  plan: '#c56bff',
  idle: '#9aa4b0',
}

export const hash = (s: string) => {
  let acc = 2166136261
  for (let i = 0; i < s.length; i++) acc = Math.imul(acc ^ s.charCodeAt(i), 16777619)
  return acc >>> 0
}
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const r1 = (n: number) => Math.round(n * 10) / 10

/** A darker shade of `#rrggbb`. */
function darker(c: string) {
  const n = parseInt(c.slice(1), 16)
  const d = (v: number) => Math.round(v * 0.62).toString(16).padStart(2, '0')
  return `#${d(n >> 16)}${d((n >> 8) & 255)}${d(n & 255)}`
}

// ---------------------------------------------------------------------------
// Walks.
// ---------------------------------------------------------------------------
type P = { x: number; y: number }
type Motion = { dest: string; to: P; from?: P; t0: number; dur: number }
const motions = new Map<string, Motion>()
let mapKey: string | undefined // the theme they are on
// Units that just came onto the map step out of a portal, and ones that left step into one: where, and when.
const ARRIVE_MS = 2200
const arrivals = new Map<string, P & { t: number }>()
const LEAVE_MS = 1600
const departures = new Map<string, P & { t: number; main: boolean; color: string }>()
const looks = new Map<string, { main: boolean; color: string }>() // of the units on the map, for when they leave

function posAt(m: Motion, now: number): P {
  if (!m.from || now - m.t0 >= m.dur) return m.to
  const f = (now - m.t0) / m.dur
  return { x: m.from.x + (m.to.x - m.from.x) * f, y: m.from.y + (m.to.y - m.from.y) * f }
}

function moveTo(key: string, dest: string, to: P, start: P | undefined, now: number): Motion {
  const m = motions.get(key)
  const walk = (from: P) => {
    const dur = (Math.hypot(to.x - from.x, to.y - from.y) / SPEED) * 1000
    motions.set(key, dur < 60 ? { dest, to, t0: now, dur: 0 } : { dest, to, from, t0: now, dur })
  }
  if (m === undefined) {
    if (start) walk(start)
    else motions.set(key, { dest, to, t0: now, dur: 0 })
  } else if (m.dest !== dest || Math.hypot(m.to.x - to.x, m.to.y - to.y) > 1) {
    walk(posAt(m, now))
  }
  return motions.get(key)!
}

/** The k-th spot in a zone: a sunflower spiral `gap` apart, flattened for the 3/4 view. */
function slot(zone: Zone, k: number, gap: number): P {
  if (k === 0) return { x: zone.x, y: zone.y }
  const a = k * 2.39996
  const r = Math.sqrt(k) * gap
  return { x: zone.x + Math.cos(a) * r * 1.25, y: zone.y + Math.sin(a) * r * 0.62 }
}

/** A sprite fragment with its {C}/{C2} paints turned into classes that read --c/--c2. */
const TEAM_CLASS: Record<string, string> = { fill: 'tf', stroke: 'ts', 'stop-color': 'tsc' }
function teamify(frag: string) {
  return frag.replace(/<[a-zA-Z][^>]*\{C2?\}[^>]*>/g, tag => {
    const cls: string[] = []
    let t = tag.replace(/\s(fill|stroke|stop-color)=(['"])\{(C2?)\}\2/g, (_, attr: string, _q: string, c: string) => {
      cls.push(TEAM_CLASS[attr]! + (c === 'C2' ? '2' : ''))
      return ''
    })
    if (/\sclass=(['"])/.test(t)) t = t.replace(/\sclass=(['"])([^'"]*)\1/, (_, q: string, v: string) => ` class=${q}${v} ${cls.join(' ')}${q}`)
    else t = t.replace(/^<([a-zA-Z]+)/, `<$1 class="${cls.join(' ')}"`)
    return t
  })
}

// ---------------------------------------------------------------------------
// Strolling: one rhythm for every resting unit, each on its own path and phase.
// ---------------------------------------------------------------------------
const STROLL_S = 16
/** [from %, to %] of the cycle spent walking to the next stop; the rest is standing. */
const LEGS: [number, number][] = [[0, 18], [36, 56], [74, 92]]

function strideFrames(name: string, sign: number) {
  const steps: string[] = []
  for (const [a, b] of LEGS) {
    steps.push(`${a}%{transform:rotate(0deg)}`)
    const n = Math.round(((b - a) / 100) * STROLL_S / 0.3) // a swing each 0.3 s
    for (let i = 1; i < n; i++) steps.push(`${r1(a + ((b - a) * i) / n)}%{transform:rotate(${i % 2 ? sign * 24 : -sign * 24}deg)}`)
    steps.push(`${b}%{transform:rotate(0deg)}`)
  }
  return `@keyframes ${name}{${steps.join('')}}`
}
const STRIDES = `${strideFrames('strideA', 1)}${strideFrames('strideB', -1)}`

// ---------------------------------------------------------------------------
// The overlay.
// ---------------------------------------------------------------------------
type Unit = { key: string; house: House; v: Villager; act: Activity; color: string; main: boolean; label: string; leader?: string }

/**
 * A map's long animations (a race now and then, a plane passing) set to the wall clock: each redraw starts the
 * picture's clock over, so a cycle with no delay would replay its first event at every redraw. Short loops are left be.
 */
export function onClock(map: string, now: number) {
  return map.replace(/animation:([\w-]+) (\d+(?:\.\d+)?)s ([\w-]+(?:\([^)]*\))?)(?: (-?\d*\.?\d+)s)? infinite/g, (all, name: string, dur: string, ease: string, delay?: string) => {
    const d = Number(dur)
    return d < 20 ? all : `animation:${name} ${dur}s ${ease} -${((now / 1000 - Number(delay ?? 0)) % d).toFixed(1)}s infinite`
  })
}

// The portal a unit steps out of: an oval in its team's color, with lightning round it.
const gateArt = '<g id="gate"><ellipse rx="27" ry="40" fill="var(--c)" fill-opacity=".25"/><ellipse rx="22" ry="35" fill="#12061f" fill-opacity=".85"/><g fill="none" stroke-linejoin="round" stroke-linecap="round">'
  + '<ellipse rx="22" ry="35" stroke="var(--c)" stroke-width="5"/><ellipse rx="22" ry="35" stroke="#fff" stroke-width="1.6"/><ellipse rx="13" ry="22" stroke="var(--c)" stroke-opacity=".6" stroke-width="2" stroke-dasharray="14 9"/>'
  + '<path class="zap" stroke="#fff" stroke-width="1.6" d="M-22 -8l-7 -4 2 -6 -9 -6M19 -18l6 -5 -1 -5 8 -5M16 24l8 3 0 6 7 4M-15 26l-6 5 1 5 -8 4"/>'
  + '<path class="zap" style="animation-delay:-.09s" stroke="var(--c)" stroke-width="2" d="M-18 -20l-6 -5 1 -5 -7 -6M23 2l7 -2 2 5 8 -1M-22 8l-8 2 -1 5 -7 2M5 -35l3 -6 -3 -4 5 -6"/></g></g>'

/** How a map is drawn: everything but the first three is for a picture smaller or plainer than the pane's. */
export type OverlayOptions = {
  now?: number
  /** The theme's vector map, drawn beneath the units; absent, the units alone (over a picture). */
  map?: string
  /** The cards and key in a column at the map's right (wide panes) instead of under it. */
  side?: boolean
  key?: boolean
  /** A crowd too big to draw in full: no walking, wandering or bars. */
  lite?: boolean
  /** The pane's height in px, where the panel under the map may grow into it. */
  room?: number
  chat?: Chat
  cards?: boolean
  portals?: boolean
  /** The top bar, the watermark, and the areas' names. */
  hud?: boolean
  mark?: boolean
  zones?: boolean
  /** Each session's name under its main unit. */
  names?: boolean
  /** A session's id: its units are ringed and its name shown. */
  selected?: string
  /** The most speech bubbles at once. */
  maxBubbles?: number
  /** How tall a unit is on screen, about. */
  unitPx?: number
}

/** The units over a theme's map, for a pane `width` px wide. */
export function rtsOverlay(theme: RtsTheme, sprite: Sprite, houses: readonly House[], width: number, options: OverlayOptions = {}) {
  const { now = Date.now(), map, side = false, key: showKey = true, lite = false, room = 0, chat = 'auto', cards: withCards = true, portals = true,
    hud: showHud = true, mark = true, zones = true, names = false, selected, maxBubbles = 6, unitPx = 36 } = options
  // The side column is about 22 label-widths wide, and labels are sized for the screen: settle the two together.
  // Cards that don't fit the map's height in one column take more columns.
  let sideW = 0
  let sideCols = 1
  for (let i = 0; side && i < 3; i++) {
    const f = Math.max(11, (11 * (MAP_W + sideW)) / width)
    sideCols = Math.max(1, Math.ceil(houses.length / Math.max(1, Math.floor(MAP_H / (10.2 * f)))))
    sideW = 22 * f * sideCols
  }
  const VB_W = MAP_W + sideW
  const screen = width / VB_W // screen px per map px
  const s = Math.max(1, Math.min(2.4, unitPx / (56 * screen))) // unit scale: about 36 px tall on screen, never smaller than the maps are built for (56)
  const fs = Math.max(11, 11 / screen) // label font, map units
  const height = Math.round(MAP_H * screen)

  // Who is doing what, and where.
  const units: Unit[] = []
  houses.forEach(item => {
    const color = sprite.colors[hash(item.id) % sprite.colors.length]!
    const mainKey = `${item.id}:main`
    for (const v of item.villagers) {
      const main = v.id === 'main'
      units.push({
        key: `${item.id}:${v.id}`, house: item, v, color, main,
        act: ACTIVITY_OF[v.place ?? 'home'],
        label: cut(main ? item.name : v.label || v.type || 'agent', main ? 16 : 13),
        leader: main ? undefined : mainKey,
      })
    }
  })
  units.sort((a, b) => Number(b.main) - Number(a.main) || a.key.localeCompare(b.key))

  const byAct = new Map<Activity, Unit[]>()
  for (const u of units) byAct.set(u.act, [...(byAct.get(u.act) ?? []), u])
  // A spot on one map means nothing on another: on a new theme the units start in their areas.
  const settled = mapKey === theme.key
  if (!settled) {
    motions.clear()
    arrivals.clear()
    departures.clear()
  }
  mapKey = theme.key
  const placed: { u: Unit; m: Motion }[] = []
  const strolls: string[] = []
  const pieces = new Map<string, string>()
  for (const act of ACTIVITIES) {
    const here = byAct.get(act) ?? []
    const gap = 30 * s * Math.max(0.5, Math.min(1, Math.sqrt(ROOMY / Math.max(1, here.length))))
    here.forEach((u, k) => {
      const leader = u.leader ? motions.get(u.leader) : undefined
      const isNew = settled && !motions.has(u.key)
      // A new unit steps out of a portal; with portals off, a new subagent walks out from its main unit.
      const start = isNew && !portals && leader ? posAt(leader, now) : undefined
      const m = moveTo(u.key, act, slot(theme.zones[act], k, gap), start, now)
      if (isNew && portals) arrivals.set(u.key, { ...m.to, t: now })
      placed.push({ u, m })
    })
  }
  for (const [k, m] of motions) {
    if (units.some(u => u.key === k)) continue
    const look = looks.get(k)
    if (portals && look) departures.set(k, { ...posAt(m, now), t: now, ...look })
    motions.delete(k)
  }
  looks.clear()
  for (const u of units) looks.set(u.key, { main: u.main, color: u.color })
  for (const [k, d] of departures) if (now - d.t >= LEAVE_MS || motions.has(k)) departures.delete(k)
  const leaving = lite ? [] : [...departures.values()]
  for (const [k, a] of arrivals) if (now - a.t >= ARRIVE_MS || !motions.has(k)) arrivals.delete(k)

  // The characters, defined once and placed with <use>; a unit's team color comes in through --c and --c2
  // (custom properties reach into <use> copies), so another session costs a CSS rule, not another drawing.
  const used = [...new Set([...placed.map(p => p.u.color), ...leaving.map(d => d.color)])]
  const symbols = [`<g id="u-m">${teamify(sprite.main)}</g>`, `<g id="u-s">${teamify(sprite.sub)}</g>`]
  const teams = used.map(c => `.c${sprite.colors.indexOf(c)}{--c:${c};--c2:${darker(c)}}`).join('')
  const props = ACTIVITIES.map(a => `<g id="p-${a}">${teamify(sprite.props[a])}</g>`) // team paint comes from the unit's --c, like the characters

  const out: string[] = []
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width)}" height="@PXH@" viewBox="0 0 ${r1(VB_W)} @VBH@" font-family="Segoe UI, system-ui, sans-serif">
<defs>${sprite.defs}${symbols.join('')}${props.join('')}</defs>
<style>
  .lbl{font-size:${r1(fs)}px;font-weight:700;fill:#fff;stroke:#000;stroke-width:${r1(fs / 4)}px;paint-order:stroke;stroke-linejoin:round}
  .zl{font-size:${r1(fs * 0.95)}px;font-weight:700;fill:#fff}
  .tf{fill:var(--c)}.tf2{fill:var(--c2)}.ts{stroke:var(--c)}.ts2{stroke:var(--c2)}.tsc{stop-color:var(--c)}.tsc2{stop-color:var(--c2)}${teams}
  .hud{font-size:${r1(fs * 1.1)}px;font-weight:700;fill:#fff}
  .cn{font-size:${r1(fs * 1.05)}px;font-weight:700;fill:#fff}
  .ca{font-size:${r1(fs * 0.9)}px;fill:#e6ebf2}
  .cw{font-size:${r1(fs * 0.9)}px;fill:#8d99ab}
  .kt{font-size:${r1(fs * 0.8)}px;font-weight:700;fill:#c9a85a;letter-spacing:${r1(fs * 0.12)}px}
  .body{animation:var(--bob,bob 1.6s ease-in-out infinite)}
  .legA{transform-box:fill-box;transform-origin:top;animation:var(--legA,none)}
  .legB{transform-box:fill-box;transform-origin:top;animation:var(--legB,none)}
  .walking{--bob:bob .38s ease-in-out infinite;--legA:leg .38s ease-in-out infinite alternate;--legB:leg .38s ease-in-out infinite alternate-reverse}
  .act{transform-box:fill-box;transform-origin:center bottom;animation:act .9s ease-in-out infinite}
  .ring{animation:ring 2.4s ease-in-out infinite}
  .bar{animation:bar 1.4s linear infinite}
  .wb{animation:wb 1.1s ease-in-out infinite}
  .lvs{font-size:${r1(fs * 1.3)}px;fill:#ffcf3f;stroke:#7a4b00;stroke-width:${r1(fs / 12)}px;animation:tw 1.6s ease-in-out infinite}
  .lvt{font-size:${r1(fs * 1.05)}px;font-weight:800;fill:#ffcf3f;stroke:#3a2400;stroke-width:${r1(fs / 5)}px;paint-order:stroke}
  @keyframes tw{0%,100%{opacity:.2}50%{opacity:1}}
  @keyframes lvl{0%{opacity:0}3%{opacity:1}90%{opacity:1}100%{opacity:0}}
  .say{font-size:${r1(fs * 1.08)}px;font-weight:600;fill:#1c2433}
  @keyframes say{0%{opacity:0;transform:translateY(4px)}5%{opacity:1;transform:none}85%{opacity:1}100%{opacity:0}}
  .gate{animation:gate ${ARRIVE_MS / 1000}s linear 1 both}
  .arrive{animation:arrive ${ARRIVE_MS / 1000}s ease-out 1 both}
  .gone{animation:gate ${LEAVE_MS / 1000}s linear 1 both}
  .leave{animation:leave ${LEAVE_MS / 1000}s ease-in 1 both}
  @keyframes leave{0%,30%{opacity:1;transform:none}42%{opacity:1;transform:scale(1.15)}62%,100%{opacity:0;transform:scale(.1)}}
  .zap{animation:zap .18s step-end infinite}
  @keyframes gate{0%{transform:scale(0)}14%{transform:scale(1.15)}20%,68%{transform:scale(1)}86%,100%{transform:scale(0)}}
  @keyframes arrive{0%,22%{opacity:0;transform:scale(.15)}40%{opacity:1;transform:scale(1.18)}52%,100%{opacity:1;transform:none}}
  @keyframes zap{50%{opacity:0}}
  @keyframes wb{50%{transform:translateY(-3px)}}
  @keyframes bob{50%{transform:translateY(-1.5px)}}
  @keyframes leg{from{transform:rotate(-24deg)}to{transform:rotate(24deg)}}
  @keyframes act{50%{transform:rotate(-12deg) translateY(-1px)}}
  @keyframes ring{50%{opacity:.55}}
  @keyframes bar{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
</style>`)

  out.push('<rect width="100%" height="100%" fill="#0b0f18"/>')
  if (map) out.push(onClock(map, now).replace('<svg ', `<svg x="0" y="0" width="${MAP_W}" height="${MAP_H}" `))
  // The watermark, in the corner the HUD and the key leave free, beneath the units.
  if (mark) out.push(`<g id="mark" text-anchor="end" font-family="system-ui,sans-serif" font-weight="700" opacity=".92" fill="#fff" stroke="#000" stroke-width="${r1(fs / 2.6)}" stroke-linejoin="round" paint-order="stroke"><text x="${r1(MAP_W - fs)}" y="${r1(MAP_H - fs * 1.9)}" font-size="${r1(fs * 1.05)}">${MARK.name}</text><text x="${r1(MAP_W - fs)}" y="${r1(MAP_H - fs * 0.8)}" font-size="${r1(fs * 0.8)}">${MARK.url}</text></g>`)

  // Zone names: the map's key.
  for (const act of theme.plain || !zones ? [] : ACTIVITIES) {
    const zn = theme.zones[act]
    const t = `${zn.name}`
    const w = t.length * fs * 0.56 + fs * 1.6
    const y = zn.y + zn.ry + fs * 1.1
    out.push(`<g opacity=".88"><rect x="${r1(zn.x - w / 2)}" y="${r1(y - fs)}" width="${r1(w)}" height="${r1(fs * 1.45)}" rx="${r1(fs * 0.7)}" fill="#000" fill-opacity=".55" stroke="${RING[act]}" stroke-width="${r1(fs / 6)}"/><circle cx="${r1(zn.x - w / 2 + fs * 0.7)}" cy="${r1(y - fs * 0.28)}" r="${r1(fs * 0.3)}" fill="${RING[act]}"/><text x="${r1(zn.x + fs * 0.35)}" y="${r1(y)}" text-anchor="middle" class="zl">${esc(t)}</text></g>`)
  }

  // Units, back to front.
  placed.sort((a, b) => a.m.to.y - b.m.to.y)
  const level = chatLevel(chat, units.length)
  const talkers = new Set(lite ? [] : placed
    .filter(({ u }) => !placed.some(o => o.u.act === u.act && o.u.v.waiting) && speaks(level, u.main, u.v.say, now)) // a "!" in the area speaks for it
    .sort((a, b) => b.u.v.say!.at - a.u.v.say!.at)
    .filter(({ u }, k, all) => all.findIndex(o => o.u.act === u.act) === k) // the newest line in each area: bubbles don't pile up
    .slice(0, maxBubbles)
    .map(({ u }) => u.key))
  const talk: string[] = []
  const tags: string[] = []
  for (const { u, m } of placed) {
    // `lite` (a crowd too big to draw in full): units stand at their spots, no walking, wandering or bars.
    const walking = !lite && m.from !== undefined && now - m.t0 < m.dur
    const at = m.to
    const i = sprite.colors.indexOf(u.color)
    const k = u.main ? 1 : 0.8
    const busy = u.act !== 'idle'
    // Resting units stroll a loop of their own around their spot, its phase from the clock.
    const stroll = !lite && !busy && !walking && !u.v.waiting
    let wander = ''
    let turn = ''
    if (stroll) {
      // Two stops near its spot, then home: walk, stand, walk, stand, walk, stand.
      const zn = theme.zones.idle
      const code = hash(u.key)
      const stop = (j: number) => {
        const a = ((code >> (j * 7)) % 360) * (Math.PI / 180)
        const r = 0.4 + ((code >> (j * 4)) % 35) / 100
        return { x: r1(Math.cos(a) * zn.rx * r), y: r1(Math.sin(a) * zn.ry * r) }
      }
      const [p1, p2] = [stop(0), stop(1)]
      const at = (p: { x: number; y: number }) => `translate(${p.x}px,${p.y}px)`
      // Face each stretch's way: right unless it heads left, and keep facing while standing.
      const face = (from: number, to: number) => `scaleX(${to < from ? -1 : 1})`
      const [f1, f2, f3] = [face(0, p1.x), face(p1.x, p2.x), face(p2.x, 0)]
      strolls.push(`@keyframes t${code.toString(36)}{0%,35.9%{transform:${f1}}36%,73.9%{transform:${f2}}74%,100%{transform:${f3}}}`)
      const name = `w${code.toString(36)}`
      const delay = -r1(((now / 1000) + (code % STROLL_S)) % STROLL_S)
      strolls.push(`@keyframes ${name}{0%,100%{transform:translate(0,0)}18%,36%{transform:${at(p1)}}56%,74%{transform:${at(p2)}}92%{transform:translate(0,0)}}`)
      wander = `w${name}`
      strolls.push(`.${wander}{animation:${name} ${STROLL_S}s linear infinite ${delay}s;--legA:strideA ${STROLL_S}s linear infinite ${delay}s;--legB:strideB ${STROLL_S}s linear infinite ${delay}s}`)
      const tk = `t${code.toString(36)}`
      strolls.push(`.f${tk}{animation:${tk} ${STROLL_S}s step-end infinite ${delay}s}`)
      turn = `f${tk}`
    }
    // The walk is a CSS animation (the desktop frame runs CSS, not SMIL): from where it was to its spot,
    // legs swinging only for the walk's length, phased so a redraw mid-walk carries on.
    let walk = ''
    if (walking) {
      const name = `m${hash(u.key).toString(36)}`
      const secs = m.dur / 1000
      const delay = -r1((now - m.t0) / 1000)
      const steps = Math.max(1, Math.round(secs / 0.38))
      strolls.push(`@keyframes ${name}{from{transform:translate(${r1(m.from!.x)}px,${r1(m.from!.y)}px)}to{transform:translate(${r1(m.to.x)}px,${r1(m.to.y)}px)}}`)
      strolls.push(`.w${name}{animation:${name} ${r1(secs)}s linear ${delay}s 1 both;--bob:bob .38s ease-in-out ${delay}s ${steps};--legA:leg .38s ease-in-out ${delay}s ${steps} alternate;--legB:leg .38s ease-in-out ${delay}s ${steps} alternate-reverse}`)
      walk = ` w${name}`
    }
    const flip = walking && m.to.x < m.from!.x ? ' scale(-1 1)' : ''
    const top = -(u.main ? 60 : 44 * SUB_K) * s - fs * 0.4
    const bubble = u.v.waiting ? 'wait' : u.house.artifacts?.some(a => a.by === u.v.id && now - a.at < 90_000) ? 'pub' : ''
    // A speech bubble with its latest line, fading out on its own (CSS), so no redraw is needed to clear it.
    if (talkers.has(u.key) && !bubble) {
      const say = u.v.say!
      const text = say.text
      const tw = text.length * fs * 0.6 + fs * 1.3
      const th = fs * 1.85
      const bx = Math.max(-at.x + fs * 0.3, Math.min(MAP_W - at.x - tw - fs * 0.3, -tw / 2)) // kept on the map
      const by = top - fs * 0.5 - th - fs * 0.5
      const tip = Math.max(bx + fs * 0.6, Math.min(bx + tw - fs * 1.2, -fs * 0.3))
      const cls = `s${hash(u.key).toString(36)}`
      strolls.push(`.${cls}{animation:say ${SAY_MS(say.big) / 1000}s linear ${-r1((now - say.at) / 1000)}s 1 both}`)
      talk.push(`<g transform="translate(${r1(at.x)} ${r1(at.y)})"><g class="${cls}"><path d="M${r1(tip)} ${r1(by + th - 1)}l${r1(fs * 0.3)} ${r1(fs * 0.55)}l${r1(fs * 0.45)} ${r1(-fs * 0.55)}z" fill="#fff" stroke="#1c2433" stroke-width="${r1(fs / 9)}"/>`
        + `<rect x="${r1(bx)}" y="${r1(by)}" width="${r1(tw)}" height="${r1(th)}" rx="${r1(th / 2)}" fill="#fff" stroke="#1c2433" stroke-width="${r1(fs / 9)}"/>`
        + `<rect x="${r1(tip + fs * 0.05)}" y="${r1(by + th - fs * 0.15)}" width="${r1(fs * 0.62)}" height="${r1(fs * 0.25)}" fill="#fff"/>`
        + `<text x="${r1(bx + tw / 2)}" y="${r1(by + th * 0.68)}" text-anchor="middle" class="say">${esc(text)}</text></g></g>`)
    }
    const up = u.main ? u.house.stats?.levelUpAt : undefined
    if (!lite && up !== undefined && now - up < 60_000) {
      const cls = `l${hash(u.key).toString(36)}`
      strolls.push(`.${cls}{animation:lvl 60s linear ${-r1((now - up) / 1000)}s 1 both}`)
      const star = (x: number, y: number, d: number) => `<text x="${r1(x)}" y="${r1(y)}" text-anchor="middle" class="lvs" style="animation-delay:${d}s">✦</text>`
      talk.push(`<g transform="translate(${r1(at.x)} ${r1(at.y)})"><g class="${cls}">${star(-fs * 1.6, top + fs * 0.4, 0)}${star(fs * 1.7, top + fs * 1.2, 0.4)}${star(-fs * 1.2, -fs * 0.6, 0.8)}${star(fs * 1.3, -fs * 1.6, 1.2)}`
        + `<text y="${r1(top - fs * 0.9)}" text-anchor="middle" class="lvt">LEVEL UP!</text></g></g>`)
    }
    // Resting a while: a few z's drift up from it.
    const face = `scale(${r1(s * (u.main ? 1 : SUB_K))})${flip}` // helpers drawn ~70% size; shown ~90%
    const ring = RING[walking ? 'idle' : u.act]
    const barW = (u.main ? 46 : 36) * s
    const mk = u.main ? 'm' : 's'
    const ringId = `r${mk}${walking ? 'idle' : u.act}`
    if (!pieces.has(ringId)) pieces.set(ringId, `<ellipse id="${ringId}" rx="${r1(24 * s * k)}" ry="${r1(9 * s * k)}" fill="${ring}" fill-opacity=".22" stroke="${ring}" stroke-width="${r1(2.2 * s)}" class="ring"/>`)
    const barKind = busy && !walking ? u.act : walking ? 'walk' : 'rest'
    const barId = `b${mk}${barKind}`
    if (!stroll && !lite && !pieces.has(barId)) {
      const barH = r1(3.2 * s)
      const fill = busy && !walking
        ? `<svg width="${r1(barW)}" height="${barH}"><rect width="${r1(barW * 0.6)}" height="${barH}" rx="${r1(1.6 * s)}" fill="${ring}" class="bar"/></svg>`
        : `<rect width="${r1(barW)}" height="${barH}" rx="${r1(1.6 * s)}" fill="${walking ? '#ffffff' : '#9aa4b0'}" fill-opacity=".7"/>`
      pieces.set(barId, `<g id="${barId}" transform="translate(${r1(-barW / 2)} ${r1(top)})"><rect width="${r1(barW)}" height="${barH}" rx="${r1(1.6 * s)}" fill="#000" fill-opacity=".6"/>${fill}</g>`)
    }
    const come = lite ? undefined : arrivals.get(u.key)
    const since = come ? `style="animation-delay:${-r1((now - come.t) / 1000)}s"` : ''
    if (come) {
      if (!pieces.has('gate')) pieces.set('gate', gateArt)
      out.push(`<g transform="translate(${r1(come.x)} ${r1(come.y - 34 * s * k)}) scale(${r1(s * k * 1.5)})"><use href="#gate" class="gate c${i}" ${since}/></g>`)
    }
    // A picked session (in a window): a white ring round each of its units, and its name under its main one.
    const picked = selected !== undefined && u.house.id === selected
    const glow = picked ? `<ellipse rx="${r1(31 * s * k)}" ry="${r1(13 * s * k)}" fill="none" stroke="#fff" stroke-width="${r1(2.6 * s)}" class="ring"/>` : ''
    const named = u.main && (names || picked) ? `<text y="${r1(fs * 1.25)}" text-anchor="middle" class="lbl"${picked ? ' style="fill:#ffe9a8"' : ''}>${esc(u.label)}</text>` : ''
    out.push(`<g transform="translate(${r1(at.x)} ${r1(at.y)})" data-u="${esc(u.key)}"${walking ? ` class="walking${walk}"` : ''}>${come ? `<g class="arrive" ${since}>` : ''}${stroll ? `<g class="${wander}">` : ''}${glow}<use href="#${ringId}"/>`
      + `<g transform="${face}">${stroll ? `<g class="${turn}">` : ''}<use href="#u-${mk}" class="c${i}"/>${walking || stroll ? '' : `<use href="#p-${u.act}" class="c${i}"/>`}${stroll ? '</g>' : ''}</g>${stroll ? named : ''}`
      + `${stroll ? `</g>` : lite ? '' : `<use href="#${barId}"/>`}`
      + `${bubble ? `<g transform="translate(0 ${r1(top - fs * 0.6)})"><use href="#${bubble}" class="wb"/></g>` : ''}${come ? '</g>' : ''}</g>`)
    // Its name goes over every unit, where it stands or walks; a strolling unit carries its own.
    if (named && !stroll) tags.push(`<g transform="translate(${r1(at.x)} ${r1(at.y)})"${walking ? ` class="${walk.trim()}"` : ''}>${named}</g>`)
    // A boss fight (a failing test run): a monster beside the session's main unit, bigger with each failed run.
    const boss = u.main ? u.house.boss : undefined
    if (boss) {
      if (!pieces.has('boss')) {
        pieces.set('boss', `<g id="boss"><ellipse rx="18" ry="5" fill="#000" fill-opacity=".3"/><g class="wb">${theme.boss.art}</g></g>`)
      }
      const fails = Number(boss.fails) || 0 // a report is read as it is: only a number is drawn
      const big = s * (1 + Math.min(4, fails - 1) * 0.12)
      // Beside the unit, on the side with room.
      const bx = at.x + (at.x > MAP_W * 0.82 ? -1 : 1) * 40 * s
      talk.push(`<g transform="translate(${r1(bx)} ${r1(at.y)})"><use href="#boss" transform="scale(${r1(big)})"/>`
        + `<text y="${r1(-50 * big - fs * 0.2)}" text-anchor="middle" class="lbl" style="fill:#ff9d9d">${esc(cut(boss.cmd, 18))} ×${fails}</text></g>`)
    }
    // Waiting for the person: an amber speech bubble with "!" over its head, bobbing.
    // Just published an artifact: a blue one with a little framed picture.
    const b = fs * 2.1
    const shape = (fill: string) => `<path d="M${r1(-b * 0.55)} ${r1(-b * 1.3)}h${r1(b * 1.1)}a${r1(b * 0.3)} ${r1(b * 0.3)} 0 0 1 ${r1(b * 0.3)} ${r1(b * 0.3)}v${r1(b * 0.6)}a${r1(b * 0.3)} ${r1(b * 0.3)} 0 0 1 ${r1(-b * 0.3)} ${r1(b * 0.3)}h${r1(-b * 0.35)}l${r1(-b * 0.2)} ${r1(b * 0.3)}l${r1(-b * 0.2)} ${r1(-b * 0.3)}h${r1(-b * 0.35)}a${r1(b * 0.3)} ${r1(b * 0.3)} 0 0 1 ${r1(-b * 0.3)} ${r1(-b * 0.3)}v${r1(-b * 0.6)}a${r1(b * 0.3)} ${r1(b * 0.3)} 0 0 1 ${r1(b * 0.3)} ${r1(-b * 0.3)}z" fill="${fill}" stroke="#1a1206" stroke-width="${r1(fs / 7)}"/>`
    if (bubble === 'pub' && !pieces.has('pub')) {
      pieces.set('pub', `<g id="pub">${shape('#4db3ff')}<rect x="${r1(-b * 0.42)}" y="${r1(-b * 1.12)}" width="${r1(b * 0.84)}" height="${r1(b * 0.62)}" rx="${r1(b * 0.06)}" fill="#fff" stroke="#1a1206" stroke-width="${r1(fs / 9)}"/><path d="M${r1(-b * 0.36)} ${r1(-b * 0.56)}l${r1(b * 0.24)} ${r1(-b * 0.3)}l${r1(b * 0.16)} ${r1(b * 0.18)}l${r1(b * 0.12)} ${r1(-b * 0.1)}l${r1(b * 0.22)} ${r1(b * 0.22)}z" fill="#2e9e5b"/><circle cx="${r1(b * 0.2)}" cy="${r1(-b * 0.96)}" r="${r1(b * 0.08)}" fill="#ffb020"/></g>`)
    }
    if (bubble === 'wait' && !pieces.has('wait')) {
      pieces.set('wait', `<g id="wait">${shape('#ffb020')}<text y="${r1(-b * 0.52)}" text-anchor="middle" font-size="${r1(b * 0.85)}" font-weight="800" fill="#1a1206">!</text></g>`)
    }
  }
  for (const d of leaving) {
    if (!pieces.has('gate')) pieces.set('gate', gateArt)
    const size = s * (d.main ? 1 : 0.8)
    const c = sprite.colors.indexOf(d.color)
    const since = `style="animation-delay:${-r1((now - d.t) / 1000)}s"`
    out.push(`<g transform="translate(${r1(d.x)} ${r1(d.y - 34 * size)}) scale(${r1(size * 1.5)})"><use href="#gate" class="gone c${c}" ${since}/></g>`
      // It shrinks into the portal's middle.
      + `<g transform="translate(${r1(d.x)} ${r1(d.y - 34 * size)})"><g class="leave" ${since}><g transform="translate(0 ${r1(34 * size)}) scale(${r1(s * (d.main ? 1 : SUB_K))})"><use href="#u-${d.main ? 'm' : 's'}" class="c${c}"/></g></g></g>`)
  }
  out.push(...talk) // speech bubbles over every unit
  out.push(...tags)
  if (pieces.size) out.push(`<defs>${[...pieces.values()].join('')}</defs>`)
  if (strolls.length) out.push(`<style>${STRIDES}${strolls.join('')}</style>`)

  // HUD: the top bar.
  const busy = units.filter(u => u.act !== 'idle').length
  const asking = units.filter(u => u.v.waiting).length
  const hud = `${theme.title}   ${houses.length} sessions   ${units.length} agents   ${busy} busy${asking ? `   ${asking} waiting for you` : ''}`
  const hw = hud.length * fs * 0.62 + fs * 2
  if (showHud) out.push(`<g><rect x="${r1(fs * 0.6)}" y="${r1(fs * 0.6)}" width="${r1(hw)}" height="${r1(fs * 2)}" rx="${r1(fs * 0.5)}" fill="#0b0f18" fill-opacity=".72" stroke="#ffffff" stroke-opacity=".25"/><text x="${r1(fs * 1.6)}" y="${r1(fs * 1.95)}" class="hud" style="white-space:pre">${esc(hud)}</text></g>`)
  // The roster: each session's team color and what each of its agents is doing where.
  const roster = (withCards ? houses : []).map(house => ({ // without cards (the pane draws them), only the key
    name: house.name,
    color: sprite.colors[hash(house.id) % sprite.colors.length]!,
    agents: house.villagers.map(v => {
      const act = ACTIVITY_OF[v.place ?? 'home']
      return { label: v.id === 'main' ? 'Claude' : v.label || v.type || 'agent', where: v.waiting ? 'you!' : theme.zones[act].name, ring: v.waiting ? '#ffb020' : RING[act], waiting: !!v.waiting }
    }),
  }))
  const legend = ACTIVITIES.map(a => ({ name: theme.zones[a].name, what: WHAT[a], ring: RING[a] }))

  // The command panel under the map: a card per session (its character, name, agents), the key at the right.
  // A tall pane (room: its height in px) has space to spare under the map: the panel is drawn larger,
  // in a group scaled by k, and lists every agent that fits instead of four and "+n more".
  const tall = withCards && !side && room > height * 1.6
  // Without cards, or beside them, the key floats over the map's top-right corner.
  const float = side || !withCards
  const k = tall ? 1.35 : 1
  const PW = MAP_W / k
  const PY = MAP_H / k
  const pad = fs * 0.8
  const fit = (t: string, w: number, k: number) => (t.length * fs * k > w ? `${t.slice(0, Math.max(1, Math.floor(w / (fs * k)) - 1))}…` : t)
  const keyW = float ? fs * 20 : tall ? PW - pad * 2 : Math.min(PW * 0.45, fs * 17)
  const keyH = fs * (2.4 + legend.length * 1.55)
  const leftW = side ? sideW - pad * 2 : showKey && !tall ? PW - keyW - pad * 3 : PW - pad * 2
  const cols = side ? sideCols : Math.max(1, Math.floor(leftW / (fs * 15)))
  const cw = (leftW - pad * (cols - 1)) / cols
  const x0 = side ? MAP_W + pad : pad
  // Tall: the key sits on top, full width, and the cards list as many agents as the pane has room for.
  const keyBand = tall && showKey ? keyH + pad : 0
  const rowH = (L: number) => (r: number) => {
    const row = roster.slice(r * cols, r * cols + cols)
    return fs * (2.6 + 1.35 * Math.min(L + 1, Math.max(...row.map(c => Math.min(c.agents.length, L) + (c.agents.length > L ? 1 : 0))))) + pad
  }
  const panelH = (L: number) => Array.from({ length: Math.ceil(roster.length / cols) }, (_, r) => rowH(L)(r)).reduce((a, b) => a + b, 0)
  let LINES = 4
  if (tall) {
    const avail = room / screen / k - PY - pad - keyBand
    const most = Math.max(0, ...roster.map(c => c.agents.length))
    while (LINES < most && panelH(LINES + 1) <= avail) LINES++
  }
  const cards: string[] = []
  let y0 = side ? pad : PY + pad + keyBand
  let cardsBottom = y0
  for (let r = 0; r * cols < roster.length; r++) {
    const row = roster.slice(r * cols, r * cols + cols)
    const rh = fs * (2.6 + 1.35 * Math.min(LINES + 1, Math.max(...row.map(c => Math.min(c.agents.length, LINES) + (c.agents.length > LINES ? 1 : 0)))))
    row.forEach((c, j) => {
      const x = x0 + j * (cw + pad)
      const i = sprite.colors.indexOf(c.color)
      const pr = fs * 1.35
      const px = x + fs * 0.6 + pr
      const py = y0 + fs * 0.55 + pr
      const tx = px + pr + fs * 0.7
      const tw = x + cw - tx - fs * 0.5
      const id = `pc${r * cols + j}`
      const lines = c.agents.slice(0, LINES).map((a, k) => {
        const ly = y0 + fs * (2.75 + 1.35 * k)
        const nameW = tw * 0.55
        return `<circle cx="${r1(tx + fs * 0.3)}" cy="${r1(ly - fs * 0.3)}" r="${r1(fs * 0.28)}" fill="${a.ring}"/><text x="${r1(tx + fs * 0.85)}" y="${r1(ly)}" class="ca">${esc(fit(a.label, nameW, 0.5))}</text><text x="${r1(tx + tw)}" y="${r1(ly)}" text-anchor="end" class="cw"${a.waiting ? ' style="fill:#ffb020;font-weight:700"' : ''}>${esc(fit(a.where, tw - nameW - fs, 0.5))}</text>`
      })
      if (c.agents.length > LINES) lines.push(`<text x="${r1(tx + fs * 0.85)}" y="${r1(y0 + fs * (2.75 + 1.35 * LINES))}" class="cw">+${c.agents.length - LINES} more</text>`)
      cards.push(`<g><rect x="${r1(x)}" y="${r1(y0)}" width="${r1(cw)}" height="${r1(rh)}" rx="${r1(fs * 0.5)}" fill="#151c2a" stroke="${c.color}" stroke-opacity=".55" stroke-width="${r1(fs / 8)}"/>`
        + `<rect x="${r1(x)}" y="${r1(y0)}" width="${r1(fs * 0.3)}" height="${r1(rh)}" rx="${r1(fs * 0.15)}" fill="${c.color}"/>`
        + `<clipPath id="${id}"><circle cx="${r1(px)}" cy="${r1(py)}" r="${r1(pr)}"/></clipPath>`
        + `<circle cx="${r1(px)}" cy="${r1(py)}" r="${r1(pr)}" fill="${c.color}" fill-opacity=".28" stroke="${c.color}" stroke-width="${r1(fs / 7)}"/>`
        + (i >= 0 ? `<g clip-path="url(#${id})"><use href="#u-m" class="c${i}" transform="translate(${r1(px)} ${r1(py + pr * 1.25)}) scale(${r1((pr * 2.4) / 60)})"/></g>` : '')
        + `<text x="${r1(tx)}" y="${r1(y0 + fs * 1.45)}" class="cn">${esc(fit(c.name, tw, 0.58))}</text>`
        + `${lines.join('')}</g>`)
    })
    y0 += rh + pad
    cardsBottom = y0
  }
  // With the side column the key floats over the map's top-right corner, clear of every theme's zones.
  const kx = (float ? MAP_W : PW) - keyW - pad
  const ky = float || tall ? pad + (tall ? PY : 0) : PY + pad
  const key = [`<rect x="${r1(kx)}" y="${r1(ky)}" width="${r1(keyW)}" height="${r1(keyH)}" rx="${r1(fs * 0.5)}" fill="#151c2a" fill-opacity="${float ? '.88' : '1'}" stroke="#c9a85a" stroke-opacity=".45" stroke-width="${r1(fs / 8)}"/><text x="${r1(kx + fs * 0.8)}" y="${r1(ky + fs * 1.5)}" class="kt">KEY</text>`]
  legend.forEach((l, k) => {
    const ly = ky + fs * (3.1 + 1.55 * k)
    key.push(`<circle cx="${r1(kx + fs * 1.1)}" cy="${r1(ly - fs * 0.32)}" r="${r1(fs * 0.38)}" fill="${l.ring}" fill-opacity=".3" stroke="${l.ring}" stroke-width="${r1(fs / 7)}"/><text x="${r1(kx + fs * 1.9)}" y="${r1(ly)}" class="ca">${esc(fit(l.name, keyW * 0.5, 0.5))}</text><text x="${r1(kx + keyW - fs * 0.7)}" y="${r1(ly)}" text-anchor="end" class="cw">${esc(fit(l.what, keyW - fs * 2.6 - l.name.length * fs * 0.5 - fs, 0.45))}</text>`)
  })
  const vbh = Math.max(MAP_H, withCards ? cardsBottom * k : 0, float || !showKey ? 0 : (ky + keyH + pad) * k)
  const edge = !withCards ? '' : side
    ? `<rect x="${MAP_W}" width="${r1(fs / 5)}" height="${r1(vbh)}" fill="#c9a85a" fill-opacity=".7"/>`
    : `<rect y="${MAP_H}" width="${MAP_W}" height="${r1(fs / 5)}" fill="#c9a85a" fill-opacity=".7"/>`
  out.push(`<g>${edge}<g${k === 1 ? '' : ` transform="scale(${k})"`}>${cards.join('')}${showKey ? key.join('') : ''}</g></g>`)
  out.push('</svg>')
  const pxh = Math.round(vbh * screen)
  out[0] = out[0]!.replace('@PXH@', String(pxh)).replace('@VBH@', String(r1(vbh)))
  return { svg: out.join('\n'), width: Math.round(width), height: pxh, roster, legend }
}

/** A session's character as a small picture, in its team color: the portrait on its card. */
export function portrait(sprite: Sprite, color: string, px = 40) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="-30 -66 60 60"><defs>${sprite.defs}</defs>`
    + `<style>.tf{fill:${color}}.tf2{fill:${darker(color)}}.ts{stroke:${color}}.ts2{stroke:${darker(color)}}.tsc{stop-color:${color}}.tsc2{stop-color:${darker(color)}}</style>`
    + `<circle cx="0" cy="-36" r="29" fill="${color}" fill-opacity=".25" stroke="${color}" stroke-width="2"/>`
    + `<g transform="translate(0 -4) scale(1.05)">${teamify(sprite.main)}</g></svg>`
}
