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
}

declare module 'claude-code' {
  interface PluginState {
    'agent-village': {
      houses: Shaped<House[]>
      theme: string
    }
  }
}
