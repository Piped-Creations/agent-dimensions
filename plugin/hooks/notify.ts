import type { EngineInterface } from 'claude-code'

// System notifications, for when the person is in another window.

/** Which are raised: everything, only an agent waiting on the person and a long turn done, or none. */
export const NOTIFIES = ['all', 'minimal', 'off'] as const
export type NotifyMode = (typeof NOTIFIES)[number]
export const notifyMode = (stored: unknown): NotifyMode => (stored === 'all' || stored === 'off' ? stored : 'minimal')

export type Note = 'needs' | 'done' | 'boss' | 'health'
/** Whether a notification of this kind is raised in this mode. */
export const raised = (mode: NotifyMode, kind: Note) => mode === 'all' || (mode === 'minimal' && (kind === 'needs' || kind === 'done'))

/** A turn this long is worth saying it is done. */
export const LONG_TURN_MS = 2 * 60_000
const GAP_MS = 60_000
let last = 0

/** Raises one for this session, in place of its last: at most one a minute, but for an agent waiting on the person. */
export async function notify($: EngineInterface, kind: Note, title: string, text: string) {
  if (!raised(notifyMode(await $.store.get('notify').catch(() => undefined)), kind)) return
  const now = Date.now()
  if (kind !== 'needs') {
    if (now - last < GAP_MS) return
    last = now
  }
  await $.ui.notify(text, { title, key: `${await $.session.id()}:${kind === 'needs' ? 'needs' : 'news'}` }).catch(() => undefined)
}

/** The person answered: takes the waiting notification back. */
export async function answered($: EngineInterface) {
  await $.ui.cancelNotify(`${await $.session.id()}:needs`).catch(() => undefined)
}
