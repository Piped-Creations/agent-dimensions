import { expect, test } from 'claude-code/testing'

import type { House } from '../types'
import { fixture, listed, served } from './dimension-fixture'
import { sheetSvg } from './sheet'

const LINK = 'https://agent-dimensions.invalid/'
type Found = { props: Record<string, unknown>; text: string }
/** A session's card: the drawing that names it. */
const card = async (ui: { findAll: (q: never) => Promise<Found[]> }, name: string) =>
  String((await ui.findAll({ type: 'Svg' } as never)).map(s => s.props.source).find(s => String(s).includes(`>${name}</text>`)) ?? '')

test('cards draw with sessions on the desktop', async ($, on) => {
  on('fs.list', (_, e) => listed(e))
  on('fs.read', (_, e) => served(e))
  const now = Date.now()
  const crew = [
    { id: 's1', name: 'demo', cwd: '/demo', updated: now, ended: false, stats: { model: 'claude-opus-5-5', ctxUsed: 38, ctxTokens: 76000, ctxWindow: 200000, fiveHour: 30, week: 12, usd: 1.234, xp: 7000000 }, villagers: [
      { id: 'main', label: 'Claude', type: 'main', mode: 'research', place: 'library', since: 0 },
      { id: 'a1', label: 'Explore', type: 'Explore', mode: 'research', place: 'library', since: 0 },
    ] },
  ]
  on('prompt.submit', () => ({}) as never)
  on('store.get', (_, e) => ({ value: (e as { key: string }).key === 'cards' ? 'full' : undefined }) as never)
  on('state.get', (_, e) => ({ value: (e as { key?: string }).key === 'theme' ? { value: 'medieval', version: 1 } : { value: { shape: 'houses-3', value: crew }, version: 1 } }))
  const ui = await $.ui.mount({ plugin: 'agent-dimensions', component: 'Pane', requestId: 'agent-dimensions', surface: 'desktop',
    props: { title: 'Agent Dimensions', isFocused: false, bodyColumns: 120, placement: 'dock', scroll: { offset: 0, bodyRows: 50 }, view: {} } })

  // The map's own banner counts the sessions: the pane has no title line over it.
  expect((await ui.findAll({ type: 'Svg' })).some(s => /1 sessions/.test(String(s.props.source)))).toBe(true)
  expect(await ui.find({ type: 'Text', text: /1 sessions/ })).toBeUndefined()
  // The card is one drawing, shown in a frame so its parts explain themselves on hover; nothing on it is a button.
  const sheet = await card(ui, 'demo')
  for (const part of ['Opus 5.5', 'Lv 27', '$1.23', 'Health', 'Stamina', 'Mana', '#h0:hover~#n0']) expect(sheet).toContain(part)
  // Its last line is the pane's own, so it can hold the actions; its helper's small card is a picture under that.
  expect((await ui.find({ type: 'Box', key: 'foot' }))?.text).toMatch(/Claude/)
  const helpers = String((await ui.findAll({ type: 'Svg' })).map(one => one.props.source).find(src => String(src).includes('↳ Explore')))
  for (const part of ['↳ Explore', '>Scout<']) expect(helpers).toContain(part)
  expect((await ui.findAll({ type: 'Svg' })).filter(s => s.props.isInteractive === true)).toHaveLength(1)
  expect(await ui.findAll({ type: 'Button' })).toHaveLength(0)
  expect(await ui.find({ type: 'Input' })).toBeUndefined()
  expect((await ui.find({ type: 'Markdown', key: 'acts:s1' }))?.text).toMatch(/Chat]/)
  await ui.press({ key: 'acts:s1', link: { href: `${LINK}chat` } })
  expect(await ui.find({ type: 'Input' })).toBeDefined()
  await ui.input({ key: 'reply:s1:0', kind: 'submit', text: 'hello there' })
  expect((await ui.find({ type: 'Input' }))?.props.value).toBe('')
  expect(await ui.find({ type: 'Input', key: 'reply:s1:1' } as never)).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /hello there/ })).toBeDefined()
  await ui.unmount()
})

