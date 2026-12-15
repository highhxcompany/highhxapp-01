"""Disk reports and separately confirmed macOS Trash actions."""

from collections import Counter, defaultdict
from dataclasses import dataclass
from hashlib import sha256
from functools import lru_cache
import subprocess
import sys
import heapq
import os
from pathlib import Path
import shutil
from stat import S_ISDIR, S_ISREG
from time import time


@dataclass(frozen=True)
class FileSample:
    path: Path
    size: int
    modified: int
    identity: tuple[int, int]

    def export(self, root):
        return {"path": self.path.relative_to(root).as_posix(), "size": self.size,
                "stamp": file_stamp(self.identity, self.modified), "modified": self.modified / 1_000_000_000}


def file_digest(sample, checkpoint):
    if sample.path.resolve() != sample.path:
        raise OSError("File path changed during scan.")
    fd = os.open(sample.path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) |
                 getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0))
    with os.fdopen(fd, "rb") as stream:
        def unchanged():
            info = os.fstat(stream.fileno())
            return (S_ISREG(info.st_mode) and (info.st_dev, info.st_ino) == sample.identity
                    and info.st_size == sample.size and info.st_mtime_ns == sample.modified)

        if not unchanged():
            raise OSError("File changed during scan.")
        digest = sha256()
        while chunk := stream.read(1024 * 1024):
            checkpoint()
            digest.update(chunk)
        if not unchanged():
            raise OSError("File changed during scan.")
        return digest.hexdigest()


def scan_disk(root, *, hidden, duplicates, excludes, context, limit=100_000, on_samples=None):
    """Count apparent bytes, skipping symlinks, repeated hard links and mount points."""
    root = root.resolve(strict=True)
    if not root.is_dir():
        raise ValueError("Select a directory to scan.")
    device = root.stat().st_dev
    folders, types = Counter(), Counter()
    breakdown = defaultdict(Counter)
    seen = set()
    samples = []
    stack = [root]
    errors = links = entries = total = 0
    while stack and entries < limit:
        directory = stack.pop()
        try:
            if directory.resolve() != directory:
                errors += 1
                continue
            with os.scandir(directory) as listing:
                for entry in listing:
                    context.checkpoint()
                    entries += 1
                    if entries > limit:
                        break
                    if entry.name in excludes or (not hidden and entry.name.startswith(".")):
                        continue
                    try:
                        info = entry.stat(follow_symlinks=False)
                        if info.st_dev != device:
                            continue
                        if S_ISDIR(info.st_mode):
                            stack.append(Path(entry.path))
                            continue
                        if not S_ISREG(info.st_mode):
                            links += entry.is_symlink()
                            continue
                        identity = info.st_dev, info.st_ino
                        if identity in seen:
                            continue
                        seen.add(identity)
                        path = Path(entry.path)
                        samples.append(FileSample(path, info.st_size, info.st_mtime_ns, identity))
                        relative = path.relative_to(root)
                        folder = relative.parts[0] if len(relative.parts) > 1 else "(root files)"
                        suffix = path.suffix.lower() or "(no extension)"
                        folders[folder] += info.st_size
                        types[suffix] += info.st_size
                        breakdown[folder][suffix] += info.st_size
                        total += info.st_size
                        if len(samples) % 1000 == 0:
                            context.progress(f"Read {len(samples):,} files", 10)
                    except OSError:
                        errors += 1
        except OSError:
            errors += 1
    groups = []
    hashed = 0
    hashing_limited = False
    if duplicates:
        context.progress("Checking duplicate candidates", 60)
        sizes = defaultdict(list)
        for item in samples:
            if item.size:
                sizes[item.size].append(item)
        remaining = 2 * 1024**3
        for size, candidates in sorted(sizes.items()):
            if len(candidates) < 2:
                continue
            if size * len(candidates) > remaining:
                hashing_limited = True
                continue
            hashes = defaultdict(list)
            for item in candidates:
                context.checkpoint()
                try:
                    hashes[file_digest(item, context.checkpoint)].append(item)
                    hashed += 1
                except OSError:
                    errors += 1
            remaining -= size * len(candidates)
            groups.extend({"size": size, "count": len(matches),
                           "files": [item.export(root) for item in matches[:20]]}
                          for matches in hashes.values() if len(matches) > 1)
    usage = shutil.disk_usage(root)
    if on_samples:
        on_samples(root, samples)
    return {
        "summary": f"Scanned {len(samples):,} files", "root": str(root), "created": time(),
        "bytes": total, "files": len(samples), "skipped_links": links, "errors": errors,
        "truncated": entries >= limit, "duplicates_checked": duplicates, "hashed": hashed,
        "duplicate_limit": hashing_limited, "duplicate_groups": len(groups),
        "duplicates": heapq.nlargest(50, groups, key=lambda group: group["size"] * (group["count"] - 1)),
        "breakdown": [breakdown[name].most_common(8) for name, _ in folders.most_common(18)],
        "folders": folders.most_common(60), "types": types.most_common(40), "categories": storage_categories(types),
        "largest": [row.export(root) for row in heapq.nlargest(100, samples, key=lambda row: row.size)],
        "oldest": [row.export(root) for row in heapq.nsmallest(100, samples, key=lambda row: row.modified)],
        "capacity": usage.total, "available": usage.free,
    }


