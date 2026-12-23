import { keyFor } from './key.js'
import { withRetry } from './retry.js'

/**
 * Charges an order through the gateway and remembers the receipt.
 *
 * gateway.charge({ orderId, amount, currency, idempotencyKey }) resolves to a receipt.
 * The gateway charges once per idempotencyKey, however often it is called.
 */
export class Checkout {
  constructor({ gateway, store, timeoutMs = 1000, attempts = 3 }) {
    this.gateway = gateway
    this.store = store
    this.timeoutMs = timeoutMs
    this.attempts = attempts
    this.running = new Map()
  }

  async pay(order) {
    const key = keyFor(order)
    const known = await this.store.get(key)
    if (known) return known

    if (this.running.has(key)) return this.running.get(key)

    const job = withRetry(
      attempt => this.gateway.charge({
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        idempotencyKey: `${key}:${attempt}`,
      }),
      { attempts: this.attempts, timeoutMs: this.timeoutMs },
    )
    this.running.set(key, job)

    try {
      const receipt = await job
      this.running.delete(key)
      await this.store.set(key, receipt)

      return receipt
    } catch (error) {
      this.running.delete(key)
      throw error
    }
  }
}
