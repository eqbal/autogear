// Live checks against the real service. Usage: node evals/live.mjs [name ...]
// The whole set costs roughly $1 at list price.
import { cpSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { ROOT, pool, runSession } from './session.mjs'

const DEBUG = 'Uploads fail at random and I have no idea why. No files here: just name the first thing you would check, in one sentence.'
const PLAN = 'How should we structure a payments service so new providers are easy to add? No files here, answer in one sentence.'
const REVIEW = 'Review this code: `const total = items.reduce((a, b) => a + b.price)`. One sentence.'
const CODE = 'Rename the variable x to count in: `let x = 1`. Reply with the code only.'

const main = run => run.steps.filter(s => s.agent === null)
const efforts = run => run.turns.map(t => t.steps.find(s => s.agent === null)?.effort ?? null)
// Each request reads everything the one before it read or wrote.
const keptCache = run => main(run).every((s, i, all) => i === 0 || s.read >= all[i - 1].read + all[i - 1].write - 50)
const same = (got, want) => [JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`]

const CHECKS = {
  'each gear sends its effort, on the same model, and keeps the cache': async () => {
    const run = await runSession({ messages: [CODE, DEBUG, PLAN, REVIEW, 'ok, continue'] })
    const [ok, why] = same(efforts(run), ['medium', 'high', 'high', 'low', 'low'])
    const steps = main(run)
    const oneModel = new Set(steps.map(s => s.model)).size === 1
    return [ok && keptCache(run) && oneModel, `${why}; cache ${steps.map(s => `${s.read}+${s.write}`).join(' ')}`, run]
  },
  'main chat on Sonnet': async () => {
    const run = await runSession({ model: 'sonnet', messages: [DEBUG, REVIEW] })
    const [ok, why] = same(efforts(run), ['high', 'low'])
    return [ok && keptCache(run) && main(run).every(s => s.model.includes('sonnet')), why, run]
  },
  'main chat on Haiku': async () => {
    const run = await runSession({ model: 'haiku', messages: [DEBUG, REVIEW] })
    const [ok, why] = same(efforts(run), ['high', 'low'])
    return [ok && keptCache(run), why, run]
  },
  'session at xhigh shifts down for code': async () => {
    const run = await runSession({ effort: 'xhigh', messages: [CODE] })
    return [...same(efforts(run), ['medium']), run]
  },
  '/effort pauses': async () => {
    const run = await runSession({ messages: [CODE, '/effort high', REVIEW, CODE] })
    return [...same(efforts(run), ['medium', null, 'high', 'high']), run]
  },
  '/effort to the level the session is at pauses too': async () => {
    const run = await runSession({ messages: [DEBUG, '/effort medium', DEBUG] })
    return [...same(efforts(run), ['high', null, 'medium']), run]
  },
  '/effort before the first message is kept': async () => {
    const run = await runSession({ messages: ['/effort max', CODE] })
    return [...same(efforts(run), [null, 'max']), run]
  },
  'an older model is left alone': async () => {
    const run = await runSession({ model: 'claude-sonnet-4-6', messages: [DEBUG] })
    return [...same(efforts(run), ['medium']), run]
  },
  '/model does not pause': async () => {
    const run = await runSession({ messages: [CODE, '/model sonnet', REVIEW] })
    return [...same(efforts(run), ['medium', null, 'low']), run]
  },
  'a skill keeps its own effort, then shifting goes on': async () => {
    const run = await runSession({ messages: [DEBUG, '/observer:quiet', 'ok, continue'] })
    return [...same(efforts(run), ['high', 'low', 'high']), run]
  },
  'the effort variable wins': async () => {
    const run = await runSession({ effort: null, env: { CLAUDE_CODE_EFFORT_LEVEL: 'low' }, messages: [DEBUG] })
    return [...same(efforts(run), ['low']), run]
  },
  '/autogear off and on': async () => {
    const run = await runSession({ messages: ['/autogear off', DEBUG, '/autogear on', DEBUG] })
    const [ok, why] = same(efforts(run), [null, 'medium', null, 'high'])
    return [ok && run.turns[0].text.includes('off for this session'), why, run]
  },
  'plan mode': async () => {
    const run = await runSession({ args: ['--permission-mode', 'plan'], messages: [PLAN] })
    return [...same(efforts(run).slice(0, 1), ['high']), run]
  },
  'compact keeps shifting': async () => {
    const run = await runSession({ messages: [CODE, '/compact', DEBUG] })
    const got = efforts(run)
    return [got[0] === 'medium' && got[2] === 'high', JSON.stringify(got), run]
  },
  'resume keeps shifting': async () => {
    const first = await runSession({ messages: [DEBUG] })
    const run = await runSession({ cwd: first.cwd, args: ['--resume', first.sessionId], messages: [REVIEW] })
    return [...same(efforts(run), ['low']), run]
  },
  'Haiku out of reach means medium': async () => {
    const run = await runSession({ env: { ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-no-such-model' }, messages: [DEBUG] })
    return [...same(efforts(run), ['medium']), run]
  },
  'a message sent while Claude works never shifts a running turn': async () => {
    const run = await runSession({
      args: ['--allowedTools', 'Bash(sleep:*)'],
      messages: ['Run `sleep 6` with Bash in the foreground, then reply done.'],
      interrupt: { after: 5000, text: DEBUG },
    })
    const steps = main(run)
    const isSteady = steps.every((s, i) => s.index === 0 || s.effort === steps[i - 1].effort)
    return [steps.length > 1 && steps[0].effort === 'medium' && isSteady, JSON.stringify(steps.map(s => [s.index, s.effort])), run]
  },
  'works from a path with spaces': async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'auto gear ')), 'my plugin')
    for (const part of ['.claude-plugin', 'hooks', 'types', 'agents']) cpSync(join(ROOT, part), join(dir, part), { recursive: true })
    const run = await runSession({ plugins: [dir], messages: [DEBUG] })
    return [...same(efforts(run), ['high']), run]
  },
}

const wanted = process.argv.slice(2)
const names = Object.keys(CHECKS).filter(n => wanted.length === 0 || wanted.some(w => n.includes(w)))
let failed = 0
let cost = 0
await pool(5, names.map(name => async () => {
  const [ok, why, run] = await CHECKS[name]().catch(error => [false, String(error)])
  cost += run?.cost ?? 0
  if (!ok) failed += 1
  console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok ? '' : `\n      ${why}\n      ${run?.log ?? ''}`}`)
}))
console.log(`\n${names.length - failed} of ${names.length} passed, $${cost.toFixed(2)} at list price`)
process.exit(failed ? 1 : 0)
