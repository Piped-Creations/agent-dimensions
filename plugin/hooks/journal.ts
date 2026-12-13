import type { House } from '../types'

// The journal: what the session's Git folder holds that is not committed or not pushed. Read by running `git` in the
// folder of the file it last edited (a session often works outside the folder it was opened in), else in its own.

export type Journal = NonNullable<House['journal']>

/** `git status --porcelain=v2 --branch`, read: undefined for what is not its output. */
export function readStatus(text: string, root: string): Journal | undefined {
  let branch: string | undefined
  let ahead: number | undefined
  let behind: number | undefined
  let conflicts = 0
  let oid = ''
  let changed = 0
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('# branch.oid ')) oid = line.slice(13)
    else if (line.startsWith('# branch.head ')) branch = line.slice(14)
    else if (line.startsWith('# branch.ab ')) {
      ahead = Number(line.match(/\+(\d+)/)?.[1] ?? 0)
      behind = Number(line.match(/-(\d+)/)?.[1] ?? 0)
    } else if (/^[12u?] /.test(line)) {
      changed++
      if (line[0] === 'u') conflicts++
    }
  }
  if (branch === undefined) return undefined
  return { root, branch: branch === '(detached)' ? oid.slice(0, 7) : branch, changed, conflicts, ahead, behind }
}

/** Its state, as its icon's color: conflicts red, files not committed amber, commits not pushed blue, all saved green. */
export const gitColor = (j: Journal) => (j.conflicts ? '#ff5c5c' : j.changed ? '#ffb020' : j.ahead ? '#5ab0ff' : '#4cd964')

const some = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`

/** Its details, a line each. `ago` says how long ago a time was. */
export function gitDetails(j: Journal, ago: (at: number) => string): string[] {
  return [
    `Branch: ${j.branch}`,
    ...(j.worktree ? [`Worktree: ${j.worktree}`] : []),
    `Folder: ${j.root}`,
    ...(j.conflicts ? [`Conflicts: ${some(j.conflicts, 'file')}`] : []),
    `Not committed: ${j.changed ? some(j.changed, 'file') : 'nothing'}`,
    `Not pushed: ${j.ahead === undefined ? 'no remote branch' : j.ahead ? some(j.ahead, 'commit') : 'nothing'}`,
    ...(j.behind ? [`To pull: ${some(j.behind, 'commit')} (as of the last fetch)`] : []),
    ...(j.last ? [`Last commit ${ago(j.last.at)} ago: ${j.last.text}`] : []),
  ]
}
