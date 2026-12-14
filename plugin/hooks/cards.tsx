import type { Elements, EngineInterface } from 'claude-code'

import type { House, Villager } from '../types'
import { actionRow } from './actions'
import type { Action } from './actions'
import { gitColor, gitDetails } from './journal'
import { COL_PX, ROW_PX } from './layout'
import { cut, esc, hash } from './rts'
import type { Sprite } from './rts'
import type { RtsTheme } from './rts-themes'
import { FAINT, FOOT, GOLD, sheetSvg, spot } from './sheet'
import { POTION_HP, sessionHp, span } from './stats'

// The session cards under (or beside) the map. Each is a character sheet drawn as one picture (sheet.ts):
// bars, gold, badges, a boss, loot, quests. Under it, as text links: a chat with its main agent, and the potion.

export const MAIN = 'main'
export const CARD = 36
const HELPER = CARD / 2 // two helper cards span exactly one main card
// Drawn in a frame, so hovering a part of the card shows its note. Off, the card is a plain image.
const HOVER = true
// A session's published artifacts on its card: each a slot like the loot's, with a link over it that opens it
// (a picture inside a link is not drawn by the desktop).
const ARTIFACT = '🏺'
const ARTIFACTS = 5
const BLANK = '⠀'.repeat(3) // blank glyphs, not spaces: they keep the link's width
const SLOT_H = 20
const EDGE = 14 // px down the slot where its lower edge, drawn over the link's underline, begins
/** An artifact's slot from `y` px down to its foot. */
const slotArt = (y: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="${SLOT_H - y}" viewBox="0 ${y} 22 ${SLOT_H - y}" font-family="Segoe UI, system-ui, sans-serif"><rect y="${y}" width="22" height="${SLOT_H - y}" fill="${FOOT}"/>`
  + `<rect x=".5" y=".5" width="21" height="${SLOT_H - 1}" rx="5" fill="#ffffff0b" stroke="#ffffff22"/><text x="11" y="14.5" text-anchor="middle" font-size="12">${ARTIFACT}</text></svg>`
/** The Git slot: a branch in its state's color. */
const gitArt = (color: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="${SLOT_H}" viewBox="0 0 22 ${SLOT_H}"><rect width="22" height="${SLOT_H}" fill="${FOOT}"/>`
  + `<rect x=".5" y=".5" width="21" height="${SLOT_H - 1}" rx="5" fill="#ffffff0b" stroke="#ffffff22"/>`
  + `<g transform="translate(11 10) scale(.8) translate(-11.25 -10)" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"><path d="M8 7v6M14.5 9c0 2.6-6.5 1.2-6.5 4"/><circle cx="8" cy="5.2" r="1.8"/><circle cx="8" cy="14.8" r="1.8"/><circle cx="14.5" cy="7.2" r="1.8"/></g></svg>`
/** About how many columns a label takes: an emoji takes two. */
const wide = (text: string) => [...text].reduce((n, ch) => n + ((ch.codePointAt(0) ?? 0) > 0x2000 ? 2 : 1), 0)
// The pane's own text is not in a face of one width: a column is as wide as its "0", and most letters are narrower.
/** About how many columns text takes in a card's lines, erring wide. */
const colsOf = (text: string) => [...text].reduce((n, ch) => n + ((ch.codePointAt(0) ?? 0) > 0x2027 ? 2 : /[ .,:;'!|()ijlftrI]/.test(ch) ? 0.55 : /[MW]/.test(ch) ? 1.6 : /[A-Zmw@%&]/.test(ch) ? 1.25 : /\d/.test(ch) ? 1 : 0.95), 0)
/** `text` in `n` columns: cut to end in an ellipsis where it is longer. */
function fit(text: string, n: number) {
  if (colsOf(text) <= n) return text
  let out = ''
  let used = 1
  for (const ch of text) {
    used += colsOf(ch)
    if (used > n) break
    out += ch
  }
  return `${out.replace(/[\s\u200d\ufe0f]+$/, '')}…`
}
export const LEVEL_UP_MS = 90_000
export const BADGE_MS = 5 * 60_000
// How long a new report's loot slot stays lit, so it reads as one to look at.
export const REPORT_MS = 10 * 60_000

// The agent whose chat is open (`<session id>:<villager id>`).
let talkTo: string | undefined
// The health potion: whether it is asking before it works, and whether it is working now.
let asking = false
let compacting = false
// The medium card that is open to its full sheet (a session's id): one at a time, in this pane alone.
let expanded: string | undefined
// What the person is typing in each card's reply box, and the last thing they sent from it.
const drafts = new Map<string, string>()
const sentLine = new Map<string, string>()
const sends = new Map<string, number>()

/** What a card does through this session's `$`, handed in by register.tsx. */
export type CardActs = {
  messages: () => Promise<unknown>
  /** Sends text as the person's own prompt to this session. */
  submit: (text: string) => Promise<unknown>
  /** Sends text to another session. */
  send: (sessionId: string, text: string) => Promise<unknown>
  toast: (text: string) => void
  compact: () => ReturnType<EngineInterface['session']['compact']>
  ask: (question: string, options: string[], header: string) => Promise<unknown>
  redraw: () => void
}

/** A main agent the person can talk to from its card. */
type Talker = { key: string; house: House; v: Villager; own: boolean }

/** The agent's latest words to the person, one line: its last message, else what it is doing. */
async function lastWords(io: CardActs, t: Talker): Promise<{ text: string; after: boolean }> {
  if (t.own) {
    const rows = await io.messages().catch(() => [])
    const list = Array.isArray(rows) ? (rows as { role: string; text: string }[]) : []
    let i = list.length - 1
    while (i >= 0 && !(list[i]!.role === 'assistant' && list[i]!.text.trim())) i--
    const line = list[i]?.text.trim().split('\n').find(l => l.trim())?.replace(/[#*`_>]/g, '').trim()
    // Spoke after the person's last prompt: no user row with text after it.
    const after = !list.slice(i + 1).some(m => m.role === 'user' && m.text.trim())
    if (line) return { text: line.length > 160 ? `${line.slice(0, 159)}…` : line, after }
  }
  // What it says may end cut already ("Tighten the lay…"): no full stop after that.
  const text = t.v.waiting ? 'I need your OK on something.' : t.v.say ? t.v.say.text.replace(/([^.!?…])$/, '$1.') : t.v.mode === 'idle' ? 'Resting. Got something for me?' : 'Working on it.'
  return { text, after: false }
}

/** Sends the person's reply: as their own prompt to this session's main agent, else as a message. */
async function sendTo(io: CardActs, t: Talker, text: string) {
  if (!text.trim()) return
  const name = t.v.id === MAIN ? t.house.name : t.v.label
  try {
    if (t.own) await io.submit(text)
    else await io.send(t.house.id, text)
    io.toast(`Sent to ${name}`)
  } catch (err) {
    io.toast(`Couldn't send to ${name}: ${String(err).slice(0, 80)}`)
  }
}

/** Drinks the potion: compacts this session's chat. Only between turns, and only this session's own. */
async function drink(io: CardActs) {
  compacting = true
  io.redraw()
  try {
    const r = await io.compact()
    if ('skip' in r) io.toast(`🧪 The potion did nothing: ${r.skip}`)
  } catch {
    io.toast('🧪 Claude is mid-turn: the potion works once it rests.')
  } finally {
    compacting = false
    io.redraw()
  }
}

/** The potion asks first (compacting drops detail for good), then works. */
async function offerPotion(io: CardActs) {
  if (asking || compacting) return
  asking = true
  try {
    const answer = await io.ask('Drink the potion? It compacts this chat now: Claude keeps a summary and forgets the details.', ['Drink', 'Not now'], 'Potion').catch(() => undefined)
    if (answer === 'Drink') await drink(io)
  } finally {
    asking = false
  }
}

export type CardCtx = {
  ui: Pick<Elements['desktop'], 'Box' | 'Text' | 'Button' | 'Input' | 'Svg' | 'Markdown' | 'Link'>
  rts: RtsTheme
  sprite: Sprite
  /** Full character sheets; medium ones, each opening to its full sheet; or basic ones: name, agents and chat only. */
  size: 'full' | 'medium' | 'basic'
  /** The card to draw with a bright edge: the one the person just jumped to. */
  flash?: string
  /** This session's id: its card chats as the person, and has the potion. */
  ownId: string | undefined
  now: number
  /** The longest SVG source the pane draws. */
  svgMax: number
}

/** One session's card with its helpers' cards under it, how many rows it takes, and how many at rest. */
export async function partyCard(io: CardActs, ctx: CardCtx, home: House) {
  const { now } = ctx
  const basic = ctx.size === 'basic'
  // A medium card opens to its full sheet, one at a time.
  const open = ctx.size === 'medium' && expanded === home.id
  const medium = ctx.size === 'medium' && !open
  const { Box, Text, Input, Svg, Link } = ctx.ui
  const color = ctx.sprite.colors[hash(home.id) % ctx.sprite.colors.length]!
  const own = home.id === ctx.ownId
  const st = home.stats
  const redraw = io.redraw
  const lines = (text: string) => Math.max(1, Math.ceil(text.length / (CARD - 2)))

  // The character sheet, as one picture. Past the pane's limit it would not show at all: then without its portrait.
  const sheetArgs = (withPortrait: boolean): Parameters<typeof sheetSvg>[0] => ({
    home, color, sprite: ctx.sprite, rts: ctx.rts, now, basic, medium, lit: ctx.flash === home.id, withPortrait,
    width: Math.round(CARD * COL_PX), helperWidth: Math.round(HELPER * COL_PX),
    compacting: compacting && own,
    levelUp: st?.levelUpAt !== undefined && now - st.levelUpAt < LEVEL_UP_MS,
    badge: home.newBadge && now - home.newBadge.at < BADGE_MS ? home.newBadge.id : undefined,
    newMs: REPORT_MS,
    rowPx: HOVER ? ROW_PX : undefined,
    split: true,
  })
  const draw = (withPortrait: boolean) => sheetSvg(sheetArgs(withPortrait))
  // What the person can do here: talk to the main agent and, on this session's own card
  // once health is down to POTION_HP, drink the potion.
  const v = home.villagers.find(one => one.id === MAIN)
  const t: Talker | undefined = v && { key: `${home.id}:${MAIN}`, house: home, v, own }
  const chatting = t !== undefined && talkTo === t.key
  const hp = sessionHp(st)
  const actions: Action[] = []
  // @full (the directory's copy has no chat on its cards)
  if (t) actions.push({ id: 'chat', label: `💬 Chat${chatting ? ' ▴' : ''}`, run: () => { talkTo = chatting ? undefined : t.key; redraw() } })
  // @end
  if (!basic && own && !compacting && hp !== undefined && hp <= POTION_HP) {
    actions.push({ id: 'potion', label: '🧪 Potion', run: () => {
      // Only between turns: a compaction mid-turn is refused.
      if (v && v.mode !== 'idle') return void io.toast('🧪 Claude is mid-turn: the potion works once it rests.')
      return offerPotion(io)
    } })
  }

  if (ctx.size === 'medium') actions.push({ id: 'more', label: open ? 'Less ▴' : 'More ▾', run: () => { expanded = open ? undefined : home.id; redraw() } })
  let sheet = draw(true)
  if (sheet.svg.length > ctx.svgMax) sheet = draw(false)
  // Rows are counted as they are drawn, so the pane's layout knows the room the card takes.
  // The card's last line is the pane's, not the picture's (a picture holds no links): the agent and where it is,
  // with the actions at its right. It carries the card's own color on, flush under the picture.
  // Basic and medium cards list the helpers in it too; a full card has their small cards under it.
  const others = basic || medium ? home.villagers.filter(one => one.id !== MAIN) : []
  // Each line is cut here to the card's width: a line left too long for the card widens it, and its right edge
  // steps out from there down. The name stays whole while it can: the area is cut first, then left out.
  // An agent waiting on the person always says so, and its name gives way.
  const line = (one: Villager, main: boolean) => {
    const at = spot(ctx.rts, one)
    const room = CARD - 2 - (main ? 2.6 : 5.2)
    const name = fit(main ? 'Claude' : one.label || one.type || 'agent', room - (one.waiting ? colsOf(at.text) + 0.55 : 0))
    const left = room - colsOf(name) - 0.55
    const area = one.waiting ? at.text : left >= 5 ? fit(at.text, left) : ''
    return (
      <Text key={one.id} wrap="truncate-end">
        {!main && <Text dimColor>↳ </Text>}
        <Text color={at.dot}>● </Text>
        <Text bold={main}>{name}</Text>
        {area && <Text color={one.waiting ? at.ink : undefined} dimColor={!one.waiting}> {area}</Text>}
      </Text>
    )
  }
  // A Box has no border of its own: the card's sides run on down the line as thin pictures as tall as it,
  // and a cap under it draws the rounded bottom, so the card closes around its last line.
  const lit = ctx.flash === home.id
  const ink = `stroke="${lit ? '#ffffff' : color}" stroke-opacity="${lit ? '.95' : '.75'}"${lit ? ' stroke-width="2"' : ''}`
  // The session's newest artifacts, at the left of the actions' line: each an icon that links to it (a Link, as a
  // Markdown link to an artifact gets an icon of the desktop's own), with its note on hover over the line above:
  // what it is, who published it, when. As many as fit beside the actions, so the line stays one row.
  const room = CARD - 2 - (actions.length === 0 ? 0 : 1 + actions.reduce((n, act) => n + wide(act.label) + 3, -3))
  // Before them, the state of the session's Git folder.
  const journal = basic || room < 3 ? undefined : home.journal
  const before = journal ? 1 : 0
  const slots = basic ? [] : (home.artifacts ?? []).slice(0, Math.max(0, Math.min(ARTIFACTS, Math.floor((room + 1) / 3) - before)))
  const slot = (art: NonNullable<House['artifacts']>[number], i: number) => {
    const by = art.by === MAIN ? 'Claude' : home.villagers.find(one => one.id === art.by)?.label || 'a helper'
    const title = art.title.replace(/\s+/g, ' ')
    const age = `${cut(by, 12)} · ${span(now - art.at)} ago`
    const top = slotArt(0)
    const noteW = Math.round((CARD - 3) * COL_PX)
    const note = `<svg xmlns="http://www.w3.org/2000/svg" width="${noteW}" height="22" viewBox="0 0 ${noteW} 22" font-family="Segoe UI, system-ui, sans-serif"><rect x=".5" y=".5" width="${noteW - 1}" height="21" rx="7" fill="#0b0f17" stroke="${GOLD}"/>`
      + `<text x="9" y="15" font-size="11.5" font-weight="700" fill="#e7c979">${esc(cut(title, Math.max(8, Math.floor((noteW - 30 - age.length * 5.2) / 6.5))))}</text><text x="${noteW - 9}" y="15" text-anchor="end" font-size="10" fill="${FAINT}">${esc(age)}</text></svg>`
    // The link's own text is blank, as the desktop underlines it: the slot is a picture under it, and the
    // slot's lower edge again over it, where the underline would show. Both stand on the line's foot, so they meet.
    return (
      <Box key={`art:${home.id}:${i}`} width={3} height={1}>
        <Box position="absolute" bottom={0} left={0}><Svg source={top} width={22} height={SLOT_H} alt={`Artifact: ${title}`} /></Box>
        <Box position="relative"><Link href={art.url} label={BLANK} /></Box>
        <Box position="absolute" bottom={0} left={0}><Svg source={slotArt(EDGE)} width={22} height={SLOT_H - EDGE} alt="slot edge" /></Box>
        <Box position="absolute" top={-1} left={-3 * (i + before)} width={CARD - 3} flexShrink={0} display="none" hover={{ display: 'flex' }}>
          <Svg source={note} width={noteW} height={22} alt={`${title}, ${age}`} />
        </Box>
      </Box>
    )
  }
  // Its details, as the card's other notes look, opening upwards over the card.
  const git = () => {
    if (!journal) return null
    const w = Math.round((CARD - 3) * COL_PX)
    const details = gitDetails(journal, at => span(now - at))
    const [title = '', ...lines] = details
    const tall = 30 + 14 * lines.length
    const most = Math.floor((w - 20) / 5.9)
    // A folder's end tells it apart.
    const short = (l: string) => (l.startsWith('Folder: ') && l.length > most ? `Folder: …${l.slice(9 - most)}` : cut(l, most))
    const note = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${tall}" viewBox="0 0 ${w} ${tall}" font-family="Segoe UI, system-ui, sans-serif"><rect x=".5" y=".5" width="${w - 1}" height="${tall - 1}" rx="7" fill="#0b0f17" stroke="${GOLD}"/>`
      + `<text x="10" y="17" font-size="11.5" font-weight="700" fill="#e7c979">${esc(cut(title, Math.floor((w - 20) / 6.5)))}</text>`
      + lines.map((l, i) => `<text x="10" y="${33 + 14 * i}" font-size="11" fill="#cfd5df">${esc(short(l))}</text>`).join('') + '</svg>'
    return (
      <Box key={`git:${home.id}`} width={3} height={1}>
        <Svg source={gitArt(gitColor(journal))} width={22} height={SLOT_H} alt={`Git: ${details.join(', ')}`} />
        <Box position="absolute" bottom={1} left={0} width={CARD - 3} flexShrink={0} display="none" hover={{ display: 'flex' }}>
          <Svg source={note} width={w} height={tall} alt="Git details" />
        </Box>
      </Box>
    )
  }
  const lastLine = actions.length > 0 || slots.length > 0 || journal !== undefined
  const footRows = 1 + others.length + (lastLine ? 1 : 0)
  const footH = footRows * ROW_PX
  const side = (k: string, x: number) => (
    <Svg key={k} source={`<svg xmlns="http://www.w3.org/2000/svg" width="2" height="${footH}"><rect width="2" height="${footH}" fill="${FOOT}"/><line x1="${x}" y1="0" x2="${x}" y2="${footH}" ${ink}/></svg>`} width={2} height={footH} alt="card edge" />
  )
  const cap = `<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.width}" height="11" viewBox="0 0 ${sheet.width} 11"><path d="M.5 0V.5a10 10 0 0 0 10 10H${sheet.width - 10.5}a10 10 0 0 0 10-10V0" fill="${FOOT}" ${ink}/></svg>`
  const foot = (
    <Box key="foot" flexDirection="column" width={CARD}>
      <Box flexDirection="row" width={CARD}>
        {side('l', 0.5)}
        {/* Held to the room between the sides whatever it holds (`minWidth` 0), so the right side stays put. */}
        <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0} backgroundColor={FOOT} paddingX={1}>
          {v ? line(v, true) : <Text> </Text>}
          {others.map(one => line(one, false))}
          {lastLine && (
            <Box flexDirection="row" justifyContent="space-between">
              <Box flexDirection="row">
                {git()}
                {slots.map(slot)}
              </Box>
              {actions.length > 0 && actionRow(ctx.ui, `acts:${home.id}`, actions)}
            </Box>
          )}
        </Box>
        {side('r', 1.5)}
      </Box>
      <Svg key="cap" source={cap} width={sheet.width} height={11} alt="card bottom" />
    </Box>
  )
  let rows = Math.round(sheet.height / ROW_PX) + footRows + (sheet.helpers ? Math.round(sheet.helpers.height / ROW_PX) : 0)
  // What it takes at rest: as a medium card when it is one opened to its full sheet, and with no chat open.
  const closed = open ? sheetSvg({ ...sheetArgs(false), medium: true }) : undefined
  const rest = closed ? Math.round(closed.height / ROW_PX) + 1 + home.villagers.length : rows
  const helperCards = sheet.helpers && <Svg key="helpers" source={sheet.helpers.svg} width={sheet.width} height={sheet.helpers.height} alt="Its helpers' cards" />
  const picture = HOVER ? (
    // Boxed in the desktop's own rows; the card fills its last row, so no empty band is left under it.
    // A frame covers all that is laid over it, so it shows only while the pointer is on the card: else its picture
    // does, and the Git note can open over that.
    <Box key={home.id} width={CARD} height={Math.round(sheet.height / ROW_PX)}>
      <Svg source={sheet.svg} width={sheet.width} height={sheet.height} alt={sheet.alt} />
      <Box position="absolute" top={0} left={0} width={CARD} flexShrink={0} display="none" hover={{ display: 'flex' }}>
        <Svg source={sheet.svg} width={sheet.width} height={sheet.height} alt={sheet.alt} isInteractive />
      </Box>
    </Box>
  ) : (
    <Svg key={home.id} source={sheet.svg} width={sheet.width} height={sheet.height} alt={sheet.alt} />
  )

  const convo = (key: string, theirs: { text: string; after: boolean }) => {
    const them = (
      <Box key="them" flexDirection="row" marginRight={4}>
        <Text>
          <Text bold color={color}>Claude </Text>
          {theirs.text}
        </Text>
      </Box>
    )
    const mine = sentLine.get(key)
    const you = mine === undefined ? null : (
      <Box key="you" flexDirection="row" justifyContent="flex-end" marginLeft={4}>
        <Text>
          <Text color="#4db3ff">{mine}</Text>
          <Text bold color="#4db3ff"> You</Text>
        </Text>
      </Box>
    )
    return theirs.after ? [you, them] : [them, you]
  }

  let chat = null
  if (t && chatting) {
    const theirs = await lastWords(io, t)
    rows += 3 + lines(theirs.text) + (sentLine.has(t.key) ? lines(sentLine.get(t.key)!) : 0)
    chat = (
      <Box key="chat" flexDirection="column" paddingX={1}>
        {convo(t.key, theirs)}
        <Input
          key={`reply:${home.id}:${sends.get(t.key) ?? 0}`}
          value={drafts.get(t.key) ?? ''}
          placeholder={own ? 'Reply to this chat…' : `Send to ${home.name}…`}
          submitLabel="send"
          onInput={text => void drafts.set(t.key, text)}
          onSubmit={text => {
            if (!text.trim()) return
            // Clear the box and show what went, so it reads as sent.
            drafts.set(t.key, '')
            sends.set(t.key, (sends.get(t.key) ?? 0) + 1)
            sentLine.set(t.key, text.length > 120 ? `${text.slice(0, 119)}…` : text)
            redraw()
            void sendTo(io, t, text)
          }}
        />
      </Box>
    )
  }

  // The party: the card (its picture, then its last line with the actions), its helpers' cards, and the open chat.
  const el = (
    <Box key={`party:${home.id}`} flexDirection="column" width={CARD}>
      {picture}
      {foot}
      {helperCards}
      {chat}
    </Box>
  )
  return { el, rows, rest }
}

