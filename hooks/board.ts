import type { House } from '../types'
import { bossFor } from './bosses'
import { ACTIVITY_OF, WHAT } from './rts-themes'
import type { Activity, RtsTheme } from './rts-themes'
import { hash, MARK, RING } from './rts'
import { SAY_MS } from './say'
import { hpColor, levelOf, LOW_HP, sessionHp } from './stats'
import { spriteFor } from './sprites'

/** A run of text in one style, and a line of them. */
export type Seg = { t: string; c?: string; b?: boolean; d?: boolean }
export type Line = Seg[]

// The terminal's picture of an RTS theme: one rounded panel per area, in the theme's names and icons,
// each listing the agents there with the session's team color. Agents waiting on the person stand out.

const ACTS: Activity[] = ['read', 'edit', 'run', 'web', 'plan', 'idle']
/** Icons per theme, in ACTS order. Each is a two-column emoji (no variation selectors). */
const ICONS: Record<string, string[]> = {
  dashboard: ['📖', '📝', '💻', '🌐', '🧭', '💤'],
  tribe: ['🎨', '🌾', '🔥', '🎣', '🗿', '💤'],
  office: ['📚', '💻', '📟', '📬', '📋', '😴'],
  cats: ['📚', '💻', '🧶', '🐟', '📦', '🌞'],
  aliens: ['💾', '🌱', '💎', '🛸', '🌌', '💤'],
  space: ['🔬', '🔧', '🔋', '📡', '🧭', '💤'],
  trippy: ['🍄', '🎨', '🌈', '🌀', '🔮', '💤'],
  bytes: ['💾', '💻', '🧮', '🔌', '🕒', '🔋'],
  medieval: ['📜', '🔨', '🔥', '🐎', '🏰', '🌳'],
  reef: ['📜', '🐠', '🔧', '🦀', '🐙', '🐚'],
  pirates: ['📖', '🔨', '💣', '🔭', '🧭', '💤'],
  neon: ['💿', '🔧', '🏁', '⚓', '🍸', '🌴'],
}
const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'
const AMBER = '#ffb020'

const wide = (g: string) => (g.codePointAt(0) ?? 0) >= 0x1f000 || g === '❗'
const width = (s: string) => [...s].reduce((n, g) => n + (wide(g) ? 2 : 1), 0)
const cut = (s: string, w: number) => {
  let out = ''
  for (const g of s) {
    if (width(out + g) > w - (width(s) > w ? 1 : 0)) return `${out}…`
    out += g
  }
  return out
}
const pad = (s: string, w: number) => s + ' '.repeat(Math.max(0, w - width(s)))

type Agent = { name: string; color: string; busy: boolean; waiting: boolean; key: string; say?: string }

