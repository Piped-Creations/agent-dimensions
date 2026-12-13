import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import type { House, Stats } from '../types'
import { rtsOverlay } from './rts'
import { paneLayout } from './layout'
import { FIXTURES, fixture, listed, served } from './dimension-fixture'
import { bars, cacheHit, cacheTtl, className, explain, fight, focusOf, hpOf, levelOf, neverRan, reportText, testRun, xpOf } from './stats'

const PANE = { plugin: 'agent-dimensions', component: 'Pane', requestId: 'agent-dimensions', surface: 'desktop',
  props: { title: 'Agent Dimensions', isFocused: false, bodyColumns: 120, placement: 'dock', scroll: { offset: 0, bodyRows: 50 }, view: {} } } as const

const house = (id: string, stats: Stats, more: Partial<House> = {}): House => ({
  id, name: id, cwd: `/${id}`, updated: Date.now(), ended: false, stats,
  villagers: [{ id: 'main', label: 'Claude', type: 'main', mode: 'idle', place: 'home', since: 0 }],
  ...more,
})

type On = Parameters<TestBody>[1]
/** The pane's state (its sessions and theme) and a store kept in the test. */
function seed(on: On, crew: House[], store: Record<string, unknown> = { cards: 'full' }) {
  on('fs.list', (_, e) => listed(e))
  // The mod's version, for the update check: older than any release a test names.
  on('fs.read', (_, e) => String((e as { path?: string }).path).endsWith('plugin.json') ? { value: '{"version":"1.2.1"}' } as never : served(e))
  let theme = 'medieval'
  let termTheme: string | undefined
  on('session.id', () => ({ value: 'own' }) as never)
  on('state.get', (_, e) => {
    const key = (e as { key?: string }).key
    return { value: key === 'theme' ? { value: theme, version: 1 } : key === 'termTheme' ? { value: termTheme, version: 1 } : { value: { shape: 'houses-3', value: crew }, version: 1 } } as never
  })
  on('state.set', (_, e) => {
    const { key, value } = e as { key?: string; value?: string }
    if (key === 'theme') theme = value!
    if (key === 'termTheme') termTheme = value
    return { value: { version: 2 } } as never
  })
  on('store.get', (_, e) => ({ value: store[(e as { key: string }).key] }) as never)
  on('store.set', (_, e) => { store[(e as { key: string }).key] = (e as { value?: unknown }).value; return { value: undefined } as never })
  on('ui.toast', () => ({ value: undefined }) as never)
  return { store, theme: () => theme, termTheme: () => termTheme }
}

const LINK = 'https://agentdimensions.com/#'
type Found = { props: Record<string, unknown>; text: string }
type Ui = { find: (q: never) => Promise<Found | undefined>; findAll: (q: never) => Promise<Found[]> }
/** A session's card (the drawing that names it), and the line of actions under it. */
const card = async (ui: Ui, name: string) =>
  String((await ui.findAll({ type: 'Svg' } as never)).map(s => s.props.source).find(s => String(s).includes(`>${name}</text>`)) ?? '')
const acts = async (ui: Ui, id: string) => (await ui.find({ type: 'Markdown', key: `acts:${id}` } as never))?.text ?? ''

test('the health potion shows at 75% health on your own card, asks, then compacts', async ($, on) => {
  let compacted = 0
  on('session.compact', () => { compacted++; return { messages: [{ role: 'user', text: 'A summary.', toolUses: [], toolResults: [] }] } as never })
  // 60% health on both: mine has the potion, the other session's does not (only a session can compact itself).
  seed(on, [house('own', { ctxTokens: 80000, ctxWindow: 200000 }), house('other', { ctxTokens: 80000, ctxWindow: 200000 }), house('fresh', { ctxTokens: 20000, ctxWindow: 200000 })])
  // The potion asks in the engine's own question dialog.
  const asked: string[] = []
  let answer = 'Not now'
  on('tool.call', (_, e) => {
    if ((e as { tool?: string }).tool !== 'AskUserQuestion') return undefined as never
    const q = (e as unknown as { questions: { question: string }[] }).questions[0]!.question
    asked.push(q)
    return { result: { answers: { [q]: answer } }, text: answer } as never
  })
  const ui = await $.ui.mount(PANE)
  expect(await acts(ui, 'own')).toMatch(/Chat.*Potion/)
  expect(await acts(ui, 'other')).toMatch(/Chat]/)
  expect(await acts(ui, 'other')).not.toMatch(/potion/)
  expect(await acts(ui, 'fresh')).not.toMatch(/potion/)

  // A press only asks; "Not now" leaves the chat alone.
  await ui.press({ key: 'acts:own', link: { href: `${LINK}potion` } })
  expect(asked).toHaveLength(1)
  expect(asked[0]).toMatch(/Drink the potion\?/)
  expect(compacted).toBe(0)

  answer = 'Drink'
  await ui.press({ key: 'acts:own', link: { href: `${LINK}potion` } })
  for (let i = 0; i < 50; i++) await Promise.resolve()
  expect(compacted).toBe(1)
  await ui.unmount()
})

test('the potion waits for the turn to end', async ($, on) => {
  let compacted = 0
  on('session.compact', () => { compacted++; return { messages: [{ role: 'user', text: 'A summary.', toolUses: [], toolResults: [] }] } as never })
  seed(on, [house('own', { ctxTokens: 180000, ctxWindow: 200000 }, { villagers: [{ id: 'main', label: 'Claude', type: 'main', mode: 'work', place: 'forge', since: 0 }] })])
  const asked: string[] = []
  const answer = 'Drink'
  on('tool.call', (_, e) => {
    if ((e as { tool?: string }).tool !== 'AskUserQuestion') return undefined as never
    const q = (e as unknown as { questions: { question: string }[] }).questions[0]!.question
    asked.push(q)
    return { result: { answers: { [q]: answer } }, text: answer } as never
  })
  const ui = await $.ui.mount(PANE)
  expect(await card(ui, 'own')).not.toContain('Low health')
  await ui.press({ key: 'acts:own', link: { href: `${LINK}potion` } })
  expect(asked).toHaveLength(0)
  expect(compacted).toBe(0)
  await ui.unmount()
})

