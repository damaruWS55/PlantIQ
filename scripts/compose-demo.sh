#!/bin/sh
# Run in Linux/WSL. Random, local-only credentials stay out of the checkout.
set -eu
cd "$(dirname "$0")/.."
umask 077
if [ ! -d apps/backend/.weather ]; then
  mkdir apps/backend/.weather
  if [ "$(id -u)" = 0 ]; then chown 10001:10001 apps/backend/.weather; fi
fi
dir="$HOME/.config/plantiq"
mkdir -p "$dir"
config="$dir/demo.env"
if [ ! -f "$config" ]; then
  tmp="$(mktemp "$dir/demo.XXXXXX")"
  for key in DB_OWNER_PASSWORD RUNTIME_PASSWORD DEMO_PASSWORD; do
    printf '%s=' "$key" >> "$tmp"
    od -An -N24 -tx1 /dev/urandom | tr -d ' \n' >> "$tmp"
    printf '\n' >> "$tmp"
  done
  ln "$tmp" "$config"
  rm "$tmp"
fi
unset DB_OWNER_PASSWORD RUNTIME_PASSWORD DEMO_PASSWORD PLANTIQ_DATABASE_URL
export PLANTIQ_API_PORT="${PLANTIQ_API_PORT:-8110}"
exec docker compose --project-name plantiq-demo --env-file "$config" \
  -f compose.yaml -f compose.demo.yaml "$@"
