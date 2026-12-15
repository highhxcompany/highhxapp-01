"""Transactional local projects, tasks, sprints and project activity."""

from calendar import monthrange
from contextlib import closing, contextmanager
from datetime import date, datetime, timedelta, timezone
import json
import os
from pathlib import Path
import sqlite3
import uuid
from typing import Iterator

from .project_schedule import schedule_tasks, validate_task_graph


STATUSES = ("backlog", "todo", "doing", "done")
PRIORITIES = ("none", "low", "normal", "high", "urgent")
TASK_COLUMNS = (
    "title", "description", "status", "priority", "assignee", "labels", "start", "due",
    "recurrence", "points", "parent", "milestone", "sprint", "notify_due",
)
SCHEMA = (
    """CREATE TABLE projects (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL,
        created TEXT NOT NULL)""",
    """CREATE TABLE milestones (
        id INTEGER PRIMARY KEY, project INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name TEXT NOT NULL, due TEXT NOT NULL)""",
    """CREATE TABLE sprints (
        id INTEGER PRIMARY KEY, project INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name TEXT NOT NULL, goal TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL)""",
    """CREATE TABLE tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT, project INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        title TEXT NOT NULL, description TEXT NOT NULL, status TEXT NOT NULL
            CHECK (status IN ('backlog', 'todo', 'doing', 'done')),
        priority TEXT NOT NULL CHECK (priority IN ('none', 'low', 'normal', 'high', 'urgent')),
        assignee TEXT NOT NULL, labels TEXT NOT NULL, start TEXT NOT NULL, due TEXT NOT NULL,
        recurrence TEXT NOT NULL CHECK (recurrence IN ('', 'daily', 'weekly', 'monthly')),
        points INTEGER NOT NULL CHECK (points BETWEEN 0 AND 1000),
        parent INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
        milestone INTEGER REFERENCES milestones(id) ON DELETE SET NULL,
        sprint INTEGER REFERENCES sprints(id) ON DELETE SET NULL,
        created TEXT NOT NULL, completed TEXT, revision INTEGER NOT NULL DEFAULT 1)""",
    """CREATE TABLE dependencies (
        task INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        prerequisite INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        PRIMARY KEY (task, prerequisite), CHECK(task != prerequisite))""",
    """CREATE TABLE comments (
        id INTEGER PRIMARY KEY, task INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        body TEXT NOT NULL, created TEXT NOT NULL)""",
    """CREATE TABLE attachments (
        task INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        name TEXT NOT NULL, PRIMARY KEY (task, name))""",
    """CREATE TABLE activity (
        id INTEGER PRIMARY KEY, project INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        happened TEXT NOT NULL, summary TEXT NOT NULL)""",
    """CREATE TABLE templates (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL, source TEXT NOT NULL)""",
    "CREATE INDEX project_tasks ON tasks(project, status, due)",
    "CREATE INDEX project_activity ON activity(project, id DESC)",
    "CREATE INDEX task_comments ON comments(task, id)",
)


def _text(value, limit: int, label: str, required: bool = False) -> str:
    if not isinstance(value, str):
        raise ValueError(label + " must be text.")
    value = value.strip()
    if len(value) > limit or required and not value:
        raise ValueError(f"{label} must contain {'1' if required else '0'}–{limit} characters.")
    return value


def _date(value) -> str:
    text = _text(value, 10, "Date")
    try:
        return date.fromisoformat(text).isoformat() if text else ""
    except ValueError as error:
        raise ValueError("Use a valid calendar date.") from error


def _id(value, *, optional=False) -> int | None:
    if value in (None, "") and optional:
        return None
    if type(value) is not int or not 0 < value < 2**53:
        raise ValueError("Invalid project or task identifier.")
    return value


def _timestamp() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _advance(value: str, cadence: str) -> str:
    current = date.fromisoformat(value) if value else date.today()
    if cadence == "monthly":
        return (current.replace(day=28) + timedelta(days=4)).replace(day=1).isoformat()
    return (current + timedelta(days=7 if cadence == "weekly" else 1)).isoformat()


