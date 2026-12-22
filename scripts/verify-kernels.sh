#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANTT_BIN="${CALIPER_ANTT_BIN:-$ROOT_DIR/toolchain/rattle-upstream/antt/target/release/antt}"
if [ ! -x "$ANTT_BIN" ]; then
  ANTT_BIN="$ROOT_DIR/toolchain/rattle-upstream/antt/target/debug/antt"
fi

if [ ! -x "$ANTT_BIN" ]; then
  echo "error: antt binary not found. Run ./scripts/setup-antt.sh first or set CALIPER_ANTT_BIN." >&2
  exit 1
fi

STD_LIB="${CALIPER_ANTT_STD:-$ROOT_DIR/toolchain/rattle-upstream/antt/lib}"
NAT_LIB="${CALIPER_ANTT_NATIVE:-$ROOT_DIR/toolchain/rattle-upstream/antt/lib/native}"

echo "Using AnTT: $ANTT_BIN"
echo ""

for dir in "$ROOT_DIR"/kernels/*/; do
  k="$(basename "$dir")"
  echo "Checking crate: $k"
  (cd "$dir/verify" && "$ANTT_BIN" check --no-cache src/Lib.antt)
done

echo ""
echo "Running adversarial fault refutation checks..."

python3 - "$ROOT_DIR" "$ANTT_BIN" "$STD_LIB" "$NAT_LIB" <<'PY'
import glob, json, os, shutil, subprocess, sys, tempfile

root, antt, std_lib, nat_lib = sys.argv[1:5]
failed = 0
total = 0

for meta_path in sorted(glob.glob(f"{root}/kernels/*/meta.json")):
    k = os.path.basename(os.path.dirname(meta_path))
    meta = json.load(open(meta_path))
    src = open(f"{root}/kernels/{k}/verify/src/Lib.antt").read()
    for m in meta["mutations"]:
        total += 1
        if m["find"] not in src:
            print(f"FAIL {k}/{m['id']}: find snippet missing")
            failed += 1
            continue
        mutated = src.replace(m["find"], m["replace"], 1)
        td = tempfile.mkdtemp(prefix=f"caliper-mut-{k}-")
        try:
            os.makedirs(f"{td}/src")
            json.dump(
                {"name": k, "mounts": {"std": std_lib, "native": nat_lib}, "native-extensions": ["nat"]},
                open(f"{td}/antt-project.json", "w"),
            )
            open(f"{td}/src/Lib.antt", "w").write(mutated)
            res = subprocess.run([antt, "check", "--no-cache", "src/Lib.antt"], cwd=td, capture_output=True, text=True)
            if res.returncode == 0:
                print(f"FAIL {k}/{m['id']}: fault escaped (exit 0)")
                failed += 1
            else:
                print(f"OK   {k}/{m['id']}: refuted (exit {res.returncode})")
        finally:
            shutil.rmtree(td)

print(f"\nRefuted {total - failed}/{total} faults.")
sys.exit(1 if failed else 0)
PY
