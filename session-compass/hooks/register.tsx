import type { EngineInterface, PluginOptions, Register, RenderChildren } from 'claude-code'
import { atom, read, update } from 'claude-code'

import type { Sections, Step, StepStatus, Summary } from '../types'

const PANE = 'session-compass'
const STATUSES: readonly StepStatus[] = ['done', 'doing', 'todo']
const PANE_BAR_CELLS = 28

// Theme colors, so each palette follows the person's light or dark theme.
type Colors = { accent: string; done: string; waiting: string; next: string; working: string }
const EMBER: Colors = { accent: 'claude', done: 'success', waiting: 'warning', next: 'merged', working: 'claude' }
const PALETTES: Record<string, Colors> = {
  ember: EMBER,
  harbor: { accent: 'suggestion', done: 'success', waiting: 'warning', next: 'planMode', working: 'suggestion' },
  lagoon: { accent: 'planMode', done: 'success', waiting: 'claude', next: 'suggestion', working: 'planMode' },
  dusk: { accent: 'merged', done: 'success', waiting: 'warning', next: 'suggestion', working: 'merged' },
  quiet: { accent: 'text', done: 'inactive', waiting: 'warning', next: 'inactive', working: 'inactive' },
}

const summary = atom({ plugin: 'session-compass', key: 'summary' } as const, null, { shape: 'summary-3' })
const sections = atom(
  { plugin: 'session-compass', key: 'sections' } as const,
  { done: true, decisions: true, parked: true },
  { shape: 'sections-4' },
)
// Main-loop turns started from a prompt, how many of them had ended with an answer when the
// last answered turn ended, and how many the stored summary covers. Counting at turn.start, not
// at Enter, keeps a prompt queued behind a running turn out of that turn's summary.
const prompts = atom({ plugin: 'session-compass', key: 'prompts' } as const, 0)
const answeredPrompts = atom({ plugin: 'session-compass', key: 'answeredPrompts' } as const, 0)
const coveredPrompts = atom({ plugin: 'session-compass', key: 'coveredPrompts' } as const, 0)
// The fork replays the last request, not its reply, so the turn's answer goes in the prompt.
const lastAnswer = atom({ plugin: 'session-compass', key: 'lastAnswer' } as const, '')
// Keeps the end of a long answer, where its questions usually are; summarize it if that misses too much.
const ANSWER_CHARS = 4000

const SUMMARY_PROMPT = `Summarize where this session stands. Reply with JSON only, no prose, in this shape:
{"title": string, "objective": string, "steps": [{"text": string, "status": "done"|"doing"|"todo"}], "decisions": string[], "questions": string[], "parked": string[], "lastTurn": string}

Rules:
- title: the objective in 2 to 4 words, like a project name.
- objective: the user's current main goal in one short sentence (max 12 words). A new goal replaces it; a step toward the same goal does not.
- steps: 1 to 7 steps toward the objective, each under 8 words. A step is work the user would recognize, often several turns long; a one-off question gets one step. Exactly one "doing" unless all are done.
- decisions: choices already made in this session, under 10 words each, max 4.
- questions: open questions still waiting on the user, max 3.
- parked: side tasks raised but set aside, max 3.
- lastTurn: what the last turn achieved, under 15 words.
List decisions, questions and parked newest first. When a list is full, drop the oldest.
Copy each title, step, decision, question and parked item from the previous summary word for word while it still holds; change only its status. Add, split or remove steps only when the plan itself changed.
Trust the conversation over the previous summary: drop steps, decisions and questions the conversation reversed or replaced. Keep earlier ones it no longer mentions.`

let inflight: Promise<void> | null = null
let isPending = false
// Bumped when the conversation changes, so a fork started before a /clear does not write its old summary after it.
let generation = 0

