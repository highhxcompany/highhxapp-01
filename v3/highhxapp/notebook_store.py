"""Portable notebook files with optimistic saves and vault-local checkpoints."""

from hashlib import sha256
import json
from pathlib import Path
from uuid import uuid4

from highhxapp.storage import write_atomic

LIMIT = 12 * 1024 * 1024


class NotebookStore:
    def __init__(self, root: Path):
        self.root = root.resolve()

    def path(self, filename, exists=True):
        path = Path(filename)
        if path.is_absolute() or not path.parts or any(part.startswith((".", "_")) for part in path.parts):
            raise ValueError("Choose a visible, vault-relative notebook.")
        target = self.root / path
        if path.suffix.lower() != ".ipynb" or target.resolve() != target or not target.parent.is_dir():
            raise ValueError("Use an .ipynb file inside an existing vault folder.")
        if exists and not target.is_file():
            raise ValueError("Notebook does not exist.")
        return target

    def listing(self):
        output = []
        pending = [self.root]
        while pending and len(output) < 400:
            for path in pending.pop().iterdir():
                if path.is_symlink() or path.name.startswith((".", "_")):
                    continue
                if path.is_dir():
                    pending.append(path)
                elif path.suffix.lower() == ".ipynb" and path.is_file():
                    output.append(path.relative_to(self.root).as_posix())
                    if len(output) == 400:
                        break
        return sorted(output)

    @staticmethod
    def validate(notebook):
        if not isinstance(notebook, dict) or notebook.get("nbformat") != 4 or not isinstance(notebook.get("metadata"), dict):
            raise ValueError("Expected a Jupyter notebook using format version 4.")
        cells = notebook.get("cells")
        if not isinstance(cells, list) or len(cells) > 2000:
            raise ValueError("A notebook can contain up to 2,000 cells.")
        for cell in cells:
            if not isinstance(cell, dict) or cell.get("cell_type") not in ("markdown", "code", "raw"):
                raise ValueError("Notebook contains an unsupported cell.")
            source = cell.get("source")
            if not isinstance(source, str) and not (isinstance(source, list) and all(isinstance(line, str) for line in source)):
                raise ValueError("Notebook cell source must be text.")
            if cell["cell_type"] == "code" and not isinstance(cell.get("outputs", []), list):
                raise ValueError("Invalid code cell outputs.")
        return notebook

    def read(self, path):
        with path.open("rb") as file:
            raw = file.read(LIMIT + 1)
        if len(raw) > LIMIT:
            raise ValueError("Notebooks are limited to 12 MiB.")
        return {"notebook": self.validate(json.loads(raw)), "revision": sha256(raw).hexdigest()}

    def save(self, path, notebook):
        self.validate(notebook)
        text = json.dumps(notebook, ensure_ascii=False, allow_nan=False, indent=1) + "\n"
        if len(text.encode()) > LIMIT:
            raise ValueError("Notebooks are limited to 12 MiB.")
        write_atomic(path, text)
        return {"notebook": notebook, "revision": sha256(text.encode()).hexdigest()}

    def checkpoint_path(self, path):
        folder = self.root / ".highhx-notebook-checkpoints"
        if folder.is_symlink():
            raise ValueError("Checkpoint storage must be a local directory.")
        folder.mkdir(mode=0o700, exist_ok=True)
        target = folder / (sha256(str(path.relative_to(self.root)).encode()).hexdigest() + ".ipynb")
        if target.is_symlink():
            raise ValueError("Checkpoint storage must use local files.")
        return target

    def action(self, action, data):
        if action == "list":
            return self.listing()
        if action in ("create", "import"):
            path = self.path(data["path"], exists=False)
            if path.exists():
                raise ValueError("A notebook with that name already exists.")
            notebook = self.validate(data["notebook"]) if action == "import" else {
                "nbformat": 4, "nbformat_minor": 5, "metadata": {}, "cells": [
                    {"id": uuid4().hex, "cell_type": "code", "metadata": {}, "source": [], "execution_count": None, "outputs": []}
                ],
            }
            return self.save(path, notebook)
        path = self.path(data["path"])
        if action == "load":
            return self.read(path)
        current = self.read(path)
        if current["revision"] != data.get("revision"):
            raise ValueError("The notebook changed on disk. Reopen it before saving.")
        if action == "save":
            return self.save(path, data["notebook"])
        if action == "checkpoint":
            self.save(self.checkpoint_path(path), current["notebook"])
            return {"ok": True}
        if action == "restore":
            saved = self.checkpoint_path(path)
            if not saved.exists():
                raise ValueError("This notebook has no checkpoint.")
            return self.save(path, self.read(saved)["notebook"])
        raise ValueError("Unknown notebook action.")
