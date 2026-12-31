#!/bin/bash
# حذف کامل پل بورس ایران از مک
PLIST="$HOME/Library/LaunchAgents/ir.darino.bourse-bridge.plist"
launchctl bootout "gui/$(id -u)" "$PLIST" 2>/dev/null || true
rm -f "$PLIST"
rm -rf "$HOME/.darino-bourse-bridge"
echo "✅ پل بورس ایران کاملاً حذف شد. (BOURSE_BRIDGE_KEY را هم از Vercel پاک کنید.)"
