#!/usr/bin/env bash
# CalenDash Installer for macOS
# Double-click this file in Finder to install CalenDash.
cd "$(dirname "$0")"

chmod +x start.command start.sh scripts/install.mjs 2>/dev/null || true

exec ./install.sh