test('the menu is a line of tabs, one open at a time: settings are pickers that set what /portal sets', async ($, on) => {
  const { store, theme } = seed(on, [house('own', { usd: 1 }, { badges: ['slayer'], artifacts: [{ title: 'Sheets', url: 'https://claude.ai/artifact/1', at: 1, by: 'main' }] }), house('other', {})])
  const ui = await $.ui.mount(PANE)
  const menu = (id: string) => ui.press({ key: 'menu', link: { href: `${LINK}${id}` } })
  const line = async () => (await ui.find({ type: 'Markdown', key: 'menu' }))?.text ?? ''
  expect(await line()).toMatch(/^\[⚙ Settings\]\S+ · \[🖼️ Published 1\]\S+ · \[❓ Guide\]\S+$/)
  expect(await line()).not.toMatch(/Badges/)
  expect(await line()).not.toMatch(/\*\*/)
  // Published is a tab, not a shelf that is always there.
  const listed = async () => (await ui.findAll({ type: 'Link' })).filter(l => l.props.label === 'Sheets')
  expect(await listed()).toHaveLength(0)
  expect(await ui.findAll({ type: 'Button' })).toHaveLength(0)
  expect(await ui.find({ type: 'Select', key: 'set:sound' })).toBeUndefined()
  await menu('settings')
  expect(store.menu).toBe('settings')
  expect(await line()).toMatch(/\*\*\[⚙ Settings ▴\]/)
  expect((await ui.find({ type: 'Select', key: 'set:sound' }))?.props.value).toBe('all')

  await ui.select({ key: 'set:sound', value: 'off' })
  expect(store.sound).toBe('off')
  expect((await ui.find({ type: 'Select', key: 'set:sound' }))?.props.value).toBe('off')
  expect(await card(ui, 'own')).toContain('💰')
  await ui.select({ key: 'set:cards', value: 'basic' })
  expect(store.cards).toBe('basic')
  expect(await card(ui, 'own')).not.toContain('💰')
  await ui.select({ key: 'set:cards', value: 'full' })
  expect(await card(ui, 'own')).toContain('💰')
  await ui.select({ key: 'set:chat', value: 'chatty' })
  expect(store.chat).toBe('chatty')
  await ui.select({ key: 'set:key', value: 'off' })
  expect(store.key).toBe(false)

  // The desktop offers the maps only.
  const offered = ((await ui.find({ type: 'Select', key: 'set:theme' }))?.props.options as { value: string }[]).map(o => o.value)
  expect(offered).toContain('neon')
  expect(offered).not.toContain('town')
  expect(offered).not.toContain('village')
  await ui.select({ key: 'set:theme', value: 'pirates' })
  expect(theme()).toBe('pirates')
  expect(store.theme).toBe('pirates')

  // Another tab takes the open one's place.
  // Published: real links, which the surface opens itself.
  await menu('published')
  expect(await ui.find({ type: 'Select', key: 'set:sound' })).toBeUndefined()
  expect(await line()).toMatch(/\[⚙ Settings\].*\*\*\[🖼️ Published 1 ▴\]/)
  expect((await listed())[0]?.props).toMatchObject({ href: 'https://claude.ai/artifact/1', label: 'Sheets' })
  await menu('guide')
  expect(await listed()).toHaveLength(0)
  expect(await ui.find({ type: 'Text', text: /each icon is one report/ })).toBeDefined()
  // The open tab closes itself.
  await menu('guide')
  expect(store.menu).toBe(false)
  expect(await line()).not.toMatch(/\*\*/)
  expect(await ui.find({ type: 'Text', text: /each icon is one report/ })).toBeUndefined()
  await ui.unmount()
})

test('the layout setting shows the map alone, the cards alone, or both, and each shape of pane keeps its own', async ($, on) => {
  const { store } = seed(on, [house('own', { usd: 1 }), house('other', {})], { cards: 'full', fit: false, menu: 'settings' })
  const tall = { ...PANE, props: { ...PANE.props, bodyColumns: 100, scroll: { offset: 0, bodyRows: 90 } } }
  let ui = await $.ui.mount(tall)
  const map = async () => (await ui.findAll({ type: 'Svg' })).find(s => String(s.props.alt).startsWith('Medieval:'))?.props.width
  const run = async (args: string) => ((await $.command.run({ command: 'portal', args } as never)) as { text?: string }).text
  // A tall pane: the map as wide as the pane, the cards under it. Fit, a setting from before the layouts, is not read.
  expect([await map(), (await card(ui, 'own')) !== '']).toEqual([780, true])
  // So in one only a little taller than wide too, where the cards are then a scroll away.
  await ui.unmount()
  ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 100, scroll: { offset: 0, bodyRows: 40 } } })
  expect(await map()).toBe(780)
  await ui.unmount()
  ui = await $.ui.mount(tall)
  expect(await ui.find({ type: 'Select', key: 'set:fit' })).toBeUndefined()
  expect(await run('layout map')).toBe('Layout map, for tall panes.')
  expect([await map(), (await card(ui, 'own')) !== '']).toEqual([780, false])
  expect(await run('layout agents')).toBe('Layout agents, for tall panes.')
  expect([await map(), (await card(ui, 'own')) !== '']).toEqual([undefined, true])
  // The settings stay in reach in every one.
  for (const mode of ['auto', 'side', 'stacked', 'map', 'agents']) {
    await run(`layout ${mode}`)
    expect(await ui.find({ type: 'Markdown', key: 'menu' })).toBeDefined()
    expect((await ui.find({ type: 'Select', key: 'set:layout' }))?.props.value).toBe(mode)
  }
  expect(await run('layout sideways')).toMatch(/^Layout: \/portal layout auto\|side/)
  await ui.unmount()

  // A wide pane has a layout of its own: what the tall one shows is left as it was.
  ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 200, scroll: { offset: 0, bodyRows: 40 } } })
  expect((await ui.find({ type: 'Select', key: 'set:layout' }))?.props.value).toBe('auto')
  expect([(await map()) !== undefined, (await card(ui, 'own')) !== '']).toEqual([true, true])
  // The map alone fits the pane's height, in its middle, and still says who is waiting for the person.
  await ui.select({ key: 'set:layout', value: 'map' })
  expect(store).toMatchObject({ layout: 'agents', layoutWide: 'map' })
  expect(await map()).toBe(Math.floor(38 * 20.5 * (1376 / 768)))
  expect((await ui.find({ type: 'Box', key: 'map' }))?.props.justifyContent).toBe('center')
  // Cards under: the map as wide as the pane, however tall that makes it; the pane scrolls.
  await ui.select({ key: 'set:layout', value: 'stacked' })
  expect([await map(), (await card(ui, 'own')) !== '']).toEqual([1560, true])
  await ui.unmount()
})

