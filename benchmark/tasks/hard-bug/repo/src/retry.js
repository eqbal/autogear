/** Runs work(attempt) until it succeeds, giving each try timeoutMs. */
export async function withRetry(work, { attempts, timeoutMs }) {
  let last
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await withTimeout(work(attempt), timeoutMs)
    } catch (error) {
      last = error
    }
  }
  throw last
}

function withTimeout(promise, ms) {
  let timer
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms)
  })

  return Promise.race([promise, late]).finally(() => clearTimeout(timer))
}
