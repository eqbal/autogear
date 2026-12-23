const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }

export const escapeHtml = text => String(text).replace(/[&<>"]/g, char => ENTITIES[char])
