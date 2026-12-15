"""Read-only SQLite inspection and bounded query execution for vault databases."""

from base64 import b64encode
from contextlib import contextmanager
from itertools import islice
from pathlib import Path
import sqlite3
from threading import Event, Lock
import time
from uuid import UUID
from typing import Iterator


class SQLiteExplorer:
    EXTENSIONS = {".sqlite", ".sqlite3", ".db", ".db3"}
    PAGE_SIZE = 50
    MAX_OFFSET = 10000

    def __init__(self, root: Path) -> None:
        self.root = root.resolve()

    def _path(self, relative: str) -> Path:
        if not isinstance(relative, str) or not relative or len(relative) > 1024:
            raise ValueError("Choose a database in this vault")
        requested = Path(relative)
        if requested.is_absolute() or any(part.startswith(".") for part in requested.parts):
            raise ValueError("Choose a visible, vault-relative database path")
        candidate = self.root / requested
        if candidate.resolve() != candidate or candidate.suffix.lower() not in self.EXTENSIONS:
            raise ValueError("Choose a local SQLite file")
        if not candidate.is_file():
            raise ValueError("This database file does not exist")
        return candidate

    def files(self) -> list[str]:
        paths = []
        stack = [self.root]
        while stack and len(paths) < 200:
            for path in sorted(stack.pop().iterdir()):
                if path.name.startswith(".") or path.is_symlink():
                    continue
                if path.is_dir():
                    stack.append(path)
                elif path.suffix.lower() in self.EXTENSIONS and path.is_file():
                    paths.append(path.relative_to(self.root).as_posix())
                    if len(paths) == 200:
                        break
        return sorted(paths)

    @contextmanager
    def _connect(self, relative: str, cancelled: Event | None = None) -> Iterator[sqlite3.Connection]:
        path = self._path(relative)
        connection = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=2)
        try:
            connection.execute("PRAGMA trusted_schema = OFF")
            connection.execute("PRAGMA query_only = ON")
            if hasattr(connection, "setlimit"):
                connection.setlimit(sqlite3.SQLITE_LIMIT_LENGTH, 4 * 1024 * 1024)
                connection.setlimit(sqlite3.SQLITE_LIMIT_COLUMN, 128)
            deadline = time.monotonic() + 3
            connection.set_progress_handler(lambda: int(time.monotonic() >= deadline or bool(cancelled and cancelled.is_set())), 1000)
            yield connection
        except sqlite3.Error as error:
            if cancelled and cancelled.is_set():
                raise ValueError("SQLite query cancelled") from error
            raise ValueError(f"SQLite: {error}") from error
        finally:
            connection.close()

    def schema(self, relative: str) -> list[dict]:
        with self._connect(relative) as connection:
            return [{"name": name, "type": kind} for name, kind in connection.execute(
                "SELECT name, type FROM main.sqlite_schema WHERE type IN ('table','view') "
                "AND name NOT GLOB 'sqlite_*' ORDER BY name LIMIT 500"
            )]

    def describe(self, relative: str, table: str) -> dict:
        if not isinstance(table, str) or not table or len(table) > 512:
            raise ValueError("Choose an existing table or view")
        with self._connect(relative) as connection:
            if not connection.execute(
                "SELECT 1 FROM main.sqlite_schema WHERE name = ? AND type IN ('table','view')",
                (table,),
            ).fetchone():
                raise ValueError("Table or view not found")
            def rows(sql: str) -> list[dict]:
                cursor = connection.execute(sql, (table,))
                names = [column[0] for column in cursor.description]
                return [dict(zip(names, row)) for row in cursor]
            return {
                "columns": rows("SELECT * FROM pragma_table_xinfo(?, 'main')"),
                "indexes": rows("SELECT * FROM pragma_index_list(?, 'main')"),
                "foreignKeys": rows("SELECT * FROM pragma_foreign_key_list(?, 'main')"),
            }

    @staticmethod
    def _authorize(action: int, first: str | None, second: str | None, database: str | None,
                   trigger: str | None) -> int:
        allowed = {sqlite3.SQLITE_READ, sqlite3.SQLITE_SELECT, sqlite3.SQLITE_FUNCTION,
                   sqlite3.SQLITE_RECURSIVE}
        if action not in allowed or (action == sqlite3.SQLITE_FUNCTION and second == "load_extension"):
            return sqlite3.SQLITE_DENY
        return sqlite3.SQLITE_OK

    @staticmethod
    def _cell(value):
        if isinstance(value, bytes):
            return {"base64": b64encode(value[:1024]).decode("ascii"), "bytes": len(value)}
        if isinstance(value, str) and len(value) > 1024:
            return {"text": value[:1024], "characters": len(value)}
        if isinstance(value, float) and not (-float("inf") < value < float("inf")):
            return str(value)
        if isinstance(value, int) and abs(value) > 2**53 - 1:
            return {"integer": str(value)}
        return value

    def query(self, relative: str, sql: str, offset: int = 0, *, cancelled: Event | None = None) -> dict:
        if not isinstance(sql, str) or not sql.strip() or len(sql) > 32000:
            raise ValueError("Enter a SQLite statement of up to 32,000 characters")
        if type(offset) is not int or not 0 <= offset <= self.MAX_OFFSET:
            raise ValueError("Query page is out of range")
        with self._connect(relative, cancelled) as connection:
            connection.set_authorizer(self._authorize)
            cursor = connection.execute(sql)
            if cursor.description is None:
                raise ValueError("Use SELECT or EXPLAIN QUERY PLAN")
            page = islice(cursor, offset, offset + self.PAGE_SIZE)
            rows = [[self._cell(value) for value in row] for row in page]
            more = cursor.fetchone() is not None and offset + self.PAGE_SIZE <= self.MAX_OFFSET
            return {
                "columns": [column[0] for column in cursor.description],
                "rows": rows,
                "more": more,
                "offset": offset,
                "pageSize": self.PAGE_SIZE,
            }


class SQLiteQuerySessions:
    """Track cancellable requests only for their active lifetime."""

    def __init__(self) -> None:
        self._active: dict[str, Event] = {}
        self._lock = Lock()

    @staticmethod
    def _key(value: str) -> str:
        if not isinstance(value, str) or len(value) != 36:
            raise ValueError("Invalid query identifier")
        return str(UUID(value))

    @contextmanager
    def start(self, query_id: str) -> Iterator[Event]:
        key = self._key(query_id)
        signal = Event()
        with self._lock:
            if key in self._active or len(self._active) >= 8:
                raise ValueError("Too many active SQLite queries")
            self._active[key] = signal
        try:
            yield signal
        finally:
            with self._lock:
                self._active.pop(key)

    def cancel(self, query_id: str) -> bool:
        key = self._key(query_id)
        with self._lock:
            signal = self._active.get(key)
            if signal is None:
                return False
            signal.set()
            return True
