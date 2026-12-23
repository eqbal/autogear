/** Bookings for meeting rooms. Times are milliseconds. */
export class Bookings {
  constructor(db) {
    this.db = db
  }

  async list(roomId) {
    return this.db.query('SELECT * FROM bookings WHERE room_id = ? ORDER BY start', [roomId])
  }
}
