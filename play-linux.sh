#!/bin/sh
# Run: sh play-linux.sh
cd "$(dirname "$0")" && exec perl server/serve.pl "$@"
