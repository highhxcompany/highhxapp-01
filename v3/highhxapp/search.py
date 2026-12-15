"""Rebuildable full-text index for Markdown documents in a vault."""

from contextlib import closing
from datetime import date, datetime, time, timedelta
import json
import os
from pathlib import Path
import re
import sqlite3
from typing import Iterator
from tempfile import mkstemp
from threading import RLock
from uuid import uuid4
from itertools import chain

from .storage import split_meta
from .text_extraction import extract_text

MAX_NOTE_BYTES = 8 * 1024 * 1024
QUERY_WORDS = re.compile(r"[\w-]+(?:\s+[\w-]+)*\Z")
TAGS = re.compile(r"(?<![\w#/])#([\w-]+(?:/[\w-]+)*)")
ATTACHMENTS = {".txt",".text",".log",".csv",".tsv",".json",".srt",".vtt",".md",".markdown",".html",".htm"}
HEADINGS = re.compile(r"^ {0,3}#{1,6}\s+(.+)$", re.MULTILINE)


class SearchError(ValueError):
    """A query or index operation could not be completed."""


class NoteSearch:
    """Synchronizes file fingerprints and queries ranked results transactionally."""

    _index_lock = RLock()

    def __init__(self, root: Path) -> None:
        self.root = root
        self.database = root / ".highhx-search-v1.sqlite3"

    def _files(self, folder: Path) -> Iterator[Path]:
        for path in folder.iterdir():
            if path.name.startswith(".") or path.is_symlink():
                continue
            if path.is_dir() and not path.name.startswith("_"):
                yield from self._files(path)
            elif path.suffix.lower() == ".md" and path.is_file():
                yield path

    def _refresh(self, connection: sqlite3.Connection, checkpoint=None) -> None:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS files (
                id INTEGER PRIMARY KEY, path TEXT UNIQUE NOT NULL,
                mtime INTEGER NOT NULL, ctime INTEGER NOT NULL, size INTEGER NOT NULL,
                modified REAL NOT NULL
            )
        """)
        connection.execute("""
            CREATE VIRTUAL TABLE IF NOT EXISTS documents USING fts5(
                title, body, headings, tags, metadata, tokenize='unicode61'
            )
        """)
        assets = self.root / "_assets"
        files = self._files(self.root)
        if assets.is_dir() and not assets.is_symlink():
            files = chain(files, (p for p in assets.iterdir() if not p.is_symlink() and p.is_file()
                                  and not p.name.startswith(".") and p.suffix.lower() in ATTACHMENTS))
        known = {row[1]: (row[0], *row[2:]) for row in connection.execute(
            "SELECT id, path, mtime, ctime, size FROM files"
        )}
        for path in files:
            if checkpoint:checkpoint()
            key = path.relative_to(self.root).as_posix()
            previous = known.pop(key, None)
            try:
                stat = path.stat()
                fingerprint = (stat.st_mtime_ns, stat.st_ctime_ns, stat.st_size)
                if previous and previous[1:] == fingerprint:
                    continue
                if stat.st_size > MAX_NOTE_BYTES:
                    if previous:
                        self._delete(connection, previous[0])
                    continue
                with path.open("rb") as source:
                    raw = source.read(MAX_NOTE_BYTES + 1)
                if len(raw) > MAX_NOTE_BYTES:
                    if previous:
                        self._delete(connection, previous[0])
                    continue
            except FileNotFoundError:
                if previous:
                    self._delete(connection, previous[0])
                continue
            attachment = path.parent == assets
            if attachment:
                body, props = extract_text(path.name, raw), {"type": path.suffix.lower().lstrip(".")}
            else:
                body, props = split_meta(raw.decode("utf-8-sig", errors="replace"))
            if previous:
                self._delete(connection, previous[0])
            cursor = connection.execute(
                "INSERT INTO files(path, mtime, ctime, size, modified) VALUES(?, ?, ?, ?, ?)",
                (key, *fingerprint, stat.st_mtime),
            )
            connection.execute("INSERT INTO documents(rowid, title, body, headings, tags, metadata) "
                               "VALUES(?, ?, ?, ?, ?, ?)", (
                cursor.lastrowid, path.name if attachment else path.stem, body, "\n".join(HEADINGS.findall(body)),
                " ".join(TAGS.findall(body)), json.dumps(props, ensure_ascii=False),
            ))
        for row in known.values():
            self._delete(connection, row[0])

    @staticmethod
    def _delete(connection: sqlite3.Connection, row_id: int) -> None:
        connection.execute("DELETE FROM documents WHERE rowid=?", (row_id,))
        connection.execute("DELETE FROM files WHERE id=?", (row_id,))

    def check(self) -> int:
        """Validate SQLite pages, the FTS structure, and both catalog directions."""
        self.search("")
        try:
            with closing(sqlite3.connect(self.database, timeout=10)) as connection, connection:
                connection.execute("BEGIN IMMEDIATE")
                checks = connection.execute("PRAGMA quick_check").fetchall()
                if checks != [("ok",)]:
                    raise SearchError("SQLite detected a problem in the derived index.")
                connection.execute("INSERT INTO documents(documents) VALUES('integrity-check')")
                for source, source_id, target, target_id in (
                    ("files", "id", "documents", "rowid"),
                    ("documents", "rowid", "files", "id"),
                ):
                    missing = connection.execute(
                        f"SELECT {source_id} FROM {source} EXCEPT SELECT {target_id} FROM {target} LIMIT 1"
                    ).fetchone()
                    if missing:
                        raise SearchError("Search catalog and text index disagree. Rebuild the index.")
                return connection.execute("SELECT count(*) FROM files").fetchone()[0]
        except sqlite3.Error as error:
            raise SearchError(f"Search index check failed: {error}") from error

    @staticmethod
    def _expression(query: str) -> str:
        if QUERY_WORDS.fullmatch(query) and not {"AND", "OR", "NOT"}.intersection(query.split()):
            return " AND ".join(f'"{word}"*' for word in query.split())
        return query

    def rebuild(self, checkpoint=None) -> None:
        with self._index_lock:
            if self.database.is_symlink():
                raise SearchError("The search index must be a regular local file.")
            fd, filename = mkstemp(prefix=".highhx-index-", suffix=".sqlite3", dir=self.root)
            os.close(fd)
            staged = Path(filename)
            try:
                with closing(sqlite3.connect(staged)) as connection, connection:
                    connection.execute("BEGIN IMMEDIATE")
                    self._refresh(connection, checkpoint)
                    if checkpoint:checkpoint()
                    connection.execute("INSERT INTO documents(documents) VALUES('integrity-check')")
                with staged.open("rb") as stream:
                    os.fsync(stream.fileno())
                for suffix in ("-wal", "-shm", "-journal"):
                    sidecar = self.database.with_name(self.database.name + suffix)
                    if sidecar.exists():
                        recovery = self.root / (".highhx-index-recovery-" + uuid4().hex + suffix)
                        os.replace(sidecar, recovery)
                os.replace(staged, self.database)
            except (sqlite3.Error, OSError) as error:
                raise SearchError(f"Search index rebuild failed: {error}") from error
            finally:
                staged.unlink(missing_ok=True)

    def search(self, query: str, folder: str = "", *, after: str = "", before: str = "",
               rebuild: bool = False, file_type: str = "notes", limit: int = 30, offset: int = 0) -> list[dict]:
        with self._index_lock:
            if rebuild:self.rebuild()
            return self._search(query,folder,after=after,before=before,file_type=file_type,limit=limit,offset=offset)

    def _search(
        self, query: str, folder: str = "", *, after: str = "", before: str = "",
        file_type: str = "notes", limit: int = 30, offset: int = 0,
    ) -> list[dict]:
        try:
            lower = datetime.combine(date.fromisoformat(after), time.min).timestamp() if after else None
            upper = (datetime.combine(date.fromisoformat(before) + timedelta(days=1), time.min).timestamp()
                     if before else None)
        except (ValueError, OverflowError) as error:
            raise SearchError("Use valid calendar dates for the modification range.") from error
        if lower is not None and upper is not None and lower >= upper:
            raise SearchError("The start date must be on or before the end date.")
        if file_type not in ("notes","attachments","all") and "."+file_type.lower() not in ATTACHMENTS:
            raise SearchError("Choose a supported file type.")
        if not 1 <= limit <= 101 or not 0 <= offset <= 100000:
            raise SearchError("Search page falls outside the allowed range.")
        query = query.strip()
        if len(query) > 512 or len(folder) > 1024:
            raise SearchError("Search text or folder filter is too long.")
        if self.database.is_symlink():
            raise SearchError("The search index must be a regular local file.")
        try:
            try:
                fd = os.open(self.database, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            except FileExistsError:
                pass
            else:
                os.close(fd)
            with closing(sqlite3.connect(self.database, timeout=10)) as connection, connection:
                connection.execute("BEGIN IMMEDIATE")
                self._refresh(connection)
                if not query:
                    return []
                prefix = folder.strip("/")
                rows = connection.execute("""
                    SELECT files.path, documents.title, files.modified,
                           snippet(documents, 1, '', '', ' … ', 18),
                           snippet(documents, -1, char(1), char(2), ' … ', 18)
                    FROM documents JOIN files ON files.id = documents.rowid
                    WHERE documents MATCH ? AND
                        (? = '' OR substr(files.path, 1, length(?) + 1) = ? || '/')
                        AND (? IS NULL OR files.modified >= ?)
                        AND (? IS NULL OR files.modified < ?)
                        AND (? = 'all' OR (? = 'notes' AND substr(files.path,1,8) != '_assets/')
                            OR (substr(files.path,1,8) = '_assets/' AND
                               (? = 'attachments' OR lower(substr(files.path, -length(?) - 1)) = '.' || lower(?))))
                    ORDER BY bm25(documents, 8, 1, 3, 3, 2), files.path
                    LIMIT ? OFFSET ?
                """, (self._expression(query), prefix, prefix, prefix, lower, lower, upper, upper,
                      file_type, file_type, file_type, file_type, file_type, limit, offset))
                return [
                    {"path": path, "title": title, "mtime": modified,
                     **({"attachment": Path(path).name, "fileType": Path(path).suffix.lower()[1:]} if path.startswith("_assets/") else {}),
                     "folder": str(Path(path).parent), "snippet": snippet,
                     "excerpt": re.split("[\\x01\\x02]", excerpt),
                     }
                    for path, title, modified, snippet, excerpt in rows
                ]
        except (sqlite3.Error, OSError) as error:
            raise SearchError(f"Search index or query error: {error}") from error
