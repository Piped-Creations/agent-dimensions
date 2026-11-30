import { esc } from './rts'

// The portal: a picture laid over the map while it opens. Stepping from one dimension to another, the one left behind
// stays round a hole that opens on the new one under it; on opening the pane, a title screen does. It plays once, by
// SMIL, and rests as nothing at all: what does not run SMIL shows the map.

/** How long the portal takes. */
export const PORTAL_MS = 1900
export const INTRO_MS = 2800

/** Each dimension's colors: its rim's three, and the dark of its title screen. */
const COLORS: Record<string, readonly [string, string, string, string]> = {
  neon: ['#ff4fa3', '#ffb347', '#2ee6d6', '#3a0f5c'],
  cats: ['#ff8a5c', '#ffd166', '#7fd1c7', '#5a3220'],
  medieval: ['#e4572e', '#f2c14e', '#8fd17f', '#2f4a25'],
  space: ['#8b7bff', '#5ad1ff', '#ffb86b', '#14254a'],
  pirates: ['#ff6b4a', '#f4c95d', '#3fd0c9', '#0f4a57'],
  trippy: ['#ff5fd2', '#ffe14d', '#5ff5e1', '#4a1fa8'],
  office: ['#ff9d5c', '#ffd27a', '#7fb6ff', '#2c3a4f'],
  aliens: ['#c084fc', '#7dffb0', '#5ee7ff', '#2a1f66'],
  reef: ['#ff8fa3', '#ffd166', '#4de3d0', '#0a4a5c'],
  tribe: ['#ff7a3d', '#ffc857', '#a3d977', '#28421f'],
  bytes: ['#39ff9c', '#ffd23b', '#35c8ff', '#0c3324'],
  dashboard: ['#8fb8ff', '#c9a85a', '#4cd964', '#1a2433'],
}

const r1 = (n: number) => Math.round(n * 10) / 10

/** Lightning round a circle of 100: a jagged ring, and bolts struck outwards from it. Each `seed` its own. */
function lightning(seed: number): { ring: string; bolts: string } {
  const rnd = (n: number) => {
    const v = Math.sin((seed * 91.7 + n) * 127.1) * 43758.5453
    return v - Math.floor(v)
  }
  const at = (a: number, r: number) => `${r1(Math.cos(a) * r)} ${r1(Math.sin(a) * r)}`
  let ring = ''
  for (let arc = 0; arc < 5; arc++) {
    const from = rnd(arc) * 6.28
    const span = 0.7 + rnd(arc + 20) * 1.1
    for (let i = 0; i <= 14; i++) ring += `${i ? 'L' : 'M'}${at(from + (span * i) / 14, 100 + (rnd(arc * 31 + i) - 0.5) * 26 * Math.sin((i / 14) * Math.PI))}`
  }
  let bolts = ''
  for (let b = 0; b < 4; b++) {
    const a = rnd(b + 200) * 6.28
    const far = 40 + rnd(b + 220) * 70
    for (let i = 0; i <= 6; i++) bolts += `${i ? 'L' : 'M'}${at(a + (rnd(b * 17 + i + 300) - 0.5) * 0.18 * Math.sin((i / 6) * Math.PI), 100 + (far * i) / 6)}`
  }
  return { ring, bolts }
}

/**
 * The portal into the dimension `to`, as wide and tall as given: round it, the picture of the map it leaves
 * (`left`, an SVG of that size), or with none a title screen.
 */
