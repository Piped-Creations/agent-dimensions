import type { House, Place, Villager } from '../types'

// The illustrated town for the desktop app and the editor: one SVG, animated by
// SMIL and CSS. Ambient loops take their phase from the clock and walks from when
// they began, so a redraw picks up where the last one was.

const BUILDINGS: Place[] = ['hall', 'library', 'workshop', 'forge', 'post']
const BW = 170
const STREET0 = 300 // where the first row of buildings stands
const STREET_ROW = 310 // one row of buildings and its road
const ROAD_H = 46
const HOUSE_ROW = 178
const SLOT = 200
const SPEED = 140 // px a second
const MAX_AT = 5 // agents shown in front of one building

// What each place is for: the key, and the tooltips.
const KEY: { place: Place; name: string; what: string; color: string }[] = [
  { place: 'hall', name: 'Town Hall', what: 'planning: subagents, tasks, todos, questions, skills', color: '#7b5ea7' },
  { place: 'library', name: 'Library', what: 'reading code: Read, Grep, Glob, LSP', color: '#3f6fb5' },
  { place: 'workshop', name: 'Workshop', what: 'editing files: Edit, Write', color: '#d8743a' },
  { place: 'forge', name: 'Forge', what: 'running commands: Bash and every other tool', color: '#a2513c' },
  { place: 'post', name: 'Post Office', what: 'the outside world: web search, fetch, MCP', color: '#c94a78' },
  { place: 'home', name: 'Houses', what: 'one per session; agents rest here between turns', color: '#d9a426' },
]
const keyOf = (p: Place) => KEY.find(k => k.place === p)!

// The layout for the width being drawn, set by townSvg.
let W = 1000
let BPR = 5 // buildings to a row
let GAP = 0
let PER = 5 // houses to a row
let HX0 = 20
let LANE = 10
let HOUSE_TOP = 398
let HS = 1 // houses shrink when there are many

type P = { x: number; y: number }

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const r1 = (n: number) => Math.round(n * 10) / 10

const streetRows = () => Math.ceil(BUILDINGS.length / BPR)
const streetY = (r: number) => STREET0 + r * STREET_ROW
const roadY = (r: number) => streetY(r) + 18
const rowOf = (p: Place) => Math.floor(Math.max(0, BUILDINGS.indexOf(p)) / BPR)
/** Left edge of the first building in a row; a short row is centred. */
const rowX = (r: number) => {
  const n = Math.min(BPR, BUILDINGS.length - r * BPR)
  return (W - n * BW - (n - 1) * GAP) / 2
}
const bx = (p: Place) => rowX(rowOf(p)) + (Math.max(0, BUILDINGS.indexOf(p)) % BPR) * (BW + GAP)
const door = (p: Place): P => ({ x: bx(p) + BW / 2, y: streetY(rowOf(p)) + 10 })
const hx = (i: number) => HX0 + (i % PER) * SLOT * HS
const hy = (i: number) => HOUSE_TOP + Math.floor(i / PER) * HOUSE_ROW * HS
const houseDoor = (i: number): P => ({ x: hx(i) + 80 * HS, y: hy(i) + 132 * HS })
// The y an agent walks along to reach a spot: its street's road, or the path under its house row.
const roadWalk = (p: Place) => roadY(rowOf(p)) + ROAD_H / 2
const houseWalk = (i: number) => hy(i) + 170 * HS

function setWidth(w: number, houses: number) {
  W = w
  BPR = Math.max(1, Math.min(BUILDINGS.length, Math.floor((W - 16) / (BW + 16))))
  GAP = (W - BPR * BW) / (BPR + 1)
  HS = houses > 2 * Math.max(1, Math.floor((W - 20) / SLOT)) ? 0.7 : 1
  PER = Math.max(1, Math.floor((W - 20) / (SLOT * HS)))
  HX0 = (W - PER * SLOT * HS) / 2 + 20 * HS
  LANE = Math.max(8, Math.min(GAP, HX0) / 2)
  HOUSE_TOP = roadY(streetRows() - 1) + ROAD_H + 34
}

// ---------------------------------------------------------------------------
// Walks: where each agent is headed, and the road it takes to get there.
// ---------------------------------------------------------------------------
type Motion = { dest: string; to: P; wy: number; pts?: P[]; t0: number; dur: number }
const motions = new Map<string, Motion>()

const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y)
const lengthOf = (pts: P[]) => pts.slice(1).reduce((n, p, i) => n + dist(pts[i]!, p), 0)

function posAt(m: Motion, now: number): P {
  if (!m.pts) return m.to
  let d = ((now - m.t0) / 1000) * SPEED
  for (let i = 1; i < m.pts.length; i++) {
    const a = m.pts[i - 1]!
    const b = m.pts[i]!
    const l = dist(a, b)
    if (d <= l) return { x: a.x + ((b.x - a.x) * d) / l, y: a.y + ((b.y - a.y) * d) / l }
    d -= l
  }
  return m.to
}

/** Out to the road, along it (by the lane at the left edge between roads), and up to the door. */
function route(a: P, ya: number, b: P, yb: number): P[] {
  if (Math.abs(ya - yb) < 1) return [a, { x: a.x, y: ya }, { x: b.x, y: ya }, b]
  return [a, { x: a.x, y: ya }, { x: LANE, y: ya }, { x: LANE, y: yb }, { x: b.x, y: yb }, b]
}

