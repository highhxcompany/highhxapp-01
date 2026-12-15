"""Versioned SQLite transactions and recoverable schema migrations."""

from contextlib import closing, contextmanager
from datetime import datetime, timezone
import os
from pathlib import Path
import sqlite3
import tempfile
from time import monotonic
from typing import Iterator, Sequence


class LocalDatabase:
    HISTORY = "highhx_schema_history"

    def __init__(self, path: Path, migrations: Sequence[Sequence[str]]) -> None:
        self.path = path
        self.migrations = migrations

    def _create(self) -> None:
        if self.path.is_symlink() or self.path.exists() and not self.path.is_file():
            raise ValueError("Application databases must be regular local files.")
        try:
            fd = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        except FileExistsError:
            return
        os.close(fd)

    @staticmethod
    def validate(connection) -> None:
        check = connection.execute("PRAGMA quick_check(1)").fetchone()
        if not check or check[0] != "ok":
            raise ValueError("SQLite integrity validation failed.")
        if connection.execute("PRAGMA foreign_key_check").fetchone():
            raise ValueError("SQLite foreign key validation failed.")

    def backup(self, version: int) -> Path:
        directory = self.path.parent / ".highhx-db-migrations"
        if directory.is_symlink():
            raise ValueError("Migration backups must be kept in a local directory.")
        directory.mkdir(mode=0o700, exist_ok=True)
        fd, name = tempfile.mkstemp(prefix=self.path.stem + "-v" + str(version) + "-", suffix=".sqlite3", dir=directory)
        os.close(fd)
        copy = Path(name)
        deadline = monotonic() + 20

        def bounded_copy(status, remaining, total):
            if monotonic()>deadline:
                raise ValueError("Timed out taking the pre-migration backup.")

        try:
            with closing(sqlite3.connect(self.path.resolve().as_uri()+"?mode=ro", uri=True, timeout=4)) as source:
                with closing(sqlite3.connect(copy)) as destination:
                    source.backup(destination, pages=200, progress=bounded_copy, sleep=.03)
                    self.validate(destination)
            with copy.open("rb") as file:
                os.fsync(file.fileno())
            return copy
        except BaseException:
            copy.unlink(missing_ok=True)
            raise

    def _update(self, connection, version: int) -> None:
        desired = len(self.migrations)
        if version > desired:
            raise ValueError("Use a compatible HIGHHXAPP version to open this database.")
        history_exists = connection.execute(
            "SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?", (self.HISTORY,),
        ).fetchone()
        if history_exists and desired == version:
            return
        checkpoint = self.backup(version) if version and desired != version else None
        connection.execute(f"""CREATE TABLE IF NOT EXISTS {self.HISTORY} (
            version INTEGER PRIMARY KEY, time TEXT NOT NULL, kind TEXT NOT NULL, backup TEXT
        )""")
        now = datetime.now(timezone.utc).isoformat()
        if version and not history_exists:
            connection.execute(f"INSERT INTO {self.HISTORY} VALUES (?, ?, 'existing schema', ?)",
                               (version, now, checkpoint.name if checkpoint else None))
        for number, statements in enumerate(self.migrations[version:], version + 1):
            for statement in statements:
                connection.execute(statement)
            connection.execute(f"PRAGMA user_version = {number}")
            connection.execute(f"INSERT INTO {self.HISTORY} VALUES (?, ?, 'applied', ?)",
                               (number, now, checkpoint.name if checkpoint else None))
        if desired != version:
            self.validate(connection)

    @contextmanager
    def transaction(self) -> Iterator[sqlite3.Connection]:
        self._create()
        with closing(sqlite3.connect(self.path, timeout=25)) as connection, connection:
            connection.row_factory = sqlite3.Row
            connection.execute("PRAGMA foreign_keys = ON")
            connection.execute("BEGIN IMMEDIATE")
            version = connection.execute("PRAGMA user_version").fetchone()[0]
            self._update(connection, version)
            yield connection

    @classmethod
    def inspect(cls, path: Path) -> dict:
        if path.is_symlink() or not path.is_file():
            raise ValueError("Choose a regular local application database.")
        with closing(sqlite3.connect(path.resolve().as_uri()+"?mode=ro",uri=True,timeout=5)) as connection:
            deadline=monotonic()+8
            connection.set_progress_handler(lambda:int(monotonic()>deadline),5000)
            connection.row_factory=sqlite3.Row
            cls.validate(connection)
            version=connection.execute("PRAGMA user_version").fetchone()[0]
            entries=[]
            if connection.execute("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?", (cls.HISTORY,)).fetchone():
                entries=[dict(row) for row in connection.execute(f"SELECT * FROM {cls.HISTORY} ORDER BY version")]
            return {"schema":version,"history":entries}
