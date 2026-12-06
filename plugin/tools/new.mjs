// Starts a dimension of your own from a copy of one of the mod's: `node plugin/tools/new.mjs <name> [--from tribe] [--here]`.
// It goes in ~/.claude/village/dimensions/<name>, where the mod finds it; with --here, in this repository's dimensions/
// folder, for a pull request. Then edit its files, and run /portal <name> to see it.
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { isKey } from '../hooks/dimension-check.ts'

const args = process.argv.slice(2)
const flag = name => { const at = args.indexOf(name); return at < 0 ? undefined : args.splice(at, 2)[1] ?? '' }
const here = args.includes('--here') && args.splice(args.indexOf('--here'), 1).length > 0
const from = flag('--from') ?? 'tribe'
const [key] = args
const mod = fileURLToPath(new URL('../dimensions', import.meta.url))
const tools = fileURLToPath(new URL('.', import.meta.url))
const stop = why => { console.error(why); process.exit(1) }

if (!key) stop('Usage: node plugin/tools/new.mjs <name> [--from tribe] [--here]')
if (!isKey(key)) stop(`"${key}" won't do: 2 to 20 of a-z, 0-9 and single dashes, starting with a letter, and not a word /portal uses.`)
if (!isKey(from) || !existsSync(join(mod, from, 'dimension.json'))) stop(`There is no dimension called ${from} to start from.`)
if (existsSync(join(mod, key))) stop(`The mod already has a dimension called ${key}: pick another name.`)
const to = join(here ? mod : join(homedir(), '.claude', 'village', 'dimensions'), key)
if (existsSync(to)) stop(`${to} is there already.`)

cpSync(join(mod, from), to, { recursive: true })
// A dimension's ids, classes and animations start with its name: the copy's are renamed to the new one.
const rename = dir => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) rename(path)
    else if (name.endsWith('.svg')) writeFileSync(path, readFileSync(path, 'utf8').replaceAll(`${from}-`, `${key}-`))
  }
}
rename(to)
const meta = JSON.parse(readFileSync(join(to, 'dimension.json'), 'utf8'))
const title = key.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ').slice(0, 20)
writeFileSync(join(to, 'dimension.json'), JSON.stringify({ ...meta, name: title, author: 'Your name' }, null, 2) + '\n')

console.log(`Made ${to}, a copy of ${from}.
Next:
  1. Change its files: ${join(mod, 'README.md')} says what each one is.
  2. node "${join(tools, 'check.mjs')}" "${to}"     what the mod would refuse, and why
  3. node "${join(tools, 'preview.mjs')}" "${to}"   a page with its map, characters and boss
  4. /portal ${key}                    in Claude Code: step through to it (it reads the folder again each time)`)
