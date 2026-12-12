// Draws the Session Compass band as HTML, the same way the mod draws it in the terminal.
// Used by the docs pages.
;(() => {
  const esc = (text) =>
    String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const sp = (cls, text) => `<span class="${cls}">${text}</span>`
  // One label and its items, one row each, with the label on the first row only.
  const group = (label, items) =>
    items
      .map((item, i) => `<div class="t-group"><span>${i === 0 ? label : ''}</span><span>${item}</span></div>`)
      .join('')

  function band(s) {
    let nowRow = []
    if (s.isDone) nowRow = [sp('t-done t-b', 'Goal reached')]
    else if (s.now) nowRow = [sp('t-b t-d', esc(s.now))]
    return (
      group(sp('t-d', '◎ Goal'), [sp('t-d', esc(s.goal))]) +
      group(sp('t-accent', '▸ Now'), nowRow) +
      group(sp('t-done', '✓ Just did'), s.lastTurn ? [sp('t-d', esc(s.lastTurn))] : []) +
      group(
        sp('t-waiting', '? Waiting on you'),
        s.questions.map((question) => sp('t-d', (s.questions.length > 1 ? '• ' : '') + esc(question))),
      )
    )
  }

  window.Compass = { band, esc }
})()
