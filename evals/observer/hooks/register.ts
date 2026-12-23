import type { Register } from 'claude-code'

// Loaded after autogear, so it sees each request as autogear left it.
// The debug log hides fields named like tokens, hence the short names.
export const register: Register = on => {
  on('turn.step', async function* ($, e, next) {
    const r = yield* next(e)
    const u = r?.usage
    const line = {
      agent: e.agentId ?? null,
      index: e.index,
      model: u?.model ?? e.model,
      effort: e.effort ?? null,
      read: u?.cache_read_input_tokens ?? 0,
      write: u?.cache_creation_input_tokens ?? 0,
    }
    $.ui.log(`OBSERVED ${JSON.stringify(line)}`, { to: 'debug' })

    return r
  })
}
