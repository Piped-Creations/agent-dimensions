import type { House, Villager } from '../types'
import { cut, esc, portrait, RING } from './rts'
import type { Sprite } from './rts'
import { ACTIVITY_OF } from './rts-themes'
import type { RtsTheme } from './rts-themes'
import { BADGES, bars, className, explain, hpColor, levelOf, modelName, sessionHp, span } from './stats'

// A session's card as one drawing: a character sheet with its helpers' small cards under it.
// Nothing on it is pressed. Hovering a bar, the gold, a loot slot, a badge or the quests shows what it is
// (a note drawn in the card, shown by CSS :hover, so it needs an interactive Svg).

const INK = '#eef0f4'
const DIM = '#9aa4b4'
export const FAINT = '#7c8698'
export const GOLD = '#c9a85a'
const PAD = 12
/** The card's color at its foot: the line the pane draws under a split card has it as its background. */
export const FOOT = '#131924'
const BAR_NAME = { hp: 'Health', fo: 'Focus', sta: 'Stamina', mp: 'Mana' }

/** Text made safe for the drawing: no control characters, no markup. */
const x = (s: string) => esc(s.replace(/[\u0000-\u001f\u007f]+/g, ''))

/** Text broken into lines of about `n` characters, `max` lines at most. */
function wrap(text: string, n: number, max: number) {
  const out: string[] = []
  let line = ''
  for (let word of text.split(/\s+/)) {
    while (word.length > n) {
      if (line) out.push(line)
      line = ''
      out.push(word.slice(0, n))
      word = word.slice(n)
    }
    if (line && line.length + 1 + word.length > n) {
      out.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  if (line) out.push(line)
  if (out.length > max) {
    out.length = max
    out[max - 1] = `${out[max - 1]!.slice(0, n - 1)}…`
  }
  return out
}

export type SheetArgs = {
  home: House
  /** The session's team color. */
  color: string
  sprite: Sprite
  rts: RtsTheme
  now: number
  /** The main card's width and a helper card's, in pixels. */
  width: number
  helperWidth: number
  /** Basic: name and agents only. */
  basic: boolean
  /** Medium: the top, the health bar and the agents; the rest is a press away. */
  medium?: boolean
  /** Drawn with a bright edge: the card the person just jumped to. */
  lit?: boolean
  /** The portrait is most of the markup: left out when the drawing would be too long. */
  withPortrait: boolean
  /** The chat is being compacted (the potion is working). */
  compacting: boolean
  /** What is new enough to be shown: a level-up, a badge (its id); and how long a report's slot stays lit as new. */
  levelUp: boolean
  badge: string | undefined
  newMs: number
  /** The pane's row height: the main card grows to fill its last row, so what follows sits right under it. */
  rowPx?: number
  /**
   * The card ends open, over its last line: the pane draws that line itself (the agent, where it is, and the
   * card's actions, which a picture cannot hold), flush under the picture. Helpers' cards come back as a picture of their own.
   */
  split?: boolean
}

/** Where an agent is, for its line on a card: the dot's color, the words, and their color. */
export function spot(rts: RtsTheme, v: Villager) {
  const act = ACTIVITY_OF[v.place ?? 'home']
  return v.waiting ? { dot: '#ffb020', text: '❗ needs you', ink: '#ffb020' } : { dot: RING[act], text: rts.zones[act].name, ink: DIM }
}

/** A part that explains itself on hover: where it is, and the note it shows. */
type Hot = { x: number; y: number; w: number; height: number; title?: string; age?: string; lines: string[] }

/** The card's SVG, its size in pixels, and what it says for a reader that cannot see it. */
export function sheetSvg(a: SheetArgs) {
  const { home, color, rts, now, width: w, basic } = a
  const st = home.stats
  const out: string[] = []
  const banners: string[] = []
  const hots: Hot[] = []
  // A note's line holds about this many characters.
  const chars = Math.floor((w - 36) / 5.3)
  const hot = (hx: number, hy: number, hw: number, hh: number, text: string, title?: string, age?: string) =>
    hots.push({ x: hx, y: hy, w: hw, height: hh, title, age, lines: wrap(text, chars, 6) })
  const said: string[] = [home.name]
  const where = (v: Villager) => spot(rts, v)
  const rule = (ry: number) => out.push(`<line x1="${PAD}" x2="${w - PAD}" y1="${ry}" y2="${ry}" stroke="#ffffff14"/>`)
  let y: number

  // The top: the portrait with its level, the name, the model, and the gold.
  const agents = `${home.villagers.length} agent${home.villagers.length === 1 ? '' : 's'}`
  if (basic) {
    out.push(`<text x="${PAD}" y="22" font-size="14" font-weight="700" fill="#f4f1e8">${x(cut(home.name, Math.floor((w - 2 * PAD) / 7.9)))}</text>`
      + `<text x="${PAD}" y="38" font-size="11" fill="${FAINT}">${agents}</text>`)
    y = 50
  } else {
    const gold = st?.usd === undefined ? undefined : `$${st.usd.toFixed(2)}`
    const pillW = gold === undefined ? 0 : 30 + gold.length * 6.8
    const model = modelName(st?.model) ?? 'Claude'
    if (a.withPortrait) out.push(portrait(a.sprite, color, 44).replace('<svg ', '<svg x="8" y="8" '))
    else out.push(`<circle cx="30" cy="30" r="20" fill="${color}" fill-opacity=".25" stroke="${color}" stroke-width="2"/>`)
    if (st?.xp) {
      const lv = levelOf(st.xp)
      out.push(`<rect x="35" y="42" width="34" height="14" rx="7" fill="#0c1018" stroke="${color}"/>`
        + `<text x="52" y="52.5" text-anchor="middle" font-size="9.5" font-weight="700" fill="${INK}">Lv ${lv}</text>`)
      hot(33, 40, 38, 18, 'The level grows with the tokens this session has worked through.', `Level ${lv}`)
      said.push(`level ${lv}`)
    }
    const room = Math.floor((w - PAD - pillW - 8 - 74) / 7.9)
    out.push(`<text x="74" y="27" font-size="14" font-weight="700" fill="#f4f1e8">${x(cut(home.name, Math.max(6, room)))}</text>`
      + `<text x="74" y="44" font-size="11" fill="${GOLD}">${x(cut(model, 16))}<tspan fill="${FAINT}">  ·  ${agents}</tspan></text>`)
    if (home.name.length > room) hot(72, 12, room * 7.9, 20, home.cwd, home.name)
    if (st && gold !== undefined) {
      const px = w - PAD - pillW
      out.push(`<rect x="${px}" y="13" width="${pillW}" height="20" rx="10" fill="#ffcf3f18" stroke="#ffcf3f55"/>`
        + `<text x="${px + pillW / 2}" y="27" text-anchor="middle" font-size="11.5" font-weight="700" fill="#ffd95e">💰 ${gold}</text>`)
      hot(px, 13, pillW, 20, explain('gold', st, now), `💰 Gold ${gold}`)
      said.push(`gold ${gold}`)
    }
    said.splice(1, 0, model)
    y = 66
  }

  if (!basic) {
    const band = (ink: string, inner: string) => {
      out.push(`<rect x="8" y="${y}" width="${w - 16}" height="22" rx="6" fill="${ink}1c" stroke="${ink}66"/>${inner}`)
      y += 27
    }
    // A shout lies over the header beside the portrait, so the card keeps its height while it shows.
    const shout = (ink: string, text: string) => {
      const sy = 36 - banners.length * 26
      const sw = w - 82
      // A tooltip bubble whose tail points back at the portrait's level badge.
      const tail = `M75 ${sy + 7}L68 ${sy + 11}L75 ${sy + 15}`
      banners.push(`<g pointer-events="none"><rect x="74" y="${sy}" width="${sw}" height="22" rx="6" fill="#141a26" stroke="${ink}"/>`
        + `<path d="${tail}Z" fill="#141a26"/><path d="${tail}" fill="none" stroke="${ink}"/>`
        + `<rect x="74" y="${sy}" width="${sw}" height="22" rx="6" fill="${ink}24"/>`
        + `<text x="${74 + sw / 2}" y="${sy + 15}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${ink}">${x(cut(text, Math.floor(sw / 7)))}</text></g>`)
      said.push(text)
    }
    if (a.levelUp) shout('#ffcf3f', `✨ LEVEL UP! Lv ${levelOf(st?.xp ?? 0)} ✨`)
    const fresh = a.badge === undefined ? undefined : BADGES[a.badge]
    if (fresh) shout(GOLD, `🏆 ${fresh.icon} ${fresh.name} unlocked!`)

    // The boss: a failing test run, until the tests pass.
    const boss = home.boss
    if (boss) {
      const look = rts.boss
      const fails = Number(boss.fails) || 0 // a report is read as it is: only a number is drawn
      const score = `×${fails} · ${span(now - boss.since)}`
      hot(8, y, w - 16, 22, `${cut(boss.cmd, 40)} has failed ${fails} time${fails === 1 ? '' : 's'} in a row. The boss falls when the tests pass, and drops loot.`, `${look.icon} Boss: ${look.name}`, span(now - boss.since))
      band('#ff4d4d', `<text x="16" y="${y + 15}" font-size="11.5" fill="#ffd9d9"><tspan font-weight="700" fill="#ff6b6b">${look.icon} ${look.name}</tspan> ${x(cut(boss.cmd, Math.max(8, 26 - look.name.length)))}</text>`
        + `<text x="${w - 16}" y="${y + 15}" text-anchor="end" font-size="11" fill="#ff9c9c">${score}</text>`)
      said.push(`Boss ${boss.cmd} ${score}`)
    }

    // The bars: health is the context left, stamina and mana the usage limits left.
    const tx = 104
    const tw = w - tx - 50
    // Focus drains while the main agent is idle, and holds while it is at work.
    const busy = home.villagers.some(v => v.id === 'main' && v.mode !== 'idle')
    for (const b of bars(st ?? {}, now, busy)) {
      if (a.medium && b.key !== 'hp' && b.key !== 'fo') continue
      const left = Math.round(b.left)
      const cold = b.key === 'fo' && left === 0
      const fw = left <= 0 ? 0 : Math.max(6, Math.round((tw * Math.min(100, b.left)) / 100))
      out.push(`<text x="21" y="${y + 10}" text-anchor="middle" font-size="12" fill="${b.color}">${b.icon}</text>`
        + `<text x="32" y="${y + 10}" font-size="11" fill="#aab3c2">${BAR_NAME[b.key]}<tspan fill="${FAINT}">${b.tag ? ` ${b.tag}` : ''}</tspan></text>`
        + `<rect x="${tx}" y="${y + 2}" width="${tw}" height="8" rx="4" fill="#ffffff14"/>`
        + `<rect x="${tx}" y="${y + 2}" width="${fw}" height="8" rx="4" fill="${b.color}"/>`
        + `<rect x="${tx + 2}" y="${y + 3.5}" width="${Math.max(0, fw - 4)}" height="2" rx="1" fill="#ffffff55"/>`
        + `<text x="${w - PAD}" y="${y + 10.5}" text-anchor="end" font-size="12" font-weight="700" fill="${cold ? FAINT : INK}">${cold ? 'cold' : `${left}%`}</text>`)
      hot(8, y - 4, w - 16, 20, explain(b.key, st ?? {}, now, busy), `${b.icon} ${BAR_NAME[b.key]}${b.tag ? ` ${b.tag}` : ''} ${left}%`)
      said.push(`${BAR_NAME[b.key].toLowerCase()} ${left}%${b.tag ? ` ${b.tag}` : ''}`)
      y += 20
      if (b.key !== 'hp') continue
      if (!a.compacting) continue
      const glug = '🧪 Glug, glug… compacting the chat.'
      out.push(`<text x="32" y="${y + 6}" font-size="10.5" fill="#4cd964">${glug}</text>`)
      said.push(glug)
      y += 16
    }

    // The loot: each finished helper's report (and each fallen boss) in a slot, read by hovering it; a new one's slot is lit.
    const items = home.loot ?? []
    // Whose it was: "Scout's report: find the bubble code" for a helper, the name alone for a boss.
    const whose = (it: (typeof items)[number]) => (/(report|defeated)$/.test(it.name) ? it.name : `${it.name}'s report`)
    if (!a.medium && (st || items.length > 0)) {
      rule(y + 2)
      y += 12
      out.push(`<text x="14" y="${y + 15}" font-size="9" letter-spacing="1.2" fill="${FAINT}">LOOT</text>`)
      hot(8, y, 50, 22, 'What finished helpers (subagents) brought back, and what fallen bosses dropped. Each slot is one report.', '🎒 Loot')
      for (let i = 0; i < 8; i++) {
        const it = items[i]
        const sx = 62 + i * 25
        const lit = it !== undefined && now - it.at < a.newMs
        out.push(`<rect x="${sx}" y="${y}" width="22" height="22" rx="5" fill="${lit ? `${GOLD}22` : '#ffffff0b'}" stroke="${lit ? GOLD : '#ffffff22'}"/>`)
        if (!it) continue
        out.push(`<text x="${sx + 11}" y="${y + 15.5}" text-anchor="middle" font-size="12.5">${x(it.icon)}</text>`)
        hots.push({ x: sx - 1, y: y - 1, w: 24, height: 24, title: `${it.icon} ${lit ? 'New: ' : ''}${cut(whose(it), chars - 12)}`, age: `${span(now - it.at)} ago`, lines: [...(it.task ? wrap(`Task: ${it.task}`, chars, 2) : []), ...wrap(it.text, chars, 5)] })
      }
      if (items.length > 0) said.push(`${items.length} loot`)
      y += 28
    }

    // The badges: every one there is, lit once it is held.
    if (st && !a.medium) {
      const all = Object.entries(BADGES)
      const held = home.badges ?? []
      const step = Math.min(25, (w - PAD - 62) / all.length)
      out.push(`<text x="14" y="${y + 15}" font-size="9" letter-spacing="1.2" fill="${FAINT}">BADGES</text>`)
      all.forEach(([id, b], i) => {
        const has = held.includes(id)
        const cx = 73 + i * step
        out.push(`<circle cx="${cx}" cy="${y + 11}" r="10.5" fill="${has ? `${GOLD}26` : 'none'}" stroke="${has ? GOLD : '#ffffff26'}"${has ? '' : ' stroke-dasharray="2 3"'}/>`
          + `<text x="${cx}" y="${y + 15}" text-anchor="middle" font-size="11.5"${has ? '' : ' opacity=".22"'}>${b.icon}</text>`)
        hot(cx - 12, y - 1, 24, 24, has ? `${b.how}.` : `Not held yet. How it is earned: ${b.how}.`, `${has ? b.icon : '🔒'} ${b.name}`)
      })
      const mine = all.filter(([id]) => held.includes(id)).map(([, b]) => b.name)
      if (mine.length > 0) said.push(`badges: ${mine.join(', ')}`)
      y += 30
    }

    // The quest log: the main agent's to-do list as a strip, and the quest it is on.
    const qs = a.medium ? [] : home.quests ?? []
    if (qs.length > 0) {
      const done = qs.filter(q => q.status === 'completed').length
      const on = qs.find(q => q.status === 'in_progress')
      const seg = Math.max(3, Math.min(20, (w - PAD - 40 - 62) / qs.length))
      const top = y
      out.push(`<text x="14" y="${y + 9}" font-size="9" letter-spacing="1.2" fill="${FAINT}">QUESTS</text>`
        + qs.map((q, i) => `<rect x="${62 + i * seg}" y="${y + 2}" width="${Math.max(1.5, seg - 3)}" height="6" rx="3" fill="${q.status === 'completed' ? '#4cd964' : q.status === 'in_progress' ? '#ffcf3f' : '#ffffff1c'}"/>`).join('')
        + `<text x="${w - PAD}" y="${y + 10}" text-anchor="end" font-size="11" font-weight="700" fill="${done === qs.length ? '#4cd964' : INK}">${done}/${qs.length}</text>`)
      y += 16
      if (on) {
        out.push(`<text x="14" y="${y + 9}" font-size="11" fill="${DIM}">▶ ${x(cut(on.text, chars))}</text>`)
        y += 16
      }
      const mark = { completed: '✓', in_progress: '▶', pending: '○' }
      const rows = qs.slice(0, 6).map(q => cut(`${mark[q.status]} ${q.text}`, chars))
      if (qs.length > 6) rows.push(`… and ${qs.length - 6} more`)
      hots.push({ x: 8, y: top - 3, w: w - 16, height: y - top + 2, title: `📋 Quests ${done}/${qs.length}`, lines: rows })
      said.push(`quests ${done}/${qs.length}${on ? ` ▶ ${on.text}` : ''}`)
      y += 2
    }
    rule(y + 2)
    y += 10
  }

  // The crew: the main agent and where it is. Basic and medium cards list the helpers here too.
  const helpers: Villager[] = []
  for (const v of home.villagers) {
    const main = v.id === 'main'
    if (!main && !basic && !a.medium) {
      helpers.push(v)
      continue
    }
    const at = where(v)
    const name = main ? 'Claude' : cut(v.label || v.type || 'agent', 20)
    said.push(`${name} ${at.text}`)
    if (a.split) continue
    out.push(`<circle cx="${main ? 18 : 30}" cy="${y + 6}" r="${main ? 4 : 3.5}" fill="${at.dot}"/>`
      + `<text x="${main ? 28 : 40}" y="${y + 10}" font-size="11.5" fill="${INK}"><tspan${main ? ' font-weight="700"' : ''}>${x(name)}</tspan><tspan fill="${at.ink}">  ${x(at.text)}</tspan></text>`)
    y += 20
  }
  let cardH = a.split ? y - 2 : y + 4

  // A helper: its own small card in its main agent's color, dashed, two to a row under the main card.
  const hw = a.helperWidth
  const perRow = Math.max(1, Math.floor(w / hw))
  let under = helpers.length === 0 ? 0 : Math.ceil(helpers.length / perRow) * 68
  const whole = (px: number) => (a.rowPx ? Math.ceil(px / a.rowPx) * a.rowPx : px)
  // Split, each picture fills its own last row; whole, the two together do.
  if (a.split) {
    cardH = whole(cardH)
    under = whole(under)
  } else cardH += whole(cardH + under) - (cardH + under)
  const small: string[] = []
  helpers.forEach((v, i) => {
    const hx = (i % perRow) * hw
    const hy = (a.split ? 0 : cardH + 4) + Math.floor(i / perRow) * 68
    const at = where(v)
    const label = v.label || v.type || 'agent'
    const cls = v.type && v.type !== 'main' ? className(v.type) : 'Helper'
    const room = Math.floor((hw - 30) / 6.6)
    const hp = v.ctx === undefined ? undefined : 100 - v.ctx
    const bw = hw - 68
    small.push(`<rect x="${hx + 1.5}" y="${hy + 0.5}" width="${hw - 3}" height="63" rx="8" fill="#161c28" stroke="${color}" stroke-opacity=".8" stroke-dasharray="4 3"/>`
      + `<text x="${hx + 10}" y="${hy + 16}" font-size="11.5" font-weight="700" fill="${INK}">↳ ${x(cut(label, room))}</text>`
      + `<text x="${hx + 10}" y="${hy + 30}" font-size="10.5" fill="${GOLD}">${x(cut(cls, room + 2))}</text>`
      + `<text x="${hx + 10}" y="${hy + 44}" font-size="10" fill="${hp === undefined ? FAINT : hpColor(hp)}">❤</text>`
      + `<rect x="${hx + 24}" y="${hy + 37}" width="${bw}" height="6" rx="3" fill="#ffffff14"/>`
      + (hp === undefined ? '' : `<rect x="${hx + 24}" y="${hy + 37}" width="${Math.round((bw * hp) / 100)}" height="6" rx="3" fill="${hpColor(hp)}"/>`
        + `<text x="${hx + hw - 9}" y="${hy + 44}" text-anchor="end" font-size="10.5" fill="#cfd5df">${hp}%</text>`)
      + `<circle cx="${hx + 14}" cy="${hy + 53}" r="3.5" fill="${at.dot}"/>`
      + `<text x="${hx + 23}" y="${hy + 57}" font-size="10.5" fill="${at.ink}">${x(cut(at.text, room))}</text>`)
    if (!a.split && (label.length > room || v.say)) hots.push({ x: hx + 2, y: hy + 1, w: hw - 4, height: 62, title: `↳ ${cut(label, chars - 2)}`, lines: wrap(`${cls}, a helper (subagent).${v.say ? ` ${v.say.text}.` : ''}`, chars, 3) })
    said.push(`helper ${label} (${cls}) ${at.text}`)
  })
  const height = a.split ? cardH : cardH + under

  // The notes: each part's own, under it where there is room, else over it. Shown while its part is hovered.
  const notes = hots.map((t, i) => {
    const nh = (t.title ? 26 : 10) + 14 * t.lines.length + 4
    let ny = t.y + t.height + 5
    if (ny + nh > height - 3) ny = t.y - nh - 5
    if (ny < 3) ny = Math.max(3, height - nh - 3)
    return `<g id="n${i}" class="n"><rect x="6" y="${ny}" width="${w - 12}" height="${nh}" rx="7" fill="#0b0f17" stroke="${GOLD}"/>`
      + (t.title ? `<text x="16" y="${ny + 17}" font-size="11.5" font-weight="700" fill="#e7c979">${x(t.title)}</text>` : '')
      + (t.age ? `<text x="${w - 16}" y="${ny + 17}" text-anchor="end" font-size="10" fill="${FAINT}">${x(t.age)}</text>` : '')
      + t.lines.map((l, j) => `<text x="16" y="${ny + (t.title ? 33 : 18) + j * 14}" font-size="11" fill="#cfd5df">${x(l)}</text>`).join('')
      + '</g>'
  })
  const css = `.n{visibility:hidden;pointer-events:none}.h{fill:#fff;fill-opacity:0}.h:hover{fill-opacity:.07}${hots.map((_, i) => `#h${i}:hover~#n${i}`).join(',')}{visibility:visible}`
  const head = (height: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${height}" viewBox="0 0 ${w} ${height}" font-family="Segoe UI, system-ui, sans-serif">`
  const edge = `fill="url(#sheet-bg)" stroke="${a.lit ? '#ffffff' : color}" stroke-opacity="${a.lit ? '.95' : '.75'}"${a.lit ? ' stroke-width="2"' : ''}`
  // Split, the card is open at the bottom: its sides run down into the line the pane draws under it.
  const card = a.split
    ? `<path d="M.5 ${cardH}V10.5a10 10 0 0 1 10-10H${w - 10.5}a10 10 0 0 1 10 10V${cardH}" ${edge}/>`
    : `<rect x=".5" y=".5" width="${w - 1}" height="${cardH - 1}" rx="10" ${edge}/>`
  const svg = head(height)
    + `<defs><linearGradient id="sheet-bg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1d2535"/><stop offset="1" stop-color="${FOOT}"/></linearGradient></defs>`
    + (hots.length > 0 ? `<style>${css}</style>` : '')
    + card
    + out.join('') + (a.split ? '' : small.join(''))
    + banners.join('')
    + hots.map((t, i) => `<rect id="h${i}" class="h" x="${t.x}" y="${t.y}" width="${t.w}" height="${t.height}" rx="5"/>`).join('')
    + notes.join('')
    + '</svg>'
  const helperCards = a.split && small.length > 0 ? { svg: `${head(under)}${small.join('')}</svg>`, height: under } : undefined
  return { svg, width: w, height, alt: said.join(' · '), helpers: helperCards }
}
