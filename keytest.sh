#!/usr/bin/env bash
# Tests Gemini keys one at a time, one request each. Keys are hidden and never saved.
URL="https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
MODEL="${1:-gemini-flash-lite-latest}"
n=0
while true; do
  n=$((n+1))
  read -rsp "Paste key $n (or just press Enter to stop): " K; echo
  [ -z "$K" ] && break
  OUT=$(printf 'Authorization: Bearer %s' "$K" | curl -s -m 45 -w $'\n%{http_code}' "$URL" \
    -H @- -H "Content-Type: application/json" \
    -d "{\"model\":\"$MODEL\",\"messages\":[{\"role\":\"user\",\"content\":\"Reply OK\"}]}")
  unset K
  CODE="${OUT##*$'\n'}"
  if [ "$CODE" = 200 ]; then
    echo "Key $n: WORKS with $MODEL. Put this one on the Worker."
    break
  fi
  echo "Key $n: FAILED ($CODE)"
  printf '%s\n' "${OUT%$'\n'*}" | grep -E '"message"|quota|limit' | head -6
done
