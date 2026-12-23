// Runs one headless Claude Code session, message by message, and reports what was sent.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

export const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '')
const OBSERVER = join(ROOT, 'evals/observer')

export async function runSession({
  messages,
  model = 'opus',
  effort = 'medium',
  plugins = [ROOT],
  args = [],
  env = {},
  cwd = mkdtempSync(join(tmpdir(), 'autogear-')),
  budget = 1,
  timeoutMs = 240_000,
  stopWhen = () => false,
  interrupt = null, // { text, after }: a second message, sent `after` ms into the first turn.
}) {
  const log = join(mkdtempSync(join(tmpdir(), 'autogear-log-')), 'debug.log')
  const { CLAUDE_EFFORT, CLAUDE_CODE_EFFORT_LEVEL, ...clean } = process.env
  const child = spawn(
    'claude',
    [
      '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
      '--model', model, ...(effort ? ['--effort', effort] : []),
      ...[...plugins, OBSERVER].flatMap(dir => ['--plugin-dir', dir]),
      '--setting-sources', 'project', '--strict-mcp-config',
      '--debug-file', log, '--max-budget-usd', String(budget), ...args,
    ],
    { cwd, env: { ...clean, ...env }, stdio: ['pipe', 'pipe', 'ignore'] },
  )
  const timer = setTimeout(() => child.kill(), timeoutMs)
  const closed = new Promise(done => child.on('close', done))
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  const observed = () =>
    readFileSync(log, 'utf8').split('\n').filter(l => l.includes('OBSERVED '))
      .map(l => JSON.parse(l.slice(l.indexOf('OBSERVED ') + 9)))
  const send = text =>
    child.stdin.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: text } })}\n`)
  const turns = []
  const agents = []
  const tools = [] // Names of the tools the main chat used.
  let last = {}
  let spent = 0

  for (const message of messages) {
    const started = Date.now()
    const before = turns.reduce((n, t) => n + t.steps.length, 0)
    send(message)
    if (interrupt && turns.length === 0) setTimeout(send, interrupt.after, interrupt.text)
    let result
    while (!result) {
      const { value, done } = await lines.next()
      if (done) break
      const event = JSON.parse(value)
      for (const block of event.message?.content ?? []) {
        if (block.type !== 'tool_use') continue
        if (!event.parent_tool_use_id) tools.push(block.name)
        if (block.name === 'Agent') agents.push(block.input)
      }
      if (event.type === 'result') result = event
      else if (stopWhen({ agents, tools, steps: observed() })) {
        child.kill()
        break
      }
    }
    if (!result) break
    await new Promise(done => setTimeout(done, 300))
    turns.push({
      message, text: result.result, ms: Date.now() - started - 300,
      cost: result.total_cost_usd - spent, steps: observed().slice(before),
    })
    spent = result.total_cost_usd
    last = result
  }
  child.stdin.end()
  // Background agents can work on after the first answer. Only the last result has the full cost.
  for (let next = await lines.next(); !next.done; next = await lines.next()) {
    if (!next.value.startsWith('{"type":"result"')) continue
    try { last = JSON.parse(next.value) } catch { break } // Cut off when the session was stopped.
    spent = last.total_cost_usd
  }
  await closed
  clearTimeout(timer)

  return { turns, agents, cost: spent, models: last.modelUsage ?? {}, sessionId: last.session_id, steps: observed(), log, cwd }
}

/** Runs jobs a few at a time, keeping their order. */
export async function pool(size, jobs) {
  const out = []
  const queue = jobs.map((job, i) => [i, job])
  await Promise.all(Array.from({ length: size }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) out[next[0]] = await next[1]()
  }))

  return out
}
