#!/usr/bin/env bash
# Fails when the mod changed since BASE with neither a version bump nor an Unreleased changelog section,
# or when the version was bumped but the changelog has no section for it.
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
# Stacked PRs log their changes under Unreleased, and only the release PR bumps the version.
if [ "$old" = "$new" ]; then
  if grep -q '^## \[Unreleased\]' CHANGELOG.md; then
    echo "The mod changed under version $new, with an Unreleased changelog section."
    exit 0
  fi
  echo "::error file=$manifest::The mod changed but the version is still $new. Bump it, or log the change under ## [Unreleased] in CHANGELOG.md."
  exit 1
fi
if ! grep -q "^## \[$new\]" CHANGELOG.md; then
  echo "::error file=CHANGELOG.md::CHANGELOG.md has no section for $new."
  exit 1
fi
echo "Version bumped from $old to $new, with a changelog section."
