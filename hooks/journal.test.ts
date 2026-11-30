import { expect, test } from 'claude-code/testing'

import { gitColor, gitDetails, readStatus } from './journal'
import { raised } from './notify'

const STATUS = [
  '# branch.oid 1234567890abcdef', '# branch.head main', '# branch.upstream origin/main', '# branch.ab +2 -0',
  '1 .M N... 100644 100644 100644 aaa bbb src/a file.ts',
  '2 R. N... 100644 100644 100644 aaa bbb R100 new.ts\told.ts',
  'u UU N... 100644 100644 100644 100644 aaa bbb ccc both.ts',
  '? notes.md', '',
].join('\n')

test('the journal reads git status: branch, changed files, unpushed commits', () => {
  const j = readStatus(STATUS, '/work/app')!
  expect(j).toEqual({ root: '/work/app', branch: 'main', changed: 4, conflicts: 1, ahead: 2, behind: 0 })
  expect(gitDetails({ ...j, worktree: 'tax', behind: 1, last: { text: 'Fix tax', at: 5 } }, at => `${at}m`)).toEqual([
    'Branch: main', 'Worktree: tax', 'Folder: /work/app', 'Conflicts: 1 file', 'Not committed: 4 files', 'Not pushed: 2 commits',
    'To pull: 1 commit (as of the last fetch)', 'Last commit 5m ago: Fix tax'])
  expect(gitDetails({ root: '/r', branch: 'x', changed: 0 }, String)).toEqual(['Branch: x', 'Folder: /r', 'Not committed: nothing', 'Not pushed: no remote branch'])
  const states = [j, { ...j, conflicts: 0 }, { ...j, conflicts: 0, changed: 0 }, { ...j, conflicts: 0, changed: 0, ahead: 0 }]
  expect(new Set(states.map(gitColor)).size).toBe(4)
  // No upstream is nowhere to push, not nothing to push; a detached head is named by its commit.
  expect(readStatus('# branch.oid abcdef1234\n# branch.head (detached)\n', '/r')).toEqual({ root: '/r', branch: 'abcdef1', changed: 0, conflicts: 0, ahead: undefined, behind: undefined })
  expect(readStatus('fatal: not a git repository', '/r')).toBeUndefined()
})

