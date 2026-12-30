#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d "${TMPDIR:-/tmp}/display-routing.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
xcrun clang++ -std=c++20 -arch x86_64 -Wall -Wextra -Werror -O1 -g \
    -fsanitize=address,undefined -fno-sanitize-recover=all \
    tests/display-routing.cpp -o "$tmp/check"
"$tmp/check"
