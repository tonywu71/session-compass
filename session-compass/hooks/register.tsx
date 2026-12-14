import type { EngineInterface, PluginOptions, Register, RenderChildren } from 'claude-code'
import { atom, read, update } from 'claude-code'

import type { Summary } from '../types'

// Theme colors, so each palette follows the person's light or dark theme.
type Colors = { accent: string; done: string; waiting: string; working: string }
const HARBOR: Colors = { accent: 'suggestion', done: 'success', waiting: 'warning', working: 'suggestion' }
const PALETTES: Record<string, Colors> = {
  harbor: HARBOR,
  ember: { accent: 'claude', done: 'success', waiting: 'warning', working: 'claude' },
  lagoon: { accent: 'planMode', done: 'success', waiting: 'claude', working: 'planMode' },
  dusk: { accent: 'merged', done: 'success', waiting: 'warning', working: 'merged' },
  quiet: { accent: 'text', done: 'inactive', waiting: 'warning', working: 'inactive' },
}
// Wide enough for the longest label, "? Waiting on you", and two spaces.
const LABEL_COLUMNS = 18

const summary = atom({ plugin: 'session-compass', key: 'summary' } as const, null, { shape: 'summary-7' })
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
const DAY_MS = 24 * 60 * 60 * 1000

const SUMMARY_PROMPT = `Summarize where this session stands. Reply with JSON only, no prose, in this shape:
{"goal": string, "now": string, "lastTurn": string, "questions": string[], "isDone": boolean}

Rules:
- goal: the outcome the session works toward, verb first, with the approach once one is chosen, at most 15 words, like "Make S3 uploads survive 503s, with retries and backoff". A new subject replaces it; a step toward the same outcome does not.
- now: the step in progress, as an -ing verb, no articles, at most 8 words, like "Adding backoff with jitter". Never a step that waits on the user: that belongs in questions. Empty when isDone.
- lastTurn: what the last turn did, verb first in the past tense, no articles, at most 8 words, like "Traced race to webhook retry handler".
- questions: open questions still waiting on the user, newest first, max 3. When the list is full, drop the oldest. Write each verb first, as what the user must decide or do, then a colon and the answers they can give, like "Pick max retries: 3 / 5". Never invent answers: a question with no clear set of answers is only the verb-first ask, no articles, like "Name S3 bucket for eval set".
- isDone: true when the goal is reached and nothing is left to do.
Copy the goal and each question from the previous summary word for word while it still holds.
Trust the conversation over the previous summary: drop questions it answered or replaced. Keep earlier ones it no longer mentions.`

let inflight: Promise<void> | null = null
let isPending = false
// Bumped when the conversation changes, so a fork started before a /clear does not write its old summary after it.
let generation = 0
// The saveSummaries setting, read once at register.
let shouldSaveSummaries = false

