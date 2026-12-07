// For the pull request check: reads `git diff --name-status` on stdin and says whether the pull request changes one
// dimension folder and nothing else. Prints that folder's name; exits 1, saying why, otherwise.
import { readFileSync } from 'node:fs'

const lines = readFileSync(0, 'utf8').split('\n').filter(Boolean)
const paths = lines.flatMap(l => l.split('\t').slice(1))
const outside = paths.filter(p => !/^plugin\/dimensions\/[^/]+\/./.test(p))
const folders = [...new Set(paths.filter(p => !outside.includes(p)).map(p => p.split('/')[2]))]
const plain = s => s.replace(/[^\x20-\x7e]/g, '?')

if (!paths.length) {
  console.log('This pull request changes no files.')
  process.exit(1)
}
if (outside.length) {
  console.log(`This pull request changes files outside plugin/dimensions/<name>/, so it needs a maintainer's full review:\n${outside.slice(0, 50).map(p => `  ${plain(p)}`).join('\n')}`)
  process.exit(1)
}
if (folders.length > 1) {
  console.log(`A pull request may change one dimension at a time. This one changes: ${folders.map(plain).join(', ')}`)
  process.exit(1)
}
console.log(folders[0])