test('the published tab says so when nothing is published', async ($, on) => {
  seed(on, [house('own', { usd: 1 })], { menu: 'published' })
  const ui = await $.ui.mount(PANE)
  expect((await ui.find({ type: 'Markdown', key: 'menu' }))?.text).toMatch(/\*\*\[🖼️ Published 0 ▴\]/)
  expect(await ui.find({ type: 'Text', text: /Nothing published yet/ })).toBeDefined()
  await ui.unmount()
})

test('in a terminal the menu is buttons, and the pixel towns are themes there alone', async ($, on) => {
  const { store, theme, termTheme } = seed(on, [house('own', { usd: 1 })])
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Markdown', key: 'menu' })).toBeUndefined()
  // With nothing picked, the default theme as its board of panels.
  expect(await ui.find({ type: 'Text', text: /Painted cave/ })).toBeDefined()
  await ui.press({ key: 'menu:settings' })
  expect(store.menu).toBe('settings')
  expect(await ui.find({ type: 'Select', key: 'set:sound' })).toBeDefined()
  // Every map theme and the two pixel towns; picking one leaves the desktop's map as it was.
  const offered = ((await ui.find({ type: 'Select', key: 'set:theme' }))?.props.options as { value: string }[]).map(o => o.value)
  // Neon City first, then the others in their own order.
  const maps = ['neon', ...FIXTURES.map(t => t.key).filter(k => k !== 'neon')]
  expect(offered).toEqual([...maps, 'town', 'beach'])
  await ui.select({ key: 'set:theme', value: 'beach' })
  expect(termTheme()).toBe('beach')
  expect(store.termTheme).toBe('beach')
  expect(theme()).toBe('medieval')
  expect(store.theme).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /Crab Beach/ })).toBeDefined()
  expect(await ui.find({ type: 'Raster' })).toBeDefined()
  // `/portal <dimension>` offers and sets the same ones, for the terminal alone.
  const run = async (args: string) => ((await $.command.run({ command: 'portal', args } as never)) as { text?: string }).text
  expect(await run('village')).toMatch(/^No dimension called village. Dimensions: neon, dashboard, .*pirates, town, beach$/)
  const list = await run('dimensions')
  expect(list?.split(/\n/).slice(1).map(l => l.trim().split(' ')[0])).toEqual([...maps, 'town', 'beach'])
  expect(await run('dashboard')).toBe('Stepped through to Dashboard.')
  expect(termTheme()).toBe('dashboard')
  expect(theme()).toBe('medieval')
  await ui.unmount()
})

test('the desktop does not take the terminal\'s pixel towns', async ($, on) => {
  const { theme } = seed(on, [house('own', { usd: 1 })])
  const ui = await $.ui.mount(PANE)
  const run = async (args: string) => ((await $.command.run({ command: 'portal', args } as never)) as { text?: string }).text
  expect(await run('town')).toMatch(/^No dimension called town. Dimensions: neon, dashboard, .*pirates$/)
  expect(await run('dimensions')).not.toMatch(/town/)
  expect(await run('generate a moon base')).toMatch(/^To make a dimension from a description, ask Claude:\n  \/agent-dimensions:make-dimension a moon base\n/)
  expect(theme()).toBe('medieval')
  await ui.unmount()
})

test('with no 5-hour limit, stamina is the 7-day limit, shown once', async ($, on) => {
  expect(bars({ fiveHour: 30, week: 12 }).map(b => [b.key, b.left, b.tag])).toEqual([['hp', 100, undefined], ['fo', 0, undefined], ['sta', 70, '5h'], ['mp', 88, '7d']])
  expect(bars({ week: 12 }).map(b => [b.key, b.left, b.tag])).toEqual([['hp', 100, undefined], ['fo', 0, undefined], ['sta', 88, '7d']])
  // Before any reading, the three bars still show: health full, focus and stamina empty.
  expect(bars({}).map(b => [b.key, b.left])).toEqual([['hp', 100], ['fo', 0], ['sta', 0]])
  expect(explain('sta', { week: 12, weekResets: new Date(3 * 3600_000).toISOString() }, 0)).toMatch(/7-day usage limit.*Refills in 3h/)

  seed(on, [house('s1', { ctxUsed: 10, week: 12 })])
  const ui = await $.ui.mount(PANE)
  const sheet = await card(ui, 's1')
  expect(sheet).toMatch(/Stamina<tspan[^>]*> 7d<\/tspan>.*?>88%</)
  expect(sheet).toContain('7-day')
  expect(sheet).not.toContain('Mana')
  await ui.unmount()
})

