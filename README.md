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

<img src="docs/assets/demo.gif" alt="A Claude Code session that highlights the band above the prompt and the side pane that /compass opens." width="100%">

Juggling five agents at once does wonders for your attention span. Session Compass reminds you what each session was for. After each turn, Claude writes a short summary of the session, and Session Compass shows it in two places:

- **The band above the prompt:** `◎ Now: <current step> · 3/5 done · <session title>`, the questions waiting for you, and a `[Details]` button that opens the side pane.
- **The side pane:** the objective, the current and next steps, your open questions, and folds for finished steps, decisions and tasks for later.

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

## Views

<table>
<tr>
<td width="40%" valign="middle">

**Side pane**

Opens with `/compass` or the band's `[Details]` button. The current step, the next one and your open questions come first. Finished steps, decisions and tasks for later fold away.

**Band above the prompt**

Always on, one row. The current step comes first, so a narrow terminal cuts the title instead. The `◎` turns to `✻` while Claude works.

</td>
<td width="60%" align="center">
<img src="docs/assets/readme-pane.webp" alt="The side pane: the objective and progress bar, NOW, NEXT, WAITING ON YOU, then the DONE, DECIDED and LATER folds." width="345">
</td>
</tr>
<tr>
<td colspan="2">
<img src="docs/assets/readme-band.webp" alt="The band above the prompt: the current step, 2/5 done, the session title, 1 question waiting and the [Details] button." width="100%">
</td>
</tr>
</table>

## Commands

The band updates by itself after each turn.

| Command or key | What it does |
| --- | --- |
| `/compass` | Opens the side pane. Instant: no model call. |
| `/compass refresh` | Opens the pane and writes a new summary, which replaces the old one when it lands. Use it when the summary looks wrong. |
| `ctrl+x` `tab`, then `enter` | Opens the pane from the prompt by pressing the band's `[Details]` button. |
| `p` `d` `l` | In the pane, folds finished steps, decisions or tasks for later. |
| `a` | In the pane, folds or unfolds all of them. |
| `ctrl+x` `tab`, `esc` | Moves the focus between the band and the pane, or back to the prompt. |

## Color palettes

Open `/config` and pick Session Compass's **Color palette**, or set single colors to make your own. The [Gallery](https://tonywu71.github.io/session-compass/gallery.html) shows each palette and every setting.

## How it works

<table>
<tr>
<td width="40%" valign="top">

When a turn ends, the mod forks the session with `$.model.fork` and asks Claude for a JSON summary.

It stores a valid reply in the session state, and Claude Code redraws the band and the pane. A bad reply is dropped and the old summary stays.

One request runs at a time; a turn that ends meanwhile queues one more.

[How it works](https://tonywu71.github.io/session-compass/how-it-works.html) explains each step.

</td>
<td width="60%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/update-cycle-dark.webp">
  <img src="docs/assets/update-cycle-light.webp" alt="Sequence diagram: Claude Code sends turn.complete to the mod, which forks Claude with the summary prompt, gets a JSON reply, and stores a valid summary in the session state, which redraws the views; an invalid reply is dropped.">
</picture>
</td>
</tr>
</table>

## Limitations

- One extra model call per turn, read from the warm prompt cache, with a reply of about 200 tokens.
- Claude can misread the session. Run `/compass refresh` if the summary looks wrong.
- `/clear` and `/resume` empty the views. After a rewind, they catch up at the next answered turn.
- Draws in the terminal and the Desktop app. VS Code shows only the pane. `claude -p` and cloud sessions show nothing.

## Develop

All the logic is in `session-compass/hooks/register.tsx`. The tasks need [just](https://just.systems) and Node.js. Run them from the repository root:

```bash
claude --plugin-dir ./session-compass   # run a session with the local mod
just check                              # what CI runs: manifests, lint, format, tests
just format                             # fix the format and lint issues
```

If the mod is also installed from the marketplace, the session runs that copy instead. Disable it while you test with `claude plugin disable session-compass@tonywu71-mods`.

The docs site is plain HTML in `docs/`. The demo GIF and MP4 are recorded with [session-compass-demo](https://github.com/tonywu71/session-compass-demo).

## License

[MIT](LICENSE)