test('the card shows level-ups, loot, quests and badges', async ($, on) => {
  on('fs.list', (_, e) => listed(e))
  on('fs.read', (_, e) => served(e))
  const now = Date.now()
  const crew = [
    { id: 's2', name: 'game', cwd: '/g', updated: now, ended: false,
      stats: { model: 'claude-opus-5-5', ctxTokens: 900000, ctxWindow: 1000000, usd: 3, xp: 2000000, levelUpAt: now - 5000 },
      loot: [{ icon: '📜', name: 'Scout', task: 'Find the bubble code', text: 'Found the bubble code in rts.ts', at: Date.now() - 60_000 }],
      quests: [{ text: 'Add loot', status: 'completed' }, { text: 'Add sounds', status: 'in_progress' }, { text: 'Ship it', status: 'pending' }],
      badges: ['publisher', 'party'], newBadge: { id: 'party', at: now },
      villagers: [{ id: 'main', label: 'Claude', type: 'main', mode: 'idle', place: 'home', since: 0 }] },
  ]
  on('store.get', (_, e) => ({ value: (e as { key: string }).key === 'cards' ? 'full' : undefined }) as never)
  on('state.get', (_, e) => ({ value: (e as { key?: string }).key === 'theme' ? { value: 'medieval', version: 1 } : { value: { shape: 'houses-3', value: crew }, version: 1 } }))
  const ui = await $.ui.mount({ plugin: 'agent-dimensions', component: 'Pane', requestId: 'agent-dimensions', surface: 'desktop',
    props: { title: 'Agent Dimensions', isFocused: false, bodyColumns: 120, placement: 'dock', scroll: { offset: 0, bodyRows: 50 }, view: {} } })

  const sheet = await card(ui, 'game')
  for (const part of ['LEVEL UP! Lv 15', 'Full party unlocked', "New: Scout's report", 'Task: Find the bubble code', 'Found the bubble code in rts', '>1/3<', '▶ Add sounds']) expect(sheet).toContain(part)
  // Each badge says how it is earned when hovered: held ones as they are, the others locked.
  expect(sheet).toContain('🎉 Full party')
  expect(sheet).toContain('🔒 Night owl')
  expect(sheet).toContain('Not held yet. How it is earned:')
  await ui.unmount()
})

const sheetOf = (home: House, more: Partial<Parameters<typeof sheetSvg>[0]> = {}) => {
  const rts = fixture('medieval')
  return sheetSvg({ home, color: '#e0a03c', sprite: rts.sprite, rts, now: Date.now(), width: 281, helperWidth: 140, basic: false, withPortrait: true, compacting: false, levelUp: false, badge: undefined, newMs: 600_000, ...more })
}

test('a card is one safe drawing: text escaped, old reports folded into their slot, helpers half as wide', () => {
  const now = Date.now()
  const home: House = { id: 's3', name: 'a<b>&"c', cwd: '/x', updated: now, ended: false, stats: { ctxUsed: 10, usd: 2 },
    loot: [{ icon: '📜', name: 'Scout', task: '<script>', text: 'An old\u0007 report', at: now - 3_600_000 }],
    villagers: [
      { id: 'main', label: 'Claude', type: 'main', mode: 'idle', place: 'home', since: 0 },
      { id: 'a1', label: 'Explore', type: 'Explore', mode: 'research', place: 'library', since: 0, ctx: 19 },
      { id: 'a2', label: 'Plan', type: 'Plan', mode: 'work', place: 'hall', since: 0, waiting: true },
    ] }
  const old = sheetOf(home)
  expect(old.svg).toContain('a&lt;b&gt;&amp;&quot;c')
  expect(old.svg).not.toContain('<script>')
  expect(old.svg).not.toContain('\u0007')
  expect(old.svg.length).toBeLessThan(130_000)
  // A report is read by hovering its slot (a note, hidden until then), new or old; a new one only lights its slot.
  expect(old.svg.match(/An old report/g)).toHaveLength(1)
  const fresh = sheetOf(home, { newMs: 7_200_000 })
  expect(fresh.svg.match(/An old report/g)).toHaveLength(1)
  expect(fresh.svg).toContain('New: Scout')
  expect(old.svg).not.toContain('New: Scout')
  expect(fresh.height).toBe(old.height)
  // Two helper cards span the main card.
  expect(old.svg.match(/stroke-dasharray="4 3"/g)).toHaveLength(2)
  expect(old.svg).toContain('>81%<')
  expect(old.svg).toContain('needs you')
  // Basic: name and agents only.
  const basic = sheetOf(home, { basic: true })
  expect(basic.svg).not.toContain('💰')
  expect(basic.svg).toContain('Explore')
  expect(basic.height).toBeLessThan(old.height)
})

