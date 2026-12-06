"""Build the private A2Ez live add-on ZIP from local source archives."""
import argparse
import io
import json
import re
import struct
import zlib
from pathlib import Path, PurePosixPath
from zipfile import ZIP_DEFLATED, ZipFile

HERE = Path(__file__).resolve().parent
FEATURES = ("hidden-cube-radar", "black-cloud-cards", "boss-telegraph", "heal-alert")
MAX_MEMBER = 16 * 1024 * 1024
TIMER_ICONS = {
    "artifact.png": (143, 189, 226),
    "boss.png": (236, 161, 156),
    "invasion.png": (237, 199, 124),
    "rift.png": (190, 163, 245),
    "shugo.png": (137, 220, 175),
}

INSTALL = """A2Ez Live Tools
================

This pack uses A2Tools as the live game-data host. Use A2Tools 2.1.12 or newer.
Extract the pack, open Settings > Plugins, enable Plugin developer mode, then
use Load plugin folder for each folder you want to run:

  hidden-cube-radar   Your cube radar and inventory key filter
  black-cloud-cards   Your merchant card badges and alignment
  boss-telegraph     Your boss actions, bingo overlay, and audio
  heal-alert         Your party HP and cleanse alerts
  event-timers       A2Tools recurring event timers, live boss feed, and alerts
  a2ez-vitals        Live game-server ping and 30-second average FPS

If A2Tools already has a plugin with the same ID, use the updated files in the
folder you already linked or switch the linked folder in Plugin settings.
The supplied plugins keep their existing IDs and logic. Keep your original
copies and settings. Black Cloud Cards can still use your existing optional
Windows helper for game-window alignment.

Open A2Ez Ping and FPS and enable Show widget to see it in-game. Windows game
FPS comes from A2Tools' game sampler with the meter running as administrator.

Event Timers source and GPL-3.0 license are included in its folder.
"""


def read_archive(path):
    files = {}
    with ZipFile(path) as source:
        for info in source.infolist():
            if info.is_dir():
                continue
            member = PurePosixPath(info.filename)
            if member.is_absolute() or ".." in member.parts or "\\" in info.filename or ":" in info.filename:
                raise ValueError(f"Unsafe archive path: {info.filename}")
            if member in files or info.file_size > MAX_MEMBER:
                raise ValueError(f"Duplicate or oversized archive entry: {info.filename}")
            files[member] = source.read(info)
    return files


def timer_stamp(rgb):
    """Draw an original geometric HUD marker, keeping the upstream PNG paths."""
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    frame = bytearray()
    for y in range(32):
        frame.append(0)
        for x in range(32):
            distance = abs(x - 15.5) + abs(y - 15.5)
            alpha = 255 if 11 <= distance <= 13 or distance <= 3 else 0
            frame.extend((*rgb, alpha))
    header = struct.pack(">IIBBBBB", 32, 32, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(frame)) + chunk(b"IEND", b"")


def feature_folders(archive):
    for feature in FEATURES:
        folder = PurePosixPath(feature)
        files = {path.relative_to(folder): data for path, data in archive.items() if folder in path.parents}
        require_plugin(files, feature)
        yield feature, files


def require_plugin(files, feature):
    manifest = json.loads(files.get(PurePosixPath("manifest.json"), b"null"))
    if not isinstance(manifest, dict) or manifest.get("id") != feature or PurePosixPath("index.html") not in files:
        raise ValueError(f"Missing or invalid {feature} plugin folder")


def event_timer(archive):
    matches = [path.parent for path in archive if path.name == "manifest.json" and path.parent.name == "event-timers"]
    if len(matches) != 1:
        raise ValueError("Expected exactly one event-timers plugin in the A2Tools-Plugins archive")
    folder = matches[0]
    files = {path.relative_to(folder): data for path, data in archive.items() if folder in path.parents}
    require_plugin(files, "event-timers")
    license_path = folder.parent.parent / "LICENSE"
    files[PurePosixPath("LICENSE")] = archive[license_path]
    for filename, color in TIMER_ICONS.items():
        files[PurePosixPath("icons", filename)] = timer_stamp(color)
    files[PurePosixPath("A2EZ-CHANGES.txt")] = (
        "A2Ez adds its HUD stylesheet and replaces the five bundled event markers.\n"
        "Source: https://github.com/taengu/A2Tools-Plugins\n"
        f"Source archive folder: {folder.parent.parent.name}\n"
    ).encode()
    return "event-timers", files


def skin(page, mode):
    text = page.decode("utf-8")
    text, html_count = re.subn(r"<html(?=[\s>])", f'<html data-a2ez-theme="{mode}"', text, count=1, flags=re.I)
    text, head_count = re.subn(r"</head>", '  <link rel="stylesheet" href="a2ez-theme.css">\n</head>', text, count=1, flags=re.I)
    if html_count != 1 or head_count != 1:
        raise ValueError("Could not attach A2Ez theme to a plugin page")
    return text.encode("utf-8")


def build(features_zip, events_zip, output):
    plugins = list(feature_folders(read_archive(features_zip)))
    plugins.append(event_timer(read_archive(events_zip)))
    telemetry = {PurePosixPath(p.name): p.read_bytes() for p in (HERE / "a2ez-vitals").iterdir() if p.is_file()}
    telemetry[PurePosixPath("hud-metrics.js")] = (HERE.parent / "hud-metrics.js").read_bytes()
    theme = (HERE / "theme.css").read_bytes()

    buffer = io.BytesIO()
    with ZipFile(buffer, "w", ZIP_DEFLATED) as bundle:
        bundle.writestr("START-HERE.txt", INSTALL)
        for feature, files in plugins:
            for page, mode in (("index.html", "panel"), ("widget.html", "widget")):
                key = PurePosixPath(page)
                if key in files:
                    files[key] = skin(files[key], mode)
            files[PurePosixPath("a2ez-theme.css")] = theme
        for feature, files in [*plugins, ("a2ez-vitals", telemetry)]:
            for relative, data in sorted(files.items()):
                bundle.writestr((PurePosixPath(feature) / relative).as_posix(), data)
    output.write_bytes(buffer.getvalue())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("features_zip", type=Path)
    parser.add_argument("event_source_zip", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    build(args.features_zip, args.event_source_zip, args.output)


if __name__ == "__main__":
    main()
