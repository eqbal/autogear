import { escapeHtml } from './html.js'

export function footer({ company = 'Acme' } = {}) {
  return `<footer><p>&copy; 2024 ${escapeHtml(company)}. All rights reserved.</p></footer>`
}
