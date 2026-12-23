import { describe, expect, mock, test } from 'claude-code/testing'

import { trimMessage } from '../hooks/label'

type Step = { model: string; effort?: string; agentId?: string; index?: number }

/** A session whose engine is played by the test: `reply` is what Haiku says. */
function session($: any, on: any, setup: { reply?: string | null; env?: Record<string, string> } = {}) {
  const seen = {
    reply: setup.reply === undefined ? 'code' : setup.reply,
    sent: [] as any[],
    asked: [] as any[],
    model: 'claude-opus-5-6',
    contexts: [] as string[],
    toasts: [] as string[],
    rows: [] as { type: string; name?: string; text: string }[],
  }
  const clock = mock.clock(on)
  mock.env(on, setup.env ?? {})
  on('command.run', { command: 'effort' }, () => ({ text: 'Set' }))
  on('command.register', () => ({ value: { command: 'autogear' } }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.end', (_: any, e: any) => ({ sessionId: e.sessionId }))
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }))
  on('prompt.submit', (_: any, e: any) => {
    seen.contexts.push(...(e.context ?? []))
    return { text: e.text, context: e.context }
  })
  on('session.model', () => ({ value: seen.model }))
  on('ui.toast', (_: any, e: any) => {
    seen.toasts.push(e.text)
    return { value: undefined }
  })
  on('turn.complete', () => ({ text: '' }))
  on('session.append', (_: any, e: any, next: any) => {
    seen.rows.push({ type: e.message.type, name: e.message.name, text: e.message.content.map((b: any) => b.text).join('') })
    return next(e)
  })
  on('model.complete', async (_: any, e: any) => {
    seen.asked.push(e)
    if (seen.reply === 'HANG') await new Promise(() => {})
    if (seen.reply === 'THROW') throw new Error('no such model')
    return {
      value:
        seen.reply === null
          ? { isAnswered: false, reason: 'aborted' }
          : { isAnswered: true, text: seen.reply, usage: {} },
    }
  })
  on('turn.step', async function* (_: any, e: any) {
    seen.sent.push(e)
    return { turnId: e.turnId, index: e.index, answer: 'ok', toolUses: [], stopReason: 'end_turn', usage: null }
  })

  let turn = 0
  const step = async (one: Step) => {
    const stream = $.turn.step({ turnId: `t${turn}`, index: 0, messageCount: 1, ...one })
    for await (const _ of stream) void _
    return seen.sent[seen.sent.length - 1]
  }

  return {
    seen,
    step,
    clock,
    // Every surface must be able to draw the row, so each read draws all four.
    shown: async () => {
      let text = ''
      for (const surface of ['desktop', 'vscode', 'mobile', 'terminal'] as const) {
        const ui = await $.ui.mount({
          plugin: 'autogear', surface, component: 'StatusLine',
          props: { text: null, isManaged: false, isWorking: false, maxRows: 5, columns: 100 },
        })
        text = (await ui.findAll({ type: 'Text' })).map((one: any) => one.text).filter((t: string) => /[⚙⇉]/.test(t)).join('  ')
        await ui.unmount()
      }
      return text
    },
    notices: () => seen.rows.filter(row => row.type === 'system').map(row => row.text),
    briefs: () => seen.contexts,
    run: async (args: string) =>
      (await $.command.run({
        command: 'autogear',
        args,
        origin: { kind: 'composer' },
        presentation: { isFullscreen: false, columns: 80 },
      })).text as string,
    effort: (args: string) =>
      $.command.run({ command: 'effort', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } }),
    start: () => $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true }),
    say: async (text: string, one: Step = { model: 'claude-opus-5-6', effort: 'medium' }) => {
      turn += 1
      seen.model = one.model
      const command = text.startsWith('<command') ? { name: 'x', args: '' } : undefined
      await $.prompt.submit({ text, wait: false, origin: { kind: 'composer' }, ...(command && { command }) } as any)
      await $.turn.start({ text, turnId: `t${turn}` })
      return step(one)
    },
  }
}