test('health runs out where the chat compacts by itself', () => {
  expect(hpOf(100_000, 200_000)).toBe(50)
  expect(hpOf(80_000, 200_000, 160_000)).toBe(50)
  // A big window is at full health up to 200k tokens.
  expect(hpOf(200_000, 1_000_000)).toBe(100)
  expect(hpOf(600_000, 1_000_000)).toBe(50)
})

test('only a test run at the start of a command is a fight', () => {
  expect(testRun('npm test')).toBe('npm test')
  expect(testRun('cd app && CI=1 npx vitest run | tail -5')).toBe('npx vitest run')
  expect(testRun('claude plugin test .')).toBe('claude plugin test .')
  expect(testRun('claude plugin test . 2>&1 | tail -4')).toBe('claude plugin test .')
  expect(testRun('npm test > out.txt')).toBe('npm test')
  expect(testRun('grep -rn "vitest" src')).toBeUndefined()
  expect(testRun('cat jest.config.js')).toBeUndefined()
  expect(testRun('npm run testimonials')).toBeUndefined()

  // A failing grep is no boss; a failing run is, and grows; a passing run slays it.
  expect(fight(undefined, 'grep -rn "pytest" .', true, '', 1).boss).toBeUndefined()
  const one = fight(undefined, 'npm test', true, '', 1).boss
  const two = fight(one, 'npm test -- cards', false, 'Tests: 2 failed, 3 passed', 5).boss
  expect(two).toEqual({ cmd: 'npm test', fails: 2, since: 1 })
  expect(fight(two, 'ls', false, '', 6).boss).toEqual(two)
  expect(fight(two, 'npm test', false, '5 pass\n0 fail', 9)).toEqual({ boss: undefined, slain: two })
})

test('a failing test run summons a boss; passing tests slay it for loot and a badge', async ($, on) => {
  const store: Record<string, unknown> = {}
  let report: House | undefined
  let failing = true
  on('session.start', () => ({ cwd: '/demo' }) as never)
  on('command.register', () => ({ value: undefined }) as never)
  on('session.id', () => ({ value: 'own' }) as never)
  on('env.get', () => ({ value: '/home/t' }) as never)
  on('fs.write', (_, e) => { report = JSON.parse((e as { text: string }).text) as House; return { value: undefined } as never })
  on('store.get', (_, e) => ({ value: store[(e as { key: string }).key] }) as never)
  on('store.set', (_, e) => { store[(e as { key: string }).key] = (e as { value?: unknown }).value; return { value: undefined } as never })
  on('ui.toast', () => ({ value: undefined }) as never)
  on('ui.open', () => ({ value: undefined }) as never)
  const settle = async () => { for (let i = 0; i < 80; i++) await Promise.resolve() }
  // A run as the session reports it once done: PostToolUseFailure with its error, or PostToolUse with its output.
  on('classic.PostToolUse', () => ({}) as never)
  on('classic.PostToolUseFailure', () => ({}) as never)
  let n = 0
  const run = (command: string) => failing
    ? $.classic.PostToolUseFailure({ tool_name: 'Bash', tool_input: { command }, tool_use_id: String(++n), error: '(fail) cards\n 1 fail' })
    : $.classic.PostToolUse({ tool_name: 'Bash', tool_input: { command }, tool_use_id: String(++n), tool_response: { stdout: '9 pass\n 0 fail', stderr: '' } })

  await $.session.start({ cwd: '/demo', source: 'startup' } as never)
  await run('claude plugin test .')
  await run('claude plugin test .')
  await settle()
  expect(report?.boss).toMatchObject({ cmd: 'claude plugin test .', fails: 2 })
  expect(report?.loot).toEqual([])

  failing = false
  await run('claude plugin test .')
  await settle()
  expect(report?.boss).toBeUndefined()
  expect(report?.loot?.[0]).toMatchObject({ icon: '👹', name: 'Boss defeated' })
  // Said as a person would, with the command after it and not in its place.
  expect(report?.loot?.[0]?.text).toBe('The tests pass again, after 2 failing runs. Ran: claude plugin test .')
  expect(store.badges).toEqual(['slayer'])
})

test('loot says what a helper found, not its report title', () => {
  expect(reportText('# Review\n\nCode Review Summary: TRI-1 (uncommitted)\n\n| a | b |\n|---|---|\n\nFound **two bugs** in `stats.ts`. Both are fixed. A third thing.')).toBe('Found two bugs in stats.ts. Both are fixed.')
  expect(reportText('Report on the docs (read 2026-11-29).\n\nThe answer is yes.')).toBe('The answer is yes.')
  expect(reportText('Page read: https://code.claude.com/docs/en/commands (HTTP 200). The fallback was not needed.\n\nNone of these is a built-in command.')).toBe('None of these is a built-in command.')
  expect(reportText('Here is what I found:\n- See [the docs](https://a.example/x) for my_var. It works.')).toBe('See the docs for my_var. It works.')
  // A short finding counts; a line that only points on does not.
  expect(reportText(`## Review

Here is the report.

No issues found.

### Details
I read the whole diff.`)).toBe('No issues found.')
  // A sentence ends at a full stop after a word: not at the dot in a command, a file name or a version.
  expect(reportText('All 12 are redrawn; claude plugin test . gives 27 pass, and tsc -p . reports v1.2 clean in a.ts. Nothing is committed. More.'))
    .toBe('All 12 are redrawn; claude plugin test . gives 27 pass, and tsc -p . reports v1.2 clean in a.ts. Nothing is committed.')
  expect(reportText('Wrote __init__.py for the package. It imports.')).toBe('Wrote __init__.py for the package. It imports.')
  // With nothing but headings, the first of them.
  expect(reportText(`# All good

## Nothing to fix`)).toBe('All good')
  expect(reportText('All done')).toBe('All done')
  expect(reportText('')).toBe('Finished, with nothing to report.')
  expect(reportText('word '.repeat(90) + 'end.').length).toBeLessThan(201)
  expect(className('Explore')).toBe('Scout')
  expect(className('codex:code-reviewer')).toBe('Code reviewer')
  expect(className('')).toBe('Helper')
})

