/** What a villager is doing: resting at home, out working (hunting), or researching (farming). */
export type Mode = 'idle' | 'work' | 'research'

/** The building an agent is at, from the kind of tool it last used. */
export type Place = 'library' | 'workshop' | 'forge' | 'post' | 'hall' | 'home'

export type Villager = {
  id: string
  label: string
  type: string
  mode: Mode
  /** Absent in reports from older versions of the mod: derived from `mode`. */
  place?: Place
  since: number
  /** True while it is blocked on the person: a permission prompt or a question. */
  waiting?: boolean
  /** A subagent's model and how full its context is (0 to 100), when known. */
  model?: string
  ctx?: number
  /** Its latest line while working, e.g. "Editing rts.ts": `big` when it matters in a crowd. */
  say?: { text: string; at: number; big: boolean }
}

/** One session's report, written by that session to `<home>/.claude/village/<sessionId>.json`. */
export type House = {
  id: string
  name: string
  cwd: string
  updated: number
  ended: boolean
  villagers: Villager[]
  /** True when seen only through its transcript: the session isn't running this mod. */
  unmanaged?: boolean
  /** When the session last started a turn or used a tool; absent or 0, never since it opened. */
  active?: number
  /** Artifacts this session published, newest first: `by` is the villager that published it. */
  artifacts?: { title: string; url: string; at: number; by: string }[]
  /** The main agent's character sheet: model, context, usage limits and cost. */
  stats?: Stats
}

/** What a session's card shows as bars and numbers. Percents are 0 to 100. */
export type Stats = {
  model?: string
  ctxUsed?: number
  ctxTokens?: number
  ctxWindow?: number
  /** 5-hour and weekly usage limits, percent used (account-wide). */
  fiveHour?: number
  week?: number
  usd?: number
  /** Tokens worked through: input, output and cache writes. */
  xp?: number
}

declare module 'claude-code' {
  interface PluginState {
    'agent-village': {
      houses: Shaped<House[]>
      theme: string
    }
  }
}