describe('shifting', () => {
  test('each label sets its effort and never the model', async ($, on) => {
    const s = session($, on)
    await s.start()
    for (const [reply, effort] of [['plan', 'high'], ['debug', 'high'], ['review', 'low'], ['code', 'medium'], ['parallel', 'medium']]) {
      s.seen.reply = reply!
      const sent = await s.say('a message')
      expect(sent.effort).toBe(effort)
      expect(sent.model).toBe('claude-opus-5-6')
    }
  })

  test('a follow-up keeps the gear', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes, no idea why')
    s.seen.reply = 'same'
    expect((await s.say('yes, continue')).effort).toBe('high')
  })

  test('every step of the turn has the gear', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes')
    expect((await s.step({ model: 'claude-opus-5-6', effort: 'medium', index: 3 })).effort).toBe('high')
  })

  test('no usable label means the code gear', async ($, on) => {
    const s = session($, on, { reply: 'plan' })
    await s.start()
    await s.say('design it')
    for (const reply of [null, 'bananas', '']) {
      s.seen.reply = reply
      expect((await s.say('a message')).effort).toBe('medium')
    }
  })

  test('works from a session at xhigh', async ($, on) => {
    const s = session($, on, { reply: 'code' })
    await s.start()
    const at = { model: 'claude-opus-5-6', effort: 'xhigh' }
    expect((await s.say('add a button', at)).effort).toBe('medium')
    expect((await s.say('add another', at)).effort).toBe('medium')
    expect(s.seen.toasts.length).toBe(0)
  })
})

describe('what is left alone', () => {
  test('subagents', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes')
    await $.turn.start({ text: 'you are a helper', turnId: 'a', agentId: 'a1' })
    expect((await s.step({ model: 'claude-sonnet-5-6', effort: 'medium', agentId: 'a1' })).effort).toBe('medium')
    expect(s.seen.asked.length).toBe(1)
  })

  test('slash commands, and a skill with its own effort', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes')
    const text = '<command-message>x</command-message>\n<command-name>/x</command-name>'
    expect((await s.say(text, { model: 'claude-opus-5-6', effort: 'low' })).effort).toBe('low')
    expect(s.seen.asked.length).toBe(1)
    expect(s.seen.toasts.length).toBe(0)
    s.seen.reply = 'same'
    expect((await s.say('go on')).effort).toBe('high')
  })

  test('a finished background agent keeps the gear without a label call', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes')
    expect((await s.say('<task-notification>\n<task-id>1</task-id>')).effort).toBe('high')
    expect(s.seen.asked.length).toBe(1)
  })

  test('a model without effort', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    expect((await s.say('it crashes', { model: 'claude-haiku-4-5' })).effort).toBe(undefined)
    expect(s.notices()).toEqual([])
  })

  test('an older model, which would pay for the whole chat again on each change', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    const old = { model: 'claude-opus-5', effort: 'medium' }
    expect((await s.say('it crashes', old)).effort).toBe('medium')
    expect(s.seen.asked.length).toBe(0)
    expect(await s.shown()).toBe('⚙ autogear paused on Opus 5')
    s.seen.model = 'claude-opus-5'
    expect(await s.run('')).toContain('Opus 5')
    expect((await s.say('it still crashes')).effort).toBe('high')
    expect(await s.shown()).toBe('⚙ debug · Opus 5.6 · high')
  })

  test('a message with ultrathink, which brings its own effort for one turn', async ($, on) => {
    const s = session($, on, { reply: 'code' })
    await s.start()
    const raised = { model: 'claude-opus-5-6', effort: 'xhigh' }
    expect((await s.say('first message, ultrathink', raised)).effort).toBe('xhigh')
    expect((await s.say('add a button')).effort).toBe('medium')
    expect((await s.say('Ultrathink about this one', raised)).effort).toBe('xhigh')
    expect((await s.say('add another')).effort).toBe('medium')
    expect(s.seen.toasts.length).toBe(0)
  })

  test('a prompt the engine sends for itself', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes')
    s.seen.reply = 'code'
    await $.prompt.submit({ text: 'keep going', wait: false, isMeta: true, origin: { kind: 'composer' } } as any)
    await $.turn.start({ text: 'keep going', turnId: 't9' })
    expect((await s.step({ model: 'claude-opus-5-6', effort: 'medium' })).effort).toBe('high')
    expect(s.seen.asked.length).toBe(1)
  })
})

