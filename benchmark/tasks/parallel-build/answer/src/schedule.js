const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const FIELDS = [
  ['minute', 0, 59, []], ['hour', 0, 23, []], ['day', 1, 31, []], ['month', 1, 12, MONTHS], ['weekday', 0, 7, DAYS],
]

export function parseCron(text) {
  const parts = text.trim().split(/\s+/)
  if (parts.length !== 5) {
    throw new Error(`Expected 5 fields, got ${parts.length}: ${FIELDS[Math.min(parts.length, 4)][0]} is ${parts.length < 5 ? 'missing' : 'followed by extra text'}`)
  }

  return Object.fromEntries(FIELDS.map(([name, min, max, names], i) => {
    const bad = () => new Error(`Bad ${name}: ${parts[i]}`)
    const number = word => {
      const at = names.indexOf(word.toLowerCase())
      const value = at >= 0 ? at + min : /^\d+$/.test(word) ? Number(word) : NaN
      if (!(value >= min && value <= max)) throw bad()
      return value
    }
    const values = parts[i].split(',').flatMap(item => {
      const [range, step, more] = item.split('/')
      if (more !== undefined || (step !== undefined && !/^[1-9]\d*$/.test(step))) throw bad()
      const ends = range.split('-')
      if (ends.length > 2) throw bad()
      if (step !== undefined && range !== '*' && ends.length === 1) throw bad()
      const [from, to] = range === '*' ? [min, name === 'weekday' ? 6 : max] : [number(ends[0]), number(ends.at(-1))]
      if (from > to) throw bad()
      const out = []
      for (let n = from; n <= to; n += Number(step ?? 1)) out.push(name === 'weekday' ? n % 7 : n)
      return out
    })
    return [name, [...new Set(values)].sort((a, b) => a - b)]
  }))
}

export function nextRuns(text, from, count) {
  const cron = parseCron(text)
  const [, , day, , weekday] = text.trim().split(/\s+/)
  const matches = date => {
    const byDay = cron.day.includes(date.getUTCDate())
    const byWeekday = cron.weekday.includes(date.getUTCDay())
    return cron.month.includes(date.getUTCMonth() + 1) && (day !== '*' && weekday !== '*' ? byDay || byWeekday : byDay && byWeekday)
  }
  const out = []
  const date = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()))
  for (let idle = 0; out.length < count; date.setUTCDate(date.getUTCDate() + 1)) {
    if (!matches(date)) {
      idle += 1
      if (idle > 366 * 9) throw new Error(`${text} never runs`)
      continue
    }
    idle = 0
    for (const hour of cron.hour) {
      for (const minute of cron.minute) {
        const run = new Date(date.getTime() + (hour * 60 + minute) * 60_000)
        if (run > from && out.length < count) out.push(run)
      }
    }
  }

  return out
}
