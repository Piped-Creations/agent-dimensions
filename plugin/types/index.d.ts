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
  /** What finished helpers left behind, newest first: an icon, its class, its task and its report's first line. */
  loot?: { icon: string; name: string; text: string; at: number; task?: string }[]
  /** A failing test run: the command, how many runs failed in a row, and when the fight began. */
  boss?: { cmd: string; fails: number; since: number }
  /** The main agent's to-do list, as quests. */
  quests?: { id?: string; text: string; status: 'pending' | 'in_progress' | 'completed' }[]
  /**
   * The Git folder it works in: its branch, the linked worktree it is (absent for the repository itself), how many files
   * are not committed and how many of those are in conflict, how many commits are not pushed and not pulled (absent
   * where there is nowhere to push), and its last commit.
   */
  journal?: {
    root: string; branch: string; worktree?: string; changed: number; conflicts?: number; ahead?: number; behind?: number
    last?: { text: string; at: number }
  }
  /** Achievement ids this session earned itself (see BADGES), with the newest and when it came. */
  badges?: string[]
  newBadge?: { id: string; at: number }
}

/** What a session's card shows as bars and numbers. Percents are 0 to 100. */
export type Stats = {
  model?: string
  ctxUsed?: number
  ctxTokens?: number
  ctxWindow?: number
  /** The token count at which the chat compacts by itself; absent when that is off or unknown. */
  ctxLimit?: number
  /** 5-hour and weekly usage limits, percent used (account-wide). */
  fiveHour?: number
  week?: number
  /** When each of those windows resets (ISO 8601), where the engine says. */
  fiveHourResets?: string
  weekResets?: string
  usd?: number
  /** Tokens worked through: input, output and cache writes. */
  xp?: number
  /** When it last went up a level (ms). */
  levelUpAt?: number
  /**
   * Focus, the warmth of the main agent's prompt cache: the share of its last replies' input that came
   * from the cache (0 to 100), when the last of them was (ms), and how long the cache lives after it (ms).
   */
  focus?: { hit: number; at: number; ttl: number }
}

declare module 'claude-code' {
  interface PluginState {
    'agent-dimensions': {
      houses: Shaped<House[]>
      theme: string
      termTheme: string
    }
  }
}
