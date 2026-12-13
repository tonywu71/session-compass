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

- **`◎ Goal`:** the outcome the session works toward, and the approach once one is chosen. Its label is in plain text, never grey. The `◎` turns to `✻` while Claude works.
- **`▸ Now`:** the step in progress, in bold, written as an `-ing` verb such as `Adding backoff with jitter`. Once the goal is reached, it reads `Goal reached` in green.
- **`✓ Just did`:** what the last turn did.
- **`? Waiting on you`:** each open question, verb first, with the answers you can give: `Pick max retries: 3 / 5`.

A row with nothing to show is left out.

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

Needs [Claude Code](https://code.claude.com/docs/en/changelog) 2.1.287 or later.

## Commands

The band updates by itself after each turn. If the summary looks wrong, run `/compass` to write a new one.

## Color palettes

Open `/config` and pick Session Compass's **Color palette**, or set single colors to make your own. The [Gallery](https://tonywu71.github.io/session-compass/gallery.html) shows each palette and every setting.

## How it works

When the main loop ends a turn with an answer, the mod forks one request with `$.model.fork`. The fork replays the session from the prompt cache and returns a JSON summary. A valid reply goes to session state and the band redraws; a bad reply is dropped and the old summary stays. One request runs at a time; a turn that ends meanwhile queues one more.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/update-cycle-dark.webp">
  <img src="docs/assets/update-cycle-light.webp" alt="System diagram. Inside Claude Code, the main loop sends turn.complete to register.tsx. register.tsx sends $.model.fork to the summary fork on the Anthropic API, which reads the prompt cache and returns a JSON reply. register.tsx checks it with parseSummary, writes it to session state, and the band redraws.">
</picture>

[How it works](https://tonywu71.github.io/session-compass/how-it-works.html) explains each step.

## Limitations

- One extra model call per answered turn, at low effort and read from the warm prompt cache: about $0.03 at 90k tokens of context and $0.06 at 240k on Claude Opus 5.5, or 5 to 11% of a session's cost. Setting `"autoCompactWindow": 400000` in `~/.claude/settings.json` keeps it down. See [Cost](https://tonywu71.github.io/session-compass/how-it-works.html#cost).
- Claude can misread the session. Run `/compass` if the summary looks wrong.
- `/clear` and `/resume` empty the band. After a rewind, it catches up at the next answered turn.
- Draws in the terminal and the Desktop app. VS Code, `claude -p` and cloud sessions show nothing.

## Develop

All the logic is in `session-compass/hooks/register.tsx`. The tasks need [just](https://just.systems) and Node.js. Run them from the repository root:

```bash
claude --plugin-dir ./session-compass   # run a session with the local mod
just check                              # what CI runs: manifests, lint, format, tests
just format                             # fix the format and lint issues
```

If the mod is also installed from the marketplace, the session runs that copy instead. Disable it while you test with `claude plugin disable session-compass@tonywu71-mods`.

The docs site is plain HTML in `docs/`.

## License

[MIT](LICENSE)
