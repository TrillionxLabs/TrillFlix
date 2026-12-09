#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_FILE="$DIR/.trillflix.pid"
LOG_FILE="$DIR/.trillflix.log"
PORT="${PORT:-4310}"
URL="http://localhost:$PORT"

# Auto-check common Node install paths (Homebrew, nvm, Volta, fnm) if not in default PATH
resolve_node() {
  if command -v node >/dev/null 2>&1; then
    command -v node
    return 0
  fi
  for candidate in \
    /opt/homebrew/bin/node \
    /usr/local/bin/node \
    "$HOME/.volta/bin/node" \
    "$HOME/.fnm/current/bin/node"; do
    if [ -x "$candidate" ]; then
      echo "$candidate"
      return 0
    fi
  done
  # Check newest nvm version if present
  if [ -d "$HOME/.nvm/versions/node" ]; then
    local newest
    newest=$(ls -1d "$HOME/.nvm/versions/node"/v*/bin/node 2>/dev/null | sort -V | tail -n 1 || true)
    if [ -n "$newest" ] && [ -x "$newest" ]; then
      echo "$newest"
      return 0
    fi
  fi
  return 1
}

print_install_help() {
  local os
  os="$(uname -s)"
  echo ""
  echo "TrillFlix only needs Node.js 18+ (LTS) — zero npm installs required."
  echo ""
  if [ "$os" = "Darwin" ]; then
    echo "macOS one-liner (Homebrew):"
    echo "  brew install node"
    echo ""
    echo "Or download the official LTS installer: https://nodejs.org"
    echo "If already installed via Homebrew and not in PATH, run:"
    echo '  echo '\''eval "$(/opt/homebrew/bin/brew shellenv)"'\'' >> ~/.zshrc && source ~/.zshrc'
  else
    echo "Linux one-liner (nvm — avoids system Node version conflicts):"
    echo "  curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash && source ~/.bashrc && nvm install --lts"
    echo ""
    echo "Or via package manager (Debian/Ubuntu):"
    echo "  curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash - && sudo apt-get install -y nodejs"
  fi
  echo ""
  echo "Then verify with:  node -v"
  echo "And re-run:        ./start.sh"
  echo ""
}

NODE_BIN=""
check_node() {
  if ! NODE_BIN="$(resolve_node)"; then
    echo "✗ Node.js was not found on your PATH."
    print_install_help
    exit 1
  fi
  local major ver
  ver="$("$NODE_BIN" -v)"
  major="$("$NODE_BIN" -p "process.versions.node.split('.')[0]")"
  if [ "$major" -lt 18 ]; then
    echo "✗ Node.js 18+ is required (found $ver at $NODE_BIN)."
    print_install_help
    exit 1
  fi
}

is_running() {
  [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null
}

open_browser() {
  if command -v open >/dev/null 2>&1; then
    open "$URL"
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$URL" >/dev/null 2>&1 &
  fi
}

port_busy() {
  if command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1
    return $?
  fi
  return 1
}

start_app() {
  check_node
  if is_running; then
    echo "✓ TrillFlix is already running (PID $(cat "$PID_FILE")) at $URL"
    open_browser
    return 0
  fi
  if port_busy; then
    echo "Port $PORT is already in use."
    echo "TrillFlix and the AI connector use this same port."
    echo "Close the other program, or run:"
    echo "  PORT=4311 ./start.sh"
    exit 1
  fi
  nohup env PORT="$PORT" "$NODE_BIN" "$DIR/server.mjs" >"$LOG_FILE" 2>&1 &
  echo $! >"$PID_FILE"
  sleep 0.6
  if is_running; then
    echo "✓ TrillFlix started ($("$NODE_BIN" -v), PID $(cat "$PID_FILE")) -> $URL"
    open_browser
  else
    echo "✗ Failed to start TrillFlix. Check $LOG_FILE:"
    cat "$LOG_FILE"
    rm -f "$PID_FILE"
    exit 1
  fi
}

stop_app() {
  if is_running; then
    local pid
    pid=$(cat "$PID_FILE")
    kill "$pid" 2>/dev/null || true
    rm -f "$PID_FILE" "$DIR/.trillflix.port"
    echo "✓ TrillFlix stopped (PID $pid)."
  else
    rm -f "$PID_FILE" "$DIR/.trillflix.port"
    echo "TrillFlix is not running."
  fi
}

status_app() {
  if is_running; then
    echo "✓ TrillFlix is running (PID $(cat "$PID_FILE")) at $URL"
  else
    echo "TrillFlix is stopped."
  fi
}

case "${1:-start}" in
  start)   start_app ;;
  stop)    stop_app ;;
  restart) stop_app; start_app ;;
  status)  status_app ;;
  *)
    echo "Usage: ./start.sh [start|stop|restart|status]"
    exit 1
    ;;
esac
