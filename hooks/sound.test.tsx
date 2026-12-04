import { expect, test } from 'claude-code/testing'

import { audible, soundMode } from './settings'
import { listed, served } from './dimension-fixture'

test("a finished turn plays the theme's done sound, and /portal sound off silences it", async ($, on) => {
  on('fs.list', (_, e) => listed(e))
  on('fs.read', (_, e) => served(e))
  const played: string[] = []
  let soundOn: boolean | string | undefined
  on('audio.play', (_, e) => { played.push(String((e as { clip?: { asset?: string } }).clip?.asset ?? JSON.stringify(e))); return { value: undefined } as never })
  on('state.get', (_, e) => ({ value: (e as { key?: string }).key === 'theme' ? { value: 'cats', version: 1 } : { value: undefined, version: 0 } }) as never)
  on('store.get', (_, e) => ({ value: (e as { key?: string }).key === 'sound' ? soundOn : (e as { key?: string }).key === 'badges' ? ['owl'] : undefined }) as never)
  on('store.set', (_, e) => { if ((e as { key?: string }).key === 'sound') soundOn = (e as { value?: boolean | string }).value; return { value: undefined } as never })
  on('turn.complete', () => ({ text: '' }) as never)
  on('ui.toast', () => ({ value: undefined }) as never)
  const settle = async () => { for (let i = 0; i < 500; i++) await Promise.resolve() }

  await $.turn.complete({ answer: 'ok', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  await settle()
  expect(played.some(p => p.includes('dimensions/cats/sounds/done.wav'))).toBe(true)

  soundOn = false
  played.length = 0
  await $.turn.complete({ answer: 'ok', durationMs: 1, isAborted: false, turnId: 't2', reason: 'answer' } as never)
  await settle()
  expect(played.length).toBe(0)

  // What was stored before there were three modes still reads.
  expect([true, undefined, 'all', false, 'off', 'minimal'].map(soundMode)).toEqual(['all', 'all', 'all', 'off', 'off', 'minimal'])
})

test('minimal sound keeps what needs the person: a turn done, an agent waiting', async ($, on) => {
  on('fs.list', (_, e) => listed(e))
  on('fs.read', (_, e) => served(e))
  const played: string[] = []
  on('audio.play', (_, e) => { played.push(String((e as { clip?: { asset?: string } }).clip?.asset ?? JSON.stringify(e))); return { value: undefined } as never })
  on('state.get', (_, e) => ({ value: (e as { key?: string }).key === 'theme' ? { value: 'cats', version: 1 } : { value: undefined, version: 0 } }) as never)
  on('store.get', (_, e) => ({ value: (e as { key?: string }).key === 'sound' ? 'minimal' : (e as { key?: string }).key === 'badges' ? ['owl'] : undefined }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  on('ui.toast', () => ({ value: undefined }) as never)
  await $.turn.complete({ answer: 'ok', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  for (let i = 0; i < 500; i++) await Promise.resolve()
  expect(played.some(p => p.includes('dimensions/cats/sounds/done.wav'))).toBe(true)
  // The game's own sounds (a level, loot) stay quiet.
  expect(['alert', 'done', 'level', 'loot'].filter(kind => audible('minimal', kind))).toEqual(['alert', 'done'])
  expect(['alert', 'done', 'level', 'loot'].filter(kind => audible('all', kind))).toHaveLength(4)
  expect(['alert', 'done', 'level', 'loot'].filter(kind => audible('off', kind))).toHaveLength(0)
})
