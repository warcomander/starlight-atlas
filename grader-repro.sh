#!/bin/bash
# STARLIGHT ATLAS II — grader reproduction.
# Runs main.ts the way the make.fun grader does: an unprivileged user
# (nobody), no network (unshare -n), cwd /, 10 s timeout, the repo mounted
# read-only. Prints the dossier sha256 on success.
# Usage: ./grader-repro.sh
set -u
REPO="$HOME/workspace/starlight-atlas-ii"
BOT=/tmp/grader-bot
OUT=/tmp/grader-output
rm -rf "$BOT" "$OUT"
mkdir -p "$BOT" "$OUT"
cp -r "$REPO"/. "$BOT"/
# /bot is read-only for the grader, but it must stay world-readable: the
# repo files are 0660/0770 root-owned, so plain `chmod -R a-w` leaves them
# 0440/0550 and nobody (other) cannot read them at all. Add other-read
# first, then remove write.
chmod -R a+rX "$BOT"
chmod -R a-w "$BOT"
chmod 0755 "$BOT"
chmod 0777 "$OUT"
cd /
START=$(date +%s%N)
timeout 10 unshare -n runuser -u nobody -- env MAKEFUN_OUTPUT_DIR="$OUT" /usr/bin/node --experimental-strip-types "$BOT/main.ts"
RC=$?
END=$(date +%s%N)
MS=$(( (END - START) / 1000000 ))
if [ "$RC" -ne 0 ]; then
  echo "grader-repro: FAIL exit $RC after ${MS}ms"
  exit "$RC"
fi
SHA=$(sha256sum "$OUT/dossier.json" | cut -d' ' -f1)
SIZE=$(stat -c%s "$OUT/dossier.json")
echo "grader-repro: exit 0, ${MS}ms, dossier ${SIZE} B, sha256 ${SHA}"
