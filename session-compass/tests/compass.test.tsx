import type { On } from 'claude-code'
import type { Engine } from 'claude-code/testing'
import { expect, test } from 'claude-code/testing'

import { parseSummary } from '../hooks/register'

const reply = (goal: string, now: string) => `Here you go:
{"goal": "${goal}", "now": "${now}", "lastTurn": "Read parquet reader", "questions": ["Keep JSONL fallback: yes / no"], "isDone": false}`
const REPLY = reply('Move datasets to Lance', 'Swapping reader')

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
  const value = parseSummary('{"goal": "Ship", "lastTurn": "Fixed reader.\\nAdded test."}')
  expect(value?.lastTurn).toBe('Fixed reader. Added test.')
})

test('parseSummary keeps valid JSON and drops garbage', () => {
  expect(parseSummary(REPLY)).toEqual({
    goal: 'Move datasets to Lance',
    now: 'Swapping reader',
    lastTurn: 'Read parquet reader',
    questions: ['Keep JSONL fallback: yes / no'],
    isDone: false,
  })
  expect(parseSummary('no json here')).toBe(null)
  expect(parseSummary('{"goal": ""}')).toBe(null)
  expect(parseSummary('{"goal": "Ship", "isDone": "yes"}')?.isDone).toBe(false)
})

test('parseSummary drops blank questions before it cuts the list', () => {
  expect(parseSummary('{"goal": "Ship", "questions": ["", "  ", "c", "b", "a", "z"]}')?.questions).toEqual([
    'c',
    'b',
    'a',
  ])
})

test('parseSummary keeps the newest questions of a full list, which the prompt puts first', () => {
  expect(parseSummary('{"goal": "Ship", "questions": ["d", "c", "b", "a"]}')?.questions).toEqual(['d', 'c', 'b'])
})

test('/compass forks once and the band shows the goal, the step in progress, the last turn and each question', async ($, on) => {
  let forks = 0
  let effort: string | undefined
  on('command.register', () => ({ value: { command: 'compass' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.fork', (_, e) => {
    forks += 1
    effort = e.effort
    return { value: { isAnswered: true, text: REPLY, usage: USAGE } } as const
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run(COMMAND)
  expect(forks).toBe(1)
  expect(effort).toBe('low')
  for (const text of [
    '◎ Goal',
    'Move datasets to Lance',
    '▸ Now',
    'Swapping reader',
    '✓ Just did',
    'Read parquet reader',
    '? Waiting on you',
    'Keep JSONL fallback: yes / no',
  ])
    expect(await bandText($, new RegExp(`^${text.replace('?', '\\?')}$`))).toBe(text)
})

test('a summary with only a goal draws the Goal row alone', async ($, on) => {
  on('model.fork', () => ({ value: { isAnswered: true, text: '{"goal": "Ship"}', usage: USAGE } }) as const)
  await $.command.run(COMMAND)
  expect(await bandText($, /^Ship$/)).toBe('Ship')
  expect(await bandText($, /(Now|Just did|Waiting on you)$/)).toBe(undefined)
})

test('the Goal label is never grey, and its value is', async ($, on) => {
  on('model.fork', () => ({ value: { isAnswered: true, text: '{"goal": "Ship"}', usage: USAGE } }) as const)
  await $.command.run(COMMAND)
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await band.find({ type: 'Text', text: /^◎ Goal$/ }))?.props.dimColor).toBeFalsy()
  expect((await band.find({ type: 'Text', text: /^Ship$/ }))?.props.dimColor).toBe(true)
  await band.unmount()
})

test('two or more questions each get a bullet', async ($, on) => {
  const text = '{"goal": "Ship", "questions": ["Pick max retries: 3 / 5", "Pick jitter: full / equal"]}'
  on('model.fork', () => ({ value: { isAnswered: true, text, usage: USAGE } }) as const)
  await $.command.run(COMMAND)
  expect(await bandText($, /^• Pick max/)).toBe('• Pick max retries: 3 / 5')
  expect(await bandText($, /^• Pick jitter/)).toBe('• Pick jitter: full / equal')
})

// The color of the band's Now label.
async function glyphColor($: Engine, on: On): Promise<unknown> {
  on('model.fork', () => ({ value: { isAnswered: true, text: REPLY, usage: USAGE } }) as const)
  await $.command.run(COMMAND)
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const color = (await band.find({ type: 'Text', text: /^▸ Now$/ }))?.props.color
  await band.unmount()
  return color
}

test('the accent is blue by default', async ($, on) => {
  expect(await glyphColor($, on)).toBe('suggestion')
})

test('the palette setting recolors the band', { options: { palette: 'lagoon' } }, async ($, on) => {
  expect(await glyphColor($, on)).toBe('planMode')
})

const ROLE_OPTIONS = {
  accentColor: '#000001',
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
  for (const role of [/^▸ Now$/, /^\? Waiting on you$/, /^✓ Just did$/])
    colors.push((await band.find({ type: 'Text', text: role }))?.props.color)
  await band.unmount()
  const working = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: true }, surface: 'terminal' })
  colors.push((await working.find({ type: 'Text', text: /^✻$/ }))?.props.color)
  await working.unmount()
  expect(colors).toEqual(Object.values(ROLE_OPTIONS))
  text = '{"goal": "Docs", "isDone": true}'
  await $.command.run(COMMAND)
  const reached = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await reached.find({ type: 'Text', text: /^Goal reached$/ }))?.props.color).toBe(ROLE_OPTIONS.doneColor)
  await reached.unmount()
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
  expect(await bandText($, /^Swapping reader$/)).toBe('Swapping reader')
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
    return {
      value: { isAnswered: true, text: reply('Move datasets to Lance', `step ${forks}`), usage: USAGE },
    } as const
  })

  const first = $.command.run(COMMAND)
  await settle(() => forks === 1)
  await $.turn.complete(TURN_END)
  release()
  await first
  expect(forks).toBe(2)
  expect(await bandText($, /^step 2$/)).toBe('step 2')
})

