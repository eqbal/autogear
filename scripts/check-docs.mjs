// Fails when the README table and the code disagree.
import { readFileSync } from 'node:fs'

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
const gears = [...read('hooks/gears.ts').matchAll(/^ {2}(\w+): \{ effort: '(\w+)'/gm)].map(([, name, effort]) => `${name} ${effort}`)
const rows = [...read('README.md').matchAll(/^\| `(\w+)` \|[^|]+\| (\w+) \|/gm)].map(([, name, effort]) => `${name} ${effort}`)
const agent = read('agents/implementer.md')

const problems = []
if (gears.length !== 5 || gears.toSorted().join() !== rows.toSorted().join()) problems.push(`README has ${rows.join(', ')}; the code has ${gears.join(', ')}`)
if (!/^model: sonnet$/m.test(agent) || !/^effort: medium$/m.test(agent)) problems.push('The implementer agent is not on Sonnet at medium')

console.log(problems.join('\n') || 'The README matches the code')
process.exit(problems.length ? 1 : 0)
