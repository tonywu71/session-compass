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
    const [goal, nextGoal] = s.goals
    let goalRow = []
    if (goal)
      goalRow = [sp('t-b t-d', esc(goal)) + (nextGoal ? `${sp('t-d', '  →  ')}${sp('t-next', esc(nextGoal))}` : '')]
    if (s.isDone) goalRow = [sp('t-done t-b', '✓ Done')]
    return (
      group(sp('t-d', '◎ Context'), [sp('t-d', esc(s.title))]) +
      group(sp('t-accent', '▸ Goal'), goalRow) +
      group(sp('t-done', '✓ Just did'), s.lastTurn ? [sp('t-d', esc(s.lastTurn))] : []) +
      group(
        sp('t-waiting', '? Waiting on you'),
        s.questions.map((question) => sp('t-d', (s.questions.length > 1 ? '• ' : '') + esc(question))),
      )
    )
  }

  window.Compass = { band, esc }
})()
