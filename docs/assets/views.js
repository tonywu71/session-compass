// Draws the Session Compass band as HTML, the same way the mod draws it in the terminal.
// Used by the docs pages.
;(() => {
  const esc = (text) =>
    String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const sp = (cls, text) => `<span class="${cls}">${text}</span>`
  // One label and its items, one row each, with the label on the first row only.
  const group = (label, cls, items) =>
    items.map((item, i) => `<div class="t-group">${sp(cls, i === 0 ? label : '')}<span>${item}</span></div>`).join('')

  function band(s) {
    let goals = s.goals.map((goal, i) => sp(i === 0 ? 't-b' : 't-next', esc(goal)))
    if (s.isDone) goals = [sp('t-done t-b', '✓ Done')]
    return (
      group('Context', 't-d', [esc(s.title)]) +
      group('Goal', 't-accent', goals) +
      group('Just did', 't-done', s.lastTurn ? [esc(s.lastTurn)] : []) +
      group('Waiting on you', 't-waiting', s.questions.map(esc))
    )
  }

  window.Compass = { band, esc }
})()