describe('the person wins', () => {
  test('changing /effort pauses, says so once, and stops the label calls', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes')
    const max = { model: 'claude-opus-5-6', effort: 'max' }
    expect((await s.say('try again', max)).effort).toBe('max')
    expect((await s.say('and again', max)).effort).toBe('max')
    expect(s.seen.toasts.length).toBe(1)
    expect(s.seen.asked.length).toBe(2)
    expect(await s.shown()).toBe('⚙ autogear paused')
  })

  test('typing /effort with a level pauses, even when the session is already at it', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    expect((await s.say('it crashes')).effort).toBe('high')
    await s.effort('medium')
    expect(await s.shown()).toBe('⚙ autogear paused')
    expect((await s.say('it still crashes')).effort).toBe('medium')
    expect(s.seen.toasts.length).toBe(1)
  })

  test('/effort before the first message is kept', async ($, on) => {
    const s = session($, on, { reply: 'code' })
    await s.start()
    await s.effort('max')
    expect((await s.say('add a button', { model: 'claude-opus-5-6', effort: 'max' })).effort).toBe('max')
  })

  test('/effort alone, or while autogear is off, changes nothing', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.effort('')
    expect((await s.say('it crashes')).effort).toBe('high')
    await s.run('off')
    await s.effort('low')
    expect(await s.shown()).toBe('')
    expect(s.seen.toasts.length).toBe(0)
  })

  test('/model bringing its own level does not pause', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes')
    expect((await s.say('still', { model: 'claude-sonnet-5-6', effort: 'low' })).effort).toBe('high')
    expect(s.seen.toasts.length).toBe(0)
  })

  test('CLAUDE_CODE_EFFORT_LEVEL pauses from the start', async ($, on) => {
    const s = session($, on, { reply: 'debug', env: { CLAUDE_CODE_EFFORT_LEVEL: 'low' } })
    await s.start()
    expect((await s.say('it crashes', { model: 'claude-opus-5-6', effort: 'low' })).effort).toBe('low')
    expect(s.seen.asked.length).toBe(0)
  })
})

describe('the label call', () => {
  test('is small, quick, and carries the message as data', async ($, on) => {
    const s = session($, on)
    await s.start()
    await s.say('fix the typo')
    const ask = s.seen.asked[0]
    expect(ask.model).toBe('haiku')
    expect(ask.effort).toBe('low')
    expect(ask.timeoutMs).toBe(2000)
    expect(JSON.stringify(ask.prompt)).toContain('fix the typo')
  })

  test('a long paste is cut to its start and end', () => {
    const cut = trimMessage('A'.repeat(5000) + 'B'.repeat(5000))
    expect(cut.length < 2050).toBe(true)
    expect(cut.startsWith('A'.repeat(1500))).toBe(true)
    expect(cut.endsWith('B'.repeat(500))).toBe(true)
    expect(trimMessage('short')).toBe('short')
  })
})