test("the Task tools' to-do list is the quest log", async ($, on) => {
  let report: House | undefined
  on('session.start', () => ({ cwd: '/demo' }) as never)
  on('command.register', () => ({ value: undefined }) as never)
  on('session.id', () => ({ value: 'own' }) as never)
  on('env.get', () => ({ value: '/home/t' }) as never)
  on('fs.write', (_, e) => { report = JSON.parse((e as { text: string }).text) as House; return { value: undefined } as never })
  on('ui.open', () => ({ value: undefined }) as never)
  let made = 0
  const settle = async () => { for (let i = 0; i < 80; i++) await Promise.resolve() }
  // A Task tool call as the session reports it once done (PostToolUse), with the tool's own response.
  on('classic.PostToolUse', () => ({}) as never)
  const task = (tool: string, input: Record<string, unknown>) => $.classic.PostToolUse({
    tool_name: tool, tool_input: input, tool_use_id: String(made + 100),
    tool_response: tool === 'TaskCreate' ? { task: { id: String(++made), subject: input.subject } } : { success: true },
  })

  await $.session.start({ cwd: '/demo', source: 'startup' } as never)
  await task('TaskCreate', { subject: 'Add loot', description: '' })
  await task('TaskCreate', { subject: 'Add sounds', description: '' })
  await task('TaskUpdate', { taskId: '1', status: 'completed' })
  await task('TaskUpdate', { taskId: '2', status: 'in_progress', subject: 'Add theme sounds' })
  await settle()
  expect(report?.quests).toEqual([{ id: '1', text: 'Add loot', status: 'completed' }, { id: '2', text: 'Add theme sounds', status: 'in_progress' }])

  await task('TaskUpdate', { taskId: '2', status: 'deleted' })
  // With every quest done, the next task starts a new log.
  await task('TaskCreate', { subject: 'Ship it', description: '' })
  await settle()
  expect(report?.quests).toEqual([{ id: '3', text: 'Ship it', status: 'pending' }])
})

test('a helper the Agent tool starts walks to the hall under its task', async ($, on) => {
  let report: House | undefined
  on('session.start', () => ({ cwd: '/demo' }) as never)
  on('command.register', () => ({ value: undefined }) as never)
  on('session.id', () => ({ value: 'own' }) as never)
  on('env.get', () => ({ value: '/home/t' }) as never)
  on('fs.write', (_, e) => { report = JSON.parse((e as { text: string }).text) as House; return { value: undefined } as never })
  on('ui.open', () => ({ value: undefined }) as never)
  on('tool.call', () => ({ result: {}, text: 'ok', isError: false }) as never)
  on('classic.SubagentStart', () => ({}) as never)
  on('classic.PostToolUseFailure', () => ({}) as never)
  const settle = async () => { for (let i = 0; i < 80; i++) await Promise.resolve() }

  await $.session.start({ cwd: '/demo', source: 'startup' } as never)
  // A call refused before a helper started leaves no task behind for the next helper of its type.
  await $.tool.call({ tool: 'Agent', description: 'Audit auth', subagent_type: 'Explore', prompt: 'Look.' } as never)
  await $.classic.PostToolUseFailure({ tool_name: 'Agent', tool_input: { description: 'Audit auth', subagent_type: 'Explore' }, tool_use_id: 'x1', error: 'Permission to use Agent has been denied.' })
  await $.tool.call({ tool: 'Agent', description: 'Find the bug', subagent_type: 'Explore', prompt: 'Look.' } as never)
  await $.classic.SubagentStart({ agent_id: 'a1', agent_type: 'Explore' })
  await settle()
  expect(report?.villagers.find(v => v.id === 'a1')).toMatchObject({ label: 'Find the bug', type: 'Explore', place: 'hall' })
})

