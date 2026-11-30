import type { On } from 'claude-code'
import type { Engine } from 'claude-code/testing'
import { expect, test } from 'claude-code/testing'

import { parseSummary } from '../hooks/register'

const reply = (title: string, current: string) => `Here you go:
{"title": "${title}", "objective": "Move SFT dataloading from JSONL to Lance",
 "steps": [{"text": "Write converter", "status": "done"},
           {"text": "${current}", "status": "doing"},
           {"text": "Benchmark throughput", "status": "todo"}],
 "decisions": ["64k rows per fragment"], "questions": ["Keep JSONL fallback?"],
 "parked": [], "lastTurn": "Swapped the reader"}`
const REPLY = reply('Lance migration', 'Swap reader')

const USAGE = { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
const COMMAND = {
  command: 'compass',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 120 },
} as const
const TURN_END = { reason: 'answer', answer: '', durationMs: 1, isAborted: false, turnId: 't' } as const

const PANE = {
  plugin: 'session-compass',
  component: 'Pane',
  requestId: 'session-compass',
  props: {
    title: 'Compass',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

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

// Mounts the pane, reads the first Text matching the pattern, and unmounts.
async function paneText($: Engine, pattern: RegExp): Promise<string> {
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const text = (await pane.find({ type: 'Text', text: pattern }))?.text ?? ''
  await pane.unmount()
  return text
}

// Lets voided work (a refresh started by turn.complete) run before the test reads its result.
async function settle(isDone: () => boolean): Promise<void> {
  for (let i = 0; i < 1000 && !isDone(); i++) await Promise.resolve()
}

test('parseSummary flattens newlines in a field', () => {
  const value = parseSummary('{"objective": "Ship", "lastTurn": "Fixed reader.\\nAdded test."}')
  expect(value?.lastTurn).toBe('Fixed reader. Added test.')
})

test('parseSummary keeps valid JSON and drops garbage', () => {
  expect(parseSummary(REPLY)?.steps.length).toBe(3)
  expect(parseSummary('no json here')).toBe(null)
  expect(parseSummary('{"objective": ""}')).toBe(null)
  expect(parseSummary('{"objective": "Ship it"}')?.title).toBe('Ship it')
})

test('parseSummary keeps the newest items of a full list, which the prompt puts first', () => {
  expect(parseSummary('{"objective": "Ship", "decisions": ["e", "d", "c", "b", "a"]}')?.decisions).toEqual([
    'e',
    'd',
    'c',
    'b',
  ])
})

test('/compass with no argument opens the pane with the focus and writes no summary', async ($, on) => {
  const opened: { id: string; focus?: boolean }[] = []
  let forks = 0
  on('ui.open', (_, e) => {
    opened.push({ id: e.id, focus: e.focus })
    return { value: { isPlaced: true } }
  })
  on('model.fork', () => {
    forks += 1
    return { value: { isAnswered: true, text: REPLY, usage: USAGE } } as const
  })
  const answer = await $.command.run({ ...COMMAND, args: '' })
  expect(opened).toEqual([{ id: 'session-compass', focus: true }])
  expect(forks).toBe(0)
  expect(answer.text).toContain('Compass pane opened')
})

test('/compass says why when the pane cannot open', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: false, reason: 'no-surface' } }))
  const answer = await $.command.run({ ...COMMAND, args: '' })
  expect(answer.text).toContain('could not open here: no-surface')
  expect(answer.text).not.toContain('Compass pane opened')
})

test('a summary with no steps draws the bare title in the band', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('model.fork', () => ({ value: { isAnswered: true, text: '{"objective": "Ship"}', usage: USAGE } }) as const)
  await $.command.run({ ...COMMAND, args: 'refresh' })
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await band.find({ type: 'Text', text: /Ship/ }))?.text).toBe('Ship')
  await band.unmount()
})

// The color of the ◎ glyph in the band and in the pane's NOW section.
async function glyphColors($: Engine, on: On): Promise<unknown[]> {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('model.fork', () => ({ value: { isAnswered: true, text: REPLY, usage: USAGE } }) as const)
  await $.command.run({ ...COMMAND, args: 'refresh' })
  const colors = []
  for (const view of [BAND, PANE]) {
    const mounted = await $.ui.mount({ ...view, surface: 'terminal' })
    colors.push((await mounted.find({ type: 'Text', text: /^◎$/ }))?.props.color)
    await mounted.unmount()
  }
  return colors
}

test('the accent is the Claude Code orange by default', async ($, on) => {
  expect(await glyphColors($, on)).toEqual(['claude', 'claude'])
})

