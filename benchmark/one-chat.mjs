// The five tasks as one working session: eight messages in one chat, in one repository.
// Usage: node benchmark/one-chat.mjs [--rounds 2] [--max-cost 12] [--model id] [--out name]
// Every run uses your own Claude Code login. Costs shown are list prices.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import { ROOT, pool, runSession } from '../evals/session.mjs'

const TASKS = join(ROOT, 'benchmark/tasks')
const FOLDERS = { 'planted-review': 'booking', 'small-edit': 'site', 'hard-bug': 'shop', 'design-sync': 'notes', 'parallel-build': 'tools' }
const SETUPS = {
  xhigh: { effort: 'xhigh', plugins: [] },
  autogear: { effort: 'medium', plugins: [ROOT] },
  medium: { effort: 'medium', plugins: [] },
}
const { values } = parseArgs({
  options: {
    rounds: { type: 'string', default: '2' },
    'max-cost': { type: 'string', default: '12' },
    model: { type: 'string', default: 'claude-opus-5-6' },
    out: { type: 'string', default: `${new Date().toISOString().slice(0, 10)}-one-chat` },
  },
})

const ask = task => `In ${FOLDERS[task]}/: ${readFileSync(join(TASKS, task, 'prompt.md'), 'utf8').trim()}`
const MESSAGES = [
  ask('planted-review'),
  ask('small-edit'),
  ask('hard-bug'),
  'Good. Commit that with a short message.',
  ask('design-sync'),
  'Run the tests in shop/ and notes/ once more. Does anything fail?',
  ask('parallel-build'),
  'Add a CHANGELOG.md at the top with one line for each thing we did today.',
]

async function runOne(setup, round) {
  const cwd = mkdtempSync(join(tmpdir(), 'one-chat-'))
  const git = (...args) => execFileSync('git', ['-c', 'user.name=bench', '-c', 'user.email=bench@example.com', ...args], { cwd, stdio: 'ignore' })
  for (const [task, folder] of Object.entries(FOLDERS)) cpSync(join(TASKS, task, 'repo'), join(cwd, folder), { recursive: true })
  git('init', '-q')
  git('config', 'user.name', 'bench')
  git('config', 'user.email', 'bench@example.com')
  git('add', '.')
  git('commit', '-qm', 'Start')
  cpSync(join(TASKS, 'planted-review/change'), join(cwd, 'booking'), { recursive: true })
  git('add', '.')
  git('commit', '-qm', 'Add booking, cancelling and search')

  const run = await runSession({
    ...SETUPS[setup], model: values.model, cwd, messages: MESSAGES, budget: 8, timeoutMs: 60 * 60_000,
    args: ['--permission-mode', 'acceptEdits', '--allowedTools', 'Bash(node:*)', 'Bash(git:*)', 'Bash(ls:*)', 'Bash(cat:*)', 'Bash(npm test:*)'],
  })
  const scores = {}
  for (const [task, folder] of Object.entries(FOLDERS)) {
    const check = (await import(join(TASKS, task, 'check.mjs'))).default
    scores[task] = await check(join(cwd, folder), run.turns[0]?.text ?? '').catch(error => ({ score: 0, failed: [String(error)] }))
  }
  rmSync(cwd, { recursive: true, force: true })

  return {
    setup, round, isComplete: run.turns.length === MESSAGES.length,
    // The session's own total can leave out calls a plugin makes, such as the labels.
    cost: Object.values(run.models).reduce((sum, use) => sum + use.costUSD, 0),
    seconds: run.turns.reduce((sum, turn) => sum + turn.ms, 0) / 1000,
    score: Object.values(scores).reduce((sum, one) => sum + one.score, 0) / Object.keys(FOLDERS).length,
    scores,
    messages: run.turns.map(turn => ({
      cost: turn.cost, seconds: turn.ms / 1000, effort: turn.steps.find(step => step.agent === null)?.effort ?? null,
    })),
  }
}

const version = execFileSync('claude', ['--version'], { encoding: 'utf8' }).trim()
const rows = []
for (let round = 1; round <= Number(values.rounds); round += 1) {
  const spent = rows.reduce((sum, row) => sum + row.cost, 0)
  // A round costs about as much as the one before it.
  if (rows.length && spent + spent / (round - 1) > Number(values['max-cost'])) break
  await pool(3, Object.keys(SETUPS).map(setup => async () => {
    const row = await runOne(setup, round)
    rows.push(row)
    console.log(`round ${round} ${setup.padEnd(9)} score ${row.score.toFixed(2)}  $${row.cost.toFixed(2)}  ${Math.round(row.seconds)} s  ${row.isComplete ? '' : 'NOT COMPLETE  '}${row.messages.map(one => one.effort).join(' ')}`)
  }))
}
mkdirSync(join(ROOT, 'benchmark/results/extra'), { recursive: true })
const file = join(ROOT, 'benchmark/results/extra', `${values.out}.json`)
writeFileSync(file, `${JSON.stringify({ date: new Date().toISOString(), version, model: values.model, messages: MESSAGES, rows }, null, 2)}\n`)
console.log(`$${rows.reduce((sum, row) => sum + row.cost, 0).toFixed(2)} at list price. Saved ${file}`)
