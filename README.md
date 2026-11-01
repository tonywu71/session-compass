<div align="center">

<img src="session-compass/.claude-plugin/icon.png" width="96" alt="Session Compass icon">

# Session Compass

**A Claude Code mod that keeps the session's objective in view**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Claude Code](https://img.shields.io/badge/Claude_Code-2.1.287%2B-d97757)](https://code.claude.com/docs/en/plugins/mods/overview)

[[Docs]](https://tonywu71.github.io/session-compass/)
[[How it works]](https://tonywu71.github.io/session-compass/how-it-works.html)

</div>

<img src="docs/assets/demo.gif" alt="A Claude Code session that highlights one view at a time: the band above the prompt, the card that /compass prints, and the side pane that /compass pane opens, whose sections expand with a." width="100%">

In a long session, it is easy to forget what you set out to do. After each turn, Session Compass asks Claude for a short summary of the session. It shows the summary in three places, which are a band above the prompt, a side pane, and a `/compass` card in the transcript.

## Key features

- **Band above the prompt** shows one row with the current step, the progress, and the number of questions waiting for you.
- **Side pane** shows the objective, the current step, the next step and the open questions. It has folds for finished steps, decisions and parked tasks.
- **`/compass` card** prints the current step, the next step and the open questions in the transcript, without a model call.
- **Cards are snapshots.** A card keeps the summary from the turn it was printed, so older cards show how the session moved.

## Install

Run this command at the Claude Code prompt. Answer `y` to add the marketplace, then pick a scope.

```text
/plugin install session-compass --marketplace tonywu71/session-compass
```

Or run these two commands in a shell:

```bash
claude plugin marketplace add tonywu71/session-compass
claude plugin install session-compass@tonywu71-mods
```

Session Compass needs Claude Code 2.1.287 or later, because earlier versions can't load mods.

## Usage

The band and the summary update by themselves after each turn. Use the commands below when you want more detail.

| Command or key | What it does |
| --- | --- |
| `/compass` | Prints the card from the last summary, without a model call. |
| `/compass refresh` | Writes a new summary now, then prints the card. Use it when the summary looks wrong or out of date. If a summary is already being written, it says so, and you can run `/compass` a few seconds later. |
| `/compass pane` | Opens the side pane and moves the keyboard focus into it. |
| `p`, `d`, `k` | In the pane, folds or unfolds finished steps, decisions and parked tasks. |
| `a` | In the pane, expands or collapses all folds. |
| `ctrl+x` then `tab`, `esc` | Moves the focus into the pane, and back to the prompt. |

## How it works

When a turn ends, the mod asks one question over the session's own transcript with `$.model.fork`. Claude replies with a short JSON summary. The mod checks the reply and stores it in the session state, and then Claude Code redraws the band and the pane. Only one summary request runs at a time. If a turn ends while a request is running, the mod queues one more request. The [how it works](https://tonywu71.github.io/session-compass/how-it-works.html) page explains each step with animations.

## Cost and limits

- Each finished turn adds one model call. It reads the session from the warm prompt cache and replies in about 200 tokens, so it costs little next to the turn itself.
- Claude writes the summary, so it can misread the session. If the summary looks wrong, run `/compass refresh` to write a new one.
- `/clear` and `/resume` empty the views, and the next answered turn fills them again.
- The views draw in the terminal and the Desktop app. In VS Code, only the pane draws. In `claude -p` and in cloud sessions, the mod runs but draws nothing.

## Develop

The mod lives in `session-compass/`, and all of its logic is in `session-compass/hooks/register.tsx`. The first time Claude Code loads the mod, it writes the API types into `session-compass/.claude-plugin/types/`.

```bash
claude --plugin-dir ./session-compass   # run a session with the mod loaded from disk
just check                              # validate the manifests, lint, check the format and run the tests, as the CI does
just format                             # format the code and fix the lint issues that can be
just typecheck                          # type-check, once the types exist
```

The tasks need [just](https://just.systems) and Node.js. Biome formats and lints the TypeScript, JavaScript and CSS.

The docs site is plain HTML in `docs/`. To publish it, turn on GitHub Pages for the `main` branch and the `/docs` folder.

The demo GIF and MP4 in `docs/assets/` are recorded from a separate, private `session-compass-demo` repository. It draws every frame with `docs/assets/views.js`, the same renderer as the docs.

## License

[MIT](LICENSE)
