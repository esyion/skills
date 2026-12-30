#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp -R next/. "$work/"
cp ../../skills/webmaster-indexnow/references/indexnow-template.ts "$work/lib/indexnow.ts"
cd "$work"
npm install --ignore-scripts --no-fund --no-audit "next@${1:?pass a Next.js version}" \
  react@19 react-dom@19 typescript@5 @types/node@22 @types/react@19 @types/react-dom@19
export NEXT_TELEMETRY_DISABLED=1
./node_modules/.bin/next build
for token in test-google test-yandex test-bing; do
  grep -Fq "content=\"$token\"" .next/server/app/index.html
done