test('a reached goal shows "New request" from a new turn until an answered turn is summarized', async ($, on) => {
  // A done summary that still names a step must not draw it.
  const done = '{"goal": "Write docs", "now": "Publishing", "isDone": true}'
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
  const state = () => bandText($, /Goal reached|New request/)
  expect(await state()).toBe('Goal reached')
  expect(await bandText($, /Publishing/)).toBe(undefined)

  // The new request's turn dies on an API error: no summary covers it, even after a manual refresh.
  await $.turn.start({ text: 'now rename the command', turnId: 'a' })
  expect(await state()).toBe('New request')
  expect(await bandText($, /Publishing/)).toBe(undefined)
  await $.turn.complete({ ...TURN_END, reason: 'error', turnId: 'a' })
  await $.command.run(COMMAND)
  expect(await state()).toContain('New request')

  await $.turn.start({ text: 'try again', turnId: 'b' })
  await $.turn.complete({ ...TURN_END, turnId: 'b' })
  await settle(() => forks === 3)
  await settle(() => false)
  expect(await state()).toContain('Goal reached')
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
  expect(await bandText($, /^Swapping reader$/)).toBe('Swapping reader')
  await $.turn.complete(TURN_END)
  await settle(() => forks === 2)
  await $.session.end({ reason: 'clear', sessionId: 's', resume: { id: 's' } })
  release()
  await settle(() => false)
  expect(await bandText($, /Swapping reader/)).toBe(undefined)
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
  expect(await bandText($, /^Swapping reader$/)).toBe('Swapping reader')
})

const ENV = { CLAUDE_PLUGIN_DATA: '/data', CLAUDE_CODE_SESSION_ID: 's1' }

test(
  'with saveSummaries on, each summary is written to the session file with its time',
  { options: { saveSummaries: true } },
  async ($, on) => {
    const writes: { path: string; text: string }[] = []
    on('model.fork', () => ({ value: { isAnswered: true, text: REPLY, usage: USAGE } }) as const)
    on('process.hookEnv', () => ({ value: ENV }))
    on('clock.now', () => ({ value: 0 }))
    const renames: { from: string; to: string }[] = []
    on('fs.write', (_, e) => {
      writes.push({ path: e.path, text: e.text })
      return { value: undefined }
    })
    on('fs.rename', (_, e) => {
      renames.push({ from: e.from, to: e.to })
      return { value: undefined }
    })
    await $.command.run(COMMAND)
    expect(writes.map((write) => write.path)).toEqual(['/data/summaries/s1.json.tmp'])
    expect(renames).toEqual([{ from: '/data/summaries/s1.json.tmp', to: '/data/summaries/s1.json' }])
    expect(JSON.parse(writes[0]?.text ?? '')).toEqual({ ...parseSummary(REPLY), updatedAt: '1970-01-01T00:00:00.000Z' })
  },
)

test('summaries are written by default', async ($, on) => {
  let writes = 0
  on('model.fork', () => ({ value: { isAnswered: true, text: REPLY, usage: USAGE } }) as const)
  on('process.hookEnv', () => ({ value: ENV }))
  on('clock.now', () => ({ value: 0 }))
  on('fs.write', () => {
    writes += 1
    return { value: undefined }
  })
  on('fs.rename', () => ({ value: undefined }))
  await $.command.run(COMMAND)
  expect(writes).toBe(1)
})

test('summaries are not written with saveSummaries off', { options: { saveSummaries: false } }, async ($, on) => {
  let writes = 0
  on('model.fork', () => ({ value: { isAnswered: true, text: REPLY, usage: USAGE } }) as const)
  on('process.hookEnv', () => ({ value: ENV }))
  on('fs.write', () => {
    writes += 1
    return { value: undefined }
  })
  await $.command.run(COMMAND)
  expect(writes).toBe(0)
})

test(
  'session start deletes saved summaries older than keepDays, even with saving off',
  { options: { saveSummaries: false, keepDays: 7 } },
  async ($, on) => {
    const day = 24 * 60 * 60 * 1000
    const removed: string[] = []
    on('command.register', () => ({ value: { command: 'compass' } }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('process.hookEnv', () => ({ value: ENV }))
    on('clock.now', () => ({ value: 10 * day }))
    on('fs.exists', () => ({ value: true }))
    on(
      'fs.list',
      () =>
        ({
          value: [
            { name: 'old.json', kind: 'file', size: 1, mtimeMs: 2 * day, isLink: false },
            { name: 'new.json', kind: 'file', size: 1, mtimeMs: 4 * day, isLink: false },
          ],
        }) as const,
    )
    on('fs.remove', (_, e) => {
      removed.push(e.path)
      return { value: undefined }
    })
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    expect(removed).toEqual(['/data/summaries/old.json'])
  },
)