// The band draws each field on one row, so a newline inside a field would break it.
function _text(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function _strings(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .slice(0, limit)
    .map(_text)
}

function _steps(value: unknown): Step[] {
  if (!Array.isArray(value)) return []
  return value
    .filter(
      (item): item is { text: string; status: StepStatus } =>
        typeof item?.text === 'string' && STATUSES.includes(item?.status),
    )
    .map((item) => ({ text: _text(item.text), status: item.status }))
    .slice(0, 7)
}

function _doneCount(steps: Step[]): number {
  return steps.filter((step) => step.status === 'done').length
}

function _isComplete(steps: Step[]): boolean {
  return steps.length > 0 && _doneCount(steps) === steps.length
}

function _current(steps: Step[]): string {
  return steps.find((step) => step.status === 'doing')?.text ?? steps.find((step) => step.status === 'todo')?.text ?? ''
}

function _next(steps: Step[]): string {
  const doing = steps.findIndex((step) => step.status === 'doing')
  const start = doing !== -1 ? doing : steps.findIndex((step) => step.status === 'todo')
  if (start === -1) return ''
  return steps.slice(start + 1).find((step) => step.status === 'todo')?.text ?? ''
}

async function _forkOnce($: EngineInterface): Promise<void> {
  // Capture before any await, so a /clear during the reads below still discards this fork.
  const started = generation
  const previous = await read($, summary)
  const seenPrompts = await read($, answeredPrompts)
  const answer = await read($, lastAnswer)
  let prompt = SUMMARY_PROMPT
  if (answer !== '') prompt += `\n\nYour last reply in this session:\n${answer.slice(-ANSWER_CHARS)}`
  if (previous !== null) prompt += `\n\nPrevious summary:\n${JSON.stringify(previous)}`
  const reply = await $.model.fork({ prompt })
  if (!reply.isAnswered || started !== generation) return
  const next = parseSummary(reply.text)
  if (next === null) return
  await update($, summary, () => next)
  await update($, coveredPrompts, () => seenPrompts)
}

async function _forkUntilSettled($: EngineInterface): Promise<void> {
  try {
    do {
      isPending = false
      // A failed fork must not drop the run a later turn queued.
      await _forkOnce($).catch(() => undefined)
    } while (isPending)
  } finally {
    inflight = null
  }
}

// One fork at a time. A call while a chain runs queues one more run in that chain.
function refresh($: EngineInterface): Promise<void> {
  if (inflight !== null) {
    isPending = true
    return inflight
  }
  inflight = _forkUntilSettled($)
  return inflight
}

async function _reset($: EngineInterface): Promise<void> {
  generation += 1
  isPending = false
  await update($, summary, () => null)
  await update($, prompts, () => 0)
  await update($, answeredPrompts, () => 0)
  await update($, coveredPrompts, () => 0)
  await update($, lastAnswer, () => '')
}

// The fork's reply is model output: take the outermost {...} and drop it if it is not valid JSON.
export function parseSummary(text: string): Summary | null {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  let raw: Record<string, unknown>
  try {
    raw = JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
  const objective = _text(raw.objective)
  if (objective === '') return null
  return {
    title: _text(raw.title) || objective,
    objective,
    steps: _steps(raw.steps),
    decisions: _strings(raw.decisions, 4),
    questions: _strings(raw.questions, 3),
    parked: _strings(raw.parked, 3),
    lastTurn: _text(raw.lastTurn),
  }
}

type Ui = ReturnType<EngineInterface['ui']['resolve']>
// A glyph column beside a growing text column, so wrapped lines keep their indent.
function _hang(ui: Ui, glyph: RenderChildren, body: RenderChildren): RenderChildren {
  const { Box } = ui
  return (
    <Box>
      <Box width={2} flexShrink={0}>
        {glyph}
      </Box>
      <Box flexGrow={1} flexShrink={1}>
        {body}
      </Box>
    </Box>
  )
}

// The chosen palette, with each non-empty `<role>Color` setting (a theme color or a raw color like #ff8800) on top.
function _colors(options: PluginOptions): Colors {
  const palette = PALETTES[String(options.palette)] ?? EMBER
  const colors = { ...palette }
  for (const role of Object.keys(colors) as (keyof Colors)[]) {
    const custom = String(options[`${role}Color`] ?? '').trim()
    if (custom !== '') colors[role] = custom
  }
  return colors
}

function _bar(ui: Ui, colors: Colors, done: number, total: number, cells: number): RenderChildren {
  const { Text } = ui
  const filled = total === 0 ? 0 : Math.round((cells * done) / total)
  const isComplete = total > 0 && done === total
  return (
    <Text>
      <Text color={isComplete ? colors.done : colors.accent}>{'━'.repeat(filled)}</Text>
      <Text dimColor>
        {'─'.repeat(cells - filled)} {done}/{total}
      </Text>
    </Text>
  )
}

// A colored caps header with a dim note on the right: the color marks the section, the body stays plain.
function _header(ui: Ui, color: string, name: string, note = ''): RenderChildren {
  const { Box, Text } = ui
  return (
    <Box justifyContent="space-between">
      <Text color={color} bold>
        {name}
      </Text>
      {note !== '' && <Text dimColor>{note}</Text>}
    </Box>
  )
}

function _nowBlock(
  ui: Ui,
  colors: Colors,
  isComplete: boolean,
  current: string,
  lastTurn: string,
  isAwaiting: boolean,
): RenderChildren {
  const { Box, Text } = ui
  if (isAwaiting) {
    return (
      <Box flexDirection="column">
        {_header(ui, colors.accent, 'NOW')}
        {_hang(
          ui,
          <Text color={colors.accent} bold>
            ◎
          </Text>,
          <Text bold>New request</Text>,
        )}
        {_hang(
          ui,
          <Text dimColor>↳</Text>,
          <Text dimColor italic>
            The summary updates when a turn answers.
          </Text>,
        )}
      </Box>
    )
  }
  if (isComplete) {
    return (
      <Box flexDirection="column">
        {_header(ui, colors.done, 'DONE')}
        {_hang(ui, <Text color={colors.done}>✓</Text>, <Text>Objective met</Text>)}
      </Box>
    )
  }
  if (current === '') return null
  return (
    <Box flexDirection="column">
      {_header(ui, colors.accent, 'NOW')}
      {_hang(
        ui,
        <Text color={colors.accent} bold>
          ◎
        </Text>,
        <Text bold>{current}</Text>,
      )}
      {lastTurn !== '' &&
        _hang(
          ui,
          <Text dimColor>↳</Text>,
          <Text dimColor italic>
            {lastTurn}
          </Text>,
        )}
    </Box>
  )
}

function _nextBlock(ui: Ui, colors: Colors, next: string): RenderChildren {
  const { Box, Text } = ui
  if (next === '') return null
  return (
    <Box flexDirection="column">
      {_header(ui, colors.next, 'NEXT')}
      {_hang(ui, <Text color={colors.next}>▸</Text>, <Text>{next}</Text>)}
    </Box>
  )
}

function _askBlock(ui: Ui, colors: Colors, asks: string[]): RenderChildren {
  const { Box, Text } = ui
  if (asks.length === 0) return null
  return (
    <Box flexDirection="column">
      {_header(ui, colors.waiting, 'WAITING ON YOU', `${asks.length} open`)}
      {asks.map((ask) =>
        _hang(
          ui,
          <Text color={colors.waiting} bold>
            ?
          </Text>,
          <Text>{ask}</Text>,
        ),
      )}
    </Box>
  )
}

// A met objective followed by a prompt no summary has covered yet is old news.
async function _isAwaiting($: EngineInterface, steps: Step[]): Promise<boolean> {
  if (!_isComplete(steps)) return false
  return (await read($, prompts)) > (await read($, coveredPrompts))
}

// "──── c o m p a s s ────", quiet and centered; one column spare so the row never wraps.
function _titleRule(ui: Ui, title: string, columns: number): RenderChildren {
  const { Text } = ui
  const side = Math.max(0, columns - 1 - title.length - 2)
  const left = Math.floor(side / 2)
  return <Text dimColor>{`${'─'.repeat(left)} ${title} ${'─'.repeat(side - left)}`}</Text>
}

// Toggled from the band by a click or ctrl+x tab then Enter. A new pane opens without focus so typing stays in
// the prompt; a pane hidden behind another tab needs focus to come to the front.
async function _togglePane($: EngineInterface): Promise<void> {
  const pane = (await $.ui.panes()).find((open) => open.id === PANE)
  if (pane?.isShown) return $.ui.close({ id: PANE })
  if (pane) {
    await $.ui.open({ id: PANE, title: 'Compass', focus: true })
    return
  }
  await $.ui.open({ id: PANE, title: 'Compass' })
}

export const register: Register = (on, options) => {
  const colors = _colors(options)
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'compass',
      description: 'Open the compass pane. refresh: also write a new summary',
    })
    return next(e)
  })

  // /clear and /resume keep the process but change the conversation, so the summary must not carry over.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear' || e.reason === 'resume') await _reset($)
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined && e.text !== '') await update($, prompts, (count) => count + 1)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.reason !== 'answer' || e.agentId !== undefined) return result
    const started = await read($, prompts)
    await update($, answeredPrompts, () => started)
    await update($, lastAnswer, () => e.answer)
    void refresh($)
    return result
  })

  on('command.run', { command: 'compass' }, async ($, e) => {
    const arg = e.args.trim()
    // A command hook's time limit keeps running while it awaits a fork another hook started, so do not join it.
    const isBusy = arg === 'refresh' && inflight !== null
    // Open first: the pane redraws when the new summary lands, and a slow fork must not keep it closed.
    const opened = await $.ui.open({ id: PANE, title: 'Compass', focus: true })
    if (arg === 'refresh' && !isBusy) await refresh($)
    if (!opened.isPlaced) return { text: `The compass pane could not open here: ${opened.reason}` }
    if (isBusy) return { text: 'A summary is already being written for the last turn. The pane updates when it lands.' }
    return { text: 'Compass pane opened. Esc returns to the prompt.' }
  })

  // Band: one row led by the current step; the title is cut first, and the question count stays quiet.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const value = await read($, summary)
    if (e.props.hasSurvey || value === null) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const current = _current(value.steps)
    const done = _doneCount(value.steps)
    const questionCount = value.questions.length
    const glyph = e.props.isWorking ? (
      <Text color={colors.working}>✻</Text>
    ) : (
      <Text color={colors.accent} bold>
        ◎
      </Text>
    )
    const isMet = _isComplete(value.steps)
    const isAwaiting = await _isAwaiting($, value.steps)
    const hasCurrentStep = !isMet && current !== ''
    return (
      <Box justifyContent="space-between">
        <Box flexShrink={1}>
          <Text wrap="truncate-end">
            {isMet && !isAwaiting && (
              <Text color={colors.done} bold>
                ✓ Objective met
              </Text>
            )}
            {isAwaiting && (
              <Text>
                {glyph} <Text bold>New request</Text>
                <Text dimColor>{'  ·  '}updates when a turn answers</Text>
              </Text>
            )}
            {hasCurrentStep && (
              <Text>
                {glyph} <Text dimColor>Now: </Text>
                <Text bold>{current}</Text>
                <Text dimColor>{'  ·  '}</Text>
                <Text color={colors.accent}>
                  {done}/{value.steps.length} done
                </Text>
              </Text>
            )}
            <Text dimColor>
              {hasCurrentStep ? '  ·  ' : isMet ? '  ' : ''}
              {value.title}
            </Text>
          </Text>
        </Box>
        {questionCount > 0 && (
          <Box flexShrink={0}>
            <Text>
              {'  '}
              <Text color={colors.waiting} bold>
                ?
              </Text>
              <Text dimColor> {questionCount} waiting</Text>
            </Text>
          </Box>
        )}
        <Box flexShrink={0} marginLeft={2}>
          <Button
            key="pane"
            plain
            hover={{ scope: 'compass-pane', color: colors.accent, bold: true }}
            autoFocus
            label="Compass ›"
            onPress={() => _togglePane($)}
          />
        </Box>
      </Box>
    )
  })

  // Pane: sections with colored headers, current step first; finished steps, decisions and tasks for later fold.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const value = await read($, summary)
    const open = await read($, sections)
    const ui = $.ui.resolve(e)
    const { Box, Button, Text } = ui
    if (value === null)
      return <Text dimColor>The objective appears after the first turn ends. Run /compass refresh if it does not.</Text>

    const columns = e.props.bodyColumns
    const done = _doneCount(value.steps)
    const countText = `${done}/${value.steps.length}`
    // The space before the count takes 1 column.
    const barCells = Math.max(0, Math.min(PANE_BAR_CELLS, columns - 1 - countText.length))
    const isComplete = _isComplete(value.steps)
    const doneSteps = value.steps.filter((step) => step.status === 'done').map((step) => step.text)
    const folds: (keyof Sections)[] = [
      ...(done > 0 ? ['done' as const] : []),
      ...(value.decisions.length > 0 ? ['decisions' as const] : []),
      ...(value.parked.length > 0 ? ['parked' as const] : []),
    ]
    const isAllOpen = folds.length > 0 && folds.every((key) => open[key])
    const toggle = (key: keyof Sections) => update($, sections, (current) => ({ ...current, [key]: !current[key] }))
    const setAll = (isOpen: boolean) => update($, sections, () => ({ done: isOpen, decisions: isOpen, parked: isOpen }))
    const fold = (
      key: keyof Sections,
      hotkey: string,
      color: string,
      name: string,
      note: string,
      glyph: string,
      items: string[],
    ) => (
      <Box flexDirection="column">
        <Box justifyContent="space-between">
          <Button key={key} hotkey={hotkey} plain onPress={() => toggle(key)}>
            <Text color={color} bold>
              {open[key] ? '▾' : '▸'} {name}
            </Text>
          </Button>
          <Text dimColor>{note}</Text>
        </Box>
        {open[key] && items.map((item) => _hang(ui, <Text color={color}>{glyph}</Text>, <Text dimColor>{item}</Text>))}
      </Box>
    )

    return (
      <Box flexDirection="column">
        {_titleRule(ui, 'c o m p a s s', columns)}
        <Box marginTop={1} flexDirection="column">
          {_header(ui, colors.accent, 'OBJECTIVE')}
          <Text bold>{value.title}</Text>
          {_bar(ui, colors, done, value.steps.length, barCells)}
        </Box>
        <Box marginTop={1} flexDirection="column" rowGap={1}>
          {_nowBlock(ui, colors, isComplete, _current(value.steps), value.lastTurn, await _isAwaiting($, value.steps))}
          {!isComplete && _nextBlock(ui, colors, _next(value.steps))}
          {_askBlock(ui, colors, value.questions)}
        </Box>
        {folds.length > 0 && (
          <Box marginTop={1} flexDirection="column">
            {done > 0 &&
              fold('done', 'p', colors.done, 'DONE', `${done} ${done === 1 ? 'step' : 'steps'}`, '✓', doneSteps)}
            {value.decisions.length > 0 &&
              fold('decisions', 'd', colors.next, 'DECIDED', String(value.decisions.length), '◇', value.decisions)}
            {value.parked.length > 0 &&
              fold('parked', 'l', colors.next, 'LATER', String(value.parked.length), '◇', value.parked)}
          </Box>
        )}
        {folds.length > 1 && (
          <Box marginTop={1}>
            <Button
              key="all"
              hotkey="a"
              plain
              dimColor
              label={isAllOpen ? 'collapse all' : 'expand all'}
              onPress={() => setAll(!isAllOpen)}
            />
          </Box>
        )}
      </Box>
    )
  })
}
