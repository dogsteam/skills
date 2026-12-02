#!/usr/bin/env bash
set -euo pipefail

TARGET_DIR="${HOME}/.gemini/config/skills"
RULES_DIR="${HOME}/.gemini/config/rules"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

mkdir -p "$TARGET_DIR" "$RULES_DIR"

echo "Installing dogsteam/skills -> $TARGET_DIR"

for item in "$REPO_DIR"/*; do
  name="$(basename "$item")"
  case "$name" in
    README.md|install.sh|.git|.gitignore) continue ;;
    rules)
      cp -R "$item/"* "$RULES_DIR/" 2>/dev/null || true
      continue
      ;;
  esac

  rm -rf "${TARGET_DIR:?}/${name}"
  cp -a "$item" "${TARGET_DIR}/${name}"
done

echo "✅ Installed all dogsteam/skills (including xskill) to $TARGET_DIR"