function moveTo(key: string, dest: string, to: P, wy: number, start: { at: P; wy: number } | undefined, now: number) {
  const m = motions.get(key)
  const go = (pts: P[]) => motions.set(key, { dest, to, wy, pts, t0: now, dur: (lengthOf(pts) / SPEED) * 1000 })
  if (m === undefined) {
    if (start) go(route(start.at, start.wy, to, wy))
    else motions.set(key, { dest, to, wy, t0: now, dur: 0 })
  } else if (m.dest !== dest) {
    const walking = m.pts !== undefined && now - m.t0 < m.dur
    const at = posAt(m, now)
    go(route(at, walking ? at.y : m.wy, to, wy))
  } else if (!m.pts || now - m.t0 >= m.dur) {
    motions.set(key, { dest, to, wy, t0: now, dur: 0 })
  }
  return motions.get(key)!
}

// ---------------------------------------------------------------------------
// Time of day, from the local clock.
// ---------------------------------------------------------------------------
type Sky = { top: string; bottom: string; night: boolean; hill1: string; hill2: string; grass1: string; grass2: string; tint: string }
function skyNow(): Sky {
  const h = new Date().getHours()
  if (h >= 20 || h < 6)
    return { top: '#0b1030', bottom: '#2a2d5c', night: true, hill1: '#1e3a3a', hill2: '#244640', grass1: '#2c5a34', grass2: '#22482a', tint: '#0a1040' }
  if (h >= 17 || h < 8)
    return { top: '#ff9a76', bottom: '#ffd3a0', night: false, hill1: '#7a9a5a', hill2: '#8aac60', grass1: '#7fb95a', grass2: '#6aa64a', tint: '#ff8040' }
  return { top: '#6ec3ff', bottom: '#d8f1ff', night: false, hill1: '#86c06a', hill2: '#9bd27a', grass1: '#8fd06a', grass2: '#7bbf58', tint: '' }
}

// ---------------------------------------------------------------------------
// Pieces of scenery.
// ---------------------------------------------------------------------------
const win = (x: number, y: number, w: number, h: number, lit: boolean, arch = false) => {
  const glass = lit ? 'url(#lit)' : '#4a6078'
  const top = arch ? `<path d="M${x} ${y + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h - w / 2}h${-w}z" fill="${glass}"/>` : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${glass}"/>`
  return `${lit ? `<rect x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${h + 8}" rx="6" fill="#ffd56a" opacity=".35" filter="url(#blur)"/>` : ''}${top}<path d="M${x + w / 2} ${y}v${h}M${x} ${y + h / 2}h${w}" stroke="#3b2a20" stroke-width="1.5" opacity=".7"/><rect x="${x - 2}" y="${y + h}" width="${w + 4}" height="3" fill="#00000033"/>`
}

const doorway = (x: number, y: number, w: number, h: number, color = '#6b3f24') =>
  `<path d="M${x} ${y + h}v${-(h - w / 2)}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h - w / 2}z" fill="${color}"/><path d="M${x + 3} ${y + h}v${-(h - w / 2) + 1}a${w / 2 - 3} ${w / 2 - 3} 0 0 1 ${w - 6} 0v${h - w / 2 - 1}" fill="none" stroke="#00000033" stroke-width="2"/><circle cx="${x + w - 6}" cy="${y + h * 0.6}" r="1.8" fill="#f2c94c"/>`

const sign = (cx: number, y: number, text: string, color: string) => {
  const w = text.length * 7.4 + 22
  return `<g><rect x="${cx - w / 2}" y="${y}" width="${w}" height="20" rx="5" fill="${color}" stroke="#00000040"/><text x="${cx}" y="${y + 14.5}" text-anchor="middle" class="sign">${esc(text)}</text></g>`
}

const smoke = (x: number, y: number) =>
  [0, 1, 2]
    .map(i => `<circle cx="${x}" cy="${y}" r="5" fill="#e8e8e8" class="smoke" style="animation-delay:${-i * 1.1 + ph(3.3)}s"/>`)
    .join('')

let now = 0
/** A negative delay that puts a loop of `period` seconds at the clock's phase. */
const ph = (period: number) => -r1((now / 1000) % period)

function hall(x: number, b: number, lit: boolean) {
  return `<g>
  <rect x="${x + 10}" y="${b - 110}" width="${BW - 20}" height="110" fill="url(#stone)"/>
  <path d="M${x} ${b - 108}L${x + BW / 2} ${b - 150}L${x + BW} ${b - 108}z" fill="#7b5ea7"/>
  <path d="M${x} ${b - 108}h${BW}" stroke="#5a4380" stroke-width="5"/>
  <rect x="${x + BW / 2 - 24}" y="${b - 200}" width="48" height="70" fill="url(#stone)"/>
  <path d="M${x + BW / 2 - 30} ${b - 198}L${x + BW / 2} ${b - 232}L${x + BW / 2 + 30} ${b - 198}z" fill="#6a4f96"/>
  <circle cx="${x + BW / 2}" cy="${b - 172}" r="16" fill="#fdf6e3" stroke="#5a4380" stroke-width="3"/>
  <g transform="translate(${x + BW / 2} ${b - 172})" stroke="#333" stroke-linecap="round"><line y2="-11" stroke-width="2" class="hand" style="animation-duration:12s;animation-delay:${ph(12)}s"/><line x2="8" stroke-width="2.5" class="hand" style="animation-duration:144s;animation-delay:${ph(144)}s"/></g>
  <line x1="${x + BW / 2}" y1="${b - 232}" x2="${x + BW / 2}" y2="${b - 258}" stroke="#555" stroke-width="2"/>
  <path d="M${x + BW / 2} ${b - 258}l18 5l-18 5z" fill="#e2574c" class="flag" style="animation-delay:${ph(1.6)}s"/>
  ${[0, 1, 2, 3].map(i => `<rect x="${x + 22 + i * 38}" y="${b - 100}" width="10" height="92" fill="#efe6d8"/><rect x="${x + 19 + i * 38}" y="${b - 102}" width="16" height="6" fill="#d9cdb8"/>`).join('')}
  ${win(x + 40, b - 86, 16, 26, lit, true)}${win(x + BW - 56, b - 86, 16, 26, lit, true)}
  ${doorway(x + BW / 2 - 13, b - 48, 26, 46, '#5a3a7a')}
  <rect x="${x + 4}" y="${b - 6}" width="${BW - 8}" height="6" fill="#c8bba5"/>
  ${sign(x + BW / 2, b - 140, 'Town Hall', '#e9dcff')}
</g>`
}

