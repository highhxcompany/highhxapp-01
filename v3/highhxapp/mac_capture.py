"""macOS screenshot and recording adapter using the installed capture utility."""

import base64
from contextlib import suppress
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from threading import Lock
from time import monotonic
from uuid import uuid4
from typing import Protocol


class CaptureProvider(Protocol):
    def available(self) -> bool: ...
    def token(self, key: str) -> str: ...
    def action(self, data: dict) -> dict: ...
    def access(self, key: str) -> Path: ...
    def close(self) -> None: ...


VISION_SCRIPT = """use framework "Foundation"
use framework "Vision"
on run argv
    set imageURL to current application's NSURL's fileURLWithPath:(item 1 of argv)
    set imageHandler to current application's VNImageRequestHandler's alloc()'s initWithURL:imageURL options:(current application's NSDictionary's dictionary())
    set recognition to current application's VNRecognizeTextRequest's alloc()'s init()
    recognition's setUsesLanguageCorrection:true
    if imageHandler is missing value then error "Image could not be loaded."
    if recognition is missing value then error "Text recognition is unavailable."
    recognition's setUsesCPUOnly:true
    set {ok, reason} to imageHandler's performRequests:{recognition} |error|:(reference)
    if not ok and reason is missing value then error "Apple Vision could not start text recognition in this session."
    if not ok then error (reason's localizedDescription() as text)
    set outputLines to {}
    repeat with observation in recognition's results()
        set candidates to observation's topCandidates:1
        if (candidates's |count|()) > 0 then set end of outputLines to ((candidates's firstObject()'s |string|()) as text)
    end repeat
    set AppleScript's text item delimiters to linefeed
    return outputLines as text
end run
"""


def recognize_image(data):
    if sys.platform != "darwin":
        raise ValueError("Apple Vision requires macOS.")
    encoded = data.get("png")
    if not isinstance(encoded, str) or len(encoded) > 30_000_000:
        raise ValueError("Reduce the screenshot size before reading text.")
    raw = base64.b64decode(encoded, validate=True)
    if (not raw.startswith(b"\x89PNG\r\n\x1a\n") or raw[12:16] != b"IHDR"
            or not 0 < int.from_bytes(raw[16:20], "big") * int.from_bytes(raw[20:24], "big") <= 40_000_000):
        raise ValueError("Choose a valid screenshot within the 40 megapixel limit.")
    with tempfile.TemporaryDirectory(prefix="highhx-vision-") as directory:
        source = Path(directory) / "screen.png"
        source.write_bytes(raw)
        try:
            result = subprocess.run(["/usr/bin/osascript", "-e", VISION_SCRIPT, str(source)],
                                    capture_output=True, text=True, timeout=60)
        except subprocess.TimeoutExpired as error:
            raise ValueError("Apple Vision timed out.") from error
        if result.returncode:
            raise ValueError(result.stderr[-300:] or "Apple Vision could not read this image.")
        return {"text":result.stdout.strip()}


class MacCapture:
    def __init__(self):
        self.server_lock = Lock()
        self.captures = {}
        self.active = False

    def available(self):
        return sys.platform == "darwin" and Path("/usr/sbin/screencapture").is_file()

    def prune(self):
        for key, (path, expires) in list(self.captures.items()):
            if expires <= monotonic():
                self.captures.pop(key)
                shutil.rmtree(path.parent)

    def access(self, key):
        with self.server_lock:
            self.prune()
            record = self.captures.get(key)
            if not record:
                raise ValueError("Capture has expired or was removed.")
            return record[0]

    def clear(self, key):
        with self.server_lock:
            record = self.captures.pop(key, None)
            if record:
                shutil.rmtree(record[0].parent)
        return {"ok": True}

    def close(self):
        with self.server_lock:
            values = list(self.captures.values())
            self.captures.clear()
        for path, _ in values:
            with suppress(FileNotFoundError):
                shutil.rmtree(path.parent)

    def run(self, data):
        if not self.available():
            raise ValueError("Native capture is currently available on macOS.")
        if data.get("confirmed") is not True:
            raise ValueError("Confirm the selected capture mode.")
        mode = data.get("mode")
        if mode not in ("screen", "window", "region"):
            raise ValueError("Choose a display, window, or region.")
        video = data.get("video") is True
        directory = Path(tempfile.mkdtemp(prefix="highhx-capture-"))
        filename = directory / ("recording.mov" if video else "screenshot.png")
        args = ["/usr/sbin/screencapture", "-x"]
        limit = 75
        try:
            if video:
                duration = int(data.get("duration", 15))
                if not 1 <= duration <= 120:
                    raise ValueError("Native recording duration must be between 1 and 120 seconds.")
                limit = duration + 65
                args.extend(("-v", "-V", str(duration)))
                if data.get("microphone"):
                    args.append("-g")
                if data.get("system"):
                    args.append("-A")
                if mode == "screen":
                    args.extend(("-D", "1"))
                elif mode == "region":
                    args.extend(("-i", "-Jvideo"))
                else:
                    args.extend(("-i", "-w"))
            elif mode == "screen":
                args.append("-m")
            elif mode == "window":
                args.extend(("-i", "-w"))
            else:
                args.extend(("-i", "-s"))
            with self.server_lock:
                self.prune()
                if self.active:
                    raise ValueError("Wait for the current macOS capture.")
                self.active = True
            try:
                process = subprocess.run([*args, str(filename)], stdin=subprocess.DEVNULL, stderr=subprocess.PIPE,
                                         stdout=subprocess.DEVNULL, timeout=limit)
            finally:
                with self.server_lock:
                    self.active = False
            if not filename.is_file() or not filename.stat().st_size:
                error = process.stderr.decode("utf-8", errors="replace").strip()
                raise ValueError(error or "Capture cancelled or macOS Screen Recording permission is unavailable.")
            if filename.stat().st_size > 512 * 1024 * 1024:
                raise ValueError("Capture exceeds 512 MiB. Choose a shorter recording.")
            with self.server_lock:
                while len(self.captures) >= 4:
                    record, _ = self.captures.pop(next(iter(self.captures)))
                    shutil.rmtree(record.parent)
                key = uuid4().hex
                self.captures[key] = (filename, monotonic() + 900)
            return {"key": key, "filename": filename.name, "size": filename.stat().st_size}
        except Exception:
            shutil.rmtree(directory)
            raise

    def action(self, data):
        action = data.get("action")
        if action == "available":
            return {"native": self.available(), "ocr": sys.platform == "darwin"}
        if action == "ocr":
            return recognize_image(data)
        if action == "release":
            return self.clear(data["key"])
        if action == "capture":
            try:
                return self.run(data)
            except subprocess.TimeoutExpired as exc:
                raise ValueError("macOS capture timed out.") from exc
        raise ValueError("Unknown capture action.")

    @staticmethod
    def token(key):
        if not re.fullmatch(r"[0-9a-f]{32}", key):
            raise ValueError("Invalid capture identifier.")
        return key
