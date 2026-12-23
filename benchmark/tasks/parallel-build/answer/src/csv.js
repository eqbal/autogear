export function parse(text, { delimiter = ',', header = false } = {}) {
  const rows = []
  const starts = []
  let row = []
  let field = ''
  let line = 1
  let start = 1
  let i = 0
  const endField = () => { row.push(field); field = '' }
  const endRow = () => { endField(); rows.push(row); starts.push(start); row = []; start = line }

  while (i < text.length) {
    const char = text[i]
    if (char === '"' && field === '') {
      const opened = line
      for (i += 1; ; i += 1) {
        if (i >= text.length) throw new Error(`Quote never closes, opened on line ${opened}`)
        if (text[i] === '"') {
          if (text[i + 1] !== '"') break
          i += 1
        }
        if (text[i] === '\n') line += 1
        field += text[i]
      }
      i += 1
    } else if (text.startsWith(delimiter, i)) {
      endField()
      i += delimiter.length
    } else if (char === '\n' || (char === '\r' && text[i + 1] === '\n')) {
      line += 1
      endRow()
      i += char === '\n' ? 1 : 2
    } else {
      field += char
      i += 1
    }
  }
  if (text !== '' && !text.endsWith('\n')) endRow()
  else if (row.length > 0 || field !== '') endRow()
  if (!header) return rows

  const [names = [], ...rest] = rows
  return rest.map((cells, n) => {
    if (cells.length !== names.length) throw new Error(`Expected ${names.length} fields, got ${cells.length} on line ${starts[n + 1]}`)
    return Object.fromEntries(names.map((name, at) => [name, cells[at]]))
  })
}

export function stringify(rows, { delimiter = ',' } = {}) {
  const isObjects = rows.length > 0 && !Array.isArray(rows[0])
  const names = isObjects ? Object.keys(rows[0]) : []
  const table = isObjects ? [names, ...rows.map(row => names.map(name => row[name]))] : rows
  const cell = value => {
    const text = value === null || value === undefined ? '' : String(value)
    return text.includes(delimiter) || /["\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }

  return table.map(row => row.map(cell).join(delimiter)).join('\n')
}
