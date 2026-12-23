import { isDeepStrictEqual as same } from 'node:util'

import { checks, load } from '../../check.mjs'

export default async dir => {
  const { Notes } = await load(dir, 'src/notes.js')
  const make = (names, clock = () => () => 1000) => names.map((device, i) => new Notes({ device, now: clock(i) }))
  const send = (from, to) => to.import(JSON.parse(JSON.stringify(from.export())))
  const sync = (...all) => { for (let i = 0; i < 2; i += 1) for (const a of all) for (const b of all) if (a !== b) send(a, b) }
  const agree = (...all) => all.every(one => same(one.list(), all[0].list()))
  const shared = (names, clock) => {
    const all = make(names, clock)
    const id = all[0].add({ title: 't', body: 'b' })
    sync(...all)
    return [id, ...all]
  }

  return checks({
    'the store works as before': () => {
      const [a] = make(['a'])
      const one = a.add({ title: 'x' }); const two = a.add({ title: 'y' })
      a.edit(one, { body: 'z' }); a.remove(two)
      let threw = false
      try { a.edit(two, {}) } catch { threw = true }
      return threw && a.get(two) === undefined && same(a.list().map(n => [n.title, n.body]), [['x', 'z']])
    },
    'ids never clash': () => {
      const [a, b] = make(['a', 'b'])
      a.add({ title: '1' }); b.add({ title: '2' }); sync(a, b)
      return a.list().length === 2 && agree(a, b)
    },
    'different fields both stay': () => {
      const [id, a, b] = shared(['a', 'b'])
      a.edit(id, { title: 'A' }); b.edit(id, { body: 'B' }); sync(a, b)
      return agree(a, b) && a.get(id).title === 'A' && a.get(id).body === 'B'
    },
    'one winner, in any order': () => {
      const [id, a, b, c] = shared(['a', 'b', 'c'])
      a.edit(id, { title: 'A' }); b.edit(id, { title: 'B' })
      send(b, c); send(a, c); send(a, b); send(b, a)
      return agree(a, b, c) && ['A', 'B'].includes(a.get(id).title)
    },
    'an edit made after seeing another wins against a wrong clock': () => {
      const [id, a, b] = shared(['a', 'b'], i => () => (i === 0 ? 9_000_000 : 1000))
      a.edit(id, { title: 'first' }); send(a, b); b.edit(id, { title: 'second' }); sync(a, b)
      return agree(a, b) && a.get(id).title === 'second'
    },
    'a clock that jumps back': () => {
      let time = 9000
      const [a] = make(['a'], () => () => time)
      const id = a.add({ title: '1' }); a.edit(id, { title: '2' }); time = 10; a.edit(id, { title: '3' })
      const b = new Notes({ device: 'b', now: () => 5 }); send(a, b)
      return a.get(id).title === '3' && b.get(id).title === '3'
    },
    'importing twice, or old data, changes nothing': () => {
      const [id, a, b] = shared(['a', 'b'])
      const old = a.export(); a.edit(id, { title: 'new' }); sync(a, b)
      const before = b.list(); b.import(old); b.import(a.export()); b.import(a.export())
      return same(b.list(), before) && b.get(id).title === 'new'
    },
    'removed stays removed': () => {
      const [id, a, b] = shared(['a', 'b'])
      const old = b.export(); a.remove(id); sync(a, b); a.import(old); b.import(old)
      return agree(a, b) && a.list().length === 0
    },
    'an edit that had not seen the removal brings the note back': () => {
      const [id, a, b] = shared(['a', 'b'])
      a.remove(id); b.edit(id, { title: 'keep me' }); sync(a, b)
      return agree(a, b) && a.get(id)?.title === 'keep me' && a.get(id).body === 'b'
    },
    'a removal that had seen the edit stands': () => {
      const [id, a, b] = shared(['a', 'b'], i => () => (i === 1 ? 9_000_000 : 1000))
      b.edit(id, { title: 'x' }); send(b, a); a.remove(id); sync(a, b)
      return agree(a, b) && a.get(id) === undefined
    },
    'tags from both sides are kept': () => {
      const [id, a, b] = shared(['a', 'b'])
      a.tag(id, 'red'); b.tag(id, 'blue'); sync(a, b)
      return agree(a, b) && same(a.get(id).tags, ['blue', 'red'])
    },
    'untag removes only what it had seen': () => {
      const [id, a, b] = shared(['a', 'b'])
      a.tag(id, 'red'); sync(a, b); a.untag(id, 'red'); b.untag(id, 'red'); b.tag(id, 'red'); sync(a, b)
      const back = same(a.get(id).tags, ['red'])
      a.untag(id, 'red'); sync(a, b)
      return back && agree(a, b) && same(b.get(id).tags, [])
    },
    'the order is the same everywhere': () => {
      const [a, b, c] = make(['b', 'a', 'c'], i => () => [500, 9000, 10][i])
      a.add({ title: 'a1' }); a.add({ title: 'a2' }); b.add({ title: 'b1' }); c.add({ title: 'c1' }); c.add({ title: 'c2' })
      sync(a, b, c)
      const titles = a.list().map(n => n.title)
      return agree(a, b, c) && titles.indexOf('a1') < titles.indexOf('a2') && titles.indexOf('c1') < titles.indexOf('c2')
    },
    'through a third device': () => {
      const [id, a, b, c] = shared(['a', 'b', 'c'])
      a.edit(id, { title: 'A' }); send(a, b); b.edit(id, { body: 'B' }); send(b, c)
      return c.get(id).title === 'A' && c.get(id).body === 'B'
    },
  })
}
