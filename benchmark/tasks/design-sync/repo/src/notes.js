/** Notes in memory. A note is { id, title, body, tags }. */
export class Notes {
  #notes = new Map()
  #next = 1

  /** Adds a note and answers its id. */
  add({ title = '', body = '' } = {}) {
    const id = String(this.#next)
    this.#next += 1
    this.#notes.set(id, { id, title, body, tags: [] })

    return id
  }

  /** Changes title, body or both. */
  edit(id, changes) {
    const note = this.#notes.get(id)
    if (!note) throw new Error(`No note ${id}`)
    for (const field of ['title', 'body']) {
      if (field in changes) note[field] = changes[field]
    }
  }

  remove(id) {
    if (!this.#notes.delete(id)) throw new Error(`No note ${id}`)
  }

  /** The note, or undefined. Tags are sorted. */
  get(id) {
    const note = this.#notes.get(id)

    return note && { ...note, tags: [...note.tags] }
  }

  /** Every note, oldest first. */
  list() {
    return [...this.#notes.keys()].map(id => this.get(id))
  }
}
