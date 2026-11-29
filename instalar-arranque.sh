#!/bin/zsh
# Instala el arranque automático: el servidor se inicia al encender la Mac (sesión iniciada) y se reinicia si falla.
cd "$(dirname "$0")"; DIR="$(pwd -P)"
PLIST="$HOME/Library/LaunchAgents/com.vuelosbaratos.servidor.plist"
mkdir -p "$HOME/Library/LaunchAgents"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.vuelosbaratos.servidor</string>
  <key>ProgramArguments</key><array><string>$DIR/arranque.sh</string></array>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$DIR/data/servidor.log</string>
  <key>StandardErrorPath</key><string>$DIR/data/servidor.log</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)/com.vuelosbaratos.servidor" 2>/dev/null
launchctl bootstrap "gui/$(id -u)" "$PLIST" && echo "Listo: Vuelos Baratos arranca solo. Abre http://localhost:4780"