export function portalSvg(to: { key: string; title: string }, width: number, height: number, left?: string): string {
  const [a, b, c, dark] = COLORS[to.key] ?? COLORS.neon!
  const ms = left === undefined ? INTRO_MS : PORTAL_MS
  const cx = r1(width / 2)
  const cy = r1(height / 2)
  const small = r1(Math.min(width, height) * (left === undefined ? 0.2 : 0.13))
  const full = Math.ceil(Math.hypot(width, height) / 2) + 60
  // It sparks open, holds while the name shows, then swallows the screen.
  const times = left === undefined ? '0;.14;.62;1' : '0;.2;.45;1'
  const ease = 'calcMode="spline" keySplines=".2 .8 .2 1;.4 0 .6 1;.6 0 .9 .4"'
  const run = `dur="${ms}ms" fill="freeze"`
  const grow = (values: number[]) => `values="${values.join(';')}" keyTimes="${times}" ${ease} ${run}`
  const radii = [0, small, r1(small * 1.12), full]
  // Out of the way at rest, and while its time is not its own.
  const gone = (keys: string, values: string) => `<animate attributeName="opacity" values="${values}" keyTimes="${keys}" ${run}/>`
  const bolts = [1, 2, 3].map(seed => {
    const { ring, bolts: struck } = lightning(seed)
    const on = [0, 1, 2].map(i => (i === seed - 1 ? 1 : 0))
    return `<g opacity="0"><animate attributeName="opacity" calcMode="discrete" values="${on.join(';')}" dur="210ms" repeatCount="indefinite"/>`
      + `<path d="${ring}${struck}" stroke="${seed === 2 ? b : c}" stroke-width="6" stroke-opacity=".35"/><path d="${ring}${struck}" stroke="#fff" stroke-width="1.8"/></g>`
  }).join('')
  const rim = `<g transform="translate(${cx} ${cy})" opacity="0" fill="none" stroke-linejoin="round" stroke-linecap="round">${gone('0;.02;.9;1', '0;1;1;0')}`
    + [[46, 0.12, a], [24, 0.24, b], [9, 0.8, c], [3, 1, '#ffffff']].map(([w, o, color]) => `<circle r="${full}" stroke="${color}" stroke-width="${w}" stroke-opacity="${o}"><animate attributeName="r" ${grow(radii)}/></circle>`).join('')
    // Scaled with the ring, its strokes as thin as they were.
    + `<g><animateTransform attributeName="transform" type="scale" ${grow(radii.map(r => r1(r) / 100))}/><g style="vector-effect:non-scaling-stroke" class="b">${bolts}</g></g></g>`
  const size = Math.max(26, Math.min(96, width / 12))
  const say = (text: string, y: number, px: number, fill: string, extra = '') => `<text x="${cx}" y="${r1(y)}" text-anchor="middle" font-family="Impact, 'Arial Narrow Bold', sans-serif" font-size="${r1(px)}" fill="${fill}"${extra}>${esc(text)}</text>`
  const name = `<g opacity="0">${gone('0;.12;.24;.66;.78;1', '0;0;1;1;0;0')}<g transform="skewX(-7)" style="transform-origin:${cx}px ${cy}px" paint-order="stroke" stroke="#0b0514" stroke-width="${r1(size / 8)}" stroke-linejoin="round">`
    + (left === undefined
      ? say('AGENT DIMENSIONS', cy - small * 1.55, size, 'url(#pt-t)', ' letter-spacing="2"') + say(`STEPPING THROUGH TO ${to.title.toUpperCase()}`, cy + small * 1.55 + size * 0.5, size * 0.42, '#ffffff', ' letter-spacing="4"')
      : say(to.title.toUpperCase(), cy + size * 0.36, size * 1.1, 'url(#pt-t)', ' letter-spacing="2"'))
    + '</g></g>'
  // Streaks rushing past, on the title screen.
  const streaks = Array.from({ length: 26 }, (_, i) => {
    const angle = i * 2.39996
    const x = Math.cos(angle)
    const y = Math.sin(angle)
    return `<line x1="${r1(x * small * 1.3)}" y1="${r1(y * small * 1.3)}" x2="${r1(x * full)}" y2="${r1(y * full)}" stroke="${[a, b, c][i % 3]}" stroke-width="${1 + (i % 3)}" stroke-opacity=".5" stroke-dasharray="${24 + (i % 5) * 14} 420"><animate attributeName="stroke-dashoffset" values="${i * 37};${i * 37 - 900}" dur="1.1s" repeatCount="indefinite"/></line>`
  }).join('')
  const round = left ?? `<rect width="${width}" height="${height}" fill="url(#pt-bg)"/><g transform="translate(${cx} ${cy})">${streaks}</g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><style>.b path{vector-effect:non-scaling-stroke}@media (prefers-reduced-motion:reduce){#pt{display:none}}</style>`
    + `<defs><linearGradient id="pt-t" x1="0" x2="0" y1="0" y2="1"><stop offset=".1" stop-color="#fff"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient>`
    + `<radialGradient id="pt-bg"><stop offset="0" stop-color="${dark}"/><stop offset="1" stop-color="#07040f"/></radialGradient>`
    + `<mask id="pt-m" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#fff"/><circle cx="${cx}" cy="${cy}" r="${full}" fill="#000"><animate attributeName="r" ${grow(radii)}/></circle></mask></defs>`
    + `<g id="pt"><g mask="url(#pt-m)">${round}</g>${rim}${name}</g></svg>`
}
