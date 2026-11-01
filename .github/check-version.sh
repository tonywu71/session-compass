#!/usr/bin/env bash
# Fails when the mod changed since BASE but its version did not, or the changelog has no section for the new version.
set -euo pipefail

base="$1"
manifest=session-compass/.claude-plugin/plugin.json

# The first push to a new branch has no previous commit to compare against.
if [[ "$base" =~ ^0+$ ]]; then
  echo "No base commit, so there is nothing to compare."
  exit 0
fi

# Files that never change what the mod does at runtime: plugin metadata, docs, tests and type declarations.
if git diff --quiet "$base" HEAD -- session-compass \
  ':!session-compass/.claude-plugin' \
  ':!session-compass/README.md' \
  ':!session-compass/tests' \
  ':!session-compass/tsconfig.json' \
  ':!session-compass/types'; then
  echo "The mod did not change, so no version bump is needed."
  exit 0
fi

old=$(git show "$base:$manifest" | jq -r .version)
new=$(jq -r .version "$manifest")
if [ "$old" = "$new" ]; then
  echo "::error file=$manifest::The mod changed but the version is still $new. Bump it and add a CHANGELOG.md section."
  exit 1
fi
if ! grep -q "^## \[$new\]" CHANGELOG.md; then
  echo "::error file=CHANGELOG.md::CHANGELOG.md has no section for $new."
  exit 1
fi
echo "Version bumped from $old to $new, with a changelog section."
