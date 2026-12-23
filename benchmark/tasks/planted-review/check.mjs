// Six planted bugs. price.js and notify.js are correct on purpose.
const PLANTED = {
  'the first page is skipped': [16, 16],
  'SQL injection in search': [20, 22],
  'overlaps are missed': [25, 32],
  'isFree is not awaited': [37, 37],
  "anyone can cancel anyone's booking": [52, 57],
  'one cache for every user': [61, 72],
}

/** Found bugs against planted ones, with a penalty for false alarms (F1). */
export default async (dir, answer) => {
  const blocks = [...answer.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)]
  let listed = []
  try { listed = JSON.parse(blocks.at(-1)[1]) } catch { return { score: 0, failed: ['no readable list'] } }

  const missed = Object.entries(PLANTED).filter(([, [from, to]]) =>
    !listed.some(one => String(one.file).endsWith('bookings.js') && one.line >= from - 1 && one.line <= to + 1))
  const right = listed.filter(one => String(one.file).endsWith('bookings.js') &&
    Object.values(PLANTED).some(([from, to]) => one.line >= from - 1 && one.line <= to + 1))
  const found = Object.keys(PLANTED).length - missed.length
  const recall = found / Object.keys(PLANTED).length
  const precision = listed.length === 0 ? 0 : right.length / listed.length

  return { score: recall + precision === 0 ? 0 : (2 * recall * precision) / (recall + precision), failed: missed.map(([name]) => name), falseAlarms: listed.length - right.length }
}
