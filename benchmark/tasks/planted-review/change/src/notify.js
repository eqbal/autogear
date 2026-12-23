const TRIES = 3

/** Sends a message. A failed message never breaks a booking. */
export async function notify(user, text, send = globalThis.sendMail) {
  for (let i = 0; i < TRIES; i += 1) {
    try {
      return await send(user.email, text)
    } catch (error) {
      console.warn(`Message to user ${user.id} failed, try ${i + 1}`, error.message)
    }
  }
}
