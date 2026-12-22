"""Run once per checkpoint. Keep GitHub traffic data out of the public tree."""
import datetime as dt
import json
import pathlib
import subprocess
import sys

if len(sys.argv) != 3 or sys.argv[1] not in ("pre", "0", "24", "48", "72"):
    sys.exit('Usage: python3 scripts/launch-metrics.py pre|0|24|48|72 "actions since last snapshot"')

folder = pathlib.Path(__file__).resolve().parents[1] / ".verify-artifacts/launch"
folder.mkdir(parents=True, exist_ok=True)
label, actions = sys.argv[1:]
target = folder / f"{label}.json"
if target.exists():
    sys.exit(f"Already recorded {target}")
base = None
if label not in ("pre", "0"):
    base = json.loads((folder / "0.json").read_text())


def github(path):
    return json.loads(subprocess.check_output(["gh", "api", "repos/yshrkume/tunebar" + path]))


now = dt.datetime.now(dt.timezone.utc)
stars = github("")["stargazers_count"]
views = github("/traffic/views")
downloads = sum(
    asset["download_count"]
    for release in github("/releases?per_page=100")
    if release["tag_name"] in ("v0.2.0", "v0.2.1", "v0.2.2")
    for asset in release["assets"]
    if asset["name"].endswith(("-arm64.zip", "-arm64.dmg"))
)
snapshot = dict(utc=now.isoformat(), actions=actions, stars=stars, downloads=downloads,
                views14d=views, referrers14d=github("/traffic/popular/referrers"))
if base:
    elapsed = now - dt.datetime.fromisoformat(base["utc"])
    if elapsed.total_seconds() < int(label) * 3600:
        sys.exit(f"Too early for +{label}h")
    days = [v for v in views["views"] if v["timestamp"][:10] >= base["utc"][:10]]
    visitor_days = sum(v["uniques"] for v in days)
    delta = stars - base["stars"]
    snapshot.update(hours=elapsed.total_seconds()/3600, new_stars=delta,
                    new_downloads=downloads-base["downloads"], visitor_days=visitor_days,
                    stars_per_visitor_day=delta/visitor_days if visitor_days else None)
with target.open("x") as output:
    json.dump(snapshot, output, indent=2)
print(label, stars, downloads, views["uniques"], snapshot.get("stars_per_visitor_day"))
