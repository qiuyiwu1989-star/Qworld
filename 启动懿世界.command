#!/bin/zsh
set -eu
umask 077
cd "${0:A:h}"
export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin:$HOME/.npm-global/bin:$HOME/.local/bin"
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=24?0:1)' 2>/dev/null; then
 printf '%s\n' '懿世界需要本机 Node.js 24 或更高版本。' >&2
 exit 1
fi
case "${1:-}" in
 --version-state|--switch) exec node scripts/launch.mjs "$1" ;;
 *) exec node scripts/launch.mjs ;;
esac
