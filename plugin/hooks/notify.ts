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
/** At most one a minute, but for an agent waiting on the person. */
export const GAP_MS = 60_000
