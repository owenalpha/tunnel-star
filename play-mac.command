#!/bin/sh
# Double-click on a Mac, or run: sh play-mac.command
cd "$(dirname "$0")" || exit 1
perl server/serve.pl "$@" || { printf 'Press Return to close.'; read -r _; }
