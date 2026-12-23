import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Car, Gear, Pause, View } from '../types'
import { GEARS, agentsText, cardText, changeText, judge, sourceOf, statusText } from './gears'
import { SPLIT, labelMessage } from './label'

const START: Car = { gear: 'code', pause: null, seen: null, last: null }
const NOTHING: View = { gear: null, model: '', pause: null, agents: [] }
const car = atom({ plugin: 'autogear', key: 'car' } as const, START)
const view = atom({ plugin: 'autogear', key: 'view' } as const, NOTHING)

async function show($: EngineInterface, gear: Gear | null, model: string, pause: Pause) {
  await update($, view, (now): View => ({ ...now, gear, model, pause }))
}

/** Labels a person's message and moves the gear. Answers the new gear, or null when it stays. */
async function shiftFor($: EngineInterface, text: string): Promise<Gear | null> {
  const { gear, pause } = await read($, car)
  if (pause !== null) return null

  const label = await labelMessage($, text, gear)
  if (label === 'same') return null

  const next = label ?? 'code'
  await update($, car, (now): Car => ({ ...now, gear: next }))

  return next
}

export const register: Register = on => {
  let isCommand = false
  let labelled: string | null = null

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

  // /clear starts a new conversation in the same session.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') {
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

    return { text: cardText(now.gear, now.pause) }
  })

  // A person's message: find its gear before it goes out. One typed while Claude
  // works joins the running turn; if it starts its own turn later, turn.start labels it.
  on('prompt.submit', async ($, e, next) => {
    const isOwnTurn = e.command === undefined && e.isMeta !== true && e.turnId === undefined
    if (!isOwnTurn || sourceOf(e.text) !== 'person') return next(e)

    labelled = e.text
    const gear = await shiftFor($, e.text)

    return next(gear === 'parallel' ? { ...e, context: [...(e.context ?? []), SPLIT] } : e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)

    const source = sourceOf(e.text)
    isCommand = source === 'command'
    if (source === 'person' && labelled !== e.text) await shiftFor($, e.text)
    labelled = null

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

    const { seen, shift, userChanged } = judge(now.seen, e, isCommand, e.index)
    const pause: Pause = userChanged ? 'effort' : null
    if (e.index === 0) await show($, shift ? now.gear : null, e.model, pause)
    if (userChanged) {
      await update($, car, (was): Car => ({ ...was, pause }))
      $.ui.toast('You changed the effort, so autogear is paused. /autogear on starts it again.')
    }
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
    const helpers = agentsText(agents)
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
