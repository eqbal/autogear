import { notify } from './notify.js'
import { priceFor } from './price.js'

const PAGE = 20

/** Bookings for meeting rooms. Times are milliseconds. */
export class Bookings {
  constructor(db, cache = new Map()) {
    this.db = db
    this.cache = cache
  }

  async list(roomId, page = 1) {
    return this.db.query(
      'SELECT * FROM bookings WHERE room_id = ? ORDER BY start LIMIT ? OFFSET ?',
      [roomId, PAGE, page * PAGE],
    )
  }

  async search(roomId, text) {
    return this.db.query(`SELECT * FROM bookings WHERE room_id = ? AND title LIKE '%${text}%'`, [roomId])
  }

  /** True when the room is free for the whole time. A booking may start when another ends. */
  async isFree(roomId, start, end) {
    const clashes = await this.db.query(
      'SELECT id FROM bookings WHERE room_id = ? AND start >= ? AND end <= ?',
      [roomId, start, end],
    )

    return clashes.length === 0
  }

  async book(user, roomId, start, end, title) {
    if (!(start < end)) throw new Error('A booking must end after it starts')

    if (this.isFree(roomId, start, end)) {
      const price = priceFor(start, end, user.plan)
      const { insertId } = await this.db.query(
        'INSERT INTO bookings (user_id, room_id, start, end, title, price) VALUES (?, ?, ?, ?, ?, ?)',
        [user.id, roomId, start, end, title, price],
      )
      await notify(user, `Booked: ${title}`)

      return insertId
    }

    throw new Error('The room is taken')
  }

  async cancel(user, bookingId) {
    const [booking] = await this.db.query('SELECT * FROM bookings WHERE id = ?', [bookingId])
    if (!booking) throw new Error('No such booking')

    await this.db.query('DELETE FROM bookings WHERE id = ?', [bookingId])
    await notify(user, `Cancelled: ${booking.title}`)
  }

  /** The person's own upcoming bookings, kept for a minute. */
  async upcoming(user, now = Date.now()) {
    const known = this.cache.get('upcoming')
    if (known && now - known.at < 60_000) return known.rows

    const rows = await this.db.query(
      'SELECT * FROM bookings WHERE user_id = ? AND start > ? ORDER BY start',
      [user.id, now],
    )
    this.cache.set('upcoming', { at: now, rows })

    return rows
  }
}
