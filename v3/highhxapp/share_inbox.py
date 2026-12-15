"""Idempotent local delivery from the signed native Share extension."""

from pathlib import Path
from threading import Lock
from uuid import UUID

from .storage import write_atomic


class ShareInbox:
    def __init__(self) -> None:
        self.guard = Lock()

    def save(self, vault: Path, payload: dict[str, object]) -> dict[str, str]:
        identity = payload.get("id")
        text = payload.get("text")
        if not isinstance(identity, str) or len(identity) != 36:
            raise ValueError("Invalid share identifier.")
        identifier = UUID(identity)
        if not isinstance(text, str) or not text.strip() or len(text.encode()) > 512 * 1024:
            raise ValueError("Share text is empty or exceeds 512 KiB.")
        directory = vault / "Inbox"
        destination = directory / f"Shared {identifier}.md"
        with self.guard:
            if directory.is_symlink() or destination.is_symlink():
                raise ValueError("The share destination must be inside the vault.")
            directory.mkdir(exist_ok=True)
            if not destination.exists():
                write_atomic(destination, text)
        return {"path": destination.relative_to(vault).as_posix()}