class ProjectStore:
    def __init__(self, root: Path) -> None:
        self.database = root / ".highhx-projects.sqlite3"
        self.assets = root / "_assets"

    @contextmanager
    def transaction(self) -> Iterator[sqlite3.Connection]:
        if self.database.is_symlink():
            raise ValueError("Project storage must be a local file.")
        try:
            fd = os.open(self.database, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        except FileExistsError:
            pass
        else:
            os.close(fd)
        with closing(sqlite3.connect(self.database, timeout=8)) as connection, connection:
            connection.row_factory = sqlite3.Row
            connection.execute("PRAGMA foreign_keys = ON")
            connection.execute("BEGIN IMMEDIATE")
            version = connection.execute("PRAGMA user_version").fetchone()[0]
            if version == 0:
                for statement in SCHEMA:
                    connection.execute(statement)
                connection.execute("PRAGMA user_version = 1")
            if version <= 1:
                connection.execute("ALTER TABLE tasks ADD COLUMN repeated INTEGER NOT NULL DEFAULT 0")
                connection.execute("ALTER TABLE tasks ADD COLUMN recurrence_day INTEGER")
                connection.execute("PRAGMA user_version = 2")
            if version <= 2:
                connection.execute("ALTER TABLE tasks ADD COLUMN notify_due INTEGER NOT NULL DEFAULT 0")
                connection.execute("PRAGMA user_version = 3")
            elif version != 3:
                raise ValueError("Open this project database with its compatible HIGHHXAPP version.")
            connection.execute("""CREATE TABLE IF NOT EXISTS task_details(
                task INTEGER PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE, uid TEXT UNIQUE,
                bucket TEXT DEFAULT 'Anytime', area TEXT DEFAULT '', checks TEXT DEFAULT '[]')""")
            connection.execute("""CREATE TABLE IF NOT EXISTS task_history(
                task INTEGER REFERENCES tasks(id) ON DELETE CASCADE, happened TEXT, summary TEXT)""")
            connection.executemany("INSERT INTO task_details(task,uid) VALUES (?,?)",
                [(row[0],str(uuid.uuid4())) for row in connection.execute(
                    "SELECT id FROM tasks WHERE id NOT IN (SELECT task FROM task_details)")])
            yield connection

    @staticmethod
    def _require(connection, entity, identifier, project=None):
        statement = f"SELECT * FROM {entity} WHERE id = ?"
        params = [_id(identifier)]
        if project is not None:
            statement += " AND project = ?"
            params.append(project)
        row = connection.execute(statement, params).fetchone()
        if row is None:
            raise ValueError("This project item no longer exists.")
        return row

    @staticmethod
    def _log(connection, project, message):
        connection.execute("INSERT INTO activity(project, happened, summary) VALUES (?, ?, ?)",
                           (project, _timestamp(), message))

    @staticmethod
    def _project_values(data):
        return (_text(data.get("name", ""), 100, "Project name", True),
                _text(data.get("description", ""), 12000, "Project description"))

    def _create(self, connection, data):
        name, description = self._project_values(data)
        project = connection.execute("INSERT INTO projects(name, description, created) VALUES (?, ?, ?)",
                                     (name, description, _timestamp())).lastrowid
        self._log(connection, project, "Created project " + name)
        return project

    def _task_values(self, connection, project, data):
        if not isinstance(data, dict):
            raise ValueError("A task must be an object.")
        status, priority = data.get("status", "todo"), data.get("priority", "normal")
        recurrence = data.get("recurrence", "")
        if status not in STATUSES or priority not in PRIORITIES or recurrence not in ("", "daily", "weekly", "monthly"):
            raise ValueError("Choose a supported status, priority, and recurrence.")
        start, due = _date(data.get("start", "")), _date(data.get("due", ""))
        if start and due and due < start:
            raise ValueError("Due date must be on or after start date.")
        if recurrence and not due:
            raise ValueError("Recurring tasks require a due date.")
        labels = data.get("labels", [])
        if not isinstance(labels, list) or len(labels) > 30:
            raise ValueError("Choose up to 30 labels.")
        labels = list(dict.fromkeys(_text(label, 45, "Label", True) for label in labels))
        points = data.get("points", 0)
        if type(points) is not int or not 0 <= points <= 1000:
            raise ValueError("Points must be a whole number from 0 to 1,000.")
        notify_due = data.get("notify_due", False)
        if notify_due not in (0, 1) or type(notify_due) not in (bool, int):
            raise ValueError("Choose whether reminders are enabled.")
        if notify_due and not due:
            raise ValueError("Add a due date before enabling a task reminder.")
        refs = []
        for key, entity in (("parent", "tasks"), ("milestone", "milestones"), ("sprint", "sprints")):
            value = _id(data.get(key), optional=True)
            if value is not None:
                self._require(connection, entity, value, project)
            refs.append(value)
        return (
            _text(data.get("title", ""), 180, "Task title", True),
            _text(data.get("description", ""), 60000, "Task description"),
            status, priority, _text(data.get("assignee", ""), 100, "Assignee"),
            json.dumps(labels, ensure_ascii=False), start, due, recurrence, points, *refs, int(notify_due),
        )

    def _tasks(self, connection, project):
        tasks = [dict(row) for row in connection.execute("SELECT * FROM tasks WHERE project = ? ORDER BY id", (project,))]
        by_id = {row["id"]: row for row in tasks}
        for row in tasks:
            row["labels"] = json.loads(row["labels"])
            row["dependencies"] = []
        for task, prerequisite in connection.execute(
            "SELECT d.task, d.prerequisite FROM dependencies d JOIN tasks t ON t.id = d.task "
            "WHERE t.project = ? ORDER BY d.prerequisite", (project,)
        ):
            by_id[task]["dependencies"].append(prerequisite)
        for detail in connection.execute("SELECT d.* FROM task_details d JOIN tasks t ON d.task=t.id WHERE t.project=?", (project,)):
            by_id[detail["task"]].update(uid=detail["uid"],bucket=detail["bucket"],area=detail["area"],checks=json.loads(detail["checks"]))
        return tasks

    @staticmethod
    def _insert_task(connection, project, values, completed=None):
        return connection.execute(
            f"INSERT INTO tasks(project,{','.join(TASK_COLUMNS)},created,completed) "
            f"VALUES ({','.join('?' for _ in range(len(TASK_COLUMNS) + 3))})",
            (project, *values, _timestamp(), completed),
        ).lastrowid

    @staticmethod
    def _details(connection, task, value):
        area = _text(value.get("area", ""), 80, "Area")
        bucket = value.get("bucket", "Anytime")
        checks = value.get("checks", [])
        if bucket not in ("Inbox", "Anytime", "Someday") or not isinstance(checks, list) or len(checks)>100:
            raise ValueError("Invalid task list or checklist.")
        clean = []
        for item in checks:
            if not isinstance(item, dict) or not isinstance(item.get("done"), bool):
                raise ValueError("Invalid checklist entry.")
            clean.append({"title": _text(item["title"], 240, "Checklist entry", True), "done": item["done"]})
        connection.execute("UPDATE task_details SET area=?,bucket=?,checks=? WHERE task=?",
                           (area,bucket,json.dumps(clean),task))

    def _planner(self, connection, project, data):
        tasks = self._tasks(connection, project)
        by_id = {task["id"]:task for task in tasks}
        if data["action"] == "planner":
            return {"tasks":tasks}
        if data["action"] == "receive_tasks":
            if data.get("confirm") is not True:
                raise ValueError("Review incoming task changes.")
            known = {t["uid"]:t["id"] for t in tasks}
            updates = data["updates"]
            if not isinstance(updates,list) or len(updates)>1500:
                raise ValueError("Receive up to 1,500 changes.")
            for row in updates:
                uid = str(uuid.UUID(row["uid"]))
                if uid not in known:
                    if row.get("revision") is not None:
                        raise ValueError("This task was removed. Refresh first.")
                    if connection.execute("SELECT 1 FROM task_details WHERE uid=?", (uid,)).fetchone():
                        raise ValueError("This task belongs to another project.")
                    tid = self._store_task(connection,project,{"title":row["title"]})
                    connection.execute("UPDATE task_details SET uid=? WHERE task=?", (uid,tid))
                    known[uid]=tid
                    row["revision"]=connection.execute("SELECT revision FROM tasks WHERE id=?", (tid,)).fetchone()[0]
                elif not isinstance(row.get("revision"),int):
                    raise ValueError("Task changed during sync.")
            for row in updates:
                tid=known[row["uid"]]
                previous=by_id.get(tid,{})
                values={k:row[k] for k in TASK_COLUMNS if k not in ("parent","milestone","sprint")}
                values.update(revision=row["revision"],milestone=previous.get("milestone"),sprint=previous.get("sprint"),
                              parent=known[row["parent"]] if row.get("parent") else None,
                              dependencies=[known[key] for key in row["dependencies"]])
                self._store_task(connection,project,values,tid,receiving=True)
                self._details(connection,tid,row)
            return {"ok":True}
        task = by_id[_id(data["id"])]
        if data["action"] == "task_history":
            return {"events":[dict(r) for r in connection.execute(
                "SELECT happened,summary FROM task_history WHERE task=? ORDER BY rowid DESC LIMIT 200",(task["id"],))]}
        if data.get("revision") != task["revision"]:
            raise ValueError("This task changed. Refresh the project.")
        self._details(connection,task["id"],data)
        connection.execute("UPDATE tasks SET revision=revision+1 WHERE id=?", (task["id"],))
        self._event(connection,task["id"],"Updated list, area or checklist")
        return {"ok":True}

    @staticmethod
    def _event(connection,task,summary):
        connection.execute("INSERT INTO task_history VALUES(?,?,?)",(task,_timestamp(),summary))

    def _store_task(self, connection, project, data, task_id=None, receiving=False):
        values = self._task_values(connection, project, data)
        previous = self._require(connection, "tasks", task_id, project) if task_id else None
        if previous is not None and data.get("revision") != previous["revision"]:
            raise ValueError("This task changed. Reload it before saving.")
        finished = values[2] == "done"
        done = previous["completed"] if previous is not None and previous["completed"] else _timestamp()
        if previous is None:
            if connection.execute("SELECT count(*) FROM tasks WHERE project = ?", (project,)).fetchone()[0] >= 1500:
                raise ValueError("A project can hold up to 1,500 tasks.")
            task_id = self._insert_task(connection, project, values, done if finished else None)
            connection.execute("INSERT INTO task_details(task,uid) VALUES (?,?)",(task_id,str(uuid.uuid4())))
            self._details(connection,task_id,data)
        else:
            assignments = ", ".join(column + " = ?" for column in TASK_COLUMNS)
            connection.execute(f"UPDATE tasks SET {assignments}, completed = ?, revision = revision + 1 WHERE id = ?",
                               (*values, done if finished else None, task_id))
        dependencies = data.get("dependencies", [])
        if not isinstance(dependencies, list) or len(dependencies) > 100:
            raise ValueError("Choose up to 100 prerequisites.")
        dependencies = list(dict.fromkeys(_id(value) for value in dependencies))
        for prerequisite in dependencies:
            self._require(connection, "tasks", prerequisite, project)
            if prerequisite == task_id:
                raise ValueError("A task cannot depend on itself.")
        connection.execute("DELETE FROM dependencies WHERE task = ?", (task_id,))
        connection.executemany("INSERT INTO dependencies VALUES (?, ?)", [(task_id, dep) for dep in dependencies])
        validate_task_graph(self._tasks(connection, project))
        self._log(connection, project, ("Created task " if previous is None else "Updated task ") + values[0])
        self._event(connection,task_id,("Received " if receiving else "Saved ")+values[0]+" · "+values[2]+" · "+(values[7] or "No due date"))
        if (not receiving and previous is not None and previous["status"] != "done" and not previous["repeated"]
                and finished and values[8]):
            anchor = previous["recurrence_day"] if previous["due"] == values[7] else None
            self._repeat_task(connection, project, values, dependencies, anchor, task_id)
            connection.execute("UPDATE tasks SET repeated = 1 WHERE id = ?", (task_id,))
        return task_id

    def _repeat_task(self, connection, project, values, dependencies, anchor, prior):
        if connection.execute("SELECT count(*) FROM tasks WHERE project = ?", (project,)).fetchone()[0] >= 1500:
            raise ValueError("A project can hold up to 1,500 tasks.")
        values = list(values)
        previous_due = date.fromisoformat(values[7])
        next_due = date.fromisoformat(_advance(values[7], values[8]))
        if values[8] == "monthly":
            anchor = anchor or previous_due.day
            next_due = next_due.replace(day=min(anchor, monthrange(next_due.year, next_due.month)[1]))
        values[7] = next_due.isoformat()
        if values[6]:
            values[6] = (date.fromisoformat(values[6]) + (next_due - previous_due)).isoformat()
        values[12] = None  # Recurrences re-enter the backlog without a sprint assignment.
        values[2] = "backlog"
        task = self._insert_task(connection, project, values)
        details=connection.execute("SELECT * FROM task_details WHERE task=?", (prior,)).fetchone()
        steps=json.loads(details["checks"])
        for step in steps:
            step["done"]=False
        connection.execute("INSERT INTO task_details VALUES (?,?,?,?,?)",
                           (task,str(uuid.uuid4()),details["bucket"],details["area"],json.dumps(steps)))
        self._event(connection,task,"Scheduled recurrence for "+values[7])
        connection.execute("UPDATE tasks SET recurrence_day = ? WHERE id = ?", (anchor, task))
        connection.executemany("INSERT INTO dependencies VALUES (?, ?)", [(task, dep) for dep in dependencies])
        self._log(connection, project, f"Scheduled {values[0]} again for {values[7]}")

    def _named_item(self, connection, project, kind, data):
        entity = "milestones" if kind == "milestone" else "sprints"
        identifier = _id(data.get("id"), optional=True)
        name = _text(data.get("name", ""), 100, kind.capitalize(), True)
        if kind == "milestone":
            fields = {"name": name, "due": _date(data.get("due", ""))}
        else:
            start, end = _date(data.get("start", "")), _date(data.get("end", ""))
            if not start or not end or end < start or (date.fromisoformat(end) - date.fromisoformat(start)).days > 365:
                raise ValueError("A sprint needs a valid date range of up to 366 days.")
            fields = {"name": name, "goal": _text(data.get("goal", ""), 6000, "Sprint goal"),
                      "start": start, "end": end}
        if identifier:
            self._require(connection, entity, identifier, project)
            assignments = ", ".join(field + " = ?" for field in fields)
            connection.execute(f"UPDATE {entity} SET {assignments} WHERE id = ?", (*fields.values(), identifier))
        else:
            columns = ",".join(fields)
            parameters = ",".join("?" for _ in fields)
            identifier = connection.execute(f"INSERT INTO {entity}(project,{columns}) VALUES (?,{parameters})",
                                            (project, *fields.values())).lastrowid
        self._log(connection, project, f"Saved {kind} {name}")
        return identifier

    def _document(self, connection, project):
        data = dict(self._require(connection, "projects", project))
        data["tasks"] = self._tasks(connection, project)
        for table in ("milestones", "sprints"):
            data[table] = [dict(row) for row in connection.execute(
                f"SELECT * FROM {table} WHERE project = ? ORDER BY id", (project,))]
        for task in data["tasks"]:
            task["comments"] = []
            task["attachments"] = []
        tasks = {task["id"]: task for task in data["tasks"]}
        for row in connection.execute("SELECT c.* FROM comments c JOIN tasks t ON t.id = c.task WHERE t.project = ? ORDER BY c.id", (project,)):
            tasks[row["task"]]["comments"].append(dict(row))
        for row in connection.execute("SELECT a.* FROM attachments a JOIN tasks t ON t.id = a.task WHERE t.project = ? ORDER BY a.name", (project,)):
            tasks[row["task"]]["attachments"].append(row["name"])
        return data

    def _attachment(self, value, *, allow_missing=False) -> str:
        value = _text(value, 120, "Attachment name", True)
        target = self.assets / value
        if value.startswith(".") or "/" in value or "\\" in value or self.assets.is_symlink() or target.is_symlink() or (not allow_missing and not target.is_file()):
            raise ValueError("The attachment could not be found in this vault.")
        return value

    @staticmethod
    def _import_timestamp(value):
        if not value:
            return _timestamp()
        if not isinstance(value, str) or len(value) > 40:
            raise ValueError("Invalid project timestamp.")
        try:
            timestamp = datetime.fromisoformat(value)
            if timestamp.tzinfo is None:
                raise ValueError()
            return timestamp.astimezone(timezone.utc).isoformat(timespec="seconds")
        except ValueError as error:
            raise ValueError("Invalid project timestamp.") from error

    def _import(self, connection, source, *, template=False, name=None):
        if not isinstance(source, dict):
            raise ValueError("Choose an exported project.")
        tasks, milestones, sprints = (source.get(key, []) for key in ("tasks", "milestones", "sprints"))
        if any(not isinstance(rows, list) or len(rows) > 1500 or not all(isinstance(row, dict) for row in rows)
               for rows in (tasks, milestones, sprints)):
            raise ValueError("Invalid or oversized project data.")
        project = self._create(connection, {**source, "name": name or source.get("name", "")})
        milestones_by_id, sprints_by_id, tasks_by_id = {}, {}, {}
        for rows, kind, lookup in ((milestones, "milestone", milestones_by_id), (sprints, "sprint", sprints_by_id)):
            for row in rows:
                original = _id(row.get("id"))
                if original in lookup:
                    raise ValueError("Duplicate project identifiers.")
                lookup[original] = self._named_item(connection, project, kind, {**row, "id": None})
        for task in tasks:
            original = _id(task.get("id"))
            if original in tasks_by_id:
                raise ValueError("Duplicate task identifiers.")
            values = self._task_values(connection, project, {
                **task, "parent": None, "milestone": milestones_by_id.get(task.get("milestone")),
                "sprint": sprints_by_id.get(task.get("sprint")),
                "status": "backlog" if template else task.get("status", "backlog"),
            })
            done = self._import_timestamp(task.get("completed")) if values[2] == "done" else None
            current = self._insert_task(connection, project, values, done)
            tasks_by_id[original] = current
            connection.execute("INSERT INTO task_details(task,uid) VALUES (?,?)",(current,str(uuid.uuid4())))
            self._details(connection,current,task)
            if not template:
                recurrence_day = task.get("recurrence_day")
                if recurrence_day is not None and (type(recurrence_day) is not int or not 1 <= recurrence_day <= 31):
                    raise ValueError("Invalid imported recurrence day.")
                connection.execute("UPDATE tasks SET created = ?, repeated = ?, recurrence_day = ? WHERE id = ?",
                    (self._import_timestamp(task.get("created")), int(bool(task.get("repeated"))), recurrence_day, current))
        for task in tasks:
            current = tasks_by_id[task["id"]]
            if task.get("parent") is not None:
                parent = tasks_by_id.get(_id(task["parent"]))
                if parent is None:
                    raise ValueError("Imported subtask has no project parent.")
                connection.execute("UPDATE tasks SET parent = ? WHERE id = ?", (parent, current))
            dependencies = task.get("dependencies", [])
            if not isinstance(dependencies, list) or len(dependencies) > 100:
                raise ValueError("Invalid imported dependency list.")
            for dependency in dict.fromkeys(_id(value) for value in dependencies):
                if dependency not in tasks_by_id or dependency == task["id"]:
                    raise ValueError("Imported dependency has no matching project task.")
                connection.execute("INSERT INTO dependencies VALUES (?,?)", (current, tasks_by_id[dependency]))
            if template:
                continue
            comments, attachments = task.get("comments", []), task.get("attachments", [])
            if (not isinstance(comments, list) or len(comments) > 1000
                    or any(not isinstance(comment, dict) for comment in comments)
                    or not isinstance(attachments, list) or len(attachments) > 1000):
                raise ValueError("Invalid imported comments or attachments.")
            for comment in comments:
                body = _text(comment.get("body", ""), 6000, "Comment", True)
                connection.execute("INSERT INTO comments(task, body, created) VALUES (?,?,?)", (current, body, self._import_timestamp(comment.get("created"))))
            for attachment in attachments:
                stored = self._attachment(attachment, allow_missing=True)
                connection.execute("INSERT OR IGNORE INTO attachments VALUES (?,?)", (current, stored))
        validate_task_graph(self._tasks(connection, project))
        if not template:
            history = source.get("activity", [])
            if not isinstance(history, list) or len(history) > 3000:
                raise ValueError("Invalid project activity data.")
            for event in reversed(history):
                if not isinstance(event, dict):
                    raise ValueError("Invalid project activity entry.")
                connection.execute("INSERT INTO activity(project,happened,summary) VALUES (?,?,?)",
                    (project, self._import_timestamp(event.get("happened")),
                     _text(event.get("summary", ""), 1000, "Activity text", True)))
            self._log(connection, project, "Imported project")
        return project

    def action(self, data: dict) -> dict:
        action = data.get("action")
        with self.transaction() as connection:
            if action == "list":
                projects = [dict(row) for row in connection.execute("SELECT * FROM projects ORDER BY id DESC")]
                templates = [dict(row) for row in connection.execute("SELECT id, name FROM templates ORDER BY name")]
                return {"projects": projects, "templates": templates}
            if action == "create":
                return {"id": self._create(connection, data)}
            if action == "import":
                return {"id": self._import(connection, data.get("document"))}
            if action == "instantiate":
                source = self._require(connection, "templates", data.get("template"))["source"]
                name = _text(data.get("name", ""), 100, "Project name", True)
                return {"id": self._import(connection, json.loads(source), template=True, name=name)}
            project = _id(data.get("project"))
            self._require(connection, "projects", project)
            if action in ("planner","task_history","plan_task","receive_tasks"):
                return self._planner(connection,project,data)
            if action == "load":
                state = self._document(connection, project)
                state["activity"] = [dict(row) for row in connection.execute(
                    "SELECT happened, summary FROM activity WHERE project = ? ORDER BY id DESC LIMIT 100", (project,))]
                state["schedule"] = schedule_tasks(state["tasks"])
                return state
            if action == "export":
                state = self._document(connection, project)
                state["activity"] = [dict(row) for row in connection.execute(
                    "SELECT happened, summary FROM activity WHERE project = ? ORDER BY id DESC LIMIT 3000", (project,))]
                return {"project": state}
            if action == "edit":
                name, description = self._project_values(data)
                connection.execute("UPDATE projects SET name = ?, description = ? WHERE id = ?", (name, description, project))
                self._log(connection, project, "Updated project details")
                return {"ok": True}
            if action == "delete_project":
                connection.execute("DELETE FROM projects WHERE id = ?", (project,))
                return {"ok": True}
            if action == "template":
                name = _text(data.get("name", ""), 100, "Template name", True)
                source = self._document(connection, project)
                connection.execute("INSERT INTO templates(name, source) VALUES (?,?)", (name, json.dumps(source)))
                return {"ok": True}
            if action == "save_task":
                return {"id": self._store_task(connection, project, data.get("task"), _id(data.get("id"), optional=True))}
            if action in ("milestone", "sprint"):
                return {"id": self._named_item(connection, project, action, data)}
            if action in ("delete_milestone", "delete_sprint"):
                entity = "milestones" if action == "delete_milestone" else "sprints"
                row = self._require(connection, entity, data.get("id"), project)
                connection.execute(f"DELETE FROM {entity} WHERE id = ?", (row["id"],))
                self._log(connection, project, "Removed " + row["name"])
                return {"ok": True}
            task = self._require(connection, "tasks", data.get("id"), project)
            if action == "delete_task":
                connection.execute("DELETE FROM tasks WHERE id = ?", (task["id"],))
                self._log(connection, project, "Deleted task " + task["title"])
            elif action == "comment":
                body = _text(data.get("body", ""), 6000, "Comment", True)
                connection.execute("INSERT INTO comments(task, body, created) VALUES (?,?,?)", (task["id"], body, _timestamp()))
                self._log(connection, project, "Commented on " + task["title"])
            elif action in ("attach", "detach"):
                name = self._attachment(data.get("name")) if action == "attach" else _text(data.get("name"), 120, "Attachment name", True)
                if action == "attach":
                    connection.execute("INSERT OR IGNORE INTO attachments VALUES (?,?)", (task["id"], name))
                else:
                    connection.execute("DELETE FROM attachments WHERE task = ? AND name = ?", (task["id"], name))
                self._log(connection, project, f"Changed attachments on {task['title']}")
            else:
                raise ValueError("Unknown project action.")
            return {"ok": True}

    def due_items(self, now: datetime) -> list[dict]:
        if not self.database.is_file():
            return []
        limit = now.date() if now.hour >= 9 else now.date() - timedelta(days=1)
        with self.transaction() as connection:
            return [dict(row) for row in connection.execute(
                "SELECT tasks.id, tasks.title, tasks.due, projects.name AS project_name "
                "FROM tasks JOIN projects ON projects.id = tasks.project "
                "WHERE notify_due = 1 AND status != 'done' AND due != '' AND due <= ? ORDER BY tasks.due,tasks.id",
                (limit.isoformat(),),
            )]

    def asset_names(self) -> set[str]:
        if not self.database.is_file():
            return set()
        with self.transaction() as connection:
            return {row[0] for row in connection.execute("SELECT DISTINCT name FROM attachments")}
