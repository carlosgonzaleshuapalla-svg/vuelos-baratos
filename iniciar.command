#!/bin/zsh
# Doble clic para abrir Vuelos Baratos. Si existe data/token.txt, usa precios reales.
cd "$(dirname "$0")"
[ -f data/token.txt ] && export TRAVELPAYOUTS_TOKEN="$(tr -d '[:space:]' < data/token.txt)"
open "http://localhost:4780" &
node servidor.mjs