test('the palette setting recolors the band and the pane', { options: { palette: 'lagoon' } }, async ($, on) => {
  expect(await glyphColors($, on)).toEqual(['planMode', 'planMode'])
})

const ROLE_OPTIONS = {
  accentColor: '#000001',
  doneColor: '#000002',
  waitingColor: '#000003',
  nextColor: '#000004',
  workingColor: '#000005',
}
test('each color setting recolors its own role', { options: ROLE_OPTIONS }, async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('model.fork', () => ({ value: { isAnswered: true, text: REPLY, usage: USAGE } }) as const)
  await $.command.run({ ...COMMAND, args: 'refresh' })
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const colors = []
  for (const glyph of [/^◎$/, /^✓$/, /^\?$/, /^▸$/])
    colors.push((await pane.find({ type: 'Text', text: glyph }))?.props.color)
  await pane.unmount()
  const band = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: true }, surface: 'terminal' })
  colors.push((await band.find({ type: 'Text', text: /^✻$/ }))?.props.color)
  await band.unmount()
  expect(colors).toEqual(Object.values(ROLE_OPTIONS))
})

test(
  'a color setting overrides its role in the palette',
  { options: { palette: 'lagoon', accentColor: '#ff8800' } },
  async ($, on) => {
    expect(await glyphColors($, on)).toEqual(['#ff8800', '#ff8800'])
  },
)

test('with no step doing, NEXT is the todo after the first one, and LATER folds on its own', async ($, on) => {
  const todo = `{"objective": "Ship", "steps": [{"text": "A", "status": "todo"}, {"text": "B", "status": "todo"}],
    "parked": ["Tidy the logs"]}`
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('model.fork', () => ({ value: { isAnswered: true, text: todo, usage: USAGE } }) as const)
  await $.command.run({ ...COMMAND, args: 'refresh' })

  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await pane.find({ type: 'Text', text: /^B$/ }))?.text).toBe('B')
  expect((await pane.find({ type: 'Text', text: /LATER/ }))?.text).toContain('LATER')
  expect((await pane.find({ type: 'Text', text: /^Tidy the logs$/ }))?.text).toBe('Tidy the logs')
  await pane.press({ key: 'parked' })
  expect(await pane.find({ type: 'Text', text: /^Tidy the logs$/ })).toBe(undefined)
  await pane.unmount()
})

test('the band button opens the pane without the focus, closes it, and raises it when hidden', async ($, on) => {
  const opened: { focus?: boolean }[] = []
  let closes = 0
  let isHidden = false
  on('command.register', () => ({ value: { command: 'compass' } }))
  on('model.fork', () => ({ value: { isAnswered: true, text: REPLY, usage: USAGE } }) as const)
  on('ui.open', (_, e) => {
    opened.push(e)
    return { value: { isPlaced: true } }
  })
  on('ui.close', () => {
    closes += 1
    return { value: undefined }
  })
  on('ui.panes', () => ({
    value:
      opened.length > closes
        ? [{ id: 'session-compass', title: 'Compass', isShown: !isHidden, isFocused: false, isPlaced: true }]
        : [],
  }))
  await $.command.run({ ...COMMAND, args: 'refresh' })
  opened.length = 0

  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await band.press({ key: 'pane' })
  expect(opened.map((e) => e.focus)).toEqual([undefined])
  await band.press({ key: 'pane' })
  expect(closes).toBe(1)

  // Open again, then another pane covers it: the press brings it to the front instead of closing it.
  await band.press({ key: 'pane' })
  isHidden = true
  await band.press({ key: 'pane' })
  expect(opened.map((e) => e.focus)).toEqual([undefined, undefined, true])
  expect(closes).toBe(1)
  await band.unmount()
})