function library(x: number, b: number, lit: boolean) {
  return `<g>
  <rect x="${x + 6}" y="${b - 120}" width="${BW - 12}" height="120" fill="url(#bluewall)"/>
  <path d="M${x - 2} ${b - 118}L${x + BW / 2} ${b - 168}L${x + BW + 2} ${b - 118}z" fill="#3f6fb5"/>
  <path d="M${x + 14} ${b - 124}L${x + BW / 2} ${b - 156}L${x + BW - 14} ${b - 124}z" fill="#5b8bd4"/>
  <circle cx="${x + BW / 2}" cy="${b - 138}" r="9" fill="${lit ? 'url(#lit)' : '#4a6078'}" stroke="#2f4f80" stroke-width="2"/>
  ${win(x + 22, b - 98, 22, 34, lit, true)}${win(x + BW - 44, b - 98, 22, 34, lit, true)}
  ${doorway(x + BW / 2 - 15, b - 56, 30, 54, '#3a4a6a')}
  <g transform="translate(${x + 18} ${b - 46})">${['#e2574c', '#f2c94c', '#56b37f', '#5b8bd4', '#b07cd8'].map((c, i) => `<rect x="${i * 6}" y="${i % 2 ? 4 : 0}" width="5" height="${i % 2 ? 22 : 26}" fill="${c}"/>`).join('')}<rect x="-3" y="26" width="34" height="4" fill="#6b4a30"/></g>
  <rect x="${x}" y="${b - 6}" width="${BW}" height="6" fill="#b9c7da"/>
  ${sign(x + BW / 2, b - 118 + 2, 'Library', '#dbe8ff')}
</g>`
}

function workshop(x: number, b: number, lit: boolean) {
  const gx = x + BW - 38
  const gy = b - 112
  const teeth = Array.from({ length: 8 }, (_, i) => `<rect x="-3.5" y="-17" width="7" height="7" rx="1" transform="rotate(${i * 45})"/>`).join('')
  return `<g>
  <rect x="${x + 8}" y="${b - 104}" width="${BW - 16}" height="104" fill="#f3dfc1"/>
  ${[0, 1, 2, 3, 4].map(i => `<rect x="${x + 8 + i * 37}" y="${b - 104}" width="6" height="104" fill="#8a5a36"/>`).join('')}
  <rect x="${x + 8}" y="${b - 60}" width="${BW - 16}" height="6" fill="#8a5a36"/>
  <path d="M${x - 4} ${b - 100}L${x + BW / 2} ${b - 160}L${x + BW + 4} ${b - 100}z" fill="url(#orangeroof)"/>
  <path d="M${x - 4} ${b - 100}L${x + BW / 2} ${b - 160}L${x + BW + 4} ${b - 100}" fill="none" stroke="#9a4a20" stroke-width="4"/>
  <g transform="translate(${gx} ${gy})"><g class="gear" style="animation-duration:6s;animation-delay:${ph(6)}s" fill="#9aa3ad">${teeth}<circle r="13"/><circle r="5" fill="#5f6670"/></g></g>
  ${win(x + 26, b - 92, 26, 24, lit)}
  <path d="M${x + 56} ${b}v-46h56v46" fill="#7a4a2a"/><path d="M${x + 56} ${b - 46}l56 46M${x + 112} ${b - 46}l-56 46" stroke="#5a3418" stroke-width="3"/>
  <g transform="translate(${x + 128} ${b - 22})"><rect width="28" height="4" fill="#8a5a36"/><rect x="3" y="4" width="3" height="18" fill="#6b4a30"/><rect x="22" y="4" width="3" height="18" fill="#6b4a30"/><rect x="6" y="-8" width="4" height="8" fill="#9aa3ad"/><rect x="14" y="-5" width="10" height="5" fill="#c08040"/></g>
  ${sign(x + BW / 2, b - 150 + 8, 'Workshop', '#ffe3c4')}
</g>`
}

