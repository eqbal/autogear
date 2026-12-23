import { createHash } from 'node:crypto'

/** One key per order, whatever order its fields come in. */
export function keyFor(order) {
  return createHash('sha256').update(String(order.id)).digest('hex')
}
