"""Project-scoped source export, recoverable edits and named checkpoints."""

from difflib import unified_diff
from hashlib import sha256
import json
import os
from pathlib import Path
from threading import Lock

from .local_database import LocalDatabase
from .project_unified_patch import patch_files
from .storage import write_atomic


SCHEMA = ((
    "CREATE TABLE checkpoints(id INTEGER PRIMARY KEY, root TEXT NOT NULL, label TEXT NOT NULL, files TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
),)
EXCLUDED = {".git", ".svn", "node_modules", ".venv", "__pycache__", ".ssh", ".aws", ".gnupg", ".npmrc", ".pypirc", ".netrc"}
INSTRUCTION_NAMES = {"AGENTS.md", "CLAUDE.md", "GEMINI.md", ".cursorrules", ".github/copilot-instructions.md"}


class ProjectChanges:
    def __init__(self, vault):
        self.db = LocalDatabase(vault / ".highhx-project-checkpoints.sqlite3", SCHEMA)
        self.guard = Lock()

    @staticmethod
    def path(root, relative):
        if not isinstance(relative, str) or len(relative) > 1200 or "\0" in relative or "\\" in relative:
            raise ValueError("Choose a project-relative path.")
        path = Path(relative)
        if path.is_absolute() or not path.parts or any(
            part in EXCLUDED or part == ".." or part.lower().startswith((".env", ".highhx-", ".jot-"))
            or part.lower().endswith((".pem", ".key", ".p12")) for part in path.parts
        ):
            raise ValueError("Private keys, environment files and internal folders cannot be included.")
        target = root / path
        if target.resolve() != target or not target.parent.is_dir() or target.exists() and not target.is_file():
            raise ValueError("Choose a regular text file in an existing project folder.")
        return target

    @staticmethod
    def read(target):
        try:
            with target.open("rb") as stream:
                data = stream.read(512 * 1024 + 1)
        except FileNotFoundError:
            return None
        if len(data) > 512 * 1024 or b"\0" in data:
            raise ValueError(f"{target.name} exceeds the text file limit.")
        return data.decode("utf-8")

    @staticmethod
    def digest(content):
        return None if content is None else sha256(content.encode()).hexdigest()

    def collect(self, root, names):
        if not isinstance(names, list) or not 1 <= len(names) <= 100:
            raise ValueError("Select 1–100 project files.")
        files = {name: self.read(self.path(root, name)) for name in names}
        if sum(len((value or "").encode()) for value in files.values()) > 4 * 1024 * 1024:
            raise ValueError("Select up to 4 MiB of project text per operation.")
        return files

    def record(self, root, title, files):
        with self.db.transaction() as db:
            return db.execute("INSERT INTO checkpoints(root,label,files) VALUES (?,?,?)",
                              (str(root), title[:160], json.dumps(files))).lastrowid

    def apply(self, root, replacements, expected):
        if not isinstance(replacements, dict) or any(
                text is not None and (not isinstance(text, str) or len(text.encode()) > 512 * 1024 or "\0" in text)
                for text in replacements.values()):
            raise ValueError("Invalid replacement text.")
        original = self.collect(root, list(replacements))
        if any(self.digest(original[name]) != expected.get(name) for name in original):
            raise ValueError("Project files changed. Preview the changes again.")
        backup = self.record(root, "Before applying changes", original)
        written = []
        try:
            for name, text in replacements.items():
                target = self.path(root, name)
                if self.digest(self.read(target)) != expected.get(name):
                    raise ValueError(f"{name} changed while applying the patch.")
                if text is None:
                    target.unlink(missing_ok=True)
                else:
                    write_atomic(target, text)
                written.append(name)
        except (OSError, ValueError) as error:
            for name in reversed(written):
                try:
                    target = self.path(root, name)
                    if original[name] is None:
                        target.unlink(missing_ok=True)
                    else:
                        write_atomic(target, original[name])
                except OSError as rollback_error:
                    raise ValueError(f"Write interrupted. Restore checkpoint {backup}: {rollback_error}") from error
            raise ValueError(f"Write interrupted. Project changes were rolled back: {error}") from error
        return {"checkpoint": backup, "changed": len(written)}

    def files(self, root):
        visible = []
        for directory, dirs, files in os.walk(root, followlinks=False):
            parent = Path(directory)
            dirs[:] = [name for name in dirs if name not in EXCLUDED and not name.startswith((".", "_"))
                       and not (parent / name).is_symlink()]
            for name in files:
                path = parent / name
                relative = path.relative_to(root).as_posix()
                try:
                    self.path(root, relative)
                    if path.is_file() and path.stat().st_size <= 512 * 1024:
                        visible.append(relative)
                except (OSError, ValueError):
                    continue
                if len(visible) >= 2000:
                    return sorted(visible)
        return sorted(visible)

    def action(self, root, data):
        action = data.get("action")
        with self.guard:
            if action == "files":
                return {"items":self.files(root)}
            if action == "instructions":
                paths = set(INSTRUCTION_NAMES)
                folder = root / ".cursor" / "rules"
                if folder.is_dir() and folder.resolve() == folder:
                    paths.update(item.relative_to(root).as_posix() for item in sorted(folder.glob("*.mdc"))[:50]
                                 if item.is_file() and not item.is_symlink())
                return {"items": [name for name in sorted(paths) if (root / name).parent.is_dir()]}
            if action == "checkpoints":
                with self.db.transaction() as db:
                    return [dict(row) for row in db.execute(
                        "SELECT id,label,created FROM checkpoints WHERE root=? ORDER BY id DESC LIMIT 100", (str(root),))]
            if action in ("restore_preview", "restore"):
                with self.db.transaction() as db:
                    row = db.execute("SELECT files FROM checkpoints WHERE root=? AND id=?", (str(root), data["id"])).fetchone()
                if not row:
                    raise ValueError("Checkpoint is unavailable.")
                replacements = json.loads(row["files"])
            elif action in ("patch_preview", "patch"):
                replacements = patch_files(data["patch"], lambda name: self.read(self.path(root, name))) if "patch" in data else data["files"]
            else:
                files = self.collect(root, data["paths"])
                if action == "snapshot":
                    return {"checkpoint": self.record(root, data.get("title") or "Project checkpoint", files)}
                if action == "read":
                    return {"files": files}
                if action == "context":
                    tree = {}
                    for name in sorted(files):
                        cursor = tree
                        for component in Path(name).parts:
                            cursor = cursor.setdefault(component, {})
                    def outline(nodes, depth=0):
                        for name, children in nodes.items():
                            yield "  " * depth + "- " + name + ("/" if children else "")
                            yield from outline(children, depth + 1)
                    parts = ["# Project context", "## Selected directory structure", *outline(tree)]
                    for name, content in files.items():
                        if content is not None:
                            parts.extend(("\n## " + name, content))
                    return {"text": "\n".join(parts)}
                raise ValueError("Unknown project change operation.")
            original = self.collect(root, list(replacements))
            if action in ("restore_preview", "patch_preview"):
                return {"changed": sum(text != replacements[name] for name, text in original.items()),
                        "expected": {name: self.digest(text) for name, text in original.items()},
                        "diff": "\n".join("".join(unified_diff((text or "").splitlines(keepends=True),
                            (replacements[name] or "").splitlines(keepends=True), "before/" + name, "after/" + name))
                            for name, text in original.items())}
            if data.get("confirmed") is not True:
                raise ValueError("Confirm the preview before changing project files.")
            return self.apply(root, replacements, data["expected"])
