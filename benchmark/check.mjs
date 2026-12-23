// Helpers for the hidden checks. A check that throws or hangs counts as failed.
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

let fresh = 0

/** Imports a file from the finished work, never from the module cache. */
export const load = (dir, file) => import(`${pathToFileURL(join(dir, file))}?run=${(fresh += 1)}`)

/** Runs each check and answers the share that passed. */
export async function checks(all) {
  const failed = []
  for (const [name, check] of Object.entries(all)) {
    const late = new Promise(done => setTimeout(done, 5000, false))
    const ok = await Promise.race([Promise.resolve().then(check).catch(() => false), late])
    if (ok !== true) failed.push(name)
  }
  const total = Object.keys(all).length

  return { score: (total - failed.length) / total, failed }
}
