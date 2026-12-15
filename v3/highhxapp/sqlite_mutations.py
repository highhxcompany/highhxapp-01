"""Structured SQLite edits and verified database copies."""

from base64 import b64decode, b64encode
from contextlib import closing, contextmanager
import csv
import io
import os
from pathlib import Path
import sqlite3
import tempfile
from time import monotonic

from highhxapp.sqlite_explorer import SQLiteExplorer

MAX_DATABASE = 12 * 1024 * 1024


def quote(identifier):
    if not isinstance(identifier, str) or not identifier or "\0" in identifier or len(identifier) > 512:
        raise ValueError("Invalid SQLite identifier.")
    return '"' + identifier.replace('"', '""') + '"'


def cell(value):
    if isinstance(value, dict):
        if set(value) == {"integer"}:
            value = int(value["integer"])
        elif set(value) == {"base64"}:
            value = b64decode(value["base64"], validate=True)
    if value is not None and type(value) not in (str, int, float, bytes):
        raise ValueError("Values must be text, null, numbers, or a base64 blob.")
    return value


class SQLiteMutations:
    def __init__(self, root: Path):
        self.explorer = SQLiteExplorer(root)
        self.root = root.resolve()

    @contextmanager
    def edit(self, relative):
        path = self.explorer._path(relative)
        with closing(sqlite3.connect(path.as_uri() + "?mode=rw", uri=True, timeout=3)) as db, db:
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("PRAGMA trusted_schema=OFF")
            deadline = monotonic() + 8
            db.set_progress_handler(lambda: int(monotonic() > deadline), 1000)
            db.execute("BEGIN IMMEDIATE")
            yield db

    def columns(self, db, table):
        if not db.execute("SELECT 1 FROM pragma_table_list WHERE schema='main' AND type='table' AND name=? AND name NOT GLOB 'sqlite_*'", (table,)).fetchone():
            raise ValueError("Select an existing ordinary table.")
        rows = db.execute("SELECT name, pk FROM pragma_table_xinfo(?, 'main') WHERE hidden=0", (table,)).fetchall()
        return [name for name, _ in rows], [name for name, priority in sorted(rows, key=lambda pair: pair[1]) if priority]

    def rows(self, file, table, offset):
        if type(offset) is not int or not 0 <= offset <= 10000:
            raise ValueError("Page offset is out of range.")
        with self.explorer._connect(file) as db:
            columns, primary = self.columns(db, table)
            if not columns:
                raise ValueError("This table has no editable columns.")
            select_list = ", ".join(map(quote, columns))
            order = " ORDER BY " + ", ".join(map(quote, primary)) if primary else ""
            rows = db.execute(f"SELECT {select_list} FROM main.{quote(table)}{order} LIMIT 51 OFFSET ?", (offset,)).fetchall()
            return {"columns": columns, "primary": primary, "more": len(rows) == 51,
                    "rows": [[self.explorer._cell(value) for value in row] for row in rows[:50]], "offset": offset}

    def mutate(self, file, table, changes, confirmed):
        if not isinstance(changes, list) or not 1 <= len(changes) <= 500:
            raise ValueError("Apply between 1 and 500 changes per transaction.")
        if not confirmed:
            raise ValueError("Confirm the database transaction.")
        with self.edit(file) as db:
            columns, primary = self.columns(db, table)
            target = "main." + quote(table)
            for change in changes:
                kind = change["kind"]
                values = change.get("values", {})
                if not isinstance(values, dict) or set(values) - set(columns):
                    raise ValueError("A change refers to a missing column.")
                values = {name: cell(value) for name, value in values.items()}
                if kind == "insert":
                    if not values:
                        db.execute(f"INSERT INTO {target} DEFAULT VALUES")
                    else:
                        spec = ", ".join(map(quote, values))
                        markers = ", ".join("?" for _ in values)
                        db.execute(f"INSERT INTO {target} ({spec}) VALUES ({markers})", tuple(values.values()))
                    continue
                original = change.get("original", {})
                if not primary or not isinstance(original, dict) or set(original) != set(columns):
                    raise ValueError("An editable row needs its original values and a primary key.")
                conditions = " AND ".join(f"{quote(name)} IS ?" for name in columns)
                parameters = tuple(cell(original[name]) for name in columns)
                if kind == "delete":
                    cursor = db.execute(f"DELETE FROM {target} WHERE {conditions}", parameters)
                elif kind == "update" and values:
                    assignments = ", ".join(f"{quote(name)}=?" for name in values)
                    cursor = db.execute(f"UPDATE {target} SET {assignments} WHERE {conditions}",
                                        (*values.values(), *parameters))
                else:
                    raise ValueError("Unsupported record change.")
                if cursor.rowcount != 1:
                    raise ValueError("An edited row changed on disk. Reload before applying the transaction.")
            return {"count": len(changes)}

    def import_csv(self, file, table, source, confirmed):
        reader = csv.DictReader(io.StringIO(source, newline=""))
        names = reader.fieldnames or []
        if len(set(names)) != len(names) or not names:
            raise ValueError("CSV requires a unique column heading on each column.")
        changes = []
        for row in reader:
            if len(changes) >= 500 or None in row or None in row.values():
                raise ValueError("Import up to 500 complete CSV records at once.")
            changes.append({"kind": "insert", "values": row})
        return self.mutate(file, table, changes, confirmed)

    def backup(self, file):
        original = self.explorer._path(file)
        with tempfile.TemporaryDirectory(prefix="highhx-db-export-") as folder:
            target = Path(folder) / "copy.sqlite3"
            deadline = monotonic() + 8
            def progress(status, remaining, total):
                if total * page_size > MAX_DATABASE:
                    raise ValueError("Database copies are limited to 12 MiB.")
                if monotonic() > deadline:
                    raise ValueError("Database export timed out.")
            with closing(sqlite3.connect(original.as_uri() + "?mode=ro", uri=True, timeout=2)) as source, closing(sqlite3.connect(target)) as db:
                page_size = source.execute("PRAGMA page_size").fetchone()[0]
                source.backup(db, pages=100, progress=progress)
            with target.open("rb") as file:
                content = file.read(MAX_DATABASE + 1)
            if len(content) > MAX_DATABASE:
                raise ValueError("Database copies are limited to 12 MiB.")
            return {"base64": b64encode(content).decode("ascii"), "filename": original.name}

    def import_database(self, name, encoded):
        relative = Path(name)
        if (relative.is_absolute() or not relative.parts or any(part.startswith((".", "_")) for part in relative.parts)
                or relative.suffix.lower() not in self.explorer.EXTENSIONS):
            raise ValueError("Choose a visible SQLite filename inside the vault.")
        path = self.root / relative
        if path.resolve() != path or not path.parent.is_dir() or path.exists():
            raise ValueError("Choose a new filename in an existing vault folder.")
        content = b64decode(encoded, validate=True)
        if not content.startswith(b"SQLite format 3\0") or len(content) > MAX_DATABASE:
            raise ValueError("Select a SQLite file of up to 12 MiB.")
        fd, temporary = tempfile.mkstemp(prefix=".highhx-sql-import-", dir=path.parent)
        candidate = Path(temporary)
        try:
            with os.fdopen(fd, "wb") as stream:
                stream.write(content)
                stream.flush()
                os.fsync(stream.fileno())
            with closing(sqlite3.connect(candidate.as_uri() + "?mode=ro", uri=True)) as db:
                deadline = monotonic() + 4
                db.set_progress_handler(lambda: int(monotonic() > deadline), 1000)
                db.execute("PRAGMA trusted_schema=OFF")
                if db.execute("PRAGMA quick_check(1)").fetchone() != ("ok",):
                    raise ValueError("SQLite integrity validation failed.")
            os.link(candidate, path)
        finally:
            candidate.unlink(missing_ok=True)
        return {"file": relative.as_posix()}

    def relationships(self, file):
        with self.explorer._connect(file) as db:
            items = db.execute("SELECT name FROM main.sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' ORDER BY name LIMIT 150").fetchall()
            names = {name for name, in items}
            return {"tables": sorted(names), "links": [
                {"source": source, "target": target, "from": left, "to": right}
                for source in sorted(names)
                for target, left, right in db.execute('SELECT "table", "from", "to" FROM pragma_foreign_key_list(?, \'main\')', (source,))
                if target in names
            ]}

    def action(self, data):
        action = data.get("action")
        file, table = data.get("file"), data.get("table")
        try:
            if action == "rows":
                return self.rows(file, table, data.get("offset", 0))
            if action == "mutate":
                return self.mutate(file, table, data["changes"], data.get("confirmed") is True)
            if action == "import_csv":
                return self.import_csv(file, table, data["source"], data.get("confirmed") is True)
            if action == "export_database":
                return self.backup(file)
            if action == "import_database":
                return self.import_database(data["name"], data["base64"])
            if action == "relationships":
                return self.relationships(file)
        except (sqlite3.Error, csv.Error, OverflowError) as exc:
            raise ValueError(f"SQLite operation failed: {exc}") from exc
        except (KeyError, TypeError, AttributeError) as exc:
            raise ValueError("Invalid SQLite workspace fields.") from exc
        raise ValueError("Unknown SQLite workspace action.")