function forge(x: number, b: number, lit: boolean) {
  const bricks: string[] = []
  for (let r = 0; r < 9; r++) for (let c = 0; c < 8; c++) bricks.push(`<rect x="${x + 8 + c * 20 + (r % 2 ? 10 : 0) - 10}" y="${b - 100 + r * 11}" width="18" height="9" rx="1"/>`)
  return `<g>
  <rect x="${x + 8}" y="${b - 100}" width="${BW - 16}" height="100" fill="#7a3a2c"/>
  <clipPath id="fclip"><rect x="${x + 8}" y="${b - 100}" width="${BW - 16}" height="100"/></clipPath>
  <g clip-path="url(#fclip)" fill="#a2513c">${bricks.join('')}</g>
  <rect x="${x + BW - 46}" y="${b - 176}" width="26" height="70" fill="#5c3026"/><rect x="${x + BW - 50}" y="${b - 180}" width="34" height="8" fill="#4a261e"/>
  ${smoke(x + BW - 33, b - 186)}
  <path d="M${x - 2} ${b - 96}L${x + 30} ${b - 132}H${x + BW - 30}L${x + BW + 2} ${b - 96}z" fill="#4b4f57"/>
  <path d="M${x + 22} ${b}v-44a22 22 0 0 1 44 0v44z" fill="#1d1210"/>
  <path d="M${x + 28} ${b}v-30a16 16 0 0 1 32 0v30z" fill="url(#fire)" class="flicker" style="animation-delay:${ph(0.7)}s"/>
  ${lit ? `<ellipse cx="${x + 44}" cy="${b}" rx="40" ry="10" fill="#ff8a30" opacity=".35" filter="url(#blur)"/>` : ''}
  ${win(x + 96, b - 84, 22, 22, lit)}
  <g transform="translate(${x + 100} ${b - 24})"><path d="M0 0h34l-6 8h-22z" fill="#3a3d44"/><rect x="10" y="8" width="14" height="16" fill="#2a2d33"/><path d="M-6 0q4-6 12-2" fill="#3a3d44"/></g>
  ${sign(x + BW / 2, b - 126, 'Forge', '#ffd6cc')}
</g>`
}

function post(x: number, b: number, lit: boolean) {
  const stripes = Array.from({ length: 8 }, (_, i) => `<path d="M${x + 14 + i * 18} ${b - 82}h18l-2 16h-14z" fill="${i % 2 ? '#fff' : '#e25c8a'}"/>`).join('')
  return `<g>
  <rect x="${x + 14}" y="${b - 120}" width="${BW - 28}" height="120" fill="#fbe3ec"/>
  <path d="M${x + 6} ${b - 118}h${BW - 12}l-10 -28h${-(BW - 32)}z" fill="#c94a78"/>
  ${win(x + 30, b - 110, 24, 22, lit)}${win(x + BW - 54, b - 110, 24, 22, lit)}
  ${stripes}
  ${doorway(x + 30, b - 54, 28, 52, '#7a2e4a')}
  ${win(x + 82, b - 56, 46, 30, lit)}
  <g transform="translate(${x + BW - 22} ${b - 40})"><rect x="-2" y="14" width="4" height="26" fill="#555"/><rect x="-12" y="0" width="24" height="16" rx="8" fill="#3d7bd9"/><rect x="10" y="-8" width="3" height="12" fill="#555"/><path d="M13 -8h9v6h-9z" fill="#e2574c" class="flag" style="animation-delay:${ph(1.6)}s"/></g>
  <g transform="translate(${x + BW / 2 - 13} ${b - 140})"><rect width="26" height="17" rx="2" fill="#fff" stroke="#c94a78" stroke-width="2"/><path d="M1 1l12 9l12 -9" fill="none" stroke="#c94a78" stroke-width="2"/></g>
</g>`
}

const DRAW: Record<string, (x: number, b: number, lit: boolean) => string> = { hall, library, workshop, forge, post }

function tree(x: number, y: number, s = 1, kind = 0) {
  if (kind % 3 === 2)
    return `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-3" y="-14" width="6" height="14" fill="#6b4a30"/><path d="M0 -62L18 -26H-18zM0 -48L22 -12H-22z" fill="#3f8f5a"/><path d="M0 -62L18 -26H4zM0 -48L22 -12H6z" fill="#00000022"/></g>`
  return `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-3.5" y="-20" width="7" height="20" fill="#7a5236"/><circle cx="0" cy="-36" r="20" fill="#4ea860"/><circle cx="-12" cy="-28" r="13" fill="#4ea860"/><circle cx="12" cy="-27" r="13" fill="#45995a"/><circle cx="-6" cy="-42" r="9" fill="#6cc27a" opacity=".8"/>${kind % 3 === 1 ? '<circle cx="8" cy="-34" r="2.6" fill="#e2574c"/><circle cx="-9" cy="-24" r="2.6" fill="#e2574c"/><circle cx="2" cy="-46" r="2.6" fill="#e2574c"/>' : ''}</g>`
}

function cottage(i: number, h: House, lit: boolean, busy: boolean) {
  const x = 0
  const y = 0
  const hue = (hash(h.name) * 137) % 360
  const wall = `hsl(${hue} 55% 88%)`
  const roof = `hsl(${hue} 50% 48%)`
  const roofDark = `hsl(${hue} 50% 38%)`
  return `<g transform="translate(${r1(hx(i))} ${r1(hy(i))}) scale(${HS})"><title>${esc(h.name)}: this session's house. Its agents rest here between turns.</title>
  <path d="M${x + 80} ${y + 128}C${x + 80} ${y + 150} ${x + 80} ${y + 160} ${x + 80} ${y + 178}" stroke="#d9c08a" stroke-width="14" fill="none"/>
  <rect x="${x + 112}" y="${y + 26}" width="14" height="34" fill="#8a6a5a"/>${busy ? smoke(x + 119, y + 20) : ''}
  <rect x="${x + 22}" y="${y + 60}" width="116" height="70" fill="${wall}"/>
  <path d="M${x + 10} ${y + 64}L${x + 80} ${y + 14}L${x + 150} ${y + 64}z" fill="${roof}"/>
  <path d="M${x + 10} ${y + 64}L${x + 80} ${y + 14}L${x + 150} ${y + 64}" fill="none" stroke="${roofDark}" stroke-width="5" stroke-linejoin="round"/>
  ${win(x + 36, y + 76, 24, 22, lit)}${win(x + 100, y + 76, 24, 22, lit)}
  <rect x="${x + 34}" y="${y + 101}" width="28" height="6" rx="2" fill="#7a5236"/><circle cx="${x + 40}" cy="${y + 100}" r="3" fill="#e2574c"/><circle cx="${x + 48}" cy="${y + 99}" r="3" fill="#f2c94c"/><circle cx="${x + 56}" cy="${y + 100}" r="3" fill="#e25c8a"/>
  ${doorway(x + 68, y + 88, 24, 42, roofDark)}
  ${sign(x + 80, y + 140 + 2, cut(h.name, 20), '#fff4dc')}
</g>`
}

