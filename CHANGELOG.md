# Changelog

All notable changes to Session Compass are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-11-01

First public release.

### Added

- A band above the prompt that shows the current step, the progress and the number of open questions.
- A side pane, opened with `/compass pane`, that shows the objective, the current step, the next step and the open questions, with folds for finished steps, decisions and parked tasks.
- A `/compass` card that prints the current step, the next step and the open questions in the transcript, without a model call. Each card keeps the summary from the turn it was printed.
- `/compass refresh`, which writes a new summary right away.
- One summary request per finished turn, run over the session's prompt cache, with at most one request running at a time.
- A docs site with an overview and a page that explains how the mod works.

[0.1.0]: https://github.com/tonywu71/session-compass/releases/tag/session-compass--v0.1.0
