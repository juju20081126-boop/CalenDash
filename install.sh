#!/usr/bin/env bash
# CalenDash Installer for macOS and Linux
set -e
cd "$(dirname "$0")"

# Ensure permissions
chmod +x start.command start.sh scripts/install.mjs 2>/dev/null || true

echo ""
echo "===================================================="
echo "            CalenDash Installer"
echo "===================================================="
echo ""

# Check for Node.js
if ! command -v node >/dev/null 2>&1; then
    echo "[!] Node.js is required to install and run CalenDash, but was not found."
    echo ""
    if command -v brew >/dev/null 2>&1; then
        read -r -p "Homebrew detected. Would you like to install Node.js via 'brew install node'? [Y/n]: " INSTALL_BREW
        INSTALL_BREW=${INSTALL_BREW:-Y}
        if [[ "$INSTALL_BREW" =~ ^[Yy]$ ]]; then
            echo "Installing Node.js via Homebrew..."
            brew install node
        fi
    fi
fi

if ! command -v node >/dev/null 2>&1; then
    echo "Opening https://nodejs.org in your browser."
    echo "Please download the LTS version, install it, and run this installer again."
    (command -v open >/dev/null && open "https://nodejs.org") || (command -v xdg-open >/dev/null && xdg-open "https://nodejs.org") || true
    read -r -p "Press Enter to exit..." _
    exit 1
fi

# Run interactive installer script
exec node scripts/install.mjs
