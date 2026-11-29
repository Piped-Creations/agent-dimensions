import { expect, test } from 'claude-code/testing'

test('cards draw with sessions on the desktop', async ($, on) => {
  const now = Date.now()
  const crew = [
    { id: 's1', name: 'demo', cwd: '/demo', updated: now, ended: false, stats: { model: 'claude-opus-5-5', ctxUsed: 38, ctxTokens: 76000, ctxWindow: 200000, fiveHour: 30, week: 12, usd: 1.234, xp: 7000000 }, villagers: [
      { id: 'main', label: 'Claude', type: 'main', mode: 'research', place: 'library', since: 0 },
      { id: 'a1', label: 'Explore', type: 'Explore', mode: 'research', place: 'library', since: 0 },
    ] },
  ]
  on('prompt.submit', () => ({}) as never)
  on('state.get', (_, e) => ({ value: (e as { key?: string }).key === 'theme' ? { value: 'medieval', version: 1 } : { value: { shape: 'houses-3', value: crew }, version: 1 } }))
  const ui = await $.ui.mount({ plugin: 'agent-village', component: 'Pane', requestId: 'agent-village', surface: 'desktop',
    props: { title: 'Agent Village', isFocused: false, bodyColumns: 120, placement: 'dock', scroll: { offset: 0, bodyRows: 50 }, view: {} } })

  expect(await ui.find({ type: 'Text', text: /1 sessions/ })).toBeDefined()
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Opus 5\.5/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /\$1\.23/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /\[Scout\]/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /✦/ })).toBeDefined()
  expect(await ui.find({ type: 'Input' })).toBeUndefined()
  await ui.press({ key: 'talk:s1' })
  expect(await ui.find({ type: 'Input' })).toBeDefined()
  await ui.input({ key: 'reply:s1:0', kind: 'submit', text: 'hello there' })
  expect((await ui.find({ type: 'Input' }))?.props.value).toBe('')
  expect(await ui.find({ type: 'Input', key: 'reply:s1:1' } as never)).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /hello there/ })).toBeDefined()
  await ui.unmount()
})
