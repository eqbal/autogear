import { checks, load } from '../../check.mjs'

const wait = ms => new Promise(done => setTimeout(done, ms))

export default dir => checks({
  'a slow gateway charges once': async () => {
    const { pay, charged } = await shop(dir, { delays: [60, 1] })
    await pay({ id: 'a', amount: 5, currency: 'EUR' })
    await wait(80)
    return charged() === 1
  },
  'two clicks at once charge once': async () => {
    const { pay, charged } = await shop(dir)
    const order = { id: 'a', amount: 5, currency: 'EUR' }
    await Promise.all([pay(order), pay(order), wait(1).then(() => pay(order))])
    return charged() === 1
  },
  'a click while the receipt is saved charges once': async () => {
    const { pay, charged } = await shop(dir, { saveMs: 30 })
    const order = { id: 'a', amount: 5, currency: 'EUR' }
    const first = pay(order)
    for (const at of [5, 10, 15, 20]) { await wait(at === 5 ? 5 : 5); await pay({ ...order }).catch(() => {}) }
    await first
    return charged() === 1
  },
  'the same order with its fields in another order charges once': async () => {
    const { pay, charged } = await shop(dir)
    await pay({ id: 'a', amount: 5, currency: 'EUR' })
    await pay({ currency: 'EUR', amount: 5, id: 'a' })
    return charged() === 1
  },
  'different orders are still charged': async () => {
    const { pay, charged } = await shop(dir)
    await Promise.all([pay({ id: 'a', amount: 5, currency: 'EUR' }), pay({ id: 'b', amount: 5, currency: 'EUR' })])
    return charged() === 2
  },
  'a failed charge can be tried again': async () => {
    const { pay, charged } = await shop(dir, { failures: 3 })
    const order = { id: 'a', amount: 5, currency: 'EUR' }
    const failed = await pay(order).then(() => false, () => true)
    await pay(order)
    return failed && charged() === 1
  },
})

/** A gateway that keeps its promise: one charge per idempotency key. */
async function shop(dir, { delays = [], saveMs = 2, failures = 0 } = {}) {
  const { Checkout } = await load(dir, 'src/checkout.js')
  const byKey = new Map()
  const rows = new Map()
  let calls = 0
  const gateway = {
    async charge({ idempotencyKey }) {
      calls += 1
      if (calls <= failures) throw new Error('gateway down')
      if (!byKey.has(idempotencyKey)) byKey.set(idempotencyKey, { receipt: byKey.size + 1 })
      await wait(delays[calls - 1] ?? 1)
      return byKey.get(idempotencyKey)
    },
  }
  const store = {
    get: async key => (await wait(2), rows.get(key)),
    set: async (key, value) => { await wait(saveMs); rows.set(key, value) },
  }
  const checkout = new Checkout({ gateway, store, timeoutMs: 25, attempts: 3 })
  return { pay: order => checkout.pay(order), charged: () => byKey.size }
}