describe('/autogear', () => {
  test('shows the table and marks the current gear', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes')
    const text = await s.run('')
    for (const word of ['plan', 'debug', 'review', 'code', 'parallel', 'Sonnet']) expect(text).toContain(word)
    expect(/▸ debug/.test(text)).toBe(true)
    expect(/▸ plan/.test(text)).toBe(false)
  })

  test('off stops everything, on starts it again', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes')
    expect(await s.run('off')).toContain('off')
    expect(await s.shown()).toBe('')
    expect((await s.say('it still crashes')).effort).toBe('medium')
    expect(s.seen.asked.length).toBe(1)
    await s.run(' ON ')
    expect((await s.say('it still crashes')).effort).toBe('high')
  })

  test('on after an effort change takes the new effort as normal', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    const max = { model: 'claude-opus-5-6', effort: 'max' }
    await s.start()
    await s.say('it crashes')
    await s.say('again', max)
    expect(await s.run('')).toContain('paused')
    await s.run('on')
    expect((await s.say('again', max)).effort).toBe('high')
    expect(s.seen.toasts.length).toBe(1)
  })

  test('on cannot beat the effort variable, and says so', async ($, on) => {
    const s = session($, on, { reply: 'debug', env: { CLAUDE_CODE_EFFORT_LEVEL: 'low' } })
    await s.start()
    expect(await s.run('on')).toContain('CLAUDE_CODE_EFFORT_LEVEL')
    expect((await s.say('it crashes', { model: 'claude-opus-5-6', effort: 'low' })).effort).toBe('low')
  })

  test('off then on cannot beat the effort variable either', async ($, on) => {
    const s = session($, on, { reply: 'debug', env: { CLAUDE_CODE_EFFORT_LEVEL: 'low' } })
    await s.start()
    await s.run('off')
    await s.run('on')
    expect((await s.say('it crashes', { model: 'claude-opus-5-6', effort: 'low' })).effort).toBe('low')
    expect(s.seen.asked.length).toBe(0)
  })

  test('anything else explains itself', async ($, on) => {
    const s = session($, on)
    await s.start()
    expect(await s.run('nonsense')).toContain('/autogear off')
  })
})

for (const reason of ['clear', 'resume']) {
  test(`/${reason} goes back to the code gear`, async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes')
    await $.session.end({ reason, sessionId: 'x', resume: { id: 'x' } } as any)
    s.seen.reply = 'same'
    expect((await s.say('ok')).effort).toBe('medium')
  })
}

describe('what the person sees', () => {
  const at = { model: 'claude-opus-5-6', effort: 'medium' }

  test('a line in the chat for each change, and none without one', async ($, on) => {
    const s = session($, on, { reply: 'code' })
    await s.start()
    await s.say('add a button', at)
    expect(s.notices()).toEqual([])
    s.seen.reply = 'debug'
    await s.say('it crashes', at)
    await s.say('it still crashes', at)
    s.seen.reply = 'review'
    await s.say('check my diff', at)
    expect(s.notices()).toEqual([
      '⚙ code → debug · Opus 5.6 · effort medium → high',
      '⚙ debug → review · Opus 5.6 · effort high → low',
    ])
    expect(await s.shown()).toBe('⚙ review · Opus 5.6 · low')
  })

  test('the chat line is named, so Claude Code draws it, and coloured', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes', at)
    expect(s.seen.rows[0]!.name).toBe('autogear.shift')
    const drawn = await $.ui.render({
      plugin: 'autogear', surface: 'terminal', component: 'shift', requestId: 'row:1',
      props: { text: 'a change', data: { gear: 'debug' } },
    } as any)
    expect(JSON.stringify(drawn)).toContain('a change')
    expect(JSON.stringify(drawn)).toContain('warning')
  })

  test('a first shift away from the session effort is shown', async ($, on) => {
    const s = session($, on, { reply: 'code' })
    await s.start()
    await s.say('add a button', { model: 'claude-opus-5-6', effort: 'xhigh' })
    expect(s.notices()).toEqual(['⚙ code · Opus 5.6 · effort xhigh → medium'])
  })

  test('a slash command shows no gear, since none is used', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes', at)
    await s.say('<command-name>/x</command-name>', at)
    expect(await s.shown()).toBe('')
  })

  test('agents show with their real model and effort while they run', async ($, on) => {
    const s = session($, on, { reply: 'parallel' })
    await s.start()
    await s.say('build three modules', at)
    for (const agentId of ['a1', 'a2']) await s.step({ model: 'claude-sonnet-5-6', effort: 'medium', agentId })
    expect(await s.shown()).toBe('⚙ parallel · Opus 5.6 · medium  ⇉ 2 agents · Sonnet 5.6 · medium')
    await s.run('off')
    expect(await s.shown()).toBe('')
    await s.run('on')
    expect(await s.shown()).toBe('⇉ 2 agents · Sonnet 5.6 · medium')
    await s.say('go on', at)
    await $.turn.complete({ turnId: 'x', agentId: 'a1', reason: 'answer', text: '', durationMs: 1 } as any)
    expect(await s.shown()).toBe('⚙ parallel · Opus 5.6 · medium  ⇉ 1 agent · Sonnet 5.6 · medium')
    await $.turn.complete({ turnId: 'y', agentId: 'a2', reason: 'aborted', text: '', durationMs: 1 } as any)
    expect(await s.shown()).toBe('⚙ parallel · Opus 5.6 · medium')
  })
})

