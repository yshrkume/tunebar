"""Summarize a tunebar-bench compare log: one row per metric, median (min-max) per build."""
import re
import statistics
import sys
from collections import defaultdict

values = defaultdict(list)
errors = defaultdict(int)
notes = defaultdict(list)
sides = []
for line in open(sys.argv[1]):
    if re.match(r"^[A-H]=", line):
        sides.append(line[0])
        continue
    m = re.match(r"^([A-H]) (.*)", line)
    if not m:
        continue
    side, rest = m[1], m[2]
    if rest.startswith("launch "):
        lm = re.search(r"window_ms=(\d+) ready_ms=(\d+)", rest)
        if lm:
            values[("launch window_ms", side)].append(float(lm[1]))
            values[("launch ready_ms", side)].append(float(lm[2]))
        else:
            errors[side] += 1
    elif rest.startswith("show_ms="):
        values[("show_ms", side)].append(float(rest.split("=")[1]))
    elif "playback_check" in rest:
        notes[side].append(rest.split("playback_check ")[1].strip())
    else:
        sm = re.search(r"round=\d+ (\w+) cpu_pct=([\d.]+) wakeups_per_s=([\d.]+) footprint_mib=(\d+)", rest)
        if sm:
            for name, v in (("cpu_pct", sm[2]), ("wakeups_per_s", sm[3]), ("footprint_mib", sm[4])):
                values[(f"{sm[1]} {name}", side)].append(float(v))

def cell(xs):
    if not xs:
        return "-"
    return f"{statistics.median(xs):.1f} ({min(xs):.1f}-{max(xs):.1f}) n={len(xs)}"

metrics = sorted({k for k, _ in values}, key=lambda k: (not k.startswith(("launch", "show")), k))
print("| metric | " + " | ".join(sides) + " |")
print("|---" * (len(sides) + 1) + "|")
for k in metrics:
    print(f"| {k} | " + " | ".join(cell(values[(k, s)]) for s in sides) + " |")
for s in sides:
    print(f"{s}: launch errors={errors[s]} playback={'; '.join(notes[s]) or '-'}")
