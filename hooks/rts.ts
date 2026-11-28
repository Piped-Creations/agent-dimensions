import type { House, Villager } from '../types'
import { ACTIVITY_OF, WHAT } from './rts-themes'
import type { Activity, RtsTheme, Zone } from './rts-themes'

// The RTS look: a painted map (drawn beneath as a picture) and, over it, one SVG
// of units: selection rings, themed characters doing their activity, names,
// progress bars, and a small HUD. Units walk between zones by SMIL, timed from
// when the walk began, so a redraw picks up where the last one was.

export const MAP_W = 1376
export const MAP_H = 768
const SPEED = 230 // map px a second
const SUB_K = 1.25 // helper units' extra scale
const MAX_AT = 12 // units drawn in one zone before "+n"
const ACTIVITIES: Activity[] = ['read', 'edit', 'run', 'web', 'plan', 'idle']

/** A theme's characters: SVG fragments with feet at (0,0), `{C}`/`{C2}` for team colors. */
export type Sprite = {
  defs: string
  main: string
  sub: string
  props: Record<Activity, string>
  colors: string[]
}

const RING: Record<Activity, string> = {
  read: '#3bb8ff',
  edit: '#3bff6e',
  run: '#ff8a3b',
  web: '#ffd23b',
  plan: '#c56bff',
  idle: '#9aa4b0',
}

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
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

