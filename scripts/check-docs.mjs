// Fails when the README disagrees with the code or with the benchmark results.
import { readFileSync, readdirSync } from 'node:fs'

// Windows checkouts can have \r\n line ends.
const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const gears = [...read('hooks/gears.ts').matchAll(/^ {2}(\w+): \{ effort: '(\w+)'/gm)].map(([, name, effort]) => `${name} ${effort}`)
const rows = [...read('README.md').matchAll(/^\| `(\w+)` \|[^|]+\| (\w+) \|/gm)].map(([, name, effort]) => `${name} ${effort}`)
const agent = read('agents/implementer.md')

const problems = []
if (gears.length !== 5 || gears.toSorted().join() !== rows.toSorted().join()) problems.push(`README has ${rows.join(', ')}; the code has ${gears.join(', ')}`)
if (!/^model: sonnet$/m.test(agent) || !/^effort: medium$/m.test(agent)) problems.push('The implementer agent is not on Sonnet at medium')

const latest = readdirSync(new URL('../benchmark/results', import.meta.url)).filter(name => name.endsWith('.json')).sort().at(-1)
const runs = JSON.parse(read(`benchmark/results/${latest}`)).rows
if (runs.some(run => run.cost === null)) problems.push(`${latest} has a run without a cost, so its totals are too low`)
const rounds = new Set(runs.map(run => run.run)).size
for (const [setup, name] of [['xhigh', 'Always `xhigh`'], ['medium', 'Always `medium`'], ['autogear', '**autogear**']]) {
  const mine = runs.filter(run => run.setup === setup)
  const sum = key => mine.reduce((total, run) => total + run[key], 0)
  const cells = [`$${(sum('cost') / rounds).toFixed(2)}`, `${Math.round(sum('seconds') / rounds / 60)} min`, `${Math.round((100 * sum('score')) / mine.length)}%`]
  const row = read('README.md').split('\n').find(line => line.startsWith(`| ${name} |`)) ?? ''
  if (row.replaceAll('*', '') !== `| ${name.replaceAll('*', '')} | ${cells.join(' | ')} |`) problems.push(`README says "${row}"; ${latest} says ${cells.join(', ')}`)
}

console.log(problems.join('\n') || 'The README matches the code and the benchmark')
process.exit(problems.length ? 1 : 0)
