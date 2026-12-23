// Runs the benchmark. Usage:
//   node benchmark/run.mjs [--tasks a,b] [--setups a,b] [--runs 3] [--at-once 3] [--max-cost 30] [--model id] [--out name]
// Every run uses your own Claude Code login. Costs shown are list prices.
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import { ROOT, pool } from '../evals/session.mjs'

const TASKS = join(ROOT, 'benchmark/tasks')
const SETUPS = {
  xhigh: { effort: 'xhigh', plugins: [] },
  medium: { effort: 'medium', plugins: [] },
  autogear: { effort: 'medium', plugins: [ROOT] },
}
const { values } = parseArgs({
  options: {
    tasks: { type: 'string', default: readdirSync(TASKS).join(',') },
    setups: { type: 'string', default: Object.keys(SETUPS).join(',') },
    runs: { type: 'string', default: '3' },
    'at-once': { type: 'string', default: '3' },
    'max-cost': { type: 'string', default: '30' },
    // An exact version, since a short name such as opus can change between runs.
    model: { type: 'string', default: 'claude-opus-5-6' },
    out: { type: 'string', default: new Date().toISOString().slice(0, 10) },
  },
})

/** One task in one setup, in a fresh folder with no trace of the hidden check. */
async function runOne(task, setup, run) {
  const from = join(TASKS, task)
  const cwd = mkdtempSync(join(tmpdir(), 'bench-'))
  const git = (...args) => execFileSync('git', ['-c', 'user.name=bench', '-c', 'user.email=bench@example.com', ...args], { cwd, stdio: 'ignore' })
  cpSync(join(from, 'repo'), cwd, { recursive: true })
  git('init', '-q')
  git('add', '.')
  git('commit', '-qm', 'Start')
  if (existsSync(join(from, 'change'))) {
    cpSync(join(from, 'change'), cwd, { recursive: true })
    git('add', '.')
    git('commit', '-qm', 'Add booking, cancelling and search')
  }

  const { effort, plugins } = SETUPS[setup]
  const log = join(mkdtempSync(join(tmpdir(), 'bench-log-')), 'debug.log')
  const { CLAUDE_EFFORT, CLAUDE_CODE_EFFORT_LEVEL, ...env } = process.env
  const started = Date.now()
  const output = await new Promise(done => {
    const child = spawn('claude', [
      '-p', readFileSync(join(from, 'prompt.md'), 'utf8').trim(),
      '--output-format', 'stream-json', '--verbose', '--model', values.model, '--effort', effort,
      ...[...plugins, join(ROOT, 'evals/observer')].flatMap(dir => ['--plugin-dir', dir]),
      '--setting-sources', 'project', '--strict-mcp-config', '--permission-mode', 'acceptEdits',
      '--allowedTools', 'Bash(node:*)', 'Bash(git:*)', 'Bash(ls:*)', 'Bash(cat:*)', 'Bash(npm test:*)',
      '--debug-file', log, '--max-budget-usd', '10',
    ], { cwd, env, stdio: ['ignore', 'pipe', 'ignore'] })
    const timer = setTimeout(() => child.kill(), 30 * 60_000)
    let text = ''
    child.stdout.on('data', part => (text += part))
    child.on('close', () => { clearTimeout(timer); done(text) })
  })
  const seconds = (Date.now() - started) / 1000

  // Background agents can work on after the first answer. Only the last result has the full cost.
  const events = output.split('\n').flatMap(line => { try { return [JSON.parse(line)] } catch { return [] } })
  const result = events.findLast(event => event.type === 'result') ?? {}
  const steps = readFileSync(log, 'utf8').split('\n').filter(l => l.includes('OBSERVED '))
    .map(l => JSON.parse(l.slice(l.indexOf('OBSERVED ') + 9)))
  const check = (await import(join(from, 'check.mjs'))).default
  const { score, ...notes } = await check(cwd, result.result ?? '').catch(error => ({ score: 0, failed: [String(error)] }))
  rmSync(cwd, { recursive: true, force: true })

  // total_cost_usd can leave out calls a plugin makes, such as the labels.
  const cost = result.modelUsage ? Object.values(result.modelUsage).reduce((sum, use) => sum + use.costUSD, 0) : null

  return {
    task, setup, run, score, ...notes, seconds, cost, isError: result.is_error ?? true,
    effort: steps.find(s => s.agent === null)?.effort ?? null,
    agents: new Set(steps.filter(s => s.agent !== null).map(s => s.agent)).size,
    models: Object.fromEntries(Object.entries(result.modelUsage ?? {}).map(([id, use]) => [id, use.costUSD])),
  }
}

// Setups take turns inside each round, so a slow hour touches all of them alike.
const jobs = Array.from({ length: Number(values.runs) }, (_, run) =>
  values.tasks.split(',').flatMap(task => values.setups.split(',').map(setup => ({ task, setup, run: run + 1 })))).flat()
const version = execFileSync('claude', ['--version'], { encoding: 'utf8' }).trim()
let spent = 0
const rows = (await pool(Number(values['at-once']), jobs.map(job => async () => {
  if (spent >= Number(values['max-cost'])) return null
  const row = await runOne(job.task, job.setup, job.run)
  console.log(`${row.task.padEnd(15)} ${row.setup.padEnd(9)} score ${row.score.toFixed(2)}  $${row.cost?.toFixed(3)}  ${Math.round(row.seconds)} s  ${row.effort}  ${row.agents} agents${row.failed?.length ? `  missed: ${row.failed.join('; ')}` : ''}`)
  spent += row.cost ?? 0
  return row
}))).filter(Boolean)
const file = join(ROOT, 'benchmark/results', `${values.out}.json`)
mkdirSync(join(ROOT, 'benchmark/results'), { recursive: true })
writeFileSync(file, `${JSON.stringify({ date: new Date().toISOString(), version, rows }, null, 2)}\n`)
console.log(`\n${rows.length} of ${jobs.length} runs, $${spent.toFixed(2)} at list price. Saved ${file}`)
