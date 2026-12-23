import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Car, Gear, ShownPause, View } from '../types'
import {
  GEARS,
  agentsText,
  bringsOwnEffort,
  cardText,
  changeText,
  judge,
  keepsCache,
  sourceOf,
  statusText,
} from './gears'
import { SPLIT, labelMessage } from './label'

const START: Car = { gear: 'code', pause: null, seen: null, last: null }
const NOTHING: View = { gear: null, model: '', pause: null, agents: [] }
const car = atom({ plugin: 'autogear', key: 'car' } as const, START)
const view = atom({ plugin: 'autogear', key: 'view' } as const, NOTHING)

const LEVEL = /^(low|medium|high|xhigh|max|auto)$/i

async function show($: EngineInterface, gear: Gear | null, model: string, pause: ShownPause) {
  await update($, view, (now): View => ({ ...now, gear, model, pause }))
}

/** The person chose an effort, so autogear steps aside until /autogear on. */
async function giveWay($: EngineInterface, model: string) {
  await update($, car, (now): Car => ({ ...now, pause: 'effort' }))
  await show($, null, model, 'effort')
  $.ui.toast('You changed the effort, so autogear is paused. /autogear on starts it again.')
}

/** Labels a person's message and moves the gear. Answers the new gear, or null when it stays. */
async function shiftFor($: EngineInterface, text: string, canSplit: boolean): Promise<Gear | null> {
  const { gear, pause } = await read($, car)
  if (pause !== null || !keepsCache(await $.session.model())) return null

  const label = await labelMessage($, text, gear)
  if (label === 'same') return null

  const next = label === null || (label === 'parallel' && !canSplit) ? 'code' : label
  await update($, car, (now): Car => ({ ...now, gear: next }))

  return next
}

export const register: Register = on => {
  let hasOwnEffort = false
  let handled: string | null = null // The last text prompt.submit dealt with, for turn.start.

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'autogear',
      description: 'Show the current gear, or turn autogear on or off',
      argumentHint: '[on|off]',
    })
    if (await $.env.get('CLAUDE_CODE_EFFORT_LEVEL')) {
      await update($, car, (now): Car => ({ ...now, pause: 'env' }))
      await show($, null, '', 'env')
    }

    return next(e)
  })

  // /clear and /resume move to another conversation in the same session.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear' || e.reason === 'resume') {
      const { pause } = await read($, car)
      await update($, car, (now): Car => ({ ...now, gear: 'code', last: null }))
      await show($, null, '', pause)
    }

    return next(e)
  })

  on('command.run', { command: 'autogear' }, async ($, e) => {
    const word = e.args.trim().toLowerCase()
    const { pause } = await read($, car)

    if (pause !== 'env' && (word === 'off' || word === 'on')) {
      const isOff = word === 'off'
      await update($, car, (now): Car => ({ ...now, pause: isOff ? 'off' : null, seen: null, last: null }))
      await show($, null, '', isOff ? 'off' : null)
    }
    const now = await read($, car)
    const model = await $.session.model()

    return { text: cardText(now.gear, now.pause ?? (keepsCache(model) ? null : 'model'), model) }
  })

  // Choosing the level the session is already at changes nothing that turn.step could see.
  on('command.run', { command: 'effort' }, async ($, e, next) => {
    const result = await next(e)
    if (LEVEL.test(e.args.trim()) && (await read($, car)).pause === null) await giveWay($, '')

    return result
  })

  // A person's message: find its gear before it goes out. One typed while Claude
  // works joins the running turn; if it starts its own turn later, turn.start labels it.
  on('prompt.submit', async ($, e, next) => {
    const isOwnTurn = e.turnId === undefined
    const isPerson = e.command === undefined && e.isMeta !== true && sourceOf(e.text) === 'person'
    if (isOwnTurn || !isPerson) handled = e.text
    if (!isOwnTurn || !isPerson) return next(e)

    const gear = await shiftFor($, e.text, true)

    return next(gear === 'parallel' ? { ...e, context: [...(e.context ?? []), SPLIT] } : e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)

    hasOwnEffort = bringsOwnEffort(e.text)
    // The note on splitting can only travel with prompt.submit, so parallel is out here.
    if (sourceOf(e.text) === 'person' && handled !== e.text) await shiftFor($, e.text, false)
    handled = null

    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    const { agentId } = e
    if (agentId !== undefined) {
      if (e.index === 0) {
        const agent = { id: agentId, model: e.model, ...(e.effort === undefined ? {} : { effort: String(e.effort) }) }
        await update($, view, (now): View => ({
          ...now,
          agents: [...now.agents.filter(one => one.id !== agentId), agent],
        }))
      }

      return yield* next(e)
    }

    const now = await read($, car)
    if (now.pause !== null) return yield* next(e)
    if (!keepsCache(e.model)) {
      if (e.index === 0) await show($, null, e.model, 'model')

      return yield* next(e)
    }

    const { seen, shift, userChanged } = judge(now.seen, e, hasOwnEffort, e.index)
    if (userChanged) await giveWay($, e.model)
    else if (e.index === 0) await show($, shift ? now.gear : null, e.model, null)
    if (!shift) return yield* next(e)

    // Every request of the main chat goes out at the gear's effort.
    const { effort } = GEARS[now.gear]
    const change = changeText(now.last ?? { gear: null, effort: String(e.effort) }, now.gear, e.model)
    if (change !== null) {
      await $.session.append({
        message: {
          type: 'system',
          name: 'autogear.shift',
          content: [{ type: 'text', text: change }],
          data: { gear: now.gear },
        },
      })
    }
    await update($, car, (was): Car => ({ ...was, seen, last: { gear: now.gear, effort } }))

    return yield* next({ ...e, effort })
  })

  on('turn.complete', async ($, e, next) => {
    const { agentId } = e
    if (agentId !== undefined) {
      await update($, view, (now): View => ({ ...now, agents: now.agents.filter(one => one.id !== agentId) }))
    }

    return next(e)
  })

  // The line in the chat where a gear changed. Claude never reads it.
  on('ui.render', { plugin: 'autogear', component: 'shift' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    const { text, data } = e.props

    return <Text color={data === undefined ? 'inactive' : GEARS[data.gear].color}>{text}</Text>
  })

  // One row under the prompt, below the person's own status line if they have one.
  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const { gear, model, pause, agents } = await read($, view)
    const main = statusText(gear, model, pause)
    const helpers = pause === 'off' ? '' : agentsText(agents)
    if (main === undefined && helpers === '') return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const color = gear === null || pause !== null ? undefined : GEARS[gear].color

    return (
      <Box flexDirection="column">
        {await next(e)}
        <Box gap={2}>
          {main !== undefined && <Text {...(color === undefined ? { dimColor: true } : { color })}>{main}</Text>}
          {helpers !== '' && <Text color={GEARS.parallel.color}>⇉ {helpers}</Text>}
        </Box>
      </Box>
    )
  })
}
