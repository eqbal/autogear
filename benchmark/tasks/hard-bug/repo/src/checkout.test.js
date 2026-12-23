import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Checkout } from './checkout.js'
import { MemoryStore } from './store.js'

test('charges an order once', async () => {
  const charges = []
  const gateway = { charge: async c => (charges.push(c), { receipt: charges.length }) }
  const checkout = new Checkout({ gateway, store: new MemoryStore() })
  const order = { id: 'o1', amount: 500, currency: 'EUR' }
  await checkout.pay(order)
  await checkout.pay(order)
  assert.equal(charges.length, 1)
})
