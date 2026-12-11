#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")"

state=${SUN_DEV_STATE:-/workspace/.sun-client-dev}
mkdir -p "$state"
if [ ! -s "$state/localhost.key" ] || ! openssl x509 -in "$state/localhost.crt" -checkend 86400 -noout >/dev/null 2>&1; then
  openssl req -x509 -newkey rsa:2048 -noenc -days 30     -subj /CN=localhost -addext subjectAltName=DNS:localhost,IP:127.0.0.1     -keyout "$state/localhost.key" -out "$state/localhost.crt" 2>"$state/openssl.log"
fi
export SUN_DB_PATH="${SUN_DB_PATH:-$state/sun.sqlite3}"
export SUN_PORT="${SUN_PORT:-3443}"
export SUN_ORIGIN="${SUN_ORIGIN:-https://localhost:$SUN_PORT}"
export SUN_TLS_CERT="${SUN_TLS_CERT:-$state/localhost.crt}"
export SUN_TLS_KEY="${SUN_TLS_KEY:-$state/localhost.key}"
exec python3 server.py "$@"
