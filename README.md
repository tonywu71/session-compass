<div align="center">

<img src="session-compass/.claude-plugin/icon.png" width="96" alt="Session Compass icon">

# Session Compass

**A Claude Code mod that keeps the session's objective in view**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Claude Code](https://img.shields.io/badge/Claude_Code-2.1.287%2B-d97757)](https://code.claude.com/docs/en/plugins/mods/overview)

[[Docs]](https://tonywu71.github.io/session-compass/)
[[How it works]](https://tonywu71.github.io/session-compass/how-it-works.html)
[[Gallery]](https://tonywu71.github.io/session-compass/gallery.html)

</div>

<img src="docs/assets/readme-band.webp" alt="The band above the prompt, with four labeled rows: Goal, Now, Just did and Waiting on you." width="100%">

Juggling five agents at once does wonders for your attention span. Session Compass reminds you what each session was for. After each turn, Claude writes a short summary of the session, and Session Compass shows it in a band above the prompt:

- **`◎ Goal`:** what the session is for.
- **`▸ Now`:** the step in progress.
- **`✓ Just did`:** what the last turn did.
- **`? Waiting on you`:** open questions, such as `Pick max retries: 3 / 5`.

A row with nothing to show is left out. It adds about 6% to your Claude Code spend ([Cost](https://tonywu71.github.io/session-compass/how-it-works.html#cost)).

## Install

At the Claude Code prompt (answer `y` to add the marketplace):

```text
/plugin install session-compass --marketplace tonywu71/session-compass
```

Or in a shell:

```bash
claude plugin marketplace add tonywu71/session-compass
claude plugin install session-compass@tonywu71-mods
```

Needs [Claude Code](https://code.claude.com/docs/en/changelog) 2.1.287 or later. It works in the terminal and in Code mode of the Claude app.

## Commands

The band updates by itself after each turn. If the summary looks wrong, run `/compass` to write a new one.

## Color palettes

Open `/config` and pick Session Compass's **Color palette**, or set single colors to make your own. The [Gallery](https://tonywu71.github.io/session-compass/gallery.html) shows each palette and every color setting.

## Save summaries

**Save summaries to disk** lets your own scripts and agents read the band's summary. It is on by default. Turn it off in `/config`. It needs Claude Code 2.1.333 or later. On older versions the band still works, but nothing is saved.

Each new summary goes to `~/.claude/plugins/data/session-compass-tonywu71-mods/summaries/<session id>.json`. It holds the band's fields and an `updatedAt` time:

```json
{"goal": "Make S3 uploads survive 503s", "now": "Adding backoff with jitter", "lastTurn": "Traced race to webhook retry handler", "questions": [], "isDone": false, "updatedAt": "2026-12-14T10:02:00.000Z"}
```

While saving is on, each session start deletes the files not updated in the last 30 days. **Keep saved summaries (days)** sets the number of days. Set it to 0 to keep them all.

## How it works

When the main loop ends a turn with an answer, the mod forks one request with `$.model.fork`. The fork replays the session from the prompt cache and returns a JSON summary. A valid reply goes to session state and the band redraws; a bad reply is dropped and the old summary stays. One request runs at a time; a turn that ends meanwhile queues one more.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/update-cycle-dark.webp">
  <img src="docs/assets/update-cycle-light.webp" alt="System diagram. Inside Claude Code, the main loop sends turn.complete to register.tsx. register.tsx sends $.model.fork to the summary fork on the Anthropic API, which reads the prompt cache and returns a JSON reply. register.tsx checks it with parseSummary, writes it to session state, and the band redraws.">
</picture>

[How it works](https://tonywu71.github.io/session-compass/how-it-works.html) explains each step.

## Limitations

- One extra model call per answered turn. See [Cost](https://tonywu71.github.io/session-compass/how-it-works.html#cost) to monitor it.
- `/clear` and `/resume` empty the band. After a rewind, it catches up at the next answered turn.
- Draws in the terminal and in Code mode of the Claude app. VS Code, `claude -p` and cloud sessions show nothing.

## Develop

The mod's code lives in `session-compass/hooks/register.tsx`. The tasks need [just](https://just.systems) and Node.js. Run them from the repository root:

```bash
claude --plugin-dir ./session-compass   # run a session with the local mod
just check                              # what CI runs: manifests, lint, format, tests
just format                             # fix the format and lint issues
```

If the mod is also installed from the marketplace, the session runs that copy instead. Disable it while you test with `claude plugin disable session-compass@tonywu71-mods`.

The docs site is plain HTML in `docs/`.

## License

[MIT](LICENSE)
