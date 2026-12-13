# AGENTS.md

Session Compass = Claude Code mod. All logic in `session-compass/hooks/register.tsx`. Docs site = plain HTML in `docs/`. `docs/assets/views.js` mirrors mod render logic, so change to what mod draws needs same change there.

## Checks

- `just check`: validate manifests, lint, format check, tests. Same as CI.
- `just format`: fix format + fixable lint issues (Biome).
- After visual change: retake `docs/assets/readme-band.webp`.
- After changing update-cycle diagram in `docs/how-it-works.html`: rebuild `docs/assets/update-cycle-{light,dark}.webp`. README shows them.
- After changing what fork sends or its effort: re-measure Cost numbers in `docs/how-it-works.html` from `fork usage` lines in `claude --debug` log.

## Versions and releases

Users get new code only when plugin version changes. Version = plain string in `session-compass/.claude-plugin/plugin.json`, not compared as semver. No release channels.

- Every PR that changes mod: either bump `version` in `plugin.json` with matching `## [x.y.z]` section in `CHANGELOG.md`, or log change under `## [Unreleased]`. CI enforces via `.github/check-version.sh`. Only `session-compass/hooks/` and new runtime files count. `.claude-plugin/` metadata, `README.md`, `tests/`, `tsconfig.json`, `types/` need no bump.
- Stacked PRs: each logs under `## [Unreleased]`; last PR of stack = release, bumps `version` and renames Unreleased to `## [x.y.z] - <date>`. Merge whole stack together: until release lands, `main` serves new code under old version.
- Set version only in `plugin.json`, never in marketplace entry.
- Never put prerelease version on `main`: every user gets it. Beta goes on own branch, served by second marketplace with different name.
- After merging release: tag with `claude plugin tag ./session-compass --push`. Creates `session-compass--v<version>`.
- After any PR that changes version: remind user to publish GitHub release for new tag, notes = that version's `CHANGELOG.md` section.