// ---------------------------------------------------------------------------
// Agents.
// ---------------------------------------------------------------------------
function agent(key: string, v: Villager, label: string, tip: string, m: Motion, row: number) {
  const hue = hash(key) % 360
  const shirt = v.id === 'main' ? '#d9a426' : `hsl(${hue} 60% 55%)`
  const walking = m.pts !== undefined && now - m.t0 < m.dur
  const busy = v.mode !== 'idle'
  const hat =
    v.id === 'main'
      ? '<path d="M-10 -31h20v3h-20z" fill="#2b2b33"/><rect x="-7" y="-44" width="14" height="14" rx="1" fill="#2b2b33"/><rect x="-7" y="-34" width="14" height="3" fill="#e2574c"/>'
      : `<path d="M-8 -30a8 7 0 0 1 16 0z" fill="hsl(${hue} 60% 40%)"/><path d="M6 -31h7v2.5h-8z" fill="hsl(${hue} 60% 35%)"/>`
  const motion = walking
    ? `<animateMotion dur="${r1(m.dur / 1000)}s" begin="${-r1((now - m.t0) / 1000)}s" fill="freeze" path="M${m.pts!.map(p => `${r1(p.x)} ${r1(p.y)}`).join('L')}"/>`
    : ''
  const at = walking ? { x: 0, y: 0 } : m.to
  const above = busy
    ? `<g transform="translate(0 -56)">${[0, 1, 2].map(i => `<circle cx="${(i - 1) * 6}" cy="0" r="2.2" fill="#fff" stroke="#00000055" stroke-width=".8" class="dot" style="animation-delay:${r1(i * 0.2 + ph(1.2))}s"/>`).join('')}</g>`
    : `<text x="8" y="-46" class="zzz" style="animation-delay:${ph(2.4)}s">z</text>`
  return `<g transform="translate(${r1(at.x)} ${r1(at.y)})">${motion}<title>${esc(tip)}</title>
  <ellipse rx="10" ry="3.5" fill="#00000033"/>
  <g class="${walking ? 'walk' : 'bob'}" style="animation-delay:${ph(walking ? 0.4 : 1.6)}s">
    <rect x="-5" y="-11" width="4" height="11" rx="2" fill="#3b3f58" class="${walking ? 'legA' : ''}"/>
    <rect x="1" y="-11" width="4" height="11" rx="2" fill="#3b3f58" class="${walking ? 'legB' : ''}"/>
    <path d="M-8 -10v-9a8 8 0 0 1 16 0v9z" fill="${shirt}"/>
    <circle cy="-26" r="8" fill="#ffd9b8"/>
    <circle cx="-3" cy="-26" r="1.2" fill="#333"/><circle cx="3" cy="-26" r="1.2" fill="#333"/>
    <circle cx="-5" cy="-23.5" r="1.6" fill="#ff9a9a" opacity=".6"/><circle cx="5" cy="-23.5" r="1.6" fill="#ff9a9a" opacity=".6"/>
    ${hat}
  </g>
  ${above}
  ${walking ? '' : `<g transform="translate(0 ${10 + row * 17})"><rect x="${-(label.length * 2.9 + 6)}" y="-1" width="${label.length * 5.8 + 12}" height="14" rx="7" fill="#ffffffd0" stroke="#00000022"/><text y="9.5" text-anchor="middle" class="tag">${esc(label)}</text></g>`}
</g>`
}

