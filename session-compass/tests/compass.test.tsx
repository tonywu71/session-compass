import type { On } from 'claude-code'
import type { Engine } from 'claude-code/testing'
import { expect, test } from 'claude-code/testing'

import { parseSummary } from '../hooks/register'

const reply = (title: string, now: string) => `Here you go:
{"title": "${title}", "now": "${now}", "next": "Benchmark throughput", "questions": ["JSONL fallback: keep / drop"], "isDone": false}`
const REPLY = reply('Lance migration', 'Swap reader')

const USAGE = { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
const COMMAND = {
  command: 'compass',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 120 },
  args: '',
} as const
const TURN_END = { reason: 'answer', answer: '', durationMs: 1, isAborted: false, turnId: 't' } as const

const BAND = {
  plugin: 'session-compass',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 6,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 6 },
    view: {},
  },
} as const

// Mounts the band, reads the first Text matching the pattern, and unmounts.
async function bandText($: Engine, pattern: RegExp): Promise<string | undefined> {
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const text = (await band.find({ type: 'Text', text: pattern }))?.text
  await band.unmount()
  return text
}

// Lets voided work (a refresh started by turn.complete) run before the test reads its result.
async function settle(isDone: () => boolean): Promise<void> {
  for (let i = 0; i < 1000 && !isDone(); i++) await Promise.resolve()
}

test('parseSummary flattens newlines in a field', () => {
  const value = parseSummary('{"title": "Ship", "now": "Fix reader.\\nAdd test."}')
  expect(value?.now).toBe('Fix reader. Add test.')
})

test('parseSummary keeps valid JSON and drops garbage', () => {
  expect(parseSummary(REPLY)).toEqual({
    title: 'Lance migration',
    now: 'Swap reader',
    next: 'Benchmark throughput',
    questions: ['JSONL fallback: keep / drop'],
    isDone: false,
  })
  expect(parseSummary('no json here')).toBe(null)
  expect(parseSummary('{"title": ""}')).toBe(null)
  expect(parseSummary('{"title": "Ship", "isDone": "yes"}')?.isDone).toBe(false)
})

test('parseSummary drops blank questions before it cuts the list', () => {
  expect(parseSummary('{"title": "Ship", "questions": ["", "  ", "c", "b", "a", "z"]}')?.questions).toEqual([
    'c',
    'b',
    'a',
  ])
})

test('parseSummary keeps the newest questions of a full list, which the prompt puts first', () => {
  expect(parseSummary('{"title": "Ship", "questions": ["d", "c", "b", "a"]}')?.questions).toEqual(['d', 'c', 'b'])
})

