"""Read-only PostgreSQL and MySQL query and catalog adapters."""

from contextlib import closing, contextmanager
from hashlib import sha256
import ipaddress
import json
from pathlib import Path
import re
from threading import Lock
from uuid import UUID, uuid4

from highhxapp.credentials import platform_credentials
from highhxapp.local_database import LocalDatabase
from highhxapp.sqlite_explorer import SQLiteExplorer

SCHEMA = (("CREATE TABLE profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL, data TEXT NOT NULL)",),)
SCHEMAS = {
    "postgres": ("SELECT schema_name FROM information_schema.schemata WHERE schema_name NOT IN "
                 "('information_schema','pg_catalog') AND schema_name NOT LIKE 'pg_toast%' ORDER BY schema_name LIMIT 500"),
    "mysql": ("SELECT schema_name FROM information_schema.schemata WHERE schema_name NOT IN "
              "('information_schema','mysql','performance_schema','sys') ORDER BY schema_name LIMIT 500"),
}


class DatabaseProfileStore:
    def __init__(self, root: Path):
        self.db = LocalDatabase(root / ".highhx-network-db.sqlite3", SCHEMA)
        self.namespace = sha256(str(root.resolve()).encode()).hexdigest()

    def key(self, profile):
        return "database:" + self.namespace + ":" + profile

    def list(self):
        with self.db.transaction() as db:
            return [json.loads(row["data"]) for row in db.execute("SELECT data FROM profiles ORDER BY name")]

    def get(self, key):
        with self.db.transaction() as db:
            row = db.execute("SELECT data FROM profiles WHERE id=?", (key,)).fetchone()
            if row is None:
                raise ValueError("Select a saved database profile.")
            return json.loads(row["data"])

    def save(self, data):
        kind = data["kind"]
        if kind not in SCHEMAS:
            raise ValueError("Select PostgreSQL or MySQL.")
        identifier = UUID(data["id"]).hex if data.get("id") else uuid4().hex
        host = data["host"].strip()
        try:
            host = str(ipaddress.ip_address(host.strip("[]")))
        except ValueError:
            if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9.-]{0,252}", host):
                raise ValueError("Enter a valid database host.") from None
        metadata = {field: data[field].strip() for field in ("name", "user", "database")}
        if any(not value or len(value) > 150 or "\0" in value for value in metadata.values()):
            raise ValueError("Provide a profile name, username, and database name.")
        port = int(data.get("port") or (5432 if kind == "postgres" else 3306))
        if not 1 <= port <= 65535:
            raise ValueError("Database port must be between 1 and 65535.")
        ca = data.get("ca", "").strip()
        if ca:
            ca_path = Path(ca).expanduser().resolve()
            if not ca_path.is_file():
                raise ValueError("The certificate authority file does not exist.")
            ca = str(ca_path)
        password = data.get("password", "")
        if len(password) > 4096:
            raise ValueError("Database password is too long.")
        with self.db.transaction() as db:
            existing = db.execute("SELECT data FROM profiles WHERE id=?", (identifier,)).fetchone()
            prior = json.loads(existing["data"]) if existing else {}
            stored = bool(prior.get("credential"))
            connection_changed = stored and any(
                prior.get(key) != value for key, value in {**metadata, "kind": kind, "host": host, "port": port}.items() if key != "name"
            )
            if password:
                platform_credentials().set(self.key(identifier), password)
                stored = True
            elif stored and (data.get("forget") or connection_changed):
                platform_credentials().delete(self.key(identifier))
                stored = False
            profile = {**metadata, "id": identifier, "kind": kind, "host": host, "port": port, "ca": ca, "credential": stored}
            db.execute("INSERT INTO profiles VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,data=excluded.data",
                       (identifier, metadata["name"], json.dumps(profile)))
        return profile

    def password(self, profile, supplied):
        if supplied:
            return supplied
        if profile["credential"]:
            return platform_credentials().get(self.key(profile["id"])) or ""
        return ""

    def remove(self, identifier):
        profile = self.get(identifier)
        if profile["credential"]:
            platform_credentials().delete(self.key(identifier))
        with self.db.transaction() as db:
            db.execute("DELETE FROM profiles WHERE id=?", (identifier,))
        return {"ok": True}


