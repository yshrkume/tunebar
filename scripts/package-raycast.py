#!/usr/bin/env python3
"""Build the standalone Raycast Script Commands with stable ZIP metadata."""

from pathlib import Path
from zipfile import ZipFile, ZipInfo

ARCHIVE = Path(__file__).resolve().parents[1] / "raycast" / "TuneBar-Raycast.zip"
COMMANDS = {
    "toggle": "Play/Pause",
    "next": "Next Track",
    "previous": "Previous Track",
    "play": "Play",
    "pause": "Pause",
}

SCRIPT = """#!/bin/sh
# @raycast.schemaVersion 1
# @raycast.title TuneBar {title}
# @raycast.mode silent
# @raycast.packageName TuneBar
# @raycast.icon 🎵

set -eu

app=/Applications/TuneBar.app/Contents/MacOS/tunebar
if [ ! -x "$app" ]; then
    echo "Install TuneBar.app in /Applications and try again."
    exit 1
fi

if ! /bin/ps -ww -U "$(/usr/bin/id -u)" -o comm= | /usr/bin/grep -Fxq "$app"; then
    echo "Open TuneBar and try again."
    exit 1
fi

if ! "$app" --remote {command}; then
    echo "Could not send the command. Restart TuneBar and try again."
    exit 1
fi
"""


def build(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(path, "w") as archive:
        for command, title in COMMANDS.items():
            entry = ZipInfo(f"TuneBar/tunebar-{command}.sh")
            entry.create_system = 3
            entry.external_attr = 0o100755 << 16
            archive.writestr(entry, SCRIPT.format(title=title, command=command))


if __name__ == "__main__":
    build(ARCHIVE)
