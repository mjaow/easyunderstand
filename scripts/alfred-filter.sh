#!/bin/bash
# Alfred Script Filter: live EasyUnderstand translation as you type.
#
#   scripts/alfred-filter.sh "text typed after the keyword"
#
# Asks the running app over its private socket and prints Alfred's JSON. When the
# app is not running, offers a row that starts it (Return runs translate.sh).

SOCK="$HOME/Library/Application Support/easytranslate/control.sock"
QUERY="${1-}"

if [ -S "$SOCK" ] && curl -sS --fail --max-time 2 --unix-socket "$SOCK" -G \
    --data-urlencode "q=$QUERY" http://localhost/alfred 2>/dev/null; then
  exit 0
fi

# JSON-escape the query without depending on python or jq.
ARG="$(osascript -l JavaScript -e 'function run(a) { return JSON.stringify(a[0] || "") }' "$QUERY")"
cat <<JSON
{"items":[{"title":"EasyUnderstand is not running","subtitle":"Return: start it and translate","arg":$ARG}]}
JSON
