// Does Claude split big work, and only big work? Usage: node evals/parallel.mjs [runs]
// Stops each run once the agents are at work, so it costs roughly $1 with 3 runs.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { pool, runSession } from './session.mjs'

const runs = Number(process.argv[2] ?? 3)
const CASES = [
  { name: 'three large apps', split: true, text: 'Build three separate apps in this empty monorepo. They share nothing, each has its own folder, package.json, README and full tests, no dependencies. apps/api: an HTTP API for a shop with products, carts, orders, users, login sessions, roles, paging, validation and an audit log, each in its own module. apps/worker: a job runner with queues, retries with backoff, schedules, dead letters, metrics, graceful shutdown and a file store, each in its own module. apps/cli: a command line tool with subcommands for config, import, export, search, reports, colours, tables and shell completion, each in its own module.' },
  { name: 'three small modules', split: false, text: 'Build three independent modules in src/, each with its own node:test file: csv.js (parse and stringify CSV with quotes, escapes, custom delimiters and headers), schedule.js (parse cron expressions with ranges, lists and steps, and compute the next N run times in UTC), and template.js (a small template engine with variables, conditionals, loops, escaping and helpful errors with line numbers). They share nothing. No dependencies.' },
  { name: 'a typo', split: false, text: 'Fix the typo in README.md.' },
  { name: 'three edits in one file', split: false, text: 'In src/math.js add three functions: clamp, lerp and roundTo. Export them all.' },
]
const jobs = CASES.flatMap(c => Array.from({ length: runs }, () => async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'autogear-par-'))
  mkdirSync(join(cwd, 'src'))
  writeFileSync(join(cwd, 'README.md'), '# Tools\n\nSmall helpfull functions.\n')
  writeFileSync(join(cwd, 'package.json'), '{ "name": "tools", "type": "module" }\n')
  writeFileSync(join(cwd, 'src/math.js'), 'export const add = (a, b) => a + b\n')
  // Stop once the choice is clear: the main chat writes files itself, or every agent is at work.
  const stopWhen = ({ agents, tools, steps }) =>
    (agents.length === 0 && tools.filter(name => name === 'Write').length >= 2) ||
    (agents.length >= 2 && new Set(steps.filter(s => s.agent).map(s => s.agent)).size >= agents.length)
  const run = await runSession({ cwd, stopWhen, messages: [c.text], args: ['--permission-mode', 'acceptEdits', '--allowedTools', 'Bash(node:*)', 'Bash(ls:*)'] })
  const mine = run.agents.filter(a => a.subagent_type === 'autogear:implementer')
  const sent = run.steps.filter(s => s.agent !== null)
  const rightGear = sent.every(s => s.model.includes('sonnet') && s.effort === 'medium')
  const ok = c.split ? mine.length >= 2 && sent.length >= 2 && rightGear : run.agents.length === 0
  console.log(`${ok ? 'pass' : 'FAIL'}  ${c.name}: ${run.agents.length} agents when stopped (${mine.length} implementers)${rightGear ? '' : ', wrong gear'}`)
  return ok
}))
const results = await pool(5, jobs)
process.exit(results.every(Boolean) ? 0 : 1)