test('a card has its git icon before its artifacts, its details on hover', async ($, on) => {
  const now = Date.now()
  const art = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `A${i}`, url: `https://claude.ai/artifact/${i}`, at: 1, by: 'main' }))
  const house = (id: string, changed: number, n: number, mode = 'idle') => ({ id, name: id, cwd: '/', updated: now, ended: false, stats: { usd: 1 }, artifacts: art(n), journal: { root: '/w/app', branch: 'main', changed, ahead: 0 }, villagers: [{ id: 'main', label: 'Claude', type: 'main', mode, place: 'home', since: 0 }] })
  const crew = [house('none', 84, 0), house('five', 84, 5), house('busy', 3, 0, 'work'), house('saved', 0, 0)]
  let size = 'full'
  on('session.id', () => ({ value: 'x' }) as never)
  on('store.get', (_, e) => ({ value: (e as { key: string }).key === 'cards' ? size : undefined }) as never)
  on('state.get', (_, e) => ({ value: (e as { key?: string }).key === 'theme' ? { value: 'medieval', version: 1 } : { value: { shape: 'houses-3', value: crew }, version: 1 } }) as never)
  const gits = async () => {
    const ui = await $.ui.mount({ plugin: 'agent-dimensions', component: 'Pane', requestId: 'agent-dimensions', surface: 'desktop',
      props: { title: 'Agent Dimensions', isFocused: false, bodyColumns: 120, placement: 'dock', scroll: { offset: 0, bodyRows: 200 }, view: {} } } as never)
    const found = (await ui.findAll({ type: 'Svg' })).filter(v => String(v.props.alt).startsWith('Git: '))
    const links = (await ui.findAll({ type: 'Link' })).length
    // Where a Box is put is in whole cells: desktop apps on Claude Code 2.1.330 refuse the whole pane for a fraction.
    for (const box of await ui.findAll({ type: 'Box' })) {
      for (const side of ['top', 'bottom', 'left', 'right']) if (box.props[side] !== undefined) expect([side, Number.isInteger(box.props[side])]).toEqual([side, true])
    }
    const svgs = await ui.findAll({ type: 'Svg' })
    const notes = svgs.filter(v => v.props.alt === 'Git details').map(v => String(v.props.source))
    // Each note is hidden until its own icon is hovered.
    const hidden = (await ui.findAll({ type: 'Box' })).filter(b => b.props.position === 'absolute' && b.props.bottom === 1)
    expect(hidden.length).toBe(notes.length)
    expect(hidden.every(b => b.props.display === 'none')).toBe(true)
    const row = (await ui.findAll({ type: 'Svg' })).map(v => String(v.props.alt)).filter(a => /^(Git|Artifact): /.test(a))
    await ui.unmount()
    return { found, notes, links, row }
  }
  const full = await gits()
  expect(full.found).toHaveLength(4)
  expect(full.notes.every(n => n.includes('>Branch: main<') && n.includes('>Folder: /w/app<'))).toBe(true)
  expect(full.notes).toHaveLength(4)
  expect(full.notes.filter(n => n.includes('>Not committed: nothing<'))).toHaveLength(1)
  expect(full.links).toBeGreaterThan(3) // the artifacts keep their slots, after it
  const first = full.row.findIndex(a => a.startsWith('Artifact: '))
  expect(full.row[first - 1]!.startsWith('Git: ')).toBe(true)
  size = 'medium'
  expect((await gits()).found).toHaveLength(4)
  size = 'basic'
  expect((await gits()).found).toHaveLength(0)
})

test('notifications: off raises none, minimal only what needs the person', () => {
  const kinds = ['needs', 'done', 'boss', 'health'] as const
  expect(kinds.map(k => raised('all', k))).toEqual([true, true, true, true])
  expect(kinds.map(k => raised('minimal', k))).toEqual([true, true, false, false])
  expect(kinds.map(k => raised('off', k))).toEqual([false, false, false, false])
})

for (const [mode, expected] of [['off', 0], ['minimal', 1]] as const) {
  test(`/portal notify ${mode}: a permission prompt raises ${expected}`, async ($, on) => {
    const store: Record<string, unknown> = {}
    const sent: string[] = []
    on('session.start', () => ({ cwd: '/demo' }) as never)
    on('command.register', () => ({ value: undefined }) as never)
    on('session.id', () => ({ value: 'own' }) as never)
    on('env.get', () => ({ value: '/home/t' }) as never)
    on('fs.write', () => ({ value: undefined }) as never)
    on('store.get', (_, e) => ({ value: store[(e as { key: string }).key] }) as never)
    on('store.set', (_, e) => { store[(e as { key: string }).key] = (e as { value?: unknown }).value; return { value: undefined } as never })
    on('ui.open', () => ({ value: undefined }) as never)
    let asked = false
    on('tool.call', () => { asked = true; return { result: {}, text: 'ok' } as never })
    on('ui.notify', (_, e) => { sent.push(JSON.stringify(e)); return { value: { isSent: true, channel: 'client' } } as never })
    await $.session.start({ cwd: '/demo', source: 'startup' } as never)
    await $.command.run({ command: 'portal', args: `notify ${mode}` } as never)
    expect(store.notify).toBe(mode)
    await $.tool.call({ tool: 'AskUserQuestion', questions: [] } as never)
    for (let i = 0; i < 80; i++) await Promise.resolve()
    expect(asked).toBe(true)
    expect(sent).toHaveLength(expected)
    if (expected) expect(sent[0]).toContain('needs you')
  })
}
