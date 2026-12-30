#!/bin/zsh
# Plays a list of addresses in WebKit, in small groups, and repeats once those that ran out of time.
# More than 32 at once in one process gives false failures.
# Usage: validate.sh <probe> <in.json> <out.json> [processes]
set -eu
probe=${1:A} input=${2:A} output=${3:A} processes=${4:-6}
work=$(mktemp -d)
run() {
  python3 -I - "$1" "$work/$2" <<'PY'
import json, os, sys
entries, folder = json.load(open(sys.argv[1])), sys.argv[2]
os.makedirs(folder)
for start in range(0, len(entries), 240):
    json.dump(entries[start:start + 240], open(f"{folder}/{start:06}.in", "w"))
PY
  ls "$work/$2"/*.in | xargs -P $processes -I{} "$probe" {} {}.out 16 20 > /dev/null 2>&1 || true
}
merge() {
  python3 -I - "$input" "$work" "$output" <<'PY'
import collections, glob, json, sys
results = {}
for folder in ("first", "second"):
    for path in sorted(glob.glob(f"{sys.argv[2]}/{folder}/*.out")):
        for key, value in json.load(open(path)).items():
            if results.get(key) != "ok": results[key] = value
entries = json.load(open(sys.argv[1]))
json.dump([e for e in entries if results.get(e["id"], "timeout") == "timeout"], open(f"{sys.argv[2]}/again.json", "w"))
json.dump(results, open(sys.argv[3], "w"))
print(len(entries), dict(collections.Counter(results.values())), flush=True)
PY
}
run "$input" first; merge
run "$work/again.json" second; merge
