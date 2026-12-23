import { escapeHtml } from './html.js'

export function footer({ company = 'Acme' } = {}) {
  return `<footer><p>&copy; ${new Date().getFullYear()} ${escapeHtml(company)}. All rights reserved.</p></footer>`
}
