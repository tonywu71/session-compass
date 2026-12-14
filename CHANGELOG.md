# Changelog

All notable changes to Session Compass are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [0.7.0] - 2026-12-14

### Added

- **Save summaries to disk** setting, on by default. When on, each new summary is written to `summaries/<session id>.json` in the plugin's data folder, with an `updatedAt` time, so your own scripts and agents can read it. Needs Claude Code 2.1.333 or later.
- **Keep saved summaries (days)** setting, 30 by default. While saving is on, each session start deletes saved summaries not updated for that many days. 0 keeps them all.

## [0.6.3] - 2026-12-13

### Changed

- The summary fork runs at low effort, so it spends fewer thinking tokens. On Claude Opus 5.5 the effort is set per message, so the fork still reads the session from the prompt cache.
- Each fork writes its token usage to the debug log (`claude --debug`), as a `fork usage` line.

## [0.6.2] - 2026-12-13

### Fixed

- The goal itself is grey again, like the band's other values. Only the `◎ Goal` label stays in plain text.

## [0.6.1] - 2026-12-13

### Changed

- The `◎ Goal` row is in plain text, so its label and value are no longer grey. The goal is the row to read first, and grey made it look like old news.

## [0.6.0] - 2026-12-12

### Changed

- The band's top two rows say what the session is for and what it is doing now. `◎ Goal` (it was `◎ Context`) is the outcome the session works toward, and the approach once one is chosen, such as `Make S3 uploads survive 503s, with retries and backoff`. `▸ Now` (it was `▸ Goal`) is the step in progress, written as an `-ing` verb, such as `Adding backoff with jitter`.
- Once the goal is reached, `▸ Now` reads `Goal reached` in green. It was `✓ Done`, which looked like the `✓ Just did` row.
- Each question in `? Waiting on you` starts with a verb, such as `Pick max retries: 3 / 5`.
- **Accent color** now colors `▸ Now`, and **Done color** colors `Goal reached`.
- The summary fields `title` and `goals` are now `goal` and `now`. A summary stored by an older version is dropped, so the band stays empty until the next answered turn or `/compass`.

### Removed

- The goal after the current one, and the arrow before it.

## [0.5.0] - 2026-12-12

### Removed

- The **Next color** setting. The goal after the current one is now grey, like the band's other values.

### Changed

- The default palette is now `harbor`, so `▸ Goal` and the `✻` are blue. To keep the orange look, pick `ember` in `/config`.

## [0.4.2] - 2026-12-12

### Changed

- When the `? Waiting on you` row has 2 or more questions, each one starts with a `•`, so a question that wraps still reads as one item. A single question has no bullet.

## [0.4.1] - 2026-12-12

### Changed

- The band's values (context, goal, last turn and questions) are now grey, like Claude Code's own status line, so the colored labels lead each row. The goal stays bold, and the next goal stays blue.

## [0.4.0] - 2026-12-12

### Changed

- The band is now the whole mod. It has four labeled rows: `◎ Context` (what the session is about), `▸ Goal` (the goal in progress, then an arrow and the one after it), `✓ Just did` (what the last turn did) and `? Waiting on you` (each open question). A row with nothing to show is left out. The `◎` turns to `✻` while Claude works.
- Goals are written verb first, with no articles, in at most 6 words. A question is its topic, then the answers you can give, such as `Max retries: 3 / 5`.
- `/compass` writes a new summary. `/compass refresh` does the same.
- Finished work reads `✓ Done` in the `Goal` row, and a new prompt after it reads `New request`.
- The color settings follow the labels: **Accent color** colors `▸ Goal`, **Done color** colors `✓ Just did` and `✓ Done`, **Waiting color** colors `? Waiting on you`, **Next color** colors the goal after the current one (blue in the default palette), and **Working color** colors the `✻`.
- The summary has five fields: `title`, `goals`, `lastTurn`, `questions` and `isDone`. The reply is shorter, so each turn's extra model call costs less.

### Removed

- The side pane, the band's `[Details]` button and the keys `p`, `d`, `l` and `a`.
- The objective heading, the progress bar, the done count, and the DONE, DECIDED and LATER folds.

## [0.3.0] - 2026-11-30

### Added

- A **Color palette** setting in `/config` for the band and the pane: `ember` (orange, the default), `harbor` (blue), `lagoon` (teal), `dusk` (purple) or `quiet` (grey).
- Five color settings, one per role (accent, done, waiting, next, working), that override the palette with a theme color or a raw color such as `#ff8800`.

### Changed

- The band's button reads `[Details]` instead of "Compass ›", in brackets like Claude Code's own buttons, so it reads as a button.
- Refreshes copy the unchanged title, steps, decisions, questions and tasks for later word for word, so the band no longer rewords an item that did not change.
- A summary can have 1 or 2 steps, so a one-off question no longer gets made-up steps.
- The summary drops `doneWhen`, a field nothing showed.
- Decisions, questions and tasks for later list newest first, and a full list drops its oldest item instead of the newest.

## [0.2.1] - 2026-11-30

### Changed

- The band and the pane use the Claude Code orange as their accent, from the `claude` theme color.
- The band's button reads "Compass ›" instead of "Pane ›".

## [0.2.0] - 2026-11-30

### Added

- A Pane button on the band that opens or closes the side pane without taking the focus. A pane hidden behind another tab comes to the front.

### Changed

- `/compass` now opens the side pane and moves the focus into it. `/compass refresh` opens the pane and writes a new summary, which shows when it lands. If the pane cannot open, `/compass` says why.
- The band reads `◎ Now: <current step> · 3/5 done · <session title>`.
- The pane's folds start open. The parked fold is now LATER, toggled with `l`.
- The pane no longer shows the turn number or a "step N of M" note.
- The finished-steps fold says "1 step", not "1 steps".
- The summary drops steps, decisions and questions the conversation reversed or replaced.
- The empty pane suggests `/compass refresh`.
- The icon and the docs accent use the Claude Code orange.

### Removed

- The `/compass` card in the transcript, and `/compass pane`.

## [0.1.0] - 2026-11-01

First public release.

### Added

- A band above the prompt that shows the current step, the progress and the number of open questions.
- A side pane, opened with `/compass pane`, that shows the objective, the current step, the next step and the open questions, with folds for finished steps, decisions and parked tasks.
- A `/compass` card that prints the current step, the next step and the open questions in the transcript, without a model call. Each card keeps the summary from the turn it was printed.
- `/compass refresh`, which writes a new summary right away.
- One summary request per finished turn, run over the session's prompt cache, with at most one request running at a time.
- A docs site with an overview and a page that explains how the mod works.

[0.2.0]: https://github.com/tonywu71/session-compass/releases/tag/session-compass--v0.2.0
[0.1.0]: https://github.com/tonywu71/session-compass/releases/tag/session-compass--v0.1.0
