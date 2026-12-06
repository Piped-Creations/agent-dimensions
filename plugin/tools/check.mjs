// Checks dimension folders by the rules the mod itself applies: `node plugin/tools/check.mjs [folder...]` (Node 22.18 or later).
// With no folder, every one in dimensions/. It only reads: nothing in a folder is ever run.
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { ART, checkArt, checkMeta, checkWav, isKey, MAX_BYTES, SOUNDS } from '../hooks/dimension-check.ts'

const home = resolve(fileURLToPath(new URL('../dimensions', import.meta.url)))
const given = process.argv.slice(2)
const folders = given.length ? given.map(f => resolve(f)) : readdirSync(home).filter(f => f !== 'README.md').map(f => join(home, f))

const FILES = new Map([
  ['dimension.json', { max: MAX_BYTES.meta, need: true }],
  ...ART.map(a => [a.file, { max: MAX_BYTES[a.kind], need: !a.optional }]),
  ...SOUNDS.map(s => [`sounds/${s}.wav`, { max: MAX_BYTES.sound, need: false }]),
])
const FOLDERS = new Set(['props', 'sounds'])

/** Everything wrong with one folder. */
function check(dir) {
  const key = basename(dir)
  const wrong = []
  if (!isKey(key)) wrong.push(`"${key}" is not a name for a dimension: 2 to 20 of a-z, 0-9 and single dashes, starting with a letter`)
  const top = lstatSync(dir)
  if (top.isSymbolicLink() || !top.isDirectory()) return [...wrong, 'it is not a folder']
  const bytes = new Map()
  const walk = at => {
    for (const name of readdirSync(at)) {
      const path = join(at, name)
      const file = relative(dir, path).split(sep).join('/')
      const st = lstatSync(path)
      if (st.isSymbolicLink()) wrong.push(`${file}: links are not allowed`)
      else if (st.isDirectory()) FOLDERS.has(file) ? walk(path) : wrong.push(`${file}/ does not belong in a dimension`)
      else if (!st.isFile() || !FILES.has(file)) wrong.push(`${file} does not belong in a dimension`)
      else if (st.size > FILES.get(file).max + 64) wrong.push(`${file}: it is over ${FILES.get(file).max} bytes`)
      else bytes.set(file, readFileSync(path))
    }
  }
  walk(dir)
  for (const [file, { need }] of FILES) if (need && !bytes.has(file) && !wrong.some(w => w.startsWith(`${file}:`))) wrong.push(`${file} is missing`)
  if (!isKey(key)) return wrong
  const judge = (file, result) => { if (!result.ok) wrong.push(`${file}: ${result.why}`); return result }
  const text = file => bytes.get(file).toString('utf8')
  if (bytes.has('dimension.json')) judge('dimension.json', checkMeta(text('dimension.json')))
  let ids
  for (const { file, kind } of [...ART].sort((a, b) => (b.kind === 'defs') - (a.kind === 'defs'))) {
    if (!bytes.has(file)) continue
    const result = judge(file, checkArt(kind, key, text(file), ids))
    if (kind === 'defs' && result.ok) ids = result.value.ids
  }
  for (const s of SOUNDS) if (bytes.has(`sounds/${s}.wav`)) judge(`sounds/${s}.wav`, checkWav(new Uint8Array(bytes.get(`sounds/${s}.wav`))))
  return wrong
}

let bad = 0
for (const dir of folders) {
  let wrong
  try {
    wrong = check(dir)
  } catch (e) {
    wrong = [`it could not be read (${e.code ?? e.message})`]
  }
  if (wrong.length) bad++
  // A file's name may hold anything: print it plainly.
  console.log(`${wrong.length ? 'FAIL' : 'ok  '} ${[basename(dir), ...wrong].join('\n       ').replace(/[^\P{C}\n]/gu, '?')}`)
}
process.exitCode = bad ? 1 : 0
