"""Build the offline A2Ez browser beta ZIP."""

import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent


class RuntimeFiles(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        path = None
        if tag == "script":
            path = attrs.get("src")
        elif tag == "link" and attrs.get("rel") == "stylesheet":
            path = attrs.get("href")
        if path:
            if not re.fullmatch(r"[a-zA-Z0-9-]+\.(js|css)", path):
                raise ValueError(f"Expected a local runtime file in index.html: {path}")
            self.paths.add(path)


def build(output_directory):
    settings_source = (ROOT / "settings.js").read_text(encoding="utf-8")
    version = re.search(r'const version = "([0-9.]+-beta\.[0-9]+)";', settings_source)
    if version is None:
        raise ValueError("Expected a beta version in settings.js.")

    runtime = RuntimeFiles()
    runtime.feed((ROOT / "index.html").read_text(encoding="utf-8"))
    if not {"meter.js", "meter.css", "settings-ui.js", "settings.css"} <= runtime.paths:
        raise ValueError("The beta needs the meter and settings scripts and styles.")

    files = {"A2Ez.html", "index.html", "README.md", "assets/lucide-LICENSE.txt"} | runtime.paths
    contents = {path: (ROOT / path).read_bytes() for path in sorted(files)}
    name = f"A2Ez-{version.group(1)}"
    output_directory.mkdir(parents=True, exist_ok=True)
    output = output_directory / f"{name}.zip"
    with ZipFile(output, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
        for path, data in contents.items():
            archive.writestr(ZipInfo(f"{name}/{path}"), data, compress_type=ZIP_DEFLATED, compresslevel=9)
    return output


if __name__ == "__main__":
    print(build(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist"))
