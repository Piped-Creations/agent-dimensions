import { expect, test } from 'claude-code/testing'

import { listed, served } from './dimension-fixture'

// A session open since before the mod was renamed loads it under its old name, so its state is refused (the new name
// owns it). The map must still draw.
test('the pane draws where the engine refuses the mod its state', async ($, on) => {
  const now = Date.now()
  const report = JSON.stringify({ id: 'own', name: 'demo-session', cwd: '/demo', updated: now, ended: false, active: now, villagers: [{ id: 'main', label: 'Claude', type: 'main', mode: 'idle', place: 'home', since: now }] })
  on('session.start', () => ({ cwd: '/demo' }) as never)
  on('command.register', () => ({ value: undefined }) as never)
  on('session.id', () => ({ value: 'own' }) as never)
  on('env.get', () => ({ value: '/home/t' }) as never)
  on('fs.write', () => ({ value: undefined }) as never)
  on('fs.list', (_, e) => listed(e, { value: String((e as { path?: string }).path).endsWith('village') ? [{ name: 'own.json', kind: 'file', mtimeMs: now, size: 1 }] : [] }))
  on('fs.read', (_, e) => served(e, { value: report }))
  on('store.get', (_, e) => ({ value: (e as { key: string }).key === 'theme' ? 'neon' : undefined }) as never)
  on('store.set', () => ({ value: undefined }) as never)
  on('state.get', () => ({ value: { value: undefined, version: 0 } }) as never)
  on('state.set', () => ({ deny: 'agent-dimensions owns that value and only its owner writes it' }) as never)
  const opened: string[] = []
  on('ui.open', (_, e) => { opened.push(JSON.stringify(e)); return { value: { isPlaced: true } } as never })

  await $.session.start({ cwd: '/demo', source: 'startup' } as never)
  expect(opened).toHaveLength(1)
  const ui = await $.ui.mount({ plugin: 'agent-dimensions', component: 'Pane', requestId: 'agent-dimensions', surface: 'desktop',
    props: { title: 'Agent Dimensions', isFocused: false, bodyColumns: 120, placement: 'dock', scroll: { offset: 0, bodyRows: 50 }, view: {} } } as never)
  const svgs = await ui.findAll({ type: 'Svg' })
  expect(svgs.some(s => String(s.props.alt).startsWith('Neon City:'))).toBe(true) // the saved dimension
  expect(svgs.some(s => String(s.props.source).includes('>demo-session</text>'))).toBe(true)
  // A dimension picked by hand holds too.
  await $.command.run({ command: 'portal', args: 'cats' } as never)
  await ui.unmount()
  const again = await $.ui.mount({ plugin: 'agent-dimensions', component: 'Pane', requestId: 'agent-dimensions', surface: 'desktop',
    props: { title: 'Agent Dimensions', isFocused: false, bodyColumns: 120, placement: 'dock', scroll: { offset: 0, bodyRows: 50 }, view: {} } } as never)
  expect((await again.findAll({ type: 'Svg' })).some(s => String(s.props.alt).startsWith('Cats:'))).toBe(true)
  await again.unmount()
})

for (const [surface, opens] of [['terminal', 0], ['desktop', 1]] as const) {
  test(`a session starting on the ${surface} opens the map ${opens} times; /portal always does`, async ($, on) => {
    on('session.start', () => ({ cwd: '/demo' }) as never)
    on('session.surfaces', () => ({ value: [surface] }) as never)
    on('command.register', () => ({ value: undefined }) as never)
    on('session.id', () => ({ value: 'own' }) as never)
    on('env.get', () => ({ value: '/home/t' }) as never)
    on('fs.write', () => ({ value: undefined }) as never)
    on('fs.list', (_, e) => listed(e, { value: [] }))
    on('store.get', () => ({ value: undefined }) as never)
    on('store.set', () => ({ value: undefined }) as never)
    let opened = 0
    on('ui.open', () => { opened++; return { value: { isPlaced: true } } as never })
    await $.session.start({ cwd: '/demo', source: 'startup' } as never)
    expect(opened).toBe(opens)
    await $.command.run({ command: 'portal', args: '' } as never)
    expect(opened).toBe(opens + 1)
  })
}

for (const os of ['Windows_NT', undefined]) {
  test(`a starting session deletes reports a week old, and nothing else (${os ?? 'not Windows'})`, async ($, on) => {
    const id = (n: number) => `0000000${n}-0000-4000-8000-000000000000`
    const file = (name: string, days: number) => ({ name, kind: 'file', mtimeMs: Date.now() - days * 86_400_000, size: 1 })
    on('session.start', () => ({ cwd: '/demo' }) as never)
    on('session.surfaces', () => ({ value: ['terminal'] }) as never)
    on('command.register', () => ({ value: undefined }) as never)
    on('session.id', () => ({ value: id(1) }) as never)
    on('env.get', (_, e) => ({ value: JSON.stringify(e).includes('"OS"') ? os : "/home/o'neil" }) as never)
    on('fs.write', () => ({ value: undefined }) as never)
    on('fs.read', (_, e) => served(e, { value: '{' }))
    on('fs.list', (_, e) => listed(e, { value: String((e as { path?: string }).path).endsWith('village')
      ? [file(`${id(1)}.json`, 9), file(`${id(2)}.json`, 9), file(`${id(3)}.json`, 2), file('notes.json', 99), file(`${id(4)}.json.bak`, 99)] : [] }))
    on('store.get', () => ({ value: undefined }) as never)
    on('store.set', () => ({ value: undefined }) as never)
    const ran: string[] = []
    on('process.run', (_, e) => {
      const command = JSON.stringify(e)
      // The command is fixed text: the files come in as AD_FILES, a line each.
      if (/Remove-Item|rm -f/.test(command)) ran.push(String((e as { init?: { env?: { AD_FILES?: string } } }).init?.env?.AD_FILES))
      return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
    })
    await $.session.start({ cwd: '/demo', source: 'startup' } as never)
    for (let i = 0; i < 200 && ran.length === 0; i++) await Promise.resolve()
    expect(ran).toHaveLength(1)
    expect(ran[0]!.split('\n')).toEqual([`/home/o'neil/.claude/village/${id(2)}.json`])
  })
}
