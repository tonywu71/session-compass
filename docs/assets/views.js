// Draws the three Session Compass views as HTML, the same way the mod draws them in the terminal.
// Used by the docs pages, and by the session-compass-demo repository to record the GIF.
;(() => {
  const esc = (text) =>
    String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const sp = (cls, text) => `<span class="${cls}">${text}</span>`
  const line = (html) => `<div class="t-l">${html}</div>`
  const hang = (glyph, body) => `<div class="t-hang"><span>${glyph}</span><span>${body}</span></div>`
  const SP = '<div class="t-sp"></div>'

  const doneCount = (s) => s.steps.filter((step) => step.status === 'done').length
  const isComplete = (s) => s.steps.length > 0 && doneCount(s) === s.steps.length
  const current = (s) =>
    (s.steps.find((step) => step.status === 'doing') || s.steps.find((step) => step.status === 'todo'))?.text || ''
  function next(s) {
    const doing = s.steps.findIndex((step) => step.status === 'doing')
    const start = doing !== -1 ? doing : s.steps.findIndex((step) => step.status === 'todo')
    if (start === -1) return ''
    return s.steps.slice(start + 1).find((step) => step.status === 'todo')?.text || ''
  }
  const stepNote = (s) => (s.steps.length === 0 || isComplete(s) ? '' : `step ${doneCount(s) + 1} of ${s.steps.length}`)
  function bar(s, cells) {
    const total = s.steps.length
    const filled = total === 0 ? 0 : Math.round((cells * doneCount(s)) / total)
    return (
      sp(isComplete(s) ? 't-green' : 't-blue', '━'.repeat(filled)) +
      sp('t-d', `${'─'.repeat(cells - filled)} ${doneCount(s)}/${total}`)
    )
  }
  const header = (cls, name, note) =>
    `<div class="t-row">${sp(`${cls} t-b`, name)}${note ? sp('t-d', esc(note)) : ''}</div>`

  // awaiting: a new prompt arrived after the objective was met, and no turn has answered it yet.
  function nowBlock(s, awaiting = false) {
    if (awaiting)
      return (
        header('t-blue', 'NOW', '') +
        hang(sp('t-blue t-b', '◎'), sp('t-b', 'New request')) +
        hang(sp('t-d', '↳'), sp('t-d t-it', 'The summary updates when a turn answers.'))
      )
    if (isComplete(s)) return header('t-green', 'DONE', '') + hang(sp('t-green', '✓'), 'Objective met')
    if (!current(s)) return ''
    return (
      header('t-blue', 'NOW', stepNote(s)) +
      hang(sp('t-blue t-b', '◎'), sp('t-b', esc(current(s)))) +
      (s.lastTurn ? hang(sp('t-d', '↳'), sp('t-d t-it', esc(s.lastTurn))) : '')
    )
  }
  const nextBlock = (s) =>
    next(s) && !isComplete(s) ? header('t-violet', 'NEXT', '') + hang(sp('t-violet', '▸'), esc(next(s))) : ''
  const askBlock = (s) =>
    s.questions.length
      ? header('t-amber', 'WAITING ON YOU', `${s.questions.length} open`) +
        s.questions.map((q) => hang(sp('t-amber t-b', '?'), esc(q))).join('')
      : ''
  const join = (blocks) => blocks.filter(Boolean).join(SP)

  function titleRule(title, cols) {
    const side = Math.max(0, cols - 1 - title.length - 2)
    const left = Math.floor(side / 2)
    return line(sp('t-d', `${'─'.repeat(left)} ${title} ${'─'.repeat(side - left)}`))
  }

  // open: { done, decisions, parked }; act: the data-act prefix for fold buttons, or '' for a still picture.
  function pane(s, { cols = 34, open = {}, act = '', awaiting = false } = {}) {
    const count = `${doneCount(s)}/${s.steps.length}`
    const cells = Math.max(0, Math.min(28, cols - 1 - count.length))
    const out = [
      titleRule('c o m p a s s', cols),
      SP,
      header('t-blue', 'OBJECTIVE', `turn ${s.turn}`),
      line(sp('t-b', esc(s.title))),
      line(bar(s, cells)),
      SP,
      join([nowBlock(s, awaiting), nextBlock(s), askBlock(s)]),
    ]
    const folds = [
      [
        'done',
        'p',
        't-green',
        'DONE',
        `${doneCount(s)} steps`,
        '✓',
        s.steps.filter((step) => step.status === 'done').map((step) => step.text),
      ],
      ['decisions', 'd', 't-violet', 'DECIDED', String(s.decisions.length), '◇', s.decisions],
      ['parked', 'k', 't-violet', 'PARKED', String(s.parked.length), '◇', s.parked],
    ].filter((fold) => fold[6].length > 0)
    if (folds.length) out.push(SP)
    for (const [key, hot, cls, name, note, glyph, items] of folds) {
      const row = `<div class="t-row"><span>${sp('t-blue', `${hot}:`)} ${sp(`${cls} t-b`, `${open[key] ? '▾' : '▸'} ${name}`)}</span>${sp('t-d', note)}</div>`
      out.push(
        act ? `<button class="t-btn" data-act="${act}${key}" aria-expanded="${!!open[key]}">${row}</button>` : row,
      )
      if (open[key]) for (const item of items) out.push(hang(sp(cls, glyph), sp('t-d', esc(item))))
    }
    if (folds.length > 1) {
      const allOpen = folds.every((fold) => open[fold[0]])
      const label = line(`${sp('t-blue', 'a:')} ${sp('t-d', allOpen ? 'collapse all' : 'expand all')}`)
      out.push(SP, act ? `<button class="t-btn" data-act="${act}all">${label}</button>` : label)
    }
    return out.join('')
  }

  function band(s, { working = false, awaiting = false } = {}) {
    const right = s.questions.length ? `${sp('t-amber t-b', '?')} ${sp('t-d', `${s.questions.length} waiting`)}` : ''
    const glyph = working ? sp('t-orange', '✻') : sp('t-blue t-b', '◎')
    const title = sp('t-d', esc(s.title))
    let left = title
    if (awaiting)
      left = `${glyph} ${sp('t-b', 'New request')}  ${sp('t-d', '·  updates when a turn answers')}  ${title}`
    else if (isComplete(s)) left = `${sp('t-green t-b', '✓ Objective met')}  ${title}`
    else if (current(s))
      left = `${glyph} ${sp('t-b', esc(current(s)))}  ${sp('t-d', '·')}  ${sp('t-blue', `${doneCount(s)}/${s.steps.length}`)}  ${title}`
    return `<div class="t-row"><span class="t-grow t-nowrap">${left}</span>${right ? `<span class="t-nowrap">${right}</span>` : ''}</div>`
  }

  function card(s, { cols = 110 } = {}) {
    const left = join([nowBlock(s), nextBlock(s)])
    const right = askBlock(s)
    const body = cols >= 100 ? `<div class="t-cols2"><div>${left}</div><div>${right}</div></div>` : join([left, right])
    const counts = [
      doneCount(s) ? `${sp('t-green', '✓')} ${sp('t-d', `${doneCount(s)} done`)}` : '',
      s.decisions.length ? `${sp('t-violet', '◇')} ${sp('t-d', `${s.decisions.length} decided`)}` : '',
    ]
      .filter(Boolean)
      .join('  ')
    return (
      `<div class="t-frame"><span class="t-cap t-blue t-b" style="left:2ch">◎ ${esc(s.title)}</span>` +
      `<span class="t-cap t-d" style="right:2ch">turn ${s.turn}</span>${body}${SP}` +
      `<div class="t-row">${line(bar(s, 16))}<span>${counts}</span></div></div>`
    )
  }

  window.Compass = { pane, band, card, esc, sp, line, hang, SP }
})()