export function drawBoard(theme: RtsTheme, cols: number, rows: number, houses: readonly House[], frame: number): Line[] {
  const colors = spriteFor(theme.key).colors
  const icons = ICONS[theme.key] ?? ICONS.dashboard!
  const teamOf = (h: House) => colors[hash(h.id) % colors.length]!
  const at = new Map<Activity, Agent[]>(ACTS.map(a => [a, []]))
  const waiting: string[] = []
  for (const h of houses) {
    for (const v of h.villagers) {
      const act = ACTIVITY_OF[v.place ?? 'home']
      const name = v.id === 'main' ? (houses.length > 1 ? h.name : 'Claude') : v.label || v.type || 'agent'
      const fresh = v.say !== undefined && Date.now() - v.say.at < SAY_MS(v.say.big) * 2 ? v.say.text : undefined
      at.get(act)!.push({ name, color: teamOf(h), busy: act !== 'idle', waiting: !!v.waiting, key: `${h.id}:${v.id}`, say: fresh })
      if (v.waiting) waiting.push(v.id === 'main' ? h.name : `${h.name} › ${name}`)
    }
  }

  const lines: Line[] = []
  // Who needs the person comes first, in amber.
  if (waiting.length) {
    lines.push([{ t: ` ❗ Waiting for you: `, c: AMBER, b: true }, { t: cut(waiting.join(', '), cols - 22), c: AMBER }])
    lines.push([])
  }

  const across = Math.max(1, Math.min(3, Math.floor(cols / 26)))
  const pw = Math.floor((cols - (across - 1)) / across) // panel width, borders included
  const inner = pw - 4
  for (let r = 0; r < ACTS.length; r += across) {
    const row = ACTS.slice(r, r + across)
    const tall = Math.max(1, ...row.map(a => at.get(a)!.length))
    const panel = (a: Activity) => {
      const zn = theme.zones[a]
      const ring = RING[a]
      const agents = at.get(a)!
      const title = ` ${icons[ACTS.indexOf(a)]} ${cut(zn.name, pw - 10)} `
      const out: Line[] = [[{ t: '╭─', c: ring }, { t: title, c: ring, b: true }, { t: `${'─'.repeat(Math.max(0, pw - 3 - width(title)))}╮`, c: ring }]]
      out.push([{ t: '│ ', c: ring }, { t: pad(cut(WHAT[a], inner), inner), d: true }, { t: ' │', c: ring }])
      for (let i = 0; i < tall; i++) {
        const g = agents[i]
        let body: Seg[]
        if (g === undefined) body = [{ t: ' '.repeat(inner) }]
        else {
          const tag = g.waiting ? '❗ you' : g.busy ? SPIN[(frame + hash(g.key)) % SPIN.length]! : 'zz'
          const nameW = inner - 2 - width(tag) - 1
          body = [
            { t: '● ', c: g.color },
            ...(g.say && !g.waiting && width(g.name) + 4 < nameW
              ? [{ t: g.name, c: undefined, b: false }, { t: pad(` · ${cut(g.say, nameW - width(g.name) - 3)}`, nameW - width(g.name)), d: true }]
              : [{ t: pad(cut(g.name, nameW), nameW), c: g.waiting ? AMBER : undefined, b: g.waiting }]),
            { t: ` ${tag}`, c: g.waiting ? AMBER : g.busy ? ring : undefined, d: !g.busy && !g.waiting, b: g.waiting },
          ]
        }
        out.push([{ t: '│ ', c: ring }, ...body, { t: ' │', c: ring }])
      }
      out.push([{ t: `╰${'─'.repeat(pw - 2)}╯`, c: ring }])
      return out
    }
    const panels = row.map(panel)
    for (let i = 0; i < panels[0]!.length; i++) lines.push(panels.flatMap((p, j) => (j ? [{ t: ' ' }, ...p[i]!] : p[i]!)))
  }

  // The sessions, in their team colors, each with its health, level and estimated cost.
  if (houses.length) {
    lines.push([])
    for (const h of houses) {
      const hp = sessionHp(h.stats)
      const row: Seg[] = [{ t: ' ● ', c: teamOf(h) }, { t: pad(cut(h.name, 18), 19) }]
      if (hp !== undefined) row.push({ t: '♥ ', c: hpColor(hp) }, { t: `${String(hp).padStart(3)}%  `, c: hpColor(hp), b: hp < LOW_HP })
      if (h.stats?.xp) row.push({ t: `Lv ${levelOf(h.stats.xp)}`.padEnd(7), c: '#c9a85a' })
      if (h.stats?.usd !== undefined) row.push({ t: `$${h.stats.usd.toFixed(2)}`, d: true })
      if (h.boss) row.push({ t: `  ${bossFor(theme.key).icon} ${h.boss.cmd} ×${h.boss.fails}`, c: '#ff4d4d' })
      if (hp !== undefined && hp < LOW_HP) row.push({ t: '  low health: /compact', c: '#ff4d4d' })
      lines.push(row)
    }
  }
  // The watermark, where there is room for it.
  if (lines.length + 2 <= rows) lines.push([], [{ t: cut(` ${MARK.name} · ${MARK.url}`, cols), d: true }])
  return lines.slice(0, Math.max(1, rows))
}
