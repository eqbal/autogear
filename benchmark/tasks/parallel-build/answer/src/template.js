const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export function render(template, data) {
  const root = { children: [] }
  const stack = [root]
  let end = 0
  const lineAt = at => template.slice(0, at).split('\n').length

  for (const tag of template.matchAll(/\{\{\{\s*([^{}]+?)\s*\}\}\}|\{\{\s*([^{}]+?)\s*\}\}/g)) {
    const [whole, raw, plain] = tag
    const top = stack.at(-1)
    const into = top.other ?? top.children
    into.push({ text: template.slice(end, tag.index) })
    end = tag.index + whole.length
    const open = /^#(if|each)\s+(\S+)$/.exec(plain ?? '')
    const close = /^\/(\w+)$/.exec(plain ?? '')
    if (raw !== undefined) into.push({ path: raw, isRaw: true })
    else if (open) {
      const block = { block: open[1], path: open[2], children: [], line: lineAt(tag.index) }
      into.push(block)
      stack.push(block)
    } else if (close) {
      if (top.block !== close[1]) throw new Error(`Unexpected {{/${close[1]}}} on line ${lineAt(tag.index)}`)
      stack.pop()
    } else if (plain === 'else') {
      if (top.block !== 'if' || top.other) throw new Error(`Unexpected {{else}} on line ${lineAt(tag.index)}`)
      top.other = []
    } else into.push({ path: plain })
  }
  if (stack.length > 1) throw new Error(`{{#${stack.at(-1).block}}} is not closed, opened on line ${stack.at(-1).line}`)
  root.children.push({ text: template.slice(end) })

  return draw(root.children, [{ value: data }])
}

const own = (value, key) => (value !== null && value !== undefined && Object.hasOwn(Object(value), key) ? value[key] : undefined)

function find(path, scopes) {
  if (path === 'this') return scopes.at(-1).value
  if (path === '@index') return scopes.at(-1).index
  const [first, ...rest] = path.split('.')
  if (first === 'this') return rest.reduce(own, scopes.at(-1).value)
  const scope = scopes.findLast(({ value }) => value !== null && value !== undefined && Object.hasOwn(Object(value), first))

  return rest.reduce(own, own(scope?.value, first))
}

function draw(nodes, scopes) {
  return nodes.map(node => {
    if (node.text !== undefined) return node.text
    const value = find(node.path, scopes)
    if (node.block === 'if') return draw((Array.isArray(value) ? value.length > 0 : value) ? node.children : node.other ?? [], scopes)
    if (node.block === 'each') return (value ?? []).map((item, index) => draw(node.children, [...scopes, { value: item, index }])).join('')
    const text = value === null || value === undefined ? '' : String(value)
    return node.isRaw ? text : text.replace(/[&<>"']/g, char => ENTITIES[char])
  }).join('')
}
