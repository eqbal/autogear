import { createHash } from 'node:crypto'

/** A stable key for an order. */
export function keyFor(order) {
  return createHash('sha256').update(JSON.stringify(order)).digest('hex')
}
