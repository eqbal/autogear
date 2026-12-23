const HOUR = 3_600_000
const CENTS_PER_HOUR = 1500

/** Price in cents. Every started hour counts. Members get 20% off. */
export function priceFor(start, end, plan) {
  const hours = Math.ceil((end - start) / HOUR)
  const full = hours * CENTS_PER_HOUR

  return plan === 'member' ? Math.round(full * 0.8) : full
}
