#!/bin/bash
# Schedules the "Worth it?" nightly batch (#39) as a macOS LaunchAgent:
# every night at 03:30 it scores up to 20 new long-form videos from
# ~/.worth-it/feeds.opml. A Mac asleep at 03:30 runs it on wake.
#
#   companion/worth-it/install-batch.sh            install or update
#   companion/worth-it/install-batch.sh --remove   unschedule
set -euo pipefail
LABEL=dev.mohanverse.worth-it
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
HERE="$(cd "$(dirname "$0")" && pwd)"
NODE="$(command -v node)"
CLAUDE_DIR="$(dirname "$(command -v claude)")"
YTDLP_DIR="$(dirname "$(command -v yt-dlp)")"

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
if [ "${1:-}" = "--remove" ]; then rm -f "$PLIST"; echo "removed $LABEL"; exit 0; fi

mkdir -p "$HOME/.worth-it"
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <!-- Keep the Mac awake for the run: a wake-for-the-timer that falls back
         asleep mid-batch loses the network (seen as DNS failures). -->
    <string>/usr/bin/caffeinate</string>
    <string>-i</string>
    <string>$NODE</string>
    <string>$HERE/worth-it.mjs</string>
    <string>batch</string>
    <string>--limit</string><string>20</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$CLAUDE_DIR:$YTDLP_DIR:/usr/bin:/bin</string></dict>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>3</integer><key>Minute</key><integer>30</integer></dict>
  <key>StandardOutPath</key><string>$HOME/.worth-it/batch.log</string>
  <key>StandardErrorPath</key><string>$HOME/.worth-it/batch.log</string>
</dict>
</plist>
EOF
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "scheduled $LABEL (03:30 nightly) → log ~/.worth-it/batch.log"
