// What an agent says while it works: one short line per tool call, and whether it matters
// enough to say when the village is crowded.

export type Say = { text: string; at: number; big: boolean }

const base = (p: unknown) => String(p ?? '').replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? ''
const clip = (s: string, n = 34) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n - 1)}…` : t
}

/** A tool call as a line the agent might say, or undefined for calls not worth a word. */
export function sayFor(tool: string, input: Record<string, unknown>): Omit<Say, 'at'> | undefined {
  const q = (k: string) => (typeof input[k] === 'string' ? (input[k] as string) : '')
  switch (tool) {
    case 'Read':
      return { text: `Reading ${clip(base(q('file_path')), 26)}`, big: false }
    case 'Grep':
      return { text: `Searching for "${clip(q('pattern'), 22)}"`, big: false }
    case 'Glob':
      return { text: `Looking for ${clip(q('pattern'), 24)}`, big: false }
    case 'Edit':
    case 'MultiEdit':
      return { text: `Editing ${clip(base(q('file_path')), 26)}`, big: true }
    case 'Write':
      return { text: `Writing ${clip(base(q('file_path')), 26)}`, big: true }
    case 'NotebookEdit':
      return { text: `Editing ${clip(base(q('notebook_path')), 26)}`, big: true }
    case 'Bash':
    case 'PowerShell':
      return { text: q('description') ? clip(q('description')) : `Running ${clip(q('command').split(/\s+/).slice(0, 3).join(' '), 24)}`, big: true }
    case 'WebSearch':
      return { text: `Googling "${clip(q('query'), 24)}"`, big: true }
    case 'WebFetch':
      return { text: `Reading ${clip(q('url').replace(/^https?:\/\//, '').split('/')[0] ?? '', 24)}`, big: false }
    case 'Agent':
    case 'Task':
      return { text: `Sending a helper: ${clip(q('description'), 18)}`, big: true }
    case 'AskUserQuestion':
      return { text: 'I have a question for you!', big: true }
    case 'ExitPlanMode':
      return { text: 'My plan is ready for you', big: true }
    case 'Artifact':
      return q('action') === '' || q('action') === 'publish' ? { text: 'Publishing a page', big: true } : undefined
    case 'TodoWrite':
      return { text: 'Updating my to-do list', big: false }
    case 'Skill':
      return { text: `Using ${clip(q('skill'), 24)}`, big: false }
    default:
      if (tool.startsWith('mcp__')) {
        const [, server = '', name = ''] = tool.split('__')
        return { text: `Asking ${clip(server.replace(/^claude_ai_/, '').replace(/_/g, ' '), 14)}: ${clip(name.replace(/_/g, ' '), 16)}`, big: true }
      }
      return undefined
  }
}

export type Chat = 'auto' | 'chatty' | 'normal' | 'quiet' | 'off'
export const CHATS: Chat[] = ['auto', 'chatty', 'normal', 'quiet', 'off']

/** The level in effect: auto scales with the crowd, chattier when there are few. */
export const chatLevel = (chat: Chat, units: number): Exclude<Chat, 'auto'> =>
  chat !== 'auto' ? chat : units <= 4 ? 'chatty' : units <= 12 ? 'normal' : 'quiet'

/** How long a line stays up, ms. */
export const SAY_MS = (big: boolean) => (big ? 9000 : 5000)

/** Whether a unit's line shows at this level. */
export function speaks(level: Exclude<Chat, 'auto'>, main: boolean, say: Say | undefined, now: number) {
  if (say === undefined || now - say.at > SAY_MS(say.big) || level === 'off') return false
  if (level === 'chatty') return true
  if (level === 'normal') return main || say.big
  return main && say.big // quiet
}