test("a workflow's agents show under their labels, and stay until they finish", async ($, on) => {
  let report: House | undefined
  on('session.start', () => ({ cwd: '/demo' }) as never)
  on('command.register', () => ({ value: undefined }) as never)
  on('session.id', () => ({ value: 'own' }) as never)
  on('env.get', () => ({ value: '/home/t' }) as never)
  on('fs.write', (_, e) => { report = JSON.parse((e as { text: string }).text) as House; return { value: undefined } as never })
  on('ui.open', () => ({ value: undefined }) as never)
  on('tool.call', () => ({ result: {}, text: 'ok', isError: false }) as never)
  on('agent.list', () => ({ value: [] }) as never) // the list never names a workflow's agents
  // Its label is in the .meta.json beside its transcript, in its run's folder.
  on('session.info', () => ({ value: { transcriptPath: '/home/t/.claude/projects/demo/own.jsonl' } }) as never)
  on('fs.list', (_, e) => listed(e, String((e as { path?: string }).path).replace(/\\/g, '/').endsWith('own/subagents/workflows')
    ? { value: [{ name: 'wf_1', kind: 'dir', size: 0, mtimeMs: 0, isLink: false }] } : { value: [] }))
  on('fs.read', (_, e) => served(e, String((e as { path?: string }).path).replace(/\\/g, '/').endsWith('wf_1/agent-w1.meta.json')
    ? { value: '{"agentType":"general-purpose","description":"impl #133"}' } : { deny: 'no such file' }))
  on('turn.complete', () => ({ text: '' }) as never)
  const clock = mock.clock(on)
  const settle = async () => { for (let i = 0; i < 400; i++) await Promise.resolve() }

  await $.session.start({ cwd: '/demo', source: 'startup' } as never)
  // No hook sees the spawn: the agent shows at its first tool call, under its label.
  await $.tool.call({ tool: 'Edit', file_path: '/demo/a.ts', old_string: 'a', new_string: 'b', agentId: 'w1' } as never)
  await settle()
  expect(report?.villagers.find(v => v.id === 'w1')).toMatchObject({ label: 'impl #133', place: 'hall' })
  await $.tool.call({ tool: 'Edit', file_path: '/demo/a.ts', old_string: 'a', new_string: 'b', agentId: 'w1' } as never)
  await settle()
  expect(report?.villagers.find(v => v.id === 'w1')).toMatchObject({ label: 'impl #133', place: 'workshop' })
  await clock.advance(2500) // a prune runs, and keeps it
  expect(report?.villagers.find(v => v.id === 'w1')).toBeDefined()

  await $.turn.complete({ answer: 'Fixed.', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer', agentId: 'w1' } as never)
  await settle()
  expect(report?.villagers.find(v => v.id === 'w1')).toBeUndefined()
})

test("a page published through the artifacts server joins the session's artifacts, under the title it answers", async ($, on) => {
  let report: House | undefined
  on('session.start', () => ({ cwd: '/demo' }) as never)
  on('command.register', () => ({ value: undefined }) as never)
  on('session.id', () => ({ value: 'own' }) as never)
  on('env.get', () => ({ value: '/home/t' }) as never)
  on('fs.write', (_, e) => { report = JSON.parse((e as { text: string }).text) as House; return { value: undefined } as never })
  on('ui.open', () => ({ value: undefined }) as never)
  on('classic.PostToolUse', () => ({}) as never)
  const settle = async () => { for (let i = 0; i < 80; i++) await Promise.resolve() }
  on('store.get', () => ({ value: undefined }) as never)
  on('store.set', () => ({ value: undefined }) as never) // the publisher badge
  const answer = (title: string, url: string) => [{ type: 'text', text: JSON.stringify({ slug: 's', title, url }) }]

  await $.session.start({ cwd: '/demo', source: 'startup' } as never)
  await $.classic.PostToolUse({ tool_name: 'mcp__claude-artifacts__publish_files', tool_input: { files: [{ as: 'index.html', path: '/demo/a.html' }] }, tool_use_id: 'p1', tool_response: answer('Batch review', 'https://claude.ai/artifact/Jc1') })
  await $.classic.PostToolUse({ tool_name: 'mcp__claude-artifacts__edit_version', tool_input: { slug: 's2', edits: [] }, tool_use_id: 'p2', tool_response: answer('Action Center · Trident', 'https://claude.ai/artifact/Ac2') })
  await $.classic.PostToolUse({ tool_name: 'mcp__claude-artifacts__read_artifact', tool_input: { slug: 's3' }, tool_use_id: 'p3', tool_response: answer('Only read', 'https://claude.ai/artifact/Rd3') })
  await settle()
  expect(report?.artifacts?.map(a => [a.title, a.url])).toEqual([['Action Center · Trident', 'https://claude.ai/artifact/Ac2'], ['Batch review', 'https://claude.ai/artifact/Jc1']])
})

test('the boss stands by its session on the map and on its card', async ($, on) => {
  const fighting = house('s1', { usd: 1 }, { boss: { cmd: 'npm test', fails: 3, since: Date.now() - 240_000 } })
  const rts = fixture('medieval')
  const { svg } = rtsOverlay(rts, rts.sprite, [fighting, house('s2', {})], 900)
  expect(svg).toContain('<g id="boss">')
  expect(svg.match(/href="#boss"/g)).toHaveLength(1)
  expect(svg).toContain('npm test ×3')
  expect(rtsOverlay(rts, rts.sprite, [house('s2', {})], 900).svg).not.toContain('boss')

  // Each theme has a boss of its own.
  expect(new Set(FIXTURES.map(t => t.boss.name)).size).toBe(FIXTURES.length)
  expect(svg).toContain(fixture('medieval').boss.art)

  seed(on, [fighting])
  const ui = await $.ui.mount(PANE)
  const sheet = await card(ui, 's1')
  expect(sheet).toMatch(/<\/tspan> npm test</)
  expect(FIXTURES.some(t => sheet.includes(`${t.boss.icon} ${t.boss.name}<`))).toBe(true)
})

test('on a new theme units stand in their areas: they do not walk in from the last map', () => {
  const crew = house('s9', {})
  crew.villagers = [...crew.villagers, { id: 'h1', label: 'Plan', type: 'Plan', mode: 'research', place: 'hall', since: 0 }]
  const at = (key: string) => {
    const t = fixture(key)
    return { zone: t.zones.idle, svg: rtsOverlay(t, t.sprite, [crew], 900).svg }
  }
  at('medieval')
  const { zone, svg } = at('neon')
  expect(svg).toContain(`translate(${zone.x} ${zone.y})`)
  expect(svg).not.toContain('class="walking')
})

test('the boss on a card shows how long it has stood', async ($, on) => {
  seed(on, [house('s1', { usd: 1 }, { boss: { cmd: 'npm test', fails: 3, since: Date.now() - 240_000 } })])
  const ui = await $.ui.mount(PANE)
  const sheet = await card(ui, 's1')
  expect(sheet).toContain('>×3 · 4m<')
  await ui.unmount()
})

test('the map and the cards share the pane at any size', async ($, on) => {
  const at = (cols: number, rows: number, n: number, top = 0) => paneLayout({ cols, rows, cards: Array.from({ length: n }, () => 15), cardCols: 36, ratio: 1376 / 768, top })
  // Narrow: the map as wide as the pane, the cards in a grid under it.
  expect(at(70, 48, 6)).toMatchObject({ mode: 'under', mapW: 546, perRow: 1 })
  // Wide and short: cards in columns beside a map as tall as the pane, paged when they do not all fit.
  const wide = at(240, 33, 6)
  expect(wide).toMatchObject({ mode: 'side', paged: true, above: 0, below: 2 })
  expect(wide.columns).toEqual([[0, 1], [2, 3]])
  expect(Math.round(wide.mapW / (1376 / 768) / 20.5)).toBe(33)
  expect(at(240, 33, 6, 5)).toMatchObject({ above: 4, below: 0, prev: 0, columns: [[4, 5]] })
  // A map held short by the pane's width has a row of cards under it too, so all five show.
  expect(at(160, 43, 5)).toMatchObject({ mode: 'side', paged: false, columns: [[0, 1]], beneath: [2, 3, 4] })
  // A layout picked by hand. Beside the map where the pane has room for that: else as fits best.
  const picked = (cols: number, rows: number, pick: 'side' | 'under') => paneLayout({ cols, rows, cards: [15, 15], cardCols: 36, ratio: 1376 / 768, top: 0, rest: [15, 15], pick })
  expect(picked(120, 60, 'side').mode).toBe('side')
  expect(picked(60, 48, 'side')).toEqual(at(60, 48, 2))
  // Under: the map as wide as the pane whatever its height, and the pane scrolls.
  expect(picked(240, 33, 'under')).toMatchObject({ mode: 'under', mapW: 1872 })
  expect(picked(60, 48, 'under')).toMatchObject({ mode: 'under', mapW: 468 })
  // A tall pane is as wide a map with the cards under it already: picking that changes nothing there.
  for (const [cols, rows] of [[60, 80], [90, 100], [130, 110], [100, 60]] as const) for (const n of [1, 3, 8]) expect(at(cols, rows, n).mapW).toBe(Math.round(cols * 7.8))

  // In the pane: the pager's links turn the cards beside the map.
  seed(on, [...'abcdefghijkl'].map(id => house(id, { ctxUsed: 10, usd: 1 })))
  const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 240, scroll: { offset: 0, bodyRows: 34 } } })
  const deck = async () => (await ui.find({ type: 'Markdown', key: 'deck' }))?.text ?? ''
  expect(await card(ui, 'a')).not.toBe('')
  expect(await card(ui, 'l')).toBe('')
  expect(await deck()).toBe(`[▼ Next](${LINK}down)`)
  expect(await ui.find({ type: 'Text', text: /Sessions 1–\d+ of 12/ })).toBeDefined()
  await ui.press({ key: 'deck', link: { href: `${LINK}down` } })
  expect(await card(ui, 'a')).toBe('')
  expect(await deck()).toMatch(/▲ Prev/)
  await ui.press({ key: 'deck', link: { href: `${LINK}up` } })
  expect(await card(ui, 'a')).not.toBe('')
  // The index lists every session, and a pick jumps to its card, lit for a moment.
  const index = await ui.find({ type: 'Select', key: 'deck:goto' })
  expect((index?.props.options as { value: string; label: string }[]).map(o => o.label)).toEqual([...'abcdefghijkl'].map(n => `💤 ${n}`))
  expect(await card(ui, 'l')).toBe('')
  await ui.select({ key: 'deck:goto', value: 'l' })
  expect(await card(ui, 'l')).toContain('stroke="#ffffff"')
  expect(await card(ui, 'k')).not.toContain('stroke="#ffffff"')
  expect(await card(ui, 'a')).toBe('')
  expect(await ui.find({ type: 'Text', text: /Sessions \d+–12 of 12/ })).toBeDefined()
  await ui.unmount()
})

