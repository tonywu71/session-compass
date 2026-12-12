// Draws the Session Compass band as HTML, the same way the mod draws it in the terminal.
// Used by the docs pages.
;(() => {
  const esc = (text) =>
    String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const sp = (cls, text) => `<span class="${cls}">${text}</span>`
  const hang = (glyph, body) => `<div class="t-hang"><span>${glyph}</span><span>${body}</span></div>`

  function band(s) {
    const title = sp('t-d', esc(s.title))
    let first = title
    if (s.isDone) first = `${sp('t-done t-b', '✓ Done')}  ${sp('t-d', '·')}  ${title}`
    else if (s.now)
      first = `${sp('t-accent t-b', '◎')} ${sp('t-d', 'Now:')} ${sp('t-b', esc(s.now))}  ${sp('t-d', '·')}  ${title}`
    const next = !s.isDone && s.now && s.next ? hang(sp('t-next', '▸'), sp('t-next', `Next: ${esc(s.next)}`)) : ''
    const questions = s.questions.map((question) => hang(sp('t-waiting t-b', '?'), esc(question)))
    return `<div class="t-nowrap">${first}</div>${next}${questions.join('')}`
  }

  window.Compass = { band, esc }
})()