// A newline inside a field would break the band's rows.
function _text(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function _strings(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .map(_text)
    .filter((item) => item !== '')
    .slice(0, limit)
}

// Scripts and tools outside the session read its summary from <plugin data>/summaries/<session id>.json.
async function _summariesDir($: EngineInterface): Promise<string> {
  return `${(await $.process.hookEnv()).CLAUDE_PLUGIN_DATA}/summaries`
}

async function _sessionId($: EngineInterface): Promise<string> {
  return (await $.process.hookEnv()).CLAUDE_CODE_SESSION_ID ?? ''
}

async function _saveSummary($: EngineInterface, sessionId: string, value: Summary): Promise<void> {
  const dir = await _summariesDir($)
  const updatedAt = new Date(await $.clock.now()).toISOString()
  const path = `${dir}/${sessionId}.json`
  // A write can be read half done; a rename lands in one step, so readers never see a partial file.
  await $.fs.write(`${path}.tmp`, JSON.stringify({ ...value, updatedAt }))
  await $.fs.rename(`${path}.tmp`, path)
}

// Deletes saved summaries last written more than keepDays ago; 0 or less keeps them all.
async function _prune($: EngineInterface, keepDays: number): Promise<void> {
  if (!(keepDays > 0)) return
  const dir = await _summariesDir($)
  if (!(await $.fs.exists(dir))) return
  const cutoff = (await $.clock.now()) - keepDays * DAY_MS
  for (const entry of await $.fs.list(dir))
    if (entry.kind === 'file' && entry.mtimeMs < cutoff) await $.fs.remove(`${dir}/${entry.name}`)
}

async function _forkOnce($: EngineInterface): Promise<void> {
  // Capture before any await, so a /clear during the reads below still discards this fork.
  const started = generation
  // Read now: after a /clear the session id changes, and the generation check below drops this fork.
  // Before Claude Code 2.1.333 there is no hookEnv: skip the save, keep the band.
  const sessionId = shouldSaveSummaries
    ? await _sessionId($).catch((error) => {
        $.ui.log(`could not read the session id: ${error}`, { to: 'debug' })
        return ''
      })
    : ''
  const previous = await read($, summary)
  const seenPrompts = await read($, answeredPrompts)
  const answer = await read($, lastAnswer)
  let prompt = SUMMARY_PROMPT
  if (answer !== '') prompt += `\n\nYour last reply in this session:\n${answer.slice(-ANSWER_CHARS)}`
  if (previous !== null) prompt += `\n\nPrevious summary:\n${JSON.stringify(previous)}`
  // Low effort: a short summary needs little thinking, and Opus 5.5 sets effort per message, so the cache read holds.
  const reply = await $.model.fork({ prompt, effort: 'low' })
  // Plain words: the debug log redacts values under keys that contain "token".
  if ('usage' in reply) {
    const { input_tokens, output_tokens, cache_read_input_tokens, cache_creation_input_tokens } = reply.usage
    $.ui.log(
      `fork usage: input ${input_tokens}, output ${output_tokens}, cache read ${cache_read_input_tokens}, cache write ${cache_creation_input_tokens}`,
      { to: 'debug' },
    )
  }
  if (!reply.isAnswered || started !== generation) return
  const next = parseSummary(reply.text)
  if (next === null) return
  await update($, summary, () => next)
  await update($, coveredPrompts, () => seenPrompts)
  if (sessionId !== '')
    await _saveSummary($, sessionId, next).catch((error) =>
      $.ui.log(`could not save the summary: ${error}`, { to: 'debug' }),
    )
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
  const goal = _text(raw.goal)
  if (goal === '') return null
  return {
    goal,
    now: _text(raw.now),
    lastTurn: _text(raw.lastTurn),
    questions: _strings(raw.questions, 3),
    isDone: raw.isDone === true,
  }
}

type Ui = ReturnType<EngineInterface['ui']['resolve']>
// One label and its items, one row each: the label on the first row only, and wrapped lines keep the indent.
function _group(ui: Ui, label: RenderChildren, items: RenderChildren[]): RenderChildren {
  const { Box } = ui
  return items.map((item, index) => (
    <Box>
      <Box width={LABEL_COLUMNS} flexShrink={0}>
        {index === 0 && label}
      </Box>
      <Box flexGrow={1} flexShrink={1}>
        {item}
      </Box>
    </Box>
  ))
}

// The chosen palette, with each non-empty `<role>Color` setting (a theme color or a raw color like #ff8800) on top.
function _colors(options: PluginOptions): Colors {
  const palette = PALETTES[String(options.palette)] ?? HARBOR
  const colors = { ...palette }
  for (const role of Object.keys(colors) as (keyof Colors)[]) {
    const custom = String(options[`${role}Color`] ?? '').trim()
    if (custom !== '') colors[role] = custom
  }
  return colors
}

export const register: Register = (on, options) => {
  const colors = _colors(options)
  shouldSaveSummaries = options.saveSummaries !== false
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'compass',
      description: 'Write a new summary for the band above the prompt',
    })
    // Prune even with saving off, so turning it off still clears the files already saved.
    // A disk error must not stop the session from starting.
    await _prune($, Number(options.keepDays ?? 30)).catch((error) =>
      $.ui.log(`could not delete old summaries: ${error}`, { to: 'debug' }),
    )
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

  on('command.run', { command: 'compass' }, async ($) => {
    // A command hook's time limit keeps running while it awaits a fork another hook started, so do not join it.
    if (inflight !== null)
      return { text: 'A summary is already being written for the last turn. The band updates when it lands.' }
    await refresh($)
    return { text: 'Asked Claude for a new summary. The band keeps the old one if the reply is not valid.' }
  })

  // Band: four labeled groups, in the order a person returning to the session reads them.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const value = await read($, summary)
    if (e.props.hasSurvey || value === null) return next(e)
    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    // A finished session followed by a prompt no summary has covered yet is old news.
    const isAwaiting = value.isDone && (await read($, prompts)) > (await read($, coveredPrompts))
    let nowRow: RenderChildren[] = []
    if (isAwaiting)
      nowRow = [
        <Text bold dimColor>
          New request
        </Text>,
      ]
    else if (value.isDone)
      nowRow = [
        <Text color={colors.done} bold>
          Goal reached
        </Text>,
      ]
    else if (value.now !== '')
      nowRow = [
        <Text bold dimColor>
          {value.now}
        </Text>,
      ]
    const goalLabel = e.props.isWorking ? (
      <Text>
        <Text color={colors.working}>✻</Text>
        <Text> Goal</Text>
      </Text>
    ) : (
      <Text>◎ Goal</Text>
    )
    return (
      <Box flexDirection="column">
        {_group(ui, goalLabel, [<Text dimColor>{value.goal}</Text>])}
        {_group(ui, <Text color={colors.accent}>▸ Now</Text>, nowRow)}
        {value.lastTurn !== '' &&
          _group(ui, <Text color={colors.done}>✓ Just did</Text>, [<Text dimColor>{value.lastTurn}</Text>])}
        {_group(
          ui,
          <Text color={colors.waiting}>? Waiting on you</Text>,
          // Bullets only when there is a list, so one question reads as a plain value.
          value.questions.map((question) => (
            <Text dimColor>{value.questions.length > 1 ? `• ${question}` : question}</Text>
          )),
        )}
      </Box>
    )
  })
}
