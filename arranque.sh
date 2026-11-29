#!/bin/zsh
# Lo usa el arranque automático (launchd). Lee el token de data/token.txt y deja el servidor corriendo.
cd "$(dirname "$0")"
[ -f data/token.txt ] && export TRAVELPAYOUTS_TOKEN="$(tr -d '[:space:]' < data/token.txt)"
exec "$(cat data/node-ruta.txt 2>/dev/null || command -v node)" servidor.mjs
