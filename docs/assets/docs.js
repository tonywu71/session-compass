// Docs page behavior: colored code blocks with a copy button, heading anchors, and the active table of contents entry.
;(() => {
  const esc = (text) => text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])

  // Each rule is [class, regex source]. Sources must not contain capturing groups.
  const RULES = {
    sh: [
      ['c-com', '#.*'],
      ['c-str', '"[^"\\n]*"|\'[^\'\\n]*\''],
      ['c-cmd', '^[/\\w.-]+'],
      ['c-flag', '(?<=\\s)--?[\\w-]+'],
    ],
    json: [
      ['c-key', '"(?:\\\\.|[^"\\\\])*"(?=\\s*:)'],
      ['c-str', '"(?:\\\\.|[^"\\\\])*"'],
      ['c-lit', '\\b(?:true|false|null)\\b'],
      ['c-num', '-?\\d+(?:\\.\\d+)?'],
      ['c-punc', '[{}\\[\\],:]'],
    ],
  }

  function highlight(text, rules) {
    const pattern = new RegExp(rules.map(([, source]) => `(${source})`).join('|'), 'gm')
    let out = '',
      last = 0
    for (const match of text.matchAll(pattern)) {
      const rule = rules[match.slice(1).findIndex((group) => group !== undefined)]
      out += `${esc(text.slice(last, match.index))}<span class="${rule[0]}">${esc(match[0])}</span>`
      last = match.index + match[0].length
    }
    return out + esc(text.slice(last))
  }

  // <pre data-lang="sh">…</pre> becomes a block with a header, colors and a copy button.
  function enhance(pre) {
    const lang = pre.dataset.lang || 'text'
    const text = pre.textContent.replace(/^\n|\n\s*$/g, '')
    const box = document.createElement('div')
    box.className = 'code'
    box.innerHTML = `<div class="code-head"><span>${pre.dataset.label || lang}</span><button class="copy" type="button">Copy</button></div>`
    pre.replaceWith(box)
    pre.innerHTML = RULES[lang] ? highlight(text, RULES[lang]) : esc(text)
    box.append(pre)
    const button = box.querySelector('.copy')
    button.addEventListener('click', async () => {
      await navigator.clipboard.writeText(pre.dataset.copy || text)
      button.textContent = 'Copied'
      button.classList.add('done')
      setTimeout(() => {
        button.textContent = 'Copy'
        button.classList.remove('done')
      }, 1500)
    })
  }
  document.querySelectorAll('pre[data-lang]').forEach(enhance)
  window.Docs = { enhance }

  for (const h of document.querySelectorAll('article h2[id]')) {
    h.insertAdjacentHTML('afterbegin', `<a class="anchor" href="#${h.id}" aria-label="Link to this section">#</a>`)
  }

  const links = [...document.querySelectorAll('.toc a[href^="#"]')]
  const targets = links.map((a) => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean)
  function markActive() {
    let current = targets[0]
    for (const target of targets) if (target.getBoundingClientRect().top < 140) current = target
    // The last section is often too short to reach the top, so mark it at the bottom of the page.
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) current = targets[targets.length - 1]
    for (const a of links) a.classList.toggle('on', a.getAttribute('href') === `#${current.id}`)
  }
  if (targets.length) {
    markActive()
    addEventListener('scroll', markActive, { passive: true })
  }

  // Light is the default (set by the inline script in each page's head); the choice is kept per browser when storage is available.
  const toggle = document.querySelector('.theme-toggle')
  const root = document.documentElement
  const showTheme = () => {
    const isLight = root.dataset.theme === 'light'
    toggle.textContent = isLight ? '☾' : '☀'
    toggle.setAttribute('aria-label', isLight ? 'Switch to dark mode' : 'Switch to light mode')
  }
  if (toggle) {
    showTheme()
    toggle.addEventListener('click', () => {
      const theme = root.dataset.theme === 'light' ? 'dark' : 'light'
      root.dataset.theme = theme
      try {
        localStorage.setItem('theme', theme)
      } catch {}
      showTheme()
    })
  }

  // The star count stays hidden if GitHub can't be reached or rate-limits the request.
  const stars = document.getElementById('gh-stars')
  if (stars)
    fetch('https://api.github.com/repos/tonywu71/session-compass')
      .then((response) => (response.ok ? response.json() : null))
      .then((repo) => {
        if (typeof repo?.stargazers_count !== 'number') return
        stars.textContent = repo.stargazers_count.toLocaleString('en-US')
        stars.parentElement.hidden = false
      })
      .catch(() => {})
})()