test('/compass refresh forks once, opens the pane, and band and pane show the summary', async ($, on) => {
  const opened: string[] = []
  on('ui.open', (_, e) => {
    opened.push(e.id)
    return { value: { isPlaced: true } }
  })
  let forks = 0
  let openedBeforeFork = -1
  on('command.register', () => ({ value: { command: 'compass' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.fork', () => {
    forks += 1
    openedBeforeFork = opened.length
    return { value: { isAnswered: true, text: REPLY, usage: USAGE } } as const
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run({ ...COMMAND, args: 'refresh' })
  expect(forks).toBe(1)
  expect(opened).toEqual(['session-compass'])
  expect(openedBeforeFork).toBe(1)

  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const bandText = (await band.find({ type: 'Text', text: /Swap reader/ }))?.text ?? ''
  expect(bandText.indexOf('Swap reader')).toBeLessThan(bandText.indexOf('Lance migration'))
  expect(bandText).toContain('Now: Swap reader  ·  1/3 done  ·  Lance migration')
  expect((await band.find({ type: 'Text', text: /waiting/ }))?.text).toBe('  ? 1 waiting')
  expect(await band.find({ type: 'Text', text: /next/ })).toBe(undefined)
  await band.unmount()

  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await pane.find({ type: 'Text', text: /Keep JSONL/ }))?.text).toContain('Keep JSONL fallback?')
  expect((await pane.find({ type: 'Text', text: /64k rows/ }))?.text).toBe('64k rows per fragment')
  expect((await pane.find({ type: 'Text', text: /^NEXT$/ }))?.text).toBe('NEXT')
  expect(await pane.find({ type: 'Text', text: /step 2 of 3/ })).toBe(undefined)
  expect((await pane.find({ type: 'Text', text: /^1 step$/ }))?.text).toBe('1 step')
  const rule = (await pane.find({ type: 'Text', text: /c o m p a s s/ }))?.text ?? ''
  expect(rule.length).toBe(39)
  expect(rule).toContain('─ c o m p a s s ─')
  expect((await pane.find({ type: 'Text', text: /^Write converter$/ }))?.text).toBe('Write converter')
  await pane.press({ key: 'all' })
  expect(await pane.find({ type: 'Text', text: /64k rows/ })).toBe(undefined)
  expect(await pane.find({ type: 'Text', text: /^Write converter$/ })).toBe(undefined)
  await pane.unmount()
})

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
  expect(await paneText($, /^Swap reader$/)).toBe('Swap reader')
})

test('a turn that ends during a fork queues one more run and the waiting caller gets it', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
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

  const first = $.command.run({ ...COMMAND, args: 'refresh' })
  await settle(() => forks === 1)
  await $.turn.complete(TURN_END)
  release()
  await first
  expect(forks).toBe(2)
  expect(await paneText($, /^step 2$/)).toBe('step 2')
})

test('a met objective shows "New request" from a new turn until an answered turn is summarized', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  const done = '{"title": "Docs", "objective": "Ship the docs", "steps": [{"text": "Write", "status": "done"}]}'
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
  await $.command.run({ ...COMMAND, args: 'refresh' })
  const bandText = async () => {
    const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
    const text = (await band.find({ type: 'Text', text: /Objective met|New request/ }))?.text ?? ''
    await band.unmount()
    return text
  }
  const paneHas = async (pattern: RegExp) => {
    const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
    const found = (await pane.find({ type: 'Text', text: pattern })) !== undefined
    await pane.unmount()
    return found
  }
  expect(await bandText()).toContain('Objective met')

  // The new request's turn dies on an API error: no summary covers it, even after a manual refresh.
  await $.turn.start({ text: 'now rename the command', turnId: 'a' })
  expect(await bandText()).toContain('New request')
  await $.turn.complete({ ...TURN_END, reason: 'error', turnId: 'a' })
  await $.command.run({ ...COMMAND, args: 'refresh' })
  expect(await bandText()).toContain('New request')
  expect(await paneHas(/^New request$/)).toBe(true)

  await $.turn.start({ text: 'try again', turnId: 'b' })
  await $.turn.complete({ ...TURN_END, turnId: 'b' })
  await settle(() => forks === 3)
  await settle(() => false)
  expect(await bandText()).toContain('Objective met')
  expect(await paneHas(/^New request$/)).toBe(false)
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
  on('ui.open', () => ({ value: { isPlaced: true } }))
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

  await $.command.run({ ...COMMAND, args: 'refresh' })
  await $.turn.complete(TURN_END)
  await settle(() => forks === 2)
  await $.session.end({ reason: 'clear', sessionId: 's', resume: { id: 's' } })
  release()
  await settle(() => false)
  expect(await paneText($, /objective appears/)).toContain('The objective appears after the first turn ends.')
})

test('/compass refresh while a turn-started fork runs answers at once instead of waiting on it', async ($, on) => {
  const opened: { id: string; focus?: boolean }[] = []
  on('ui.open', (_, e) => {
    opened.push({ id: e.id, focus: e.focus })
    return { value: { isPlaced: true } }
  })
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
  const answer = await $.command.run({ ...COMMAND, args: 'refresh' })
  expect(answer.text).toContain('already being written')
  expect(opened).toEqual([{ id: 'session-compass', focus: true }])
  release()
  await settle(() => false)
  expect(forks).toBe(1)
  expect(await paneText($, /^Swap reader$/)).toBe('Swap reader')
})