class NetworkDatabase:
    def __init__(self, profile, password):
        self.profile, self.password = profile, password
        self.postgres = profile["kind"] == "postgres"

    @contextmanager
    def connection(self):
        p = self.profile
        params = dict(host=p["host"], port=p["port"], user=p["user"], password=self.password)
        if self.postgres:
            try:
                import psycopg
            except ImportError as exc:
                raise ValueError("Install PostgreSQL support with python3 -m pip install 'psycopg[binary]>=3.2,<4'.") from exc
            params.update(dbname=p["database"], sslmode="verify-full", connect_timeout=5,
                          options="-c default_transaction_read_only=on -c statement_timeout=12000")
            if p["ca"]:
                params["sslrootcert"] = p["ca"]
            try:
                with closing(psycopg.connect(**params)) as connection:
                    yield connection
            except psycopg.Error as exc:
                raise ValueError(str(exc).splitlines()[0] if str(exc) else "PostgreSQL operation failed.") from exc
        else:
            try:
                import mysql.connector as mysql
            except ImportError as exc:
                raise ValueError("Install MySQL support with python3 -m pip install 'mysql-connector-python>=9.2,<10'.") from exc
            params.update(database=p["database"], ssl_verify_cert=True, ssl_verify_identity=True,
                          connection_timeout=5, read_timeout=15, write_timeout=10, consume_results=True,
                          allow_local_infile=False, use_pure=True)
            if p["ca"]:
                params["ssl_ca"] = p["ca"]
            try:
                with closing(mysql.connect(**params)) as connection:
                    with closing(connection.cursor()) as cursor:
                        cursor.execute("SHOW SESSION STATUS LIKE 'Ssl_cipher'")
                        tls = cursor.fetchone()
                    if not tls or not tls[1]:
                        raise ValueError("MySQL did not negotiate TLS.")
                    connection.start_transaction(readonly=True)
                    yield connection
            except mysql.Error as exc:
                raise ValueError(str(exc).splitlines()[0] if str(exc) else "MySQL operation failed.") from exc

    @contextmanager
    def select(self, connection, statement, values=None):
        cursor = connection.cursor() if self.postgres else connection.cursor(prepared=True)
        with closing(cursor):
            if self.postgres:
                cursor.execute(statement, values, prepare=True)
            else:
                cursor.execute(statement, values)
            yield cursor

    @staticmethod
    def safe_value(value):
        result = SQLiteExplorer._cell(value)
        if type(result) in (str, int, float, type(None)) or isinstance(result, dict):
            return result
        return SQLiteExplorer._cell(str(result))

    def query(self, connection, sql, offset):
        if not re.match(r"\s*(SELECT|WITH|EXPLAIN)\b", sql, re.I) or len(sql) > 32000:
            raise ValueError("Enter a SELECT, WITH, or EXPLAIN statement with up to 32,000 characters.")
        if re.match(r"\s*EXPLAIN\s+(ANALYZE|ANALYSE|\()", sql, re.I):
            raise ValueError("The browser supports non-executing EXPLAIN plans.")
        if type(offset) is not int or not 0 <= offset <= 10000:
            raise ValueError("Database page offset is out of range.")
        statement = sql.strip().removesuffix(";").strip()
        is_plan = re.match(r"^EXPLAIN\b", statement, re.I)
        if not is_plan:
            statement = "SELECT * FROM (" + statement + f") AS highhx_page LIMIT 51 OFFSET {offset}"
        with self.select(connection, statement) as cursor:
            if cursor.description is None:
                raise ValueError("The statement did not return a result set.")
            columns = [meta[0] for meta in cursor.description]
            rows = cursor.fetchmany(51)
            return {"columns": columns, "rows": [[self.safe_value(value) for value in row] for row in rows[:50]],
                    "more": len(rows) > 50 and not is_plan, "offset": offset}

    def metadata(self, connection, action, schema=None, table=None):
        if action == "schemas":
            with self.select(connection, SCHEMAS[self.profile["kind"]]) as cursor:
                return [row[0] for row in cursor.fetchall()]
        if action == "tables":
            with self.select(connection, "SELECT table_name,table_type FROM information_schema.tables "
                             "WHERE table_schema=%s ORDER BY table_name LIMIT 500", (schema,)) as cursor:
                return [{"name": name, "type": kind} for name, kind in cursor.fetchall()]
        conditions = " WHERE table_schema=%s AND table_name=%s"
        sections = {
            "columns": "SELECT column_name,data_type,is_nullable,column_default FROM information_schema.columns"
                       + conditions + " ORDER BY ordinal_position LIMIT 400",
            "foreign keys": ("SELECT k.column_name, r.unique_constraint_schema, r.unique_constraint_name "
                             "FROM information_schema.key_column_usage k JOIN information_schema.referential_constraints r "
                             "ON k.constraint_name=r.constraint_name AND k.constraint_schema=r.constraint_schema "
                             "WHERE k.table_schema=%s AND k.table_name=%s LIMIT 200") if self.postgres else (
                                 "SELECT column_name, referenced_table_schema, referenced_table_name, referenced_column_name "
                                 "FROM information_schema.key_column_usage" + conditions + " AND referenced_table_name IS NOT NULL LIMIT 200"),
            "indexes": ("SELECT indexname,indexdef FROM pg_indexes WHERE schemaname=%s AND tablename=%s LIMIT 200") if self.postgres else (
                "SELECT index_name,column_name,non_unique FROM information_schema.statistics" + conditions + " ORDER BY index_name,seq_in_index LIMIT 200"),
        }
        sections_data = {}
        for key, statement in sections.items():
            with self.select(connection, statement, (schema, table)) as cursor:
                sections_data[key] = {"columns": [meta[0] for meta in cursor.description],
                                      "rows": [[self.safe_value(value) for value in row] for row in cursor.fetchall()]}
        return sections_data

    def cancel(self, connection):
        if self.postgres:
            connection.cancel_safe(timeout=3)
        else:
            identifier = int(connection.connection_id)
            with self.connection() as other, closing(other.cursor()) as cursor:
                cursor.execute("KILL QUERY " + str(identifier))


class NetworkDatabaseWorkspace:
    def __init__(self, root):
        self.profiles = DatabaseProfileStore(root)
        self.active = {}
        self.lock = Lock()

    def action(self, data):
        action = data.get("action")
        if action == "list":
            return self.profiles.list()
        if action == "save":
            return self.profiles.save(data)
        if action == "remove":
            return self.profiles.remove(data["id"])
        if action == "cancel":
            with self.lock:
                entry = self.active.get(UUID(data["key"]).hex)
                if entry:
                    entry[0].cancel(entry[1])
                return {"cancelled": bool(entry)}
        profile = self.profiles.get(data["id"])
        database = NetworkDatabase(profile, self.profiles.password(profile, data.get("password", "")))
        with database.connection() as connection:
            if action in ("schemas", "tables", "describe"):
                return database.metadata(connection, action, data.get("schema"), data.get("table"))
            if action != "query":
                raise ValueError("Unknown network database action.")
            key = UUID(data["key"]).hex
            with self.lock:
                if key in self.active or len(self.active) >= 8:
                    raise ValueError("Too many active database queries.")
                self.active[key] = (database, connection)
            try:
                return database.query(connection, data["sql"], data.get("offset", 0))
            finally:
                with self.lock:
                    del self.active[key]