@lru_cache(maxsize=1)
def temporary_root():
    if sys.platform == "darwin":
        try:
            name = subprocess.check_output(["/usr/bin/getconf", "DARWIN_USER_TEMP_DIR"],
                                           text=True, timeout=3).strip()
            folder = Path(name).resolve(strict=True)
            if (folder.name == "T" and folder.parent.parent.parent == Path("/private/var/folders")
                    and folder.stat().st_uid == os.getuid()):
                return folder
        except (OSError, subprocess.SubprocessError):
            pass
    return None


def cleanup_locations():
    if sys.platform != "darwin":
        return {}
    home = Path.home().resolve()
    locations = {label: str(home / name) for label, name in {
        "Downloads": "Downloads", "Application caches": "Library/Caches",
        "Application logs": "Library/Logs", "Chrome cache": "Library/Caches/Google/Chrome",
        "Firefox cache": "Library/Caches/Firefox", "Safari cache": "Library/Caches/com.apple.Safari",
    }.items()}
    if temporary_root():
        locations["Temporary files"] = str(temporary_root())
    return locations


def preview_item(report, path, relative):
    if sys.platform != "darwin":
        raise ValueError("Quick Look requires macOS.")
    items = report["largest"] + report["oldest"]
    for group in report["duplicates"]:
        items.extend(group["files"])
    info = path.lstat()
    expected = file_stamp((info.st_dev, info.st_ino), info.st_mtime_ns)
    if not S_ISREG(info.st_mode) or not any(item["path"] == relative and item["stamp"] == expected for item in items):
        raise ValueError("File changed or absent from scan.")
    subprocess.Popen(["/usr/bin/qlmanage", "-p", str(path)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return {"ok": True}


def storage_categories(types):
    groups = {
        "Images": "jpg jpeg png gif heic webp bmp svg raw tiff psd avif",
        "Audio": "wav mp3 aac ogg flac m4a aiff",
        "Video": "mp4 mov mkv avi webm m4v",
        "Archives and installers": "zip tgz gz rar tar dmg pkg 7z xz bz2",
        "Documents": "pdf doc docx pages ppt pptx xls xlsx key txt md csv rtf numbers epub",
        "Development": "swift py html js css json ts sql java cpp c rs go h sh",
    }
    lookup = {"."+ext: label for label, extensions in groups.items() for ext in extensions.split()}
    totals = Counter()
    for ext, size in types.items():
        totals[lookup.get(ext, "Other")] += size
    return totals.most_common()


def review_item(report, relative):
    root = Path(report["root"])
    path = root / relative
    if (not relative or Path(relative).is_absolute() or ".." in Path(relative).parts
            or not any(path.is_relative_to(folder) and path != Path(folder)
                       for folder in cleanup_locations().values())
            or path.resolve(strict=True) != path):
        raise ValueError("Cleanup is limited to scanned Downloads, cache and log files.")
    candidates = report["largest"] + report["oldest"]
    for group in report["duplicates"]:
        candidates.extend(group["files"])
    item = next((entry for entry in candidates if entry["path"] == relative), None)
    info = path.lstat()
    if (not item or not S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_uid != os.getuid()
            or item.get("stamp") != file_stamp((info.st_dev, info.st_ino), info.st_mtime_ns)
            or item["size"] != info.st_size):
        raise ValueError("File changed, linked, or absent from the report. Scan again.")
    temporary = cleanup_locations().get("Temporary files")
    if temporary and path.is_relative_to(temporary) and info.st_mtime > time() - 86400:
        raise ValueError("Only temporary files untouched for at least 24 hours are eligible.")
    return path, info.st_ino


def file_stamp(identity, modified):
    return f"{identity[0]}:{identity[1]}:{modified}"


def trash_scanned(report, data):
    if data.get("confirm") is not True:
        raise ValueError("Review and confirm the selected file first.")
    path, inode = review_item(report, data["path"])
    return native_trash(path, inode)


def native_trash(path, inode):
    # Pass the path only as an argument. Never fall back to unlink on failure.
    script = """
use framework "Foundation"
on run argv
    set manager to current application's NSFileManager's defaultManager()
    set targetURL to current application's NSURL's fileURLWithPath:(item 1 of argv)
    set stableURL to targetURL's fileReferenceURL()
    if stableURL is missing value then error "The selected file is unavailable."
    set resolvedPath to (stableURL's filePathURL()'s URLByResolvingSymlinksInPath()'s |path|()) as text
    if resolvedPath is not (item 1 of argv) then error "File moved. Scan again."
    set attrs to manager's attributesOfItemAtPath:resolvedPath |error|:(missing value)
    if (attrs's fileSystemFileNumber() as text) is not (item 2 of argv) then error "File changed. Scan again."
    set {ok, destination, reason} to manager's trashItemAtURL:stableURL resultingItemURL:(reference) |error|:(reference)
    if not ok then error (reason's localizedDescription() as text)
    return destination's |path|() as text
end run
"""
    result = subprocess.run(["/usr/bin/osascript", "-e", script, str(path), str(inode)],
                            text=True, capture_output=True, timeout=30)
    if result.returncode or not result.stdout.startswith("/"):
        raise ValueError(result.stderr.strip() or "Check Trash before retrying.")
    return {"trashed": str(path), "destination": result.stdout.removesuffix("\n")}