// ---------------------------------------------------------------------------
// The whole picture.
// ---------------------------------------------------------------------------
/** The town for a pane `width` px wide: laid out at least 600 wide so it reads, then scaled to fit. */
export function townSvg(houses: readonly House[], width = 1000, at = Date.now()): { svg: string; width: number; height: number } {
  now = at
  setWidth(Math.round(Math.max(600, Math.min(1000, width))), houses.length)
  const sky = skyNow()
  const rows = Math.max(1, Math.ceil(houses.length / PER))
  const keyCols = W >= 760 ? 2 : 1
  const keyY = HOUSE_TOP + rows * HOUSE_ROW * HS + 6
  const keyH = 40 + Math.ceil(KEY.length / keyCols) * 22
  const H = keyY + keyH + 14
  const out: string[] = []

  // Who stands where.
  type Spot = { key: string; v: Villager; label: string; tip: string; dest: string; to: P; wy: number; home: P; homeWy: number }
  const spots: Spot[] = []
  const crowd = new Map<string, number>()
  houses.forEach((h, i) =>
    h.villagers.forEach(v => {
      const place = v.place ?? 'home'
      const dest = place === 'home' ? `home:${h.id}` : place
      crowd.set(dest, (crowd.get(dest) ?? 0) + 1)
      const full = v.id === 'main' ? `${h.name} (main session)` : `${v.label || v.type || 'agent'} (subagent of ${h.name})`
      const atHome = place === 'home'
      const tip = `${full}, ${v.mode === 'idle' ? 'resting' : 'working'} ${atHome ? 'at home' : `at the ${keyOf(place).name}`}`
      spots.push({
        key: `${h.id}:${v.id}`, v, tip, dest,
        label: cut(v.id === 'main' ? h.name : v.label || v.type || 'agent', 12),
        to: atHome ? houseDoor(i) : door(place), wy: atHome ? houseWalk(i) : roadWalk(place),
        home: houseDoor(i), homeWy: houseWalk(i),
      })
    }),
  )
  const seen = new Map<string, number>()
  const overflow = new Map<string, number>()
  const shown: { s: Spot; m: Motion; row: number }[] = []
  for (const s of spots) {
    const n = crowd.get(s.dest)!
    const k = seen.get(s.dest) ?? 0
    seen.set(s.dest, k + 1)
    if (k >= MAX_AT) {
      overflow.set(s.dest, n - MAX_AT)
      continue
    }
    const shownN = Math.min(n, MAX_AT)
    const to = { x: s.to.x + (k - (shownN - 1) / 2) * 36, y: s.to.y + (s.dest.startsWith('home:') ? 0 : (k % 2) * 4) }
    // A newly seen subagent walks out from its house.
    const start = s.v.id !== 'main' && !s.dest.startsWith('home:') ? { at: s.home, wy: s.homeWy } : undefined
    shown.push({ row: k % 2, s, m: moveTo(s.key, s.dest, to, s.wy, motions.has(s.key) ? undefined : start, now) })
  }
  for (const k of motions.keys()) if (!spots.some(s => s.key === k)) motions.delete(k)

  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${Math.round((H * width) / W)}" viewBox="0 0 ${W} ${H}" font-family="Segoe UI, system-ui, sans-serif">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky.top}"/><stop offset="1" stop-color="${sky.bottom}"/></linearGradient>
  <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky.grass1}"/><stop offset="1" stop-color="${sky.grass2}"/></linearGradient>
  <radialGradient id="lit"><stop offset="0" stop-color="#fff6c8"/><stop offset="1" stop-color="#ffc94a"/></radialGradient>
  <linearGradient id="stone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1e8f8"/><stop offset="1" stop-color="#d6c8e4"/></linearGradient>
  <linearGradient id="bluewall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8f0fb"/><stop offset="1" stop-color="#c9d8ee"/></linearGradient>
  <linearGradient id="orangeroof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f08a4b"/><stop offset="1" stop-color="#c8602c"/></linearGradient>
  <linearGradient id="fire" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff4a1a"/><stop offset=".6" stop-color="#ffa630"/><stop offset="1" stop-color="#ffe680"/></linearGradient>
  <linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdb48a"/><stop offset="1" stop-color="#b89c70"/></linearGradient>
  <radialGradient id="pond"><stop offset="0" stop-color="#7fd0f0"/><stop offset="1" stop-color="#3f9ccc"/></radialGradient>
  <filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
  <pattern id="cobble" width="26" height="16" patternUnits="userSpaceOnUse"><rect width="26" height="16" fill="url(#road)"/><rect x="1" y="1" width="11" height="6" rx="2.5" fill="#ffffff22"/><rect x="14" y="1" width="11" height="6" rx="2.5" fill="#00000012"/><rect x="7" y="9" width="11" height="6" rx="2.5" fill="#ffffff1a"/></pattern>
