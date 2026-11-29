#!/bin/zsh
# Quita el arranque automático (no borra tus datos).
launchctl bootout "gui/$(id -u)/com.vuelosbaratos.servidor" 2>/dev/null
rm -f "$HOME/Library/LaunchAgents/com.vuelosbaratos.servidor.plist" && echo "Arranque automático quitado."
