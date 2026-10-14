#!/usr/bin/env bash
# CalenDash launcher for macOS and Linux.
# Installs dependencies on first run, starts the local server and opens your browser.
set -e
cd "$(dirname "$0")"

PORT=5173
URL="http://localhost:$PORT"

if ! command -v node >/dev/null 2>&1; then
  echo "CalenDash needs Node.js (free). Install the LTS version from https://nodejs.org and run this again."
  (command -v open >/dev/null && open "https://nodejs.org") || (command -v xdg-open >/dev/null && xdg-open "https://nodejs.org") || true
  read -r -p "Press Enter to close..." _
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "First run: installing dependencies. This takes a minute..."
  npm install
fi

# Build the app (a few seconds). If that fails, the dev server still opens CalenDash.
echo "Building CalenDash..."
if npm run build; then
  SERVE=(npx vite preview --port "$PORT" --strictPort)
else
  echo "The build failed - see the messages above. Starting in development mode instead."
  SERVE=(npx vite --port "$PORT" --strictPort)
fi

# Open the browser once the server answers.
(
  for _ in $(seq 1 120); do
    if curl -s -o /dev/null "$URL"; then
      (command -v open >/dev/null && open "$URL") || (command -v xdg-open >/dev/null && xdg-open "$URL") || true
      exit 0
    fi
    sleep 0.5
  done
) &

echo "Starting CalenDash at $URL (press Ctrl+C to stop)..."
"${SERVE[@]}"