test('XP is what a reply read new and wrote, not the chat cached over again', () => {
  // A turn in a warm chat: its new input (a cache write beside a large cache read) and its output count.
  expect(xpOf({ input_tokens: 3, output_tokens: 900, cache_creation_input_tokens: 4200, cache_read_input_tokens: 150_000 })).toBe(5103)
  // Back after a break: the whole chat is written to the cache again. Only what the reply wrote counts.
  expect(xpOf({ input_tokens: 3, output_tokens: 900, cache_creation_input_tokens: 150_000, cache_read_input_tokens: 18_000 })).toBe(903)
  // A short first message is new material all the same.
  expect(xpOf({ output_tokens: 100, cache_creation_input_tokens: 9000 })).toBe(9100)
  expect(levelOf(1_000_000)).toBe(11)
})

test('a medium card shows the top, health and agents, and opens to the full sheet one at a time', async ($, on) => {
  const crew = ['own', 'other'].map(id => house(id, { ctxUsed: 10, week: 12, usd: 1, xp: 2_000_000 }, { quests: [{ text: 'Add loot', status: 'in_progress' }] }))
  seed(on, crew, {})
  const ui = await $.ui.mount(PANE)
  // Medium is what a card is until the person picks another size.
  const small = await card(ui, 'own')
  for (const part of ['Health', '$1.00', 'Lv 15', 'Claude']) expect(small).toContain(part)
  for (const part of ['Stamina', 'LOOT', 'BADGES', 'QUESTS']) expect(small).not.toContain(part)
  expect(await acts(ui, 'own')).toMatch(/Chat.*More\s▾\]/)

  await ui.press({ key: 'acts:own', link: { href: `${LINK}more` } })
  const full = await card(ui, 'own')
  for (const part of ['Stamina', 'LOOT', 'BADGES', 'QUESTS']) expect(full).toContain(part)
  expect(await acts(ui, 'own')).toMatch(/Less\s▴\]/)
  expect(await card(ui, 'other')).not.toContain('LOOT')
  // Opening another closes this one.
  await ui.press({ key: 'acts:other', link: { href: `${LINK}more` } })
  expect(await card(ui, 'other')).toContain('LOOT')
  expect(await card(ui, 'own')).not.toContain('LOOT')
  await ui.press({ key: 'acts:other', link: { href: `${LINK}more` } })
  expect(await card(ui, 'other')).not.toContain('LOOT')
  await ui.unmount()
})