describe('parallel work', () => {
  test('Claude is told how to split it, once', async ($, on) => {
    const s = session($, on, { reply: 'parallel' })
    await s.start()
    await s.say('build three modules')
    expect(s.briefs().length).toBe(1)
    expect(s.briefs()[0]!).toContain('autogear:implementer')
    s.seen.reply = 'same'
    await s.say('continue')
    expect(s.briefs().length).toBe(1)
  })

  test('no other gear adds anything Claude reads', async ($, on) => {
    const s = session($, on)
    await s.start()
    for (const reply of ['plan', 'debug', 'review', 'code']) {
      s.seen.reply = reply
      await s.say('a message')
    }
    expect(s.briefs()).toEqual([])
  })
})

test('a label call that fails outright does not stop the message', async ($, on) => {
  const s = session($, on, { reply: 'plan' })
  await s.start()
  await s.say('design it')
  s.seen.reply = 'THROW'
  expect((await s.say('it crashes')).effort).toBe('medium')
})

test('a label call that hangs does not hold the message', async ($, on) => {
  const s = session($, on, { reply: 'HANG' })
  await s.start()
  const sent = s.say('it crashes')
  await s.clock.advance(3000)
  expect((await sent).effort).toBe('medium')
})

describe('a message typed while Claude works', () => {
  test('joins the running turn without a label call', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes')
    s.seen.reply = 'review'
    await $.prompt.submit({ text: 'also check the diff', wait: false, turnId: 't1', origin: { kind: 'composer' } } as any)
    expect((await s.step({ model: 'claude-opus-5-6', effort: 'medium', index: 4 })).effort).toBe('high')
    expect(s.seen.asked.length).toBe(1)
  })

  test('is labelled when it starts its own turn after all', async ($, on) => {
    const s = session($, on, { reply: 'debug' })
    await s.start()
    await s.say('it crashes')
    s.seen.reply = 'review'
    await $.prompt.submit({ text: 'check the diff', wait: true, turnId: 't1', origin: { kind: 'composer' } } as any)
    await $.turn.start({ text: 'check the diff', turnId: 't9' })
    expect((await s.step({ model: 'claude-opus-5-6', effort: 'medium' })).effort).toBe('low')
    expect(s.seen.asked.length).toBe(2)
  })

  test('is code, not parallel, when it is too late to add the note on splitting', async ($, on) => {
    const s = session($, on, { reply: 'parallel' })
    await s.start()
    s.seen.model = 'claude-opus-5-6'
    await $.turn.start({ text: 'build two apps', turnId: 't9' })
    await s.step({ model: 'claude-opus-5-6', effort: 'medium' })
    expect(await s.shown()).toBe('⚙ code · Opus 5.6 · medium')
  })
})

test('one message makes one label call, even when it is sent twice', async ($, on) => {
  const s = session($, on, { reply: 'debug' })
  await s.start()
  await s.say('it crashes')
  await s.say('it crashes')
  expect(s.seen.asked.length).toBe(2)
})