</defs>
<style>
  .sign{font-size:12px;font-weight:700;fill:#3b2a20}
  .tag{font-size:10px;font-weight:600;fill:#2b2b33}
  .key{font-size:12px;fill:#3b2a20;white-space:pre}
  .title{font-size:13px;font-weight:700;fill:#fff}
  .zzz{font-size:11px;font-weight:700;fill:#6a7aa8;animation:zzz 2.4s linear infinite}
  .hand{transform-origin:0 0;animation:spin linear infinite}
  .gear{transform-box:fill-box;transform-origin:center;animation:spin linear infinite}
  .smoke{animation:smoke 3.3s ease-out infinite;opacity:0}
  .flag{transform-box:fill-box;transform-origin:left center;animation:flag 1.6s ease-in-out infinite}
  .flicker{animation:flicker .7s steps(3) infinite}
  .bob{animation:bob 1.6s ease-in-out infinite}
  .walk{animation:bob .4s ease-in-out infinite}
  .legA{transform-box:fill-box;transform-origin:top;animation:leg .4s ease-in-out infinite alternate}
  .legB{transform-box:fill-box;transform-origin:top;animation:leg .4s ease-in-out infinite alternate-reverse}
  .dot{animation:dot 1.2s ease-in-out infinite}
  .cloud{animation:cloud linear infinite}
  .twinkle{animation:twinkle 3s ease-in-out infinite}
  .ripple{transform-box:fill-box;transform-origin:center;animation:ripple 3s ease-out infinite}
  .bfly{animation:bfly 14s ease-in-out infinite}
  .wing{transform-box:fill-box;transform-origin:right center;animation:wing .25s ease-in-out infinite alternate}
  @keyframes spin{to{transform:rotate(360deg)}}
  @keyframes smoke{0%{transform:translate(0,0) scale(.6);opacity:.8}100%{transform:translate(14px,-46px) scale(2.2);opacity:0}}
  @keyframes flag{50%{transform:scaleX(.7) skewY(6deg)}}
  @keyframes flicker{0%{opacity:1}50%{opacity:.75}100%{opacity:.92}}
  @keyframes bob{50%{transform:translateY(-1.5px)}}
  @keyframes leg{from{transform:rotate(-22deg)}to{transform:rotate(22deg)}}
  @keyframes dot{0%,100%{transform:translateY(0)}30%{transform:translateY(-4px)}}
  @keyframes cloud{from{transform:translateX(-260px)}to{transform:translateX(${W + 60}px)}}
  @keyframes twinkle{50%{opacity:.25}}
  @keyframes ripple{0%{transform:scale(.3);opacity:.8}100%{transform:scale(1.6);opacity:0}}
  @keyframes zzz{0%{transform:translate(0,0);opacity:0}30%{opacity:1}100%{transform:translate(8px,-14px);opacity:0}}
  @keyframes bfly{0%,100%{transform:translate(0,0)}25%{transform:translate(120px,-30px)}50%{transform:translate(260px,10px)}75%{transform:translate(110px,30px)}}
  @keyframes wing{from{transform:scaleX(1)}to{transform:scaleX(.3)}}
</style>
<rect width="${W}" height="${H}" fill="url(#grass)"/>
<rect width="${W}" height="${STREET0 - 40}" fill="url(#sky)"/>`)

  // Sky: sun or moon and stars, and clouds drifting across.
  if (sky.night) {
    for (let i = 0; i < 40; i++) {
      const sx = hash(`sx${i}`) % W
      const sy = hash(`sy${i}`) % 200
      out.push(`<circle cx="${sx}" cy="${sy}" r="${1 + (i % 3) * 0.5}" fill="#fff" class="twinkle" style="animation-delay:${-(i % 7) * 0.4 + ph(3)}s"/>`)
    }
    out.push(`<circle cx="${W - 140}" cy="60" r="26" fill="#f4f1d8"/><circle cx="${W - 128}" cy="52" r="24" fill="url(#sky)"/>`)
  } else {
    out.push(`<circle cx="${W - 130}" cy="62" r="46" fill="#fff3b0" opacity=".45" filter="url(#blur)"/><circle cx="${W - 130}" cy="62" r="30" fill="#ffe066"/>`)
  }
  for (const [i, cy, s, d] of [[0, 46, 1, 90], [1, 96, 0.7, 120], [2, 28, 0.85, 105]] as const) {
    out.push(
      `<g class="cloud" style="animation-duration:${d}s;animation-delay:${ph(d) - i * 30}s" opacity="${sky.night ? 0.25 : 0.95}"><g transform="translate(0 ${cy}) scale(${s})"><ellipse cx="60" cy="20" rx="60" ry="16" fill="#fff"/><circle cx="40" cy="10" r="20" fill="#fff"/><circle cx="72" cy="4" r="24" fill="#fff"/><circle cx="98" cy="14" r="16" fill="#fff"/></g></g>`,
    )
  }
  // Hills behind the street.
  const STREET = STREET0
  out.push(
    `<g transform="scale(${W / 1000} 1)"><path d="M0 ${STREET - 90}C150 ${STREET - 160} 300 ${STREET - 60} 480 ${STREET - 120}S800 ${STREET - 170} 1000 ${STREET - 100}V${STREET}H0z" fill="${sky.hill1}"/>`,
    `<path d="M0 ${STREET - 60}C200 ${STREET - 110} 380 ${STREET - 40} 600 ${STREET - 80}S900 ${STREET - 60} 1000 ${STREET - 70}V${STREET}H0z" fill="${sky.hill2}"/></g>`,
  )
  for (let i = 0; i * 118 + 40 < W; i++) out.push(tree(40 + i * 118 + (hash(`bt${i}`) % 30), STREET - 70 - (hash(`bh${i}`) % 20), 0.55, i))

  // The streets: buildings, lamps, roads; the lane at the left joins them to the houses.
  out.push(`<rect x="${r1(LANE - 7)}" y="${roadY(0) + ROAD_H}" width="14" height="${Math.max(0, houseWalk(rows * PER - 1) - roadY(0) - ROAD_H + 6)}" rx="5" fill="#d9c08a"/>`)
  for (let r = 0; r < streetRows(); r++) {
    const sy = streetY(r)
    const ry = roadY(r)
    if (r > 0) for (let i = 0; i * 140 + 60 < W; i++) out.push(tree(60 + i * 140 + (hash(`rt${r}${i}`) % 40), sy - 170 - (hash(`rh${r}${i}`) % 30), 0.7, i + r))
    out.push(`<rect y="${sy - 2}" width="${W}" height="${ry - sy + 2}" fill="#d8cdb8"/>`)
    const row = BUILDINGS.slice(r * BPR, r * BPR + BPR)
    for (const p of row) {
      const lit = sky.night || (crowd.get(p) ?? 0) > 0
      const k = keyOf(p)
      out.push(`<g><title>${k.name}: ${k.what}</title>${DRAW[p]!(bx(p), sy, lit)}</g>`)
      if (p === 'post') out.push(sign(bx(p) + BW / 2, sy - 160, k.name, '#ffe0ec'))
    }
    for (let i = 0; i <= row.length; i++) {
      const lx = rowX(r) - GAP / 2 + i * (BW + GAP)
      if (lx < 6 || lx > W - 6) continue
      out.push(`<g transform="translate(${r1(lx)} ${sy + 12})"><rect x="-2" y="-62" width="4" height="62" fill="#3b3f48"/><rect x="-7" y="-72" width="14" height="12" rx="2" fill="${sky.night ? '#ffe28a' : '#f2f2e0'}" stroke="#3b3f48" stroke-width="2"/>${sky.night ? '<circle cy="-66" r="18" fill="#ffd56a" opacity=".35" filter="url(#blur)"/>' : ''}</g>`)
    }
    out.push(`<rect y="${ry}" width="${W}" height="${ROAD_H}" fill="url(#cobble)"/><rect y="${ry - 3}" width="${W}" height="4" fill="#9c8a6e"/><rect y="${ry + ROAD_H - 1}" width="${W}" height="4" fill="#9c8a6e"/>`)
  }
  for (let r = 0; r < rows; r++) out.push(`<rect x="${r1(LANE)}" y="${houseWalk(r * PER) - 5}" width="${r1(W - LANE - 10)}" height="10" rx="5" fill="#d9c08a"/>`)

  // The houses, one per session.
  houses.forEach((h, i) => out.push(cottage(i, h, true, h.villagers.some(v => v.mode !== 'idle'))))
  if (houses.length === 0) out.push(`<text x="${W / 2}" y="${HOUSE_TOP + 70}" text-anchor="middle" class="sign" fill-opacity=".7">No sessions running</text>`)
  // Fill the last row with trees and a pond.
  const last = houses.length % PER
  if (houses.length === 0 || last !== 0) {
    const free = houses.length === 0 ? 0 : last
    const y = hy(Math.max(0, houses.length - 1)) + 120 * HS
    for (let c = free; c < PER; c++) {
      const x = HX0 + (c * SLOT + 80) * HS
      if (c === PER - 1 && PER - free >= 2) {
        out.push(`<g transform="translate(${r1(x)} ${r1(y)}) scale(${HS})"><ellipse rx="78" ry="26" fill="url(#pond)" stroke="#2f7fa8" stroke-width="3"/><ellipse rx="20" ry="6" fill="none" stroke="#fff" stroke-width="1.5" class="ripple" style="animation-delay:${ph(3)}s"/><g transform="translate(26 -4)"><ellipse rx="10" ry="6" fill="#fff"/><circle cx="7" cy="-7" r="5" fill="#fff"/><path d="M11 -7l5 1.5l-5 1.5z" fill="#f2a22c"/><circle cx="8" cy="-8" r="1" fill="#333"/></g></g>`)
      } else {
        out.push(tree(x - 30 * HS, y + 10 * HS, HS, c + 1), tree(x + 30 * HS, y + 2 * HS, 0.8 * HS, c + 2))
      }
    }
  }
  // Flowers scattered over the grass.
  for (let i = 0; i < 40; i++) {
    const fx = hash(`fx${i}`) % W
    const fy = HOUSE_TOP - 20 + (hash(`fy${i}`) % (keyY - HOUSE_TOP + 10))
    const c = ['#ffffff', '#ffd84a', '#ff8fb8', '#c9a0ff'][i % 4]
    out.push(`<g transform="translate(${fx} ${fy})"><circle r="2.4" fill="${c}"/><circle r="1" fill="#f2a22c"/></g>`)
  }
  if (!sky.night)
    out.push(`<g class="bfly" style="animation-delay:${ph(14)}s"><g transform="translate(120 ${HOUSE_TOP + 10})"><path d="M0 0c-8-10-14-2-8 4z" fill="#ff8fb8" class="wing" style="animation-delay:${ph(0.5)}s"/><path d="M0 0c8-10 14-2 8 4z" fill="#ff8fb8" class="wing" style="animation-delay:${ph(0.5)}s"/></g></g>`)

  // Agents, back to front.
  shown.sort((a, b) => a.m.to.y - b.m.to.y)
  for (const { s, m, row } of shown) out.push(agent(s.key, s.v, s.label, s.tip, m, row))
  for (const [dest, n] of overflow) {
    const p = dest.startsWith('home:') ? houseDoor(houses.findIndex(h => `home:${h.id}` === dest)) : door(dest as Place)
    out.push(`<g transform="translate(${p.x + 86} ${p.y - 30})"><circle r="13" fill="#2b2b33"/><text y="4" text-anchor="middle" class="title" style="font-size:11px">+${n}</text></g>`)
  }
  // The key: what each place is for.
  const colW = (W - 48) / keyCols
  out.push(`<rect x="12" y="${keyY}" width="${W - 24}" height="${keyH}" rx="12" fill="#fffbf0" fill-opacity=".92" stroke="#00000022"/><text x="28" y="${keyY + 24}" class="sign" style="font-size:13px">Key: where agents go</text>`)
  KEY.forEach((k, i) => {
    const kx = 28 + (i % keyCols) * colW
    const ky = keyY + 46 + Math.floor(i / keyCols) * 22
    out.push(`<g><title>${k.name}: ${k.what}</title><circle cx="${r1(kx + 6)}" cy="${ky - 4}" r="6" fill="${k.color}"/><text x="${r1(kx + 18)}" y="${ky}" class="key"><tspan font-weight="700">${k.name}</tspan>  ${esc(k.what)}</text></g>`)
  })
  if (sky.tint) out.push(`<rect width="${W}" height="${H}" fill="${sky.tint}" opacity="${sky.night ? 0.18 : 0.08}" pointer-events="none"/>`)
  out.push('</svg>')
  return { svg: out.join('\n'), width, height: Math.round((H * width) / W) }
}
