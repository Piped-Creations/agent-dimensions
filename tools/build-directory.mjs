// Builds directory-plugin/, the copy of plugin/ submitted to Anthropic's plugin directory: `node tools/build-directory.mjs`.
// The directory refuses any shell (PowerShell, sh -c), so its copy leaves out what needs one: the sounds on Windows, the
// map's own window and keeping it on top, and the look at which Claude processes are open. It points to the full mod.
// Run it after changing anything in plugin/, and commit the result. `--check` writes nothing and fails when it is stale.
//
// In the source, between a line `// @full` and a line `// @end` (`<!-- @full -->` and `<!-- @end -->` in Markdown) is
// left out of the copy, and a line `// @lite: <code>` (`<!-- @lite: <text> -->`) becomes `<code>` in it. Tests and their
// fixtures are left out too: the directory reads every file. To test the copy, put plugin/'s tests in a copy of it under
// .tmp/: all pass but window.test.ts's, which open the full mod's window.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = resolve(fileURLToPath(new URL('..', import.meta.url)))
const from = join(repo, 'plugin')
const to = join(repo, 'directory-plugin')
const LEFT_OUT = [/^hooks\/.*\.test\.tsx?$/, /^hooks\/dimension-fixture\.ts$/, /^tsconfig\.json$/]
const MARKED = /\.(tsx?|md)$/

/** The copy of one marked file. */
function lite(text, name) {
  const out = []
  let skipping = 0
  text.replace(/\r\n/g, '\n').split('\n').forEach((line, i) => {
    const t = line.trim()
    const at = `${name}:${i + 1}`
    if (/^\/\/ @full\b/.test(t) || t === '<!-- @full -->') {
      if (skipping) throw new Error(`${at}: @full inside @full`)
      skipping = i + 1
      return
    }
    if (t === '// @end' || t === '<!-- @end -->') {
      if (!skipping) throw new Error(`${at}: @end without @full`)
      skipping = 0
      return
    }
    if (skipping) return
    const m = /^(\s*)\/\/ @lite:(?: (.*))?$/.exec(line) ?? /^(\s*)<!-- @lite:(?: (.*?))? -->$/.exec(line)
    if (/@lite:/.test(t) && !m) throw new Error(`${at}: an @lite line must be the whole line`)
    out.push(m ? m[1] + (m[2] ?? '') : line)
  })
  if (skipping) throw new Error(`${name}:${skipping}: @full without @end`)
  return out.join('\n')
}

// The files plugin/ holds for git: tracked, or new and not ignored.
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '--', 'plugin'], { cwd: repo, encoding: 'utf8' })
  .split('\n').filter(Boolean).map(f => f.slice('plugin/'.length))
  .filter(f => existsSync(join(from, f)) && !LEFT_OUT.some(re => re.test(f)))
  .sort()

const want = new Map(files.map(f => {
  const bytes = readFileSync(join(from, f))
  return [f, MARKED.test(f) ? Buffer.from(lite(bytes.toString('utf8'), `plugin/${f}`), 'utf8') : bytes]
}))

function listed(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { recursive: true }).map(f => String(f).replace(/\\/g, '/')).filter(f => statSync(join(dir, f)).isFile())
}

const have = listed(to)
// Text is compared without its line endings: git may check either out.
const TEXT = /\.(tsx?|m?js|json|md|html|css|svg|txt)$/
const same = (f, a, b) => a.equals(b) || (TEXT.test(f) && a.toString('utf8').replace(/\r\n/g, '\n') === b.toString('utf8').replace(/\r\n/g, '\n'))
const stale = [...want].filter(([f, bytes]) => !existsSync(join(to, f)) || !same(f, readFileSync(join(to, f)), bytes)).map(([f]) => f)
const extra = have.filter(f => !want.has(f))

if (process.argv.includes('--check')) {
  if (stale.length || extra.length) {
    console.error(`directory-plugin/ is out of date (${[...stale, ...extra].slice(0, 5).join(', ')}${stale.length + extra.length > 5 ? ', …' : ''}): run \`node tools/build-directory.mjs\` and commit the result.`)
    process.exit(1)
  }
  console.log(`directory-plugin/ is up to date (${want.size} files).`)
} else {
  for (const f of extra) rmSync(join(to, f))
  for (const f of stale) {
    mkdirSync(dirname(join(to, f)), { recursive: true })
    writeFileSync(join(to, f), want.get(f))
  }
  console.log(`directory-plugin/: ${want.size} files, ${stale.length} written, ${extra.length} removed`)
}
