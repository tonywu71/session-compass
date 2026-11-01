# Common development tasks, run `just` to list them.

biome := "npx --yes @biomejs/biome@2.6.4"

[private]
default:
    @just --list

# Run everything the CI runs: manifests, lint, format, tests
check: validate lint test

# Check the marketplace, the plugin manifest and the hooks module
validate:
    claude plugin validate .
    claude plugin validate ./session-compass

# Check the lint and format, without changing files
lint:
    {{ biome }} ci .

# Run the mod's tests
test:
    claude plugin test ./session-compass

# Type-check the mod, once Claude Code has written its types (see the README)
typecheck:
    npx --yes -p typescript@5.6.3 tsc -p ./session-compass

# Auto-fix the lint issues that can be, and format the code
format:
    -{{ biome }} check --write .
