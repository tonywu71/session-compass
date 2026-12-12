import type { On } from 'claude-code'
import type { Engine } from 'claude-code/testing'
import { expect, test } from 'claude-code/testing'

import { parseSummary } from '../hooks/register'

const reply = (title: string, now: string) => `Here you go:
{"title": "${title}", "goals": ["${now}", "Benchmark throughput"], "lastTurn": "Read parquet reader", "questions": ["JSONL fallback: keep / drop"], "isDone": false}`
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
  const value = parseSummary('{"title": "Ship", "lastTurn": "Fixed reader.\\nAdded test."}')
  expect(value?.lastTurn).toBe('Fixed reader. Added test.')
})

test('parseSummary keeps valid JSON and drops garbage', () => {
  expect(parseSummary(REPLY)).toEqual({
    title: 'Lance migration',
    goals: ['Swap reader', 'Benchmark throughput'],
    lastTurn: 'Read parquet reader',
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

test('/compass forks once and the band shows the context, the goals on one line, the last turn and each question', async ($, on) => {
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
  expect(await bandText($, /Swap reader {2}/)).toBe('Swap reader  →  Benchmark throughput')
  for (const text of [
    '◎ Context',
    'Lance migration',
    '▸ Goal',
    'Swap reader',
    'Benchmark throughput',
    '✓ Just did',
    'Read parquet reader',
    '? Waiting on you',
    'JSONL fallback: keep / drop',
  ])
    expect(await bandText($, new RegExp(`^${text.replace('?', '\\?')}$`))).toBe(text)
})

test('a summary with only a title draws the Context row alone', async ($, on) => {
  on('model.fork', () => ({ value: { isAnswered: true, text: '{"title": "Ship"}', usage: USAGE } }) as const)
  await $.command.run(COMMAND)
  expect(await bandText($, /^Ship$/)).toBe('Ship')
  expect(await bandText($, /(Goal|Just did|Waiting on you)$/)).toBe(undefined)
})

test('two or more questions each get a bullet', async ($, on) => {
  const text = '{"title": "Ship", "questions": ["Max retries: 3 / 5", "Jitter: full / equal"]}'
  on('model.fork', () => ({ value: { isAnswered: true, text, usage: USAGE } }) as const)
  await $.command.run(COMMAND)
  expect(await bandText($, /^• Max/)).toBe('• Max retries: 3 / 5')
  expect(await bandText($, /^• Jitter/)).toBe('• Jitter: full / equal')
})

// The color of the band's Goal label.
async function glyphColor($: Engine, on: On): Promise<unknown> {
  on('model.fork', () => ({ value: { isAnswered: true, text: REPLY, usage: USAGE } }) as const)
  await $.command.run(COMMAND)
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const color = (await band.find({ type: 'Text', text: /^▸ Goal$/ }))?.props.color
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
  doneColor: '#000004',
  workingColor: '#000005',
}
test('each color setting recolors its own role', { options: ROLE_OPTIONS }, async ($, on) => {
  let text: string = REPLY
  on('model.fork', () => ({ value: { isAnswered: true, text, usage: USAGE } }) as const)
  await $.command.run(COMMAND)
  const colors = []
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  for (const role of [/^▸ Goal$/, /^Benchmark throughput$/, /^\? Waiting on you$/, /^✓ Just did$/])
    colors.push((await band.find({ type: 'Text', text: role }))?.props.color)
  await band.unmount()
  const working = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: true }, surface: 'terminal' })
  colors.push((await working.find({ type: 'Text', text: /^✻$/ }))?.props.color)
  await working.unmount()
  expect(colors).toEqual(Object.values(ROLE_OPTIONS))
  text = '{"title": "Docs", "isDone": true}'
  await $.command.run(COMMAND)
  const met = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await met.find({ type: 'Text', text: /^✓ Done$/ }))?.props.color).toBe(ROLE_OPTIONS.doneColor)
  await met.unmount()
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
  // A done summary that still names goals must not draw them.
  const done = '{"title": "Docs", "goals": ["Write docs", "Publish"], "isDone": true}'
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
  expect(await state()).toBe('✓ Done')
  expect(await bandText($, /^(Write docs|Publish)$/)).toBe(undefined)

  // The new request's turn dies on an API error: no summary covers it, even after a manual refresh.
  await $.turn.start({ text: 'now rename the command', turnId: 'a' })
  expect(await state()).toBe('New request')
  expect(await bandText($, /^(Write docs|Publish)$/)).toBe(undefined)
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
  // With no summary the band defers to the engine, which this stands in for.
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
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
  expect(await bandText($, /engine/)).toBe('engine')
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
