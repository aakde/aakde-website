export function normalizeMathText(raw = '') {
  let s = String(raw)

  s = s.split('\\\\(').join('\\(')
  s = s.split('\\\\)').join('\\)')
  s = s.split('\\\\[').join('\\[')
  s = s.split('\\\\]').join('\\]')
  s = s.replace(/\\\\(?=[A-Za-z{}()[\]])/g, '\\')
  s = s.replace(/\\\\(?=[:;,!])/g, '\\') // the fix: \\: \\; \\, \\!

  s = s.replace(/(?:\\|\r)\s*ight\b|(?<![A-Za-z\\])ight\b/g, '\\right')
  s = s.replace(/(\s|\\)\beq\b/g, '$1\\neq')
  s = s.replace(/(\s|\\)\bho\b/g, '$1\\rho')
  s = s.replace(/(?<![\\A-Za-z])forall(?![A-Za-z])/g, '\\forall')

  s = s.replace(/(\\\(|\\\[)([\s\S]*?)(\\\)|\\\])/g, (_, open, body, close) => {
    const cleanBody = body.replace(/[\r\n]+/g, ' ').trim()
    return `${open}${cleanBody}${close}`
  })

  return s
}