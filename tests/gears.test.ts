import { describe, expect, test } from 'claude-code/testing'

import {
  GEARS,
  agentsText,
  changeText,
  judge,
  keepsCache,
  modelName,
  parseLabel,
  sourceOf,
  statusText,
} from '../hooks/gears'

describe('the table', () => {
  test('has the five gears at their levels', () => {
    expect(GEARS.plan.effort).toBe('high')
    expect(GEARS.debug.effort).toBe('high')
    expect(GEARS.review.effort).toBe('low')
    expect(GEARS.code.effort).toBe('medium')
    expect(GEARS.parallel.effort).toBe('medium')
  })
})

describe('parseLabel', () => {
  test('reads a label in any dress', () => {
    expect(parseLabel('debug')).toBe('debug')
    expect(parseLabel('Debug.')).toBe('debug')
    expect(parseLabel('same\n')).toBe('same')
    expect(parseLabel('**review**')).toBe('review')
    expect(parseLabel('The label is plan, not code')).toBe('plan')
  })

  test('gives null for anything else', () => {
    expect(parseLabel('bananas')).toBe(null)
    expect(parseLabel('')).toBe(null)
    expect(parseLabel('barcode')).toBe(null)
    expect(parseLabel('constructor')).toBe(null)
  })
})

describe('sourceOf', () => {
  test('tells a person from the engine', () => {
    expect(sourceOf('<command-message>x</command-message>')).toBe('command')
    expect(sourceOf('<command-name>/x</command-name>')).toBe('command')
    expect(sourceOf('<task-notification>\n<task-id>1')).toBe('notice')
    expect(sourceOf('')).toBe('notice')
    expect(sourceOf('<div> is broken')).toBe('person')
    expect(sourceOf('why does <command-name> show up?')).toBe('person')
  })
})

describe('judge', () => {
  const opus = { model: 'opus', effort: 'medium' }

  test('the first step is remembered and shifted', () => {
    expect(judge(null, opus, false, 0)).toEqual({ seen: opus, shift: true, userChanged: false })
  })

  test('a new level on the same model is the person', () => {
    expect(judge(opus, { model: 'opus', effort: 'xhigh' }, false, 0)).toEqual({
      seen: opus,
      shift: false,
      userChanged: true,
    })
  })

  test('a new level with a new model is not the person', () => {
    const sonnet = { model: 'sonnet', effort: 'high' }
    expect(judge(opus, sonnet, false, 0)).toEqual({ seen: sonnet, shift: true, userChanged: false })
  })

  test('a skill keeps its own level', () => {
    expect(judge(opus, { model: 'opus', effort: 'low' }, true, 0)).toEqual({
      seen: opus,
      shift: false,
      userChanged: false,
    })
  })

  test('a level that changes inside a turn is left alone', () => {
    expect(judge(opus, { model: 'opus', effort: 'low' }, false, 2)).toEqual({
      seen: opus,
      shift: false,
      userChanged: false,
    })
  })

  test('a slash command never shifts and never becomes the normal level', () => {
    expect(judge(null, { model: 'opus', effort: 'low' }, true, 0)).toEqual({
      seen: null,
      shift: false,
      userChanged: false,
    })
    expect(judge(opus, opus, true, 0).shift).toBe(false)
  })

  test('a model without effort is left alone', () => {
    expect(judge(null, { model: 'old' }, false, 0)).toEqual({
      seen: null,
      shift: false,
      userChanged: false,
    })
  })
})

describe('what the person sees', () => {
  const opus = 'claude-opus-5-6'

  test('model names are readable', () => {
    expect(modelName('claude-opus-5-6')).toBe('Opus 5.6')
    expect(modelName('claude-sonnet-5-6[1m]')).toBe('Sonnet 5.6')
    expect(modelName('claude-haiku-6')).toBe('Haiku 6')
    expect(modelName('claude-haiku-5-5-20261001')).toBe('Haiku 5.5')
    expect(modelName('claude-opus-6-20270101')).toBe('Opus 6')
    expect(modelName('my-gateway/model')).toBe('my-gateway/model')
  })

  test('only models that keep their cache are shifted', () => {
    for (const id of ['claude-opus-5-5', 'claude-opus-5-6[1m]', 'claude-sonnet-5-5', 'claude-haiku-5-5-20261001', 'claude-fable-5-1', 'claude-opus-6', 'claude-opus-5-10']) {
      expect([id, keepsCache(id)]).toEqual([id, true])
    }
    for (const id of ['claude-opus-5', 'claude-opus-4-8', 'claude-sonnet-5', 'claude-sonnet-4-6', 'claude-haiku-4-5-20251001', 'claude-fable-5', 'claude-opus-4-20250514', 'my-gateway/model', '']) {
      expect([id, keepsCache(id)]).toEqual([id, false])
    }
  })

  test('the status line has gear, model and effort', () => {
    expect(statusText('debug', opus, null)).toBe('⚙ debug · Opus 5.6 · high')
    expect(statusText('code', opus, 'effort')).toBe('⚙ autogear paused')
    expect(statusText('code', opus, 'env')).toBe('⚙ autogear paused')
    expect(statusText(null, 'claude-opus-5', 'model')).toBe('⚙ autogear paused on Opus 5')
    expect(statusText('code', opus, 'off')).toBe(undefined)
    expect(statusText(null, opus, null)).toBe(undefined)
  })

  test('running agents are counted by model and effort', () => {
    const sonnet = { model: 'claude-sonnet-5-6', effort: 'medium' }
    expect(agentsText([])).toBe('')
    expect(agentsText([sonnet])).toBe('1 agent · Sonnet 5.6 · medium')
    expect(agentsText([sonnet, sonnet, { model: 'claude-haiku-5-5' }])).toBe(
      '2 agents · Sonnet 5.6 · medium  +  1 agent · Haiku 5.5',
    )
  })

  test('a change says what moved, and only what moved', () => {
    const code = { gear: 'code', effort: 'medium' } as const
    expect(changeText(code, 'debug', opus)).toBe('⚙ code → debug · Opus 5.6 · effort medium → high')
    expect(changeText({ gear: 'debug', effort: 'high' }, 'plan', opus)).toBe('⚙ debug → plan · Opus 5.6 · effort high')
    expect(changeText({ gear: null, effort: 'xhigh' }, 'code', opus)).toBe('⚙ code · Opus 5.6 · effort xhigh → medium')
    expect(changeText({ gear: null, effort: 'medium' }, 'code', opus)).toBe(null)
    expect(changeText(code, 'code', opus)).toBe(null)
  })
})