test('/compass forks once and the band shows the step, the title, the next step and each question', async ($, on) => {
  let forks = 0
  on('command.register', () => ({ value: { command: 'compass' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.fork', () => {
    forks += 1
    return { value: { isAnswered: true, text: REPLY, usage: USAGE } } as const
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run(COMMAND)
  expect(forks).toBe(1)
  expect(await bandText($, /Swap reader/)).toBe('◎ Now: Swap reader  ·  Lance migration')
  expect(await bandText($, /^Next: /)).toBe('Next: Benchmark throughput')
  expect(await bandText($, /JSONL fallback/)).toBe('JSONL fallback: keep / drop')
})

test('a summary with no step draws the bare title in the band, and no next step', async ($, on) => {
  const text = '{"title": "Ship", "next": "Write the docs"}'
  on('model.fork', () => ({ value: { isAnswered: true, text, usage: USAGE } }) as const)
  await $.command.run(COMMAND)
  expect(await bandText($, /Ship/)).toBe('Ship')
  expect(await bandText($, /^Next: /)).toBe(undefined)
})

// The color of the band's ◎ glyph.
async function glyphColor($: Engine, on: On): Promise<unknown> {
  on('model.fork', () => ({ value: { isAnswered: true, text: REPLY, usage: USAGE } }) as const)
  await $.command.run(COMMAND)
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const color = (await band.find({ type: 'Text', text: /^◎$/ }))?.props.color
  await band.unmount()
  return color
}

test('the accent is the Claude Code orange by default', async ($, on) => {
  expect(await glyphColor($, on)).toBe('claude')
})

test('the palette setting recolors the band', { options: { palette: 'lagoon' } }, async ($, on) => {
  expect(await glyphColor($, on)).toBe('planMode')
})

const ROLE_OPTIONS = {
  accentColor: '#000001',
  nextColor: '#000002',
  waitingColor: '#000003',
  workingColor: '#000004',
  doneColor: '#000005',
}
test('each color setting recolors its own role', { options: ROLE_OPTIONS }, async ($, on) => {
  let text: string = REPLY
  on('model.fork', () => ({ value: { isAnswered: true, text, usage: USAGE } }) as const)
  await $.command.run(COMMAND)
  const colors = []
  const idle = await $.ui.mount({ ...BAND, surface: 'terminal' })
  for (const glyph of [/^◎$/, /^▸$/, /^\?$/]) colors.push((await idle.find({ type: 'Text', text: glyph }))?.props.color)
  await idle.unmount()
  const working = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: true }, surface: 'terminal' })
  colors.push((await working.find({ type: 'Text', text: /^✻$/ }))?.props.color)
  await working.unmount()
  text = '{"title": "Docs", "isDone": true}'
  await $.command.run(COMMAND)
  const met = await $.ui.mount({ ...BAND, surface: 'terminal' })
  colors.push((await met.find({ type: 'Text', text: /^✓ Done$/ }))?.props.color)
  await met.unmount()
  expect(colors).toEqual(Object.values(ROLE_OPTIONS))
})

test(
  'a color setting overrides its role in the palette',
  { options: { palette: 'lagoon', accentColor: '#ff8800' } },
  async ($, on) => {
    expect(await glyphColor($, on)).toBe('#ff8800')
  },
)

test('a subagent turn neither counts nor forks; a main turn does both', async ($, on) => {
  let forks = 0
  on('turn.complete', () => ({ text: '' }))
  on('model.fork', () => {
    forks += 1
    return { value: { isAnswered: true, text: REPLY, usage: USAGE } } as const
  })

  await $.turn.complete({ ...TURN_END, agentId: 'sub-1' })
  expect(forks).toBe(0)
  await $.turn.complete(TURN_END)
  await settle(() => forks === 1)
  await settle(() => false)
  expect(forks).toBe(1)
  expect(await bandText($, /^Swap reader$/)).toBe('Swap reader')
})

test('a turn that ends during a fork queues one more run and the waiting caller gets it', async ($, on) => {
  let forks = 0
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  on('turn.complete', () => ({ text: '' }))
  on('model.fork', async () => {
    forks += 1
    if (forks === 1) await gate
    return { value: { isAnswered: true, text: reply('Lance migration', `step ${forks}`), usage: USAGE } } as const
  })

  const first = $.command.run(COMMAND)
  await settle(() => forks === 1)
  await $.turn.complete(TURN_END)
  release()
  await first
  expect(forks).toBe(2)
  expect(await bandText($, /^step 2$/)).toBe('step 2')
})

test('a met objective shows "New request" from a new turn until an answered turn is summarized', async ($, on) => {
  // A done summary that still names steps must not draw them.
  const done = '{"title": "Docs", "now": "Write docs", "next": "Publish", "isDone": true}'
  let forks = 0
  on('command.register', () => ({ value: { command: 'compass' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.fork', () => {
    forks += 1
    return { value: { isAnswered: true, text: done, usage: USAGE } } as const
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run(COMMAND)
  const state = () => bandText($, /✓ Done|New request/)
  expect(await state()).toBe('✓ Done  ·  Docs')
  expect(await bandText($, /^Next: /)).toBe(undefined)

  // The new request's turn dies on an API error: no summary covers it, even after a manual refresh.
  await $.turn.start({ text: 'now rename the command', turnId: 'a' })
  expect(await state()).toBe('◎ New request  ·  Docs')
  expect(await bandText($, /^Next: /)).toBe(undefined)
  await $.turn.complete({ ...TURN_END, reason: 'error', turnId: 'a' })
  await $.command.run(COMMAND)
  expect(await state()).toContain('New request')

  await $.turn.start({ text: 'try again', turnId: 'b' })
  await $.turn.complete({ ...TURN_END, turnId: 'b' })
  await settle(() => forks === 3)
  await settle(() => false)
  expect(await state()).toContain('✓ Done')
})

test("the fork's prompt carries the turn's answer, which the replayed request lacks", async ($, on) => {
  const prompts: string[] = []
  on('turn.complete', () => ({ text: '' }))
  on('model.fork', (_, e) => {
    prompts.push(e.prompt)
    return { value: { isAnswered: true, text: REPLY, usage: USAGE } } as const
  })

  await $.turn.complete({ ...TURN_END, answer: 'Done. Should I use Postgres or SQLite?' })
  await settle(() => prompts.length === 1)
  expect(prompts[0]).toContain('Your last reply in this session:\nDone. Should I use Postgres or SQLite?')
})

test('/clear drops the summary and counters, and a fork from before it writes nothing', async ($, on) => {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let forks = 0
  on('turn.complete', () => ({ text: '' }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  on('model.fork', async () => {
    forks += 1
    if (forks === 2) await gate
    return { value: { isAnswered: true, text: REPLY, usage: USAGE } } as const
  })

  await $.command.run(COMMAND)
  expect(await bandText($, /^Swap reader$/)).toBe('Swap reader')
  await $.turn.complete(TURN_END)
  await settle(() => forks === 2)
  await $.session.end({ reason: 'clear', sessionId: 's', resume: { id: 's' } })
  release()
  await settle(() => false)
  expect(await bandText($, /Swap reader/)).toBe(undefined)
})

test('/compass while a turn-started fork runs answers at once instead of waiting on it', async ($, on) => {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let forks = 0
  on('turn.complete', () => ({ text: '' }))
  on('model.fork', async () => {
    forks += 1
    await gate
    return { value: { isAnswered: true, text: REPLY, usage: USAGE } } as const
  })

  await $.turn.complete(TURN_END)
  await settle(() => forks === 1)
  const answer = await $.command.run(COMMAND)
  expect(answer.text).toContain('already being written')
  release()
  await settle(() => false)
  expect(forks).toBe(1)
  expect(await bandText($, /^Swap reader$/)).toBe('Swap reader')
})