test('a card keeps its width whatever its agents are called: long lines are cut, the name last', async ($, on) => {
  on('fs.list', (_, e) => listed(e))
  on('fs.read', (_, e) => served(e))
  const now = Date.now()
  const names = ['Fable livens fantasy boards', 'Review the diff for silent failures and say what is wrong', 'WWWWWWWW MMMMMMMM WWWWWWWW MMMMMMMM', '修正する地図のタイルを全部描き直す作業の続き', '🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀', 'x', 'Explore', 'a-name-with-no-spaces-in-it-at-all-that-goes-on-and-on']
  const crew = [
    { id: 's1', name: 'a-very-long-session-name-for-the-web-app', cwd: '/demo', updated: now, ended: false, stats: { ctxUsed: 38, usd: 1 }, villagers: [
      { id: 'main', label: 'Claude', type: 'main', mode: 'research', place: 'library', since: 0 },
      ...names.map((label, i) => ({ id: `a${i}`, label, type: 'Explore', mode: 'research', place: 'library', since: 0, waiting: i === 1 })),
    ] },
  ]
  let size = 'medium'
  on('store.get', (_, e) => ({ value: (e as { key: string }).key === 'cards' ? size : undefined }) as never)
  on('state.get', (_, e) => ({ value: (e as { key?: string }).key === 'theme' ? { value: 'medieval', version: 1 } : { value: { shape: 'houses-3', value: crew }, version: 1 } }))
  for (size of ['medium', 'basic']) {
    const ui = await $.ui.mount({ plugin: 'agent-dimensions', component: 'Pane', requestId: 'agent-dimensions', surface: 'desktop',
      props: { title: 'Agent Dimensions', isFocused: false, bodyColumns: 120, placement: 'dock', scroll: { offset: 0, bodyRows: 50 }, view: {} } })
    const rows = (await ui.findAll({ type: 'Text', text: '●' })).filter(t => t.props.wrap === 'truncate-end').map(t => t.text)
    expect(rows).toHaveLength(1 + names.length)
    // The card has 34 columns between its sides, each as wide as a "0": most letters are narrower, so a line of
    // them may be a little longer, but capitals and wide glyphs (two columns each) are counted in full.
    for (const row of rows) expect(row.length).toBeLessThanOrEqual(40)
    for (const row of rows.slice(3, 6)) expect([...row].reduce((n, ch) => n + ((ch.codePointAt(0) ?? 0) > 0x2027 ? 2 : /[A-Z]/.test(ch) ? 1.5 : 1), 0)).toBeLessThanOrEqual(36)
    // A short line is whole, with its area. A long name is cut to end in an ellipsis and its area left out;
    // one a little too long keeps its name whole and loses some of its area.
    expect(rows[0]).toBe('● Claude Scriptorium')
    expect(rows[1]).toMatch(/^↳ ● Fable livens fantasy boards Scr.*…$/)
    expect(rows[7]).toBe('↳ ● Explore Scriptorium')
    expect(rows[8]).toMatch(/^↳ ● a-name-with-no-spaces-in-it.*…$/)
    expect(rows[8]).not.toContain('Scriptorium')
    // An agent waiting on the person always says so: its name gives way.
    expect(rows[2]).toMatch(/^↳ ● Review the diff.*… ❗ needs you$/)
    // The line is held to the room between the card's sides, so the right one stays where it is.
    const foot = (await ui.drawn()) as never
    const find = (n: unknown): { props: Record<string, unknown> } | undefined => {
      if (Array.isArray(n)) { for (const c of n) { const hit = find(c); if (hit) return hit } return undefined }
      const el = n as { props?: Record<string, unknown>; children?: unknown } | null
      if (!el || typeof el !== 'object') return undefined
      return el.props?.minWidth === 0 ? (el as { props: Record<string, unknown> }) : find(el.children)
    }
    expect(find(foot)?.props).toMatchObject({ flexGrow: 1, flexShrink: 1, minWidth: 0 })
    await ui.unmount()
  }
})

test('an agent\'s last words in the chat end once: no full stop after an ellipsis', async ($, on) => {
  on('fs.list', (_, e) => listed(e))
  on('fs.read', (_, e) => served(e))
  const now = Date.now()
  const crew = [{ id: 'other', name: 'api', cwd: '/api', updated: now, ended: false, villagers: [
    { id: 'main', label: 'Claude', type: 'main', mode: 'work', place: 'forge', since: 0, say: { text: 'Tighten loot and read the layout …', at: now, big: true } },
  ] }]
  on('store.get', () => ({ value: undefined }) as never)
  on('state.get', (_, e) => ({ value: (e as { key?: string }).key === 'theme' ? { value: 'medieval', version: 1 } : { value: { shape: 'houses-3', value: crew }, version: 1 } }))
  const ui = await $.ui.mount({ plugin: 'agent-dimensions', component: 'Pane', requestId: 'agent-dimensions', surface: 'desktop',
    props: { title: 'Agent Dimensions', isFocused: false, bodyColumns: 120, placement: 'dock', scroll: { offset: 0, bodyRows: 50 }, view: {} } })
  await ui.press({ key: 'acts:other', link: { href: `${LINK}chat` } })
  expect((await ui.find({ type: 'Text', text: /Tighten loot/ }))?.text).toBe('Claude Tighten loot and read the layout …')
  crew[0]!.villagers[0]!.say = { text: 'Running the tests', at: now, big: true }
  await ui.press({ key: 'acts:other', link: { href: `${LINK}chat` } })
  await ui.press({ key: 'acts:other', link: { href: `${LINK}chat` } })
  expect((await ui.find({ type: 'Text', text: /Running the tests/ }))?.text).toBe('Claude Running the tests.')
  await ui.unmount()
})
