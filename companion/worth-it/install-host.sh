#!/bin/bash
# Installs the "Worth it?" native messaging host (#39) for Chrome, Brave and
# Edge on macOS, so the extension can read scores from ~/.worth-it.
#
#   companion/worth-it/install-host.sh <extension-id> [<extension-id>…]
#
# The extension ID is on chrome://extensions (Developer mode). An unpacked
# copy and the store copy have different IDs; pass every one you use.
set -euo pipefail
[ $# -ge 1 ] || { echo "usage: $0 <extension-id>..." >&2; exit 2; }

HERE="$(cd "$(dirname "$0")" && pwd)"
NODE="$(command -v node)"
NAME=com.akpmohan.worth_it
mkdir -p "$HOME/.worth-it"

# The browser starts the host with a bare environment, so pin node's path.
WRAPPER="$HOME/.worth-it/host"
cat > "$WRAPPER" <<EOF
#!/bin/bash
exec "$NODE" "$HERE/host.mjs"
EOF
chmod +x "$WRAPPER"

ORIGINS=""
for id in "$@"; do ORIGINS="$ORIGINS\"chrome-extension://$id/\","; done
ORIGINS="[${ORIGINS%,}]"

for dir in \
  "$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts" \
  "$HOME/Library/Application Support/BraveSoftware/Brave-Browser/NativeMessagingHosts" \
  "$HOME/Library/Application Support/Microsoft Edge/NativeMessagingHosts"; do
  [ -d "$(dirname "$dir")" ] || continue
  mkdir -p "$dir"
  cat > "$dir/$NAME.json" <<EOF
{
  "name": "$NAME",
  "description": "Worth it? scores for AI Context Bridge",
  "path": "$WRAPPER",
  "type": "stdio",
  "allowed_origins": $ORIGINS
}
EOF
  echo "installed: $dir/$NAME.json"
done
