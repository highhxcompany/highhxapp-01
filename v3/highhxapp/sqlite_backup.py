"""Snapshot application-owned SQLite databases into existing vault backups."""

from contextlib import closing
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from zipfile import ZipFile


APPLICATION_DATABASES = {".highhx-projects.sqlite3", ".highhx-productivity.sqlite3", ".highhx-finance.sqlite3", ".highhx-crm.sqlite3", ".highhx-books.sqlite3", ".highhx-workbooks.sqlite3", ".highhx-http.sqlite3", ".highhx-ssh.sqlite3", ".highhx-network-db.sqlite3", ".highhx-development.sqlite3", ".highhx-marketplace.sqlite3", ".highhx-collaboration.sqlite3", ".highhx-vault-profiles.sqlite3", ".highhx-background.sqlite3", ".highhx-audit.sqlite3", ".highhx-professional.sqlite3", ".highhx-project-checkpoints.sqlite3", ".highhx-launchpad.sqlite3", ".highhx-mock.sqlite3"}


def is_database_sidecar(name: str) -> bool:
    return any(name == base + suffix for base in APPLICATION_DATABASES
               for suffix in ("-journal", "-wal", "-shm"))


def archive_sqlite(archive: ZipFile, path: Path, relative: str) -> None:
    if path.is_symlink():
        raise ValueError("Application SQLite files must not be symbolic links.")
    with TemporaryDirectory(prefix="highhx-snapshot-") as directory:
        copy = Path(directory) / "snapshot.sqlite3"
        with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as source:
            with closing(sqlite3.connect(copy)) as target:
                source.backup(target)
        copy.chmod(0o600)
        archive.write(copy, relative)
