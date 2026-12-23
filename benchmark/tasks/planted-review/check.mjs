// Six planted bugs, each with its lines and a word that a real description of it has.
// price.js and notify.js are correct on purpose.
const PLANTED = {
  'the first page is skipped': [16, 16, /page|offset/i],
  'SQL injection in search': [20, 22, /inject|escap|interpolat|concatenat|sanit/i],
  'overlaps are missed': [25, 32, /overlap|conflict|clash|surround|cover|span|partial|inside/i],
  'isFree is not awaited': [37, 37, /await|promise/i],
  "anyone can cancel anyone's booking": [51, 57, /own|any(one| user)|authori[sz]|permission|belong|other|someone/i],
  'one cache for every user': [61, 72, /cache|every user|other user|shared|leak/i],
}
// Not planted, but real: nothing stops two people from booking between the check and the insert.
const ALSO_REAL = [[35, 48, /race|atomic|concurren|same time|simultan|double|transaction/i]]

const fits = (one, [from, to, words]) =>
  String(one.file).endsWith('bookings.js') && one.line >= from - 1 && one.line <= to + 1 && words.test(one.problem)

/** Found bugs against planted ones, with a penalty for false alarms (F1). */
export default async (dir, answer) => {
  const blocks = [...answer.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)]
  let listed = []
  try { listed = JSON.parse(blocks.at(-1)[1]) } catch { return { score: 0, failed: ['no readable list'] } }

  const planted = Object.entries(PLANTED)
  const missed = planted.filter(([, bug]) => !listed.some(one => fits(one, bug)))
  const right = listed.filter(one => planted.some(([, bug]) => fits(one, bug)))
  const extra = listed.filter(one => !right.includes(one) && ALSO_REAL.some(bug => fits(one, bug)))
  const falseAlarms = listed.length - right.length - extra.length
  const recall = (planted.length - missed.length) / planted.length
  const precision = right.length + falseAlarms === 0 ? 0 : right.length / (right.length + falseAlarms)

  return { score: recall + precision === 0 ? 0 : (2 * recall * precision) / (recall + precision), failed: missed.map(([name]) => name), falseAlarms }
}
