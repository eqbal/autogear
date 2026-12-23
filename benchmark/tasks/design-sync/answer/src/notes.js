// An operation log. Each operation has a Lamport stamp and the version vector its
// device had seen, so "had seen" is a fact and never a guess from a clock.
export class Notes {
  #ops = new Map()
  #seen = {}
  #time = 0
  #device

  constructor({ device = 'local', now = Date.now } = {}) {
    this.#device = device
    this.now = now
  }

  #record(op) {
    const count = (this.#seen[this.#device] ?? 0) + 1
    const full = { ...op, device: this.#device, count, time: this.#time + 1, seen: { ...this.#seen } }
    this.#take(full)

    return `${this.#device}:${count}`
  }

  #take(op) {
    const key = `${op.device}:${op.count}`
    if (this.#ops.has(key)) return
    this.#ops.set(key, op)
    this.#time = Math.max(this.#time, op.time)
    this.#seen[op.device] = Math.max(this.#seen[op.device] ?? 0, op.count)
  }

  add({ title = '', body = '' } = {}) { return this.#record({ kind: 'add', title, body }) }

  edit(id, changes) {
    this.#need(id)
    for (const field of ['title', 'body']) {
      if (field in changes) this.#record({ kind: 'set', id, field, value: changes[field] })
    }
  }

  remove(id) { this.#need(id); this.#record({ kind: 'remove', id }) }
  tag(id, name) { this.#need(id); this.#record({ kind: 'tag', id, name }) }
  untag(id, name) { this.#need(id); this.#record({ kind: 'untag', id, name }) }
  #need(id) { if (!this.get(id)) throw new Error(`No note ${id}`) }
  get(id) { return this.list().find(note => note.id === id) }

  list() {
    const ops = [...this.#ops.values()].sort((a, b) => a.time - b.time || (a.device < b.device ? -1 : a.device > b.device ? 1 : a.count - b.count))
    const saw = (later, op) => (later.seen[op.device] ?? 0) >= op.count
    const notes = []
    for (const add of ops.filter(op => op.kind === 'add')) {
      const id = `${add.device}:${add.count}`
      const mine = ops.filter(op => op.id === id)
      const removes = mine.filter(op => op.kind === 'remove')
      const edits = mine.filter(op => op.kind !== 'remove')
      const isGone = removes.length > 0 && !edits.some(edit => !removes.some(remove => saw(remove, edit)))
      if (isGone) continue
      const note = { id, title: add.title, body: add.body, tags: [] }
      for (const op of mine) if (op.kind === 'set') note[op.field] = op.value
      const kept = mine.filter(op => op.kind === 'tag' && !mine.some(un => un.kind === 'untag' && un.name === op.name && saw(un, op)))
      note.tags = [...new Set(kept.map(op => op.name))].sort()
      notes.push(note)
    }

    return notes
  }

  export() { return JSON.parse(JSON.stringify([...this.#ops.values()])) }
  import(data) { for (const op of data) this.#take(op) }
}
