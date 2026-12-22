"""Stage the pinned public GitHub Pages artifact locally. Does not deploy or access credentials."""
import hashlib
import io
from pathlib import Path, PurePosixPath
import sys
import tarfile
from tempfile import TemporaryDirectory
import tomllib
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parent
HOST = "selfmarketing.ai.kr"
RELEASES = {
    "50917584373": "9928727494cbed910c42cfeeb1a74364d39c6fd24ff4cb9a2c9f5724fc40700f",
    "50956994776": "20458a5fbc3984b03090555b12c7103d2c66b0fab6030b7626bdf34599206e7f",
}


def stage(source):
    config = tomllib.loads((ROOT / "wrangler.toml").read_text("utf-8"))
    run = config["vars"]["PAGES_RUN"]
    archive = source.read_bytes()
    if hashlib.sha256(archive).hexdigest() != RELEASES[run]:
        raise ValueError("Wrong Pages artifact or SHA-256 mismatch")
    target = ROOT / ".wrangler" / ("release-" + run)
    if target != ROOT / config["assets"]["directory"] or target.exists():
        raise ValueError("Expected a new directory for this run")
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        payload = z.read("artifact.tar")
    target.parent.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as scratch:
        directory = Path(scratch) / "public"
        directory.mkdir()
        with tarfile.open(fileobj=io.BytesIO(payload)) as files:
            for item in files:
                if item.isdir():
                    continue
                name = PurePosixPath(item.name)
                if not item.isfile() or name.is_absolute() or ".." in name.parts or any(ch in item.name for ch in ":\\"):
                    raise ValueError("Unexpected tar entry")
                if str(name) == "CNAME":
                    if files.extractfile(item).read().strip().decode() != HOST:
                        raise ValueError("Unexpected site")
                    continue
                if str(name) == ".nojekyll":
                    continue
                if any(part.startswith(".") for part in name.parts):
                    raise ValueError("Unexpected hidden file")
                dest = directory / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                with dest.open("xb") as out:
                    out.write(files.extractfile(item).read())
        urls = ET.parse(directory / "sitemap.xml").findall(".//{*}loc")
        if not urls or not (directory / "404.html").is_file() or not (directory / "feed.xml").is_file():
            raise ValueError("Missing public release files")
        for loc in urls:
            url = urlsplit(loc.text)
            path = directory / url.path.lstrip("/")
            if url.scheme != "https" or url.netloc != HOST or ".." in url.path or not (
                path.is_file() or (path / "index.html").is_file()
            ):
                raise ValueError("Invalid or missing sitemap target")
        directory.rename(target)
    print("Verified Pages run", run, "and", len(urls), "sitemap targets")


if __name__ == "__main__":
    stage(Path(sys.argv[1]))
