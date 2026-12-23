// The table and every decision that needs no engine. To change a gear, edit GEARS.

import type { Gear, Last, Seen, ShownPause } from '../types'

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export const GEARS: Record<Gear, { effort: Effort; color: string; what: string }> = {
  plan: { effort: 'high', color: 'planMode', what: 'architecture and planning' },
  debug: { effort: 'high', color: 'warning', what: 'bugs with an unknown cause' },
  review: { effort: 'low', color: 'suggestion', what: 'checking existing code' },
  code: { effort: 'medium', color: 'success', what: 'everything else' },
  parallel: { effort: 'medium', color: 'claude', what: 'independent pieces, built by Sonnet agents at medium' },
}

/**
 * The first version of each family that keeps its cache when the effort changes.
 * Older ones, and names not listed here, pay for the whole chat again on each
 * change, so autogear leaves them alone.
 */
const KEEPS_CACHE: Record<string, [major: number, minor: number]> = {
  opus: [5, 5],
  sonnet: [5, 5],
  haiku: [5, 5],
  fable: [5, 1],
}

const isLabel = (word: string): word is Gear | 'same' => word === 'same' || Object.hasOwn(GEARS, word)

/** The first label in the reply, or null when it holds none. */
export function parseLabel(reply: string): Gear | 'same' | null {
  const words: string[] = reply.toLowerCase().match(/[a-z]+/g) ?? []

  return words.find(isLabel) ?? null
}

/** Who started a turn: a person, a slash command, or the engine itself. */
export function sourceOf(text: string): 'person' | 'command' | 'notice' {
  if (/^\s*<command-(message|name)>/.test(text)) return 'command'
  if (text.trim() === '' || /^\s*<task-notification>/.test(text)) return 'notice'

  return 'person'
}

/** Slash commands, skills and "ultrathink" set the effort of their own turn. */
export function bringsOwnEffort(text: string): boolean {
  return sourceOf(text) === 'command' || /\bultrathink\b/i.test(text)
}

/**
 * Whether to shift this request, and whether the person changed /effort.
 *
 * The level also moves for reasons that are not the person: /model brings the
 * level saved for that model, and a skill can set its own for one turn.
 */
export function judge(
  seen: Seen,
  step: { model: string; effort?: unknown },
  hasOwnEffort: boolean,
  index: number,
): { seen: Seen; shift: boolean; userChanged: boolean } {
  const { model, effort } = step

  if (hasOwnEffort || typeof effort !== 'string') return { seen, shift: false, userChanged: false }
  if (seen === null || seen.model !== model) {
    return { seen: { model, effort }, shift: true, userChanged: false }
  }
  if (seen.effort === effort) return { seen, shift: true, userChanged: false }

  return { seen, shift: false, userChanged: index === 0 }
}

const MODEL = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2})(?!\d))?/

/** Whether this model keeps the cache of a chat when the effort changes. */
export function keepsCache(id: string): boolean {
  const [, family = '', major = 0, minor = 0] = MODEL.exec(id) ?? []
  const since = KEEPS_CACHE[family]
  if (since === undefined) return false

  return Number(major) > since[0] || (Number(major) === since[0] && Number(minor) >= since[1])
}

/** claude-opus-5-6 as Opus 5.6; an id of another shape as it is. */
export function modelName(id: string): string {
  const [, family, major, minor] = MODEL.exec(id) ?? []
  if (family === undefined) return id

  return `${family[0]!.toUpperCase()}${family.slice(1)} ${major}${minor === undefined ? '' : `.${minor}`}`
}

/** The line under the prompt; undefined shows nothing. */
export function statusText(gear: Gear | null, model: string, pause: ShownPause): string | undefined {
  if (pause === 'off') return undefined
  if (pause === 'model') return `⚙ autogear paused on ${modelName(model)}`
  if (pause !== null) return '⚙ autogear paused'

  return gear === null ? undefined : `⚙ ${gear} · ${modelName(model)} · ${GEARS[gear].effort}`
}

/** The agents running now, counted by what they run on. */
export function agentsText(agents: readonly { model: string; effort?: string }[]): string {
  const counts = new Map<string, number>()
  for (const { model, effort } of agents) {
    const on = effort === undefined ? modelName(model) : `${modelName(model)} · ${effort}`
    counts.set(on, (counts.get(on) ?? 0) + 1)
  }

  return [...counts].map(([on, n]) => `${n} agent${n === 1 ? '' : 's'} · ${on}`).join('  +  ')
}

/** The line in the chat when something moved, or null when nothing did. */
export function changeText(last: Last, gear: Gear, model: string): string | null {
  const { effort } = GEARS[gear]
  const isSameEffort = last.effort === effort
  if (isSameEffort && (last.gear === gear || last.gear === null)) return null

  const from = last.gear === null || last.gear === gear ? '' : `${last.gear} → `

  return `⚙ ${from}${gear} · ${modelName(model)} · effort ${isSameEffort ? '' : `${last.effort} → `}${effort}`
}

/** What /autogear prints. */
export function cardText(gear: Gear, pause: ShownPause, model: string): string {
  const why = {
    off: 'autogear is off for this session. Start it again with /autogear on.',
    effort: 'autogear is paused because you changed the effort. Start it again with /autogear on.',
    env: 'autogear is paused because CLAUDE_CODE_EFFORT_LEVEL is set. Remove it and start a new session.',
    model: `autogear is paused on ${modelName(model)}, which would pay for the whole chat again on each change of effort.`,
  }
  const rows = (Object.keys(GEARS) as Gear[]).map(name => {
    const mark = pause === null && name === gear ? '▸' : ' '

    return `${mark} ${name.padEnd(9)}${GEARS[name].effort.padEnd(8)}${GEARS[name].what}`
  })

  return [
    pause === null ? 'autogear is on.' : why[pause],
    '',
    ...rows,
    '',
    '/autogear off stops it for this session. /autogear on starts it.',
  ].join('\n')
}
