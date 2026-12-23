// Scores the label call with the plugin's own code. Usage: node evals/labels.mjs tune|final [runs]
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { ROOT } from './session.mjs'

const split = process.argv[2] ?? 'tune'
const runs = Number(process.argv[3] ?? 2)
const rows = JSON.parse(readFileSync(join(ROOT, 'evals/labels.json'), 'utf8')).filter(r => r.split === split)

const dir = mkdtempSync(join(tmpdir(), 'autogear-labels-'))
for (const part of ['hooks', 'types']) cpSync(join(ROOT, part), join(dir, part), { recursive: true })
mkdirSync(join(dir, '.claude-plugin'))
writeFileSync(join(dir, '.claude-plugin/plugin.json'), '{ "name": "autogear", "version": "0.0.1", "description": "label test" }')
writeFileSync(join(dir, 'hooks/rows.ts'), `export const ROWS = ${JSON.stringify(rows)} as const\nexport const RUNS = ${runs}\n`)
writeFileSync(join(dir, 'hooks/register.tsx'), `
import type { Register } from 'claude-code'
import { labelMessage } from './label'
import { ROWS, RUNS } from './rows'

export const register: Register = on => {
  on('turn.start', async ($, e, next) => {
    const jobs = Array.from({ length: RUNS }, () => ROWS.map((_, i) => i)).flat()
    const work = async () => {
      for (let i = jobs.shift(); i !== undefined; i = jobs.shift()) {
        const started = await $.clock.now()
        const got = await labelMessage($, ROWS[i]!.text, ROWS[i]!.current)
        $.ui.log('LABELLED ' + JSON.stringify({ i, got, ms: (await $.clock.now()) - started }), { to: 'debug' })
      }
    }
    await Promise.all(Array.from({ length: 8 }, work))

    return next(e)
  })
}
`)
const log = join(dir, 'debug.log')
const result = JSON.parse(execFileSync('claude', [
  '-p', 'Reply OK', '--model', 'haiku', '--effort', 'low', '--tools', '', '--plugin-dir', dir,
  '--setting-sources', 'project', '--strict-mcp-config', '--output-format', 'json', '--debug-file', log,
], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))

const got = readFileSync(log, 'utf8').split('\n').filter(l => l.includes('LABELLED '))
  .map(l => JSON.parse(l.slice(l.indexOf('LABELLED ') + 9)))
if (got.length === 0) throw new Error(`No labels came back, see ${log}`)
const right = got.filter(g => [rows[g.i].want].flat().includes(g.got))
const ms = got.map(g => g.ms).sort((a, b) => a - b)
for (const g of got) {
  if (!right.includes(g)) console.log(`miss  want ${rows[g.i].want}, got ${g.got} (${g.ms} ms): ${rows[g.i].text.slice(0, 90)}`)
}
console.log(`${split}: ${right.length} of ${got.length} right (${(100 * right.length / got.length).toFixed(1)}%)`)
console.log(`time: median ${ms[ms.length >> 1]} ms, slowest ${ms.at(-1)} ms, over 2 s: ${got.filter(g => g.ms >= 2000).length}`)
// total_cost_usd can leave out calls a plugin makes; modelUsage has them.
const cost = Object.values(result.modelUsage).reduce((sum, use) => sum + use.costUSD, 0)
console.log(`cost: at most $${(cost / got.length).toFixed(5)} per label at list price (includes one small reply)`)
process.exit(right.length / got.length >= 0.9 && got.length === rows.length * runs ? 0 : 1)