/** The units over a theme's map, for a pane `width` px wide. */
/** `map`: the theme's vector map, drawn beneath the units; absent, the units alone (over a picture). */
export function rtsOverlay(theme: RtsTheme, sprite: Sprite, houses: readonly House[], width: number, now = Date.now(), map?: string) {
  const screen = width / MAP_W // screen px per map px
  const s = Math.max(0.8, Math.min(2.4, 36 / (56 * screen))) // unit scale: about 36 px tall on screen
  const fs = Math.max(11, 11 / screen) // label font, map units
  const height = Math.round(MAP_H * screen)

  // Who is doing what, and where.
  const units: Unit[] = []
  houses.forEach(h => {
    const color = sprite.colors[hash(h.id) % sprite.colors.length]!
    const mainKey = `${h.id}:main`
    for (const v of h.villagers) {
      const main = v.id === 'main'
      units.push({
        key: `${h.id}:${v.id}`, house: h, v, color, main,
        act: ACTIVITY_OF[v.place ?? 'home'],
        label: cut(main ? h.name : v.label || v.type || 'agent', main ? 16 : 13),
        leader: main ? undefined : mainKey,
      })
    }
  })
  units.sort((a, b) => Number(b.main) - Number(a.main) || a.key.localeCompare(b.key))

  const byAct = new Map<Activity, Unit[]>()
  for (const u of units) byAct.set(u.act, [...(byAct.get(u.act) ?? []), u])
  const placed: { u: Unit; m: Motion }[] = []
  const strolls: string[] = []
  const overflow: [Activity, number][] = []
  for (const act of ACTIVITIES) {
    const here = byAct.get(act) ?? []
    here.slice(0, MAX_AT).forEach((u, k) => {
      const leader = u.leader ? motions.get(u.leader) : undefined
      // A new subagent walks out from its main unit.
      const start = !motions.has(u.key) && leader ? posAt(leader, now) : undefined
      placed.push({ u, m: moveTo(u.key, act, slot(theme.zones[act], k, 30 * s), start, now) })
    })
    if (here.length > MAX_AT) overflow.push([act, here.length - MAX_AT])
  }
  for (const k of motions.keys()) if (!units.some(u => u.key === k)) motions.delete(k)

  // Each team color's characters, defined once and placed with <use>.
  const used = new Set(placed.map(p => p.u.color))
  const symbols = [...used].flatMap(c => {
    const i = sprite.colors.indexOf(c)
    const paint = (frag: string) => frag.replaceAll('{C2}', darker(c)).replaceAll('{C}', c)
    return [`<g id="u-m${i}">${paint(sprite.main)}</g>`, `<g id="u-s${i}">${paint(sprite.sub)}</g>`]
  })
  const props = ACTIVITIES.map(a => `<g id="p-${a}">${sprite.props[a]}</g>`)

  const out: string[] = []
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width)}" height="${height}" viewBox="0 0 ${MAP_W} ${MAP_H}" font-family="Segoe UI, system-ui, sans-serif">
<defs>${sprite.defs}${symbols.join('')}${props.join('')}</defs>
<style>
  .lbl{font-size:${r1(fs)}px;font-weight:700;fill:#fff;stroke:#000;stroke-width:${r1(fs / 4)}px;paint-order:stroke;stroke-linejoin:round}
  .zl{font-size:${r1(fs * 0.95)}px;font-weight:700;fill:#fff}
  .hud{font-size:${r1(fs * 1.1)}px;font-weight:700;fill:#fff}
  .body{animation:var(--bob,bob 1.6s ease-in-out infinite)}
  .legA{transform-box:fill-box;transform-origin:top;animation:var(--legA,none)}
  .legB{transform-box:fill-box;transform-origin:top;animation:var(--legB,none)}
  .walking{--bob:bob .38s ease-in-out infinite;--legA:leg .38s ease-in-out infinite alternate;--legB:leg .38s ease-in-out infinite alternate-reverse}
  .act{transform-box:fill-box;transform-origin:center bottom;animation:act .9s ease-in-out infinite}
  .ring{animation:ring 2.4s ease-in-out infinite}
  .bar{animation:bar 1.4s linear infinite}
  @keyframes bob{50%{transform:translateY(-1.5px)}}
  @keyframes leg{from{transform:rotate(-24deg)}to{transform:rotate(24deg)}}
  @keyframes act{50%{transform:rotate(-12deg) translateY(-1px)}}
  @keyframes ring{50%{opacity:.55}}
  @keyframes bar{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
</style>`)

  if (map) out.push(map.replace('<svg ', `<svg x="0" y="0" width="${MAP_W}" height="${MAP_H}" `))

  // Zone names: the map's key.
  for (const act of ACTIVITIES) {
    const zn = theme.zones[act]
    const t = `${zn.name}`
    const w = t.length * fs * 0.56 + fs * 1.6
    const y = zn.y + zn.ry + fs * 1.1
    out.push(`<g opacity=".88"><rect x="${r1(zn.x - w / 2)}" y="${r1(y - fs)}" width="${r1(w)}" height="${r1(fs * 1.45)}" rx="${r1(fs * 0.7)}" fill="#000" fill-opacity=".55" stroke="${RING[act]}" stroke-width="${r1(fs / 6)}"/><circle cx="${r1(zn.x - w / 2 + fs * 0.7)}" cy="${r1(y - fs * 0.28)}" r="${r1(fs * 0.3)}" fill="${RING[act]}"/><text x="${r1(zn.x + fs * 0.35)}" y="${r1(y)}" text-anchor="middle" class="zl">${esc(t)}</text></g>`)
  }

  // Units, back to front.
  placed.sort((a, b) => a.m.to.y - b.m.to.y)
  for (const { u, m } of placed) {
    const walking = m.from !== undefined && now - m.t0 < m.dur
    const at = m.to
    const i = sprite.colors.indexOf(u.color)
    const k = u.main ? 1 : 0.8
    const busy = u.act !== 'idle'
    // Resting units stroll a loop of their own around their spot, its phase from the clock.
    const stroll = !busy && !walking
    let wander = ''
    let turn = ''
    if (stroll) {
      // Two stops near its spot, then home: walk, stand, walk, stand, walk, stand.
      const zn = theme.zones.idle
      const h = hash(u.key)
      const stop = (j: number) => {
        const a = ((h >> (j * 7)) % 360) * (Math.PI / 180)
        const r = 0.4 + ((h >> (j * 4)) % 35) / 100
        return { x: r1(Math.cos(a) * zn.rx * r), y: r1(Math.sin(a) * zn.ry * r) }
      }
      const [p1, p2] = [stop(0), stop(1)]
      const at = (p: { x: number; y: number }) => `translate(${p.x}px,${p.y}px)`
      // Face each stretch's way: right unless it heads left, and keep facing while standing.
      const face = (from: number, to: number) => `scaleX(${to < from ? -1 : 1})`
      const [f1, f2, f3] = [face(0, p1.x), face(p1.x, p2.x), face(p2.x, 0)]
      strolls.push(`@keyframes t${h.toString(36)}{0%,35.9%{transform:${f1}}36%,73.9%{transform:${f2}}74%,100%{transform:${f3}}}`)
      const name = `w${h.toString(36)}`
      const delay = -r1(((now / 1000) + (h % STROLL_S)) % STROLL_S)
      strolls.push(`@keyframes ${name}{0%,100%{transform:translate(0,0)}18%,36%{transform:${at(p1)}}56%,74%{transform:${at(p2)}}92%{transform:translate(0,0)}}`)
      wander = `w${name}`
      strolls.push(`.${wander}{animation:${name} ${STROLL_S}s linear infinite ${delay}s;--legA:strideA ${STROLL_S}s linear infinite ${delay}s;--legB:strideB ${STROLL_S}s linear infinite ${delay}s}`)
      const tk = `t${h.toString(36)}`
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
    const motion = ''
    const flip = walking && m.to.x < m.from!.x ? ' scale(-1 1)' : ''
    const face = `scale(${r1(s * (u.main ? 1 : SUB_K))})${flip}` // helpers drawn ~70% size; shown ~90%
    const ring = RING[walking ? 'idle' : u.act]
    const top = -(u.main ? 60 : 44 * SUB_K) * s - fs * 0.4
    const tag = false // names live in the roster under the map
    const barW = (u.main ? 46 : 36) * s
    out.push(`<g transform="translate(${r1(at.x)} ${r1(at.y)})" class="${walking ? 'walking' : ''}${walk}">${motion}${stroll ? `<g class="${wander}">` : ''}
  <ellipse rx="${r1(24 * s * k)}" ry="${r1(9 * s * k)}" fill="${ring}" fill-opacity=".22" stroke="${ring}" stroke-width="${r1(2.2 * s)}" class="ring"/>
  <g transform="${face}">${stroll ? `<g class="${turn}">` : ''}<use href="#u-${u.main ? 'm' : 's'}${i}"/>${walking || stroll ? '' : `<use href="#p-${u.act}"/>`}${stroll ? '</g>' : ''}</g>
  ${tag ? `<text y="${r1(top - fs * 0.5)}" text-anchor="middle" class="lbl">${esc(u.label)}</text>` : ''}
  ${stroll ? '' : `<g transform="translate(${r1(-barW / 2)} ${r1(top)})"><rect width="${r1(barW)}" height="${r1(3.2 * s)}" rx="${r1(1.6 * s)}" fill="#000" fill-opacity=".6"/>${busy && !walking ? `<svg width="${r1(barW)}" height="${r1(3.2 * s)}"><rect width="${r1(barW * 0.6)}" height="${r1(3.2 * s)}" rx="${r1(1.6 * s)}" fill="${ring}" class="bar"/></svg>` : `<rect width="${r1(barW)}" height="${r1(3.2 * s)}" rx="${r1(1.6 * s)}" fill="${walking ? '#ffffff' : '#9aa4b0'}" fill-opacity=".7"/>`}</g>`}
${stroll ? '</g>' : ''}</g>`)
  }
  if (strolls.length) out.push(`<style>${STRIDES}${strolls.join('')}</style>`)
  for (const [act, n] of overflow) {
    const zn = theme.zones[act]
    out.push(`<g transform="translate(${r1(zn.x + zn.rx + fs)} ${r1(zn.y)})"><circle r="${r1(fs * 1.2)}" fill="#000" fill-opacity=".7" stroke="${RING[act]}" stroke-width="${r1(fs / 6)}"/><text y="${r1(fs * 0.35)}" text-anchor="middle" class="zl">+${n}</text></g>`)
  }

  // HUD: the top bar.
  const busy = units.filter(u => u.act !== 'idle').length
  const hud = `${theme.title}   ${houses.length} sessions   ${units.length} agents   ${busy} busy`
  const hw = hud.length * fs * 0.62 + fs * 2
  out.push(`<g><rect x="${r1(fs * 0.6)}" y="${r1(fs * 0.6)}" width="${r1(hw)}" height="${r1(fs * 2)}" rx="${r1(fs * 0.5)}" fill="#0b0f18" fill-opacity=".72" stroke="#ffffff" stroke-opacity=".25"/><text x="${r1(fs * 1.6)}" y="${r1(fs * 1.95)}" class="hud" style="white-space:pre">${esc(hud)}</text></g>`)
  out.push('</svg>')
  // The roster: each session's team color and what each of its agents is doing where.
  const roster = houses.map(h => ({
    name: h.name,
    color: sprite.colors[hash(h.id) % sprite.colors.length]!,
    agents: h.villagers.map(v => {
      const act = ACTIVITY_OF[v.place ?? 'home']
      return { label: v.id === 'main' ? 'Claude' : v.label || v.type || 'agent', where: theme.zones[act].name, ring: RING[act] }
    }),
  }))
  return { svg: out.join('\n'), width: Math.round(width), height, roster, legend: ACTIVITIES.map(a => ({ name: theme.zones[a].name, what: WHAT[a], ring: RING[a] })) }
}
