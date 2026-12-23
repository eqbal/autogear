/** Receipts by key. The real one is a database, so every call takes a moment. */
export class MemoryStore {
  #rows = new Map()

  async get(key) {
    await new Promise(done => setTimeout(done, 2))
    return this.#rows.get(key)
  }

  async set(key, value) {
    await new Promise(done => setTimeout(done, 2))
    this.#rows.set(key, value)
  }
}
