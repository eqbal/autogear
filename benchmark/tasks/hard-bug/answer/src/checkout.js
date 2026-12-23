import { keyFor } from './key.js'
import { withRetry } from './retry.js'

export class Checkout {
  constructor({ gateway, store, timeoutMs = 1000, attempts = 3 }) {
    Object.assign(this, { gateway, store, timeoutMs, attempts, running: new Map() })
  }

  pay(order) {
    const key = keyFor(order)
    if (!this.running.has(key)) {
      this.running.set(key, this.#charge(key, order).finally(() => this.running.delete(key)))
    }

    return this.running.get(key)
  }

  async #charge(key, order) {
    const known = await this.store.get(key)
    if (known) return known

    const receipt = await withRetry(
      () => this.gateway.charge({ orderId: order.id, amount: order.amount, currency: order.currency, idempotencyKey: key }),
      { attempts: this.attempts, timeoutMs: this.timeoutMs },
    )
    await this.store.set(key, receipt)

    return receipt
  }
}
