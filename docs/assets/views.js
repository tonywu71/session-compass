// Draws the Session Compass band as HTML, the same way the mod draws it in the terminal.
// Used by the docs pages.
;(() => {
  const esc = (text) =>
    String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const sp = (cls, text) => `<span class="${cls}">${text}</span>`
  const hang = (glyph, body) => `<div class="t-hang"><span>${glyph}</span><span>${body}</span></div>`

  // awaiting: a new prompt arrived after the objective was met, and no turn has answered it yet.
  function band(s, { working = false, awaiting = false } = {}) {
    const glyph = working ? sp('t-working', '✻') : sp('t-accent t-b', '◎')
    const title = sp('t-d', esc(s.title))
    let first = title
    if (awaiting) first = `${glyph} ${sp('t-b', 'New request')}  ${sp('t-d', '·')}  ${title}`
    else if (s.isDone) first = `${sp('t-done t-b', '✓ Done')}  ${sp('t-d', '·')}  ${title}`
    else if (s.now) first = `${glyph} ${sp('t-d', 'Now:')} ${sp('t-b', esc(s.now))}  ${sp('t-d', '·')}  ${title}`
    const next =
      !awaiting && !s.isDone && s.now && s.next ? hang(sp('t-next', '▸'), sp('t-next', `Next: ${esc(s.next)}`)) : ''
    const questions = s.questions.map((question) => hang(sp('t-waiting t-b', '?'), esc(question)))
    return `<div class="t-nowrap">${first}</div>${next}${questions.join('')}`
  }

  window.Compass = { band, esc }
})()
