import { isDeepStrictEqual as same } from 'node:util'

import { checks, load } from '../../check.mjs'

const throws = (work, word) => {
  try { work() } catch (error) { return error instanceof Error && error.message.toLowerCase().includes(word) }
  return false
}
const iso = dates => dates.map(d => d.toISOString().slice(0, 16))

export default async dir => {
  const { parse, stringify } = await load(dir, 'src/csv.js').catch(() => ({}))
  const { parseCron, nextRuns } = await load(dir, 'src/schedule.js').catch(() => ({}))
  const { render } = await load(dir, 'src/template.js').catch(() => ({}))
  const from = new Date('2026-01-30T10:30:00Z')

  return checks({
    'csv: quotes, delimiters and line breaks': () => same(parse('a,"b,c"\r\n"x""y","1\n2"\n'), [['a', 'b,c'], ['x"y', '1\n2']]),
    'csv: empty text and empty lines': () => same(parse(''), []) && same(parse('a\n\nb'), [['a'], [''], ['b']]),
    'csv: a delimiter at the end': () => same(parse('a,\n'), [['a', '']]) && same(parse('a;b', { delimiter: ';' }), [['a', 'b']]),
    'csv: header rows': () => same(parse('n,v\nx,1', { header: true }).map(r => ({ ...r })), [{ n: 'x', v: '1' }]),
    'csv: errors name the line': () => throws(() => parse('a\nb\n"c'), 'line 3') && throws(() => parse('a,b\n1,2\n3', { header: true }), 'line 3'),
    'csv: stringify': () => stringify([['a,b', null, 'q"'], [1, undefined, 'x\ny']]) === '"a,b",,"q"""\n1,,"x\ny"' && stringify([{ a: 1, b: 2 }]) === 'a,b\n1,2',
    'csv: there and back': () => { const rows = [['', 'a\r\nb', '"'], ['x', ',', ' y ']]; return same(parse(stringify(rows)), rows) },
    'cron: lists, ranges and steps': () => same(parseCron('*/20 1-3,2 10-30/10 * *').minute, [0, 20, 40]) && same(parseCron('0 1-3,2 1 * *').hour, [1, 2, 3]) && same(parseCron('0 0 10-30/10 * *').day, [10, 20, 30]),
    'cron: names and Sunday': () => same(parseCron('0 0 * JAN-mar 5-7').month, [1, 2, 3]) && same(parseCron('0 0 * * 5-7').weekday, [0, 5, 6]) && same(parseCron('0 0 * * Mon,wed').weekday, [1, 3]),
    'cron: errors name the field': () => throws(() => parseCron('60 * * * *'), 'minute') && throws(() => parseCron('* * * foo *'), 'month') && throws(() => parseCron('* 5-1 * * *'), 'hour') && throws(() => parseCron('* * 0 * *'), 'day'),
    'cron: next runs': () => same(iso(nextRuns('30 10 * * *', from, 2)), ['2026-01-31T10:30', '2026-02-01T10:30']) && same(iso(nextRuns('0 0 31 * *', from, 3)), ['2026-01-31T00:00', '2026-03-31T00:00', '2026-05-31T00:00']),
    'cron: day or weekday': () => same(iso(nextRuns('0 0 1 * mon', from, 3)), ['2026-02-01T00:00', '2026-02-02T00:00', '2026-02-09T00:00']),
    'cron: leap days, and never': () => same(iso(nextRuns('0 0 29 2 *', from, 1)), ['2028-02-29T00:00']) && throws(() => nextRuns('0 0 30 2 *', from, 1), ''),
    'template: values': () => render('{{ a.b }}|{{{a.b}}}|{{ no.where }}|{{z}}', { a: { b: `<'"&>` }, z: 0 }) === `&lt;&#39;&quot;&amp;&gt;|<'"&>||0`,
    'template: if and else': () => render('{{#if a}}A{{else}}B{{/if}}{{#if b}}C{{/if}}{{#if c}}D{{else}}E{{/if}}', { a: 1, b: 0, c: [] }) === 'AE',
    'template: each, nested, looking outwards': () => render('{{#each rows}}{{@index}}{{name}}{{#each cells}}[{{this}}{{sep}}]{{/each}}{{/each}}', { sep: ';', rows: [{ name: 'x', cells: [1, 2] }, { name: 'y', cells: [] }] }) === '0x[1;][2;]1y',
    'template: if inside each': () => render('{{#each a}}{{#if on}}{{n}}{{else}}-{{/if}}{{/each}}', { a: [{ on: true, n: 1 }, { on: false, n: 2 }] }) === '1-',
    'template: errors name the line': () => throws(() => render('a\n{{#if x}}\nb', {}), 'line 2') && throws(() => render('{{#if x}}\n{{/each}}', {}), 'line 2') && throws(() => render('\n\n{{/if}}', {}), 'line 3'),
    'template: own properties only': () => render('{{ constructor }}{{ a.toString }}{{ __proto__ }}', { a: {} }) === '',
  })
}
