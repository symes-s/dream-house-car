#!/usr/bin/env bash
# Engine-owned (not synced). Checks the okf/ bundle against the OKF conformance rule:
# every non-reserved .md has frontmatter with a non-empty `type:`.
set -euo pipefail
cd "$(dirname "$0")/../okf"
fail=0
while IFS= read -r f; do
  base=$(basename "$f")
  [[ "$base" == "index.md" || "$base" == "log.md" ]] && continue
  if [[ "$(head -n1 "$f")" != "---" ]] || ! awk 'NR==1{next} /^---$/{exit} /^type:[[:space:]]*[^[:space:]]/{found=1} END{exit !found}' "$f"; then
    echo "✗ $f: missing frontmatter or 'type:'"; fail=1
  fi
done < <(find . -name '*.md' | sort)
[[ $fail == 0 ]] && echo "✓ okf/ bundle is OKF-conformant"
exit $fail