test('focus is the cache\'s warmth: it drains while a session sits idle, and holds while it works', async ($, on) => {
  // The share of the last replies' input that came from the cache, each weighing as its tokens.
  expect(cacheHit([{ input_tokens: 10, cache_creation_input_tokens: 990, cache_read_input_tokens: 9000 }])).toBe(90)
  expect(cacheHit([{ cache_creation_input_tokens: 100_000 }, { cache_creation_input_tokens: 1000, cache_read_input_tokens: 99_000 }])).toBe(50)
  expect(cacheHit([])).toBe(0)
  // The cache lives five minutes after a reply, or an hour where the reply wrote to the hour-long one.
  expect(cacheTtl({ cache_creation_input_tokens: 500 })).toBe(300_000)
  expect(cacheTtl({ cache_creation: { ephemeral_1h_input_tokens: 500 } })).toBe(3_600_000)
  const f = { hit: 90, at: 1_000_000, ttl: 300_000 }
  expect(focusOf(f, 1_000_000, false)).toBe(90)
  expect(focusOf(f, 1_150_000, false)).toBe(45)
  expect(focusOf(f, 1_300_000, false)).toBe(0)
  expect(focusOf(f, 9_000_000, false)).toBe(0)
  expect(focusOf(f, 9_000_000, true)).toBe(90)
  expect(focusOf(undefined, 0, false)).toBeUndefined()
  // Its bar comes after health; its note says when the cache runs out.
  expect(bars({ ctxUsed: 10, focus: f, week: 12 }, 1_150_000).map(b => [b.key, b.left])).toEqual([['hp', 90], ['fo', 45], ['sta', 88]])
  expect(explain('fo', { focus: f }, 1_180_000)).toMatch(/90% of recent replies.*5 min.*Expires in 2m/)
  expect(explain('fo', { focus: f }, 9_000_000)).toMatch(/Expired/)
  expect(explain('fo', { focus: { ...f, ttl: 3_600_000 } }, 1_180_000, true)).toMatch(/an hour.*Holding/)

  // On a card: a violet bar on medium and full cards, "cold" once drained.
  const now = Date.now()
  seed(on, [house('warm', { ctxUsed: 10, focus: { hit: 88, at: now, ttl: 3_600_000 } }), house('cold', { ctxUsed: 10, focus: { hit: 88, at: now - 600_000, ttl: 300_000 } })], {})
  const ui = await $.ui.mount(PANE)
  expect(await card(ui, 'warm')).toMatch(/>Focus<.*#b98cff.*>8[78]%</)
  expect(await card(ui, 'cold')).toMatch(/>Focus<.*>cold</)
  await ui.unmount()
})

test('a card shows the artifacts its session published: slots at the left of its last line, each a link that opens it', async ($, on) => {
  const now = Date.now()
  const arts = ['Village plan', 'Usage "dashboard"', 'Card mockups', 'Pitch deck', 'Old one', 'Older one'].map((title, i) => ({ title, url: `https://claude.ai/artifact/${i}`, at: now - (i + 1) * 60_000, by: i === 1 ? 'a1' : 'main' }))
  const maker = house('maker', { ctxUsed: 10 }, { artifacts: arts, villagers: [
    { id: 'main', label: 'Claude', type: 'main', mode: 'idle', place: 'home', since: 0 },
    { id: 'a1', label: 'Explore', type: 'Explore', mode: 'research', place: 'library', since: 0 },
  ] })
  seed(on, [maker, house('none', { ctxUsed: 10 })], {})
  const ui = await $.ui.mount(PANE)
  // Not in the picture, which opens nothing.
  expect(await card(ui, 'maker')).not.toContain('ARTIFACTS')
  // As many as fit beside Chat and More, newest first; each a slot, a link over it, and a note for hovering it.
  const links = await ui.findAll({ type: 'Link' })
  expect(links.map(l => l.props.href)).toEqual(arts.slice(0, 5).map(a => a.url))
  const pictures = (await ui.findAll({ type: 'Svg' })).map(n => String(n.props.alt))
  expect(pictures).toContain('Artifact: Village plan')
  expect(pictures).toContain('Village plan, Claude · 1m ago')
  expect(pictures).toContain('Usage "dashboard", Explore · 2m ago')
  // They share the actions' line: the card is no taller for them.
  expect(await acts(ui, 'maker')).toMatch(/Chat.*More/)
  await ui.unmount()
})

test('a newer release is told above the menu, with how to update; none is told when this is the newest', async ($, on) => {
  seed(on, [house('own', {})], { cards: 'full', updateCheck: { at: Date.now(), latest: '99.0.0', url: 'https://github.com/Piped-Creations/agent-dimensions/releases/tag/agent-dimensions--v99.0.0' } })
  const ui = await $.ui.mount(PANE)
  await $.command.run({ command: 'portal', args: 'updates on' } as never)
  const told = async () => (await ui.findAll({ type: 'Link' })).some(l => l.props.label === "What's new" && String(l.props.href).includes('v99.0.0'))
  expect(await told()).toBe(true)
  await $.command.run({ command: 'portal', args: 'updates off' } as never)
  expect(await told()).toBe(false)
})

test('a test command refused before it ran is no failing run', () => {
  expect(neverRan('Permission to use Bash has been denied.')).toBe(true)
  expect(neverRan("The user doesn't want to proceed with this tool use.")).toBe(true)
  expect(neverRan('PreToolUse:Bash hook error: blocked')).toBe(true)
  expect(neverRan('(fail) cards\n 1 fail')).toBe(false)
  expect(neverRan('Exit code 1\nerror: permission denied in test output')).toBe(false)
})
