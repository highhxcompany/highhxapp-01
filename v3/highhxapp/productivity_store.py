"""Offline time tracking, daily habit logs, goals and date-based planning."""

from contextlib import closing, contextmanager
from datetime import date, datetime, timedelta, timezone
import os
from pathlib import Path
import sqlite3
from time import time

from .project_store import ProjectStore
from .crm_store import CRMStore
from .local_reminders import LocalReminders, REMINDER_SCHEMA


SCHEMA = (
    """CREATE TABLE time_entries (
        id INTEGER PRIMARY KEY, title TEXT NOT NULL, project INTEGER, task INTEGER,
        project_name TEXT NOT NULL, task_name TEXT NOT NULL,
        stopped INTEGER NOT NULL CHECK (stopped IN (0,1)))""",
    """CREATE TABLE time_segments (
        id INTEGER PRIMARY KEY, entry INTEGER NOT NULL REFERENCES time_entries(id) ON DELETE CASCADE,
        start INTEGER NOT NULL, end INTEGER CHECK (end >= start))""",
    "CREATE UNIQUE INDEX one_timer ON time_entries(stopped) WHERE stopped = 0",
    "CREATE UNIQUE INDEX one_open_segment ON time_segments(entry) WHERE end IS NULL",
    "CREATE INDEX segment_times ON time_segments(start,end)",
    "CREATE TABLE habits (id INTEGER PRIMARY KEY, name TEXT NOT NULL, added TEXT NOT NULL)",
    """CREATE TABLE habit_log (
        habit INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE, day TEXT NOT NULL,
        PRIMARY KEY(habit,day))""",
    "CREATE TABLE goals (id INTEGER PRIMARY KEY, name TEXT NOT NULL, details TEXT NOT NULL, due TEXT NOT NULL)",
    """CREATE TABLE goal_milestones (
        id INTEGER PRIMARY KEY, goal INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
        name TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0 CHECK(done IN (0,1)))""",
    """CREATE TABLE planner (
        id INTEGER PRIMARY KEY, title TEXT NOT NULL, day TEXT NOT NULL,
        done INTEGER NOT NULL DEFAULT 0 CHECK(done IN (0,1)))""",
    "CREATE INDEX planner_days ON planner(day,id)",
)


def text(value, size, *, required=False):
    if not isinstance(value, str):
        raise ValueError("Expected a text value.")
    value = value.strip()
    if len(value) > size or required and not value:
        raise ValueError(f"Enter {'1' if required else 'up to'} {size} characters." if not required
                         else f"Enter between 1 and {size} characters.")
    return value


def day(value, *, optional=False):
    if optional and value in (None, ""):
        return ""
    if not isinstance(value, str) or len(value) != 10:
        raise ValueError("Enter a calendar date.")
    return date.fromisoformat(value).isoformat()


def timestamp(value):
    if not isinstance(value, str) or len(value) > 40:
        raise ValueError("Enter a timestamp with a time zone.")
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise ValueError("Enter a timestamp with a time zone.")
    return int(parsed.astimezone(timezone.utc).timestamp())


def identifier(value, optional=False):
    if optional and value is None:
        return None
    if type(value) is not int or not 0 < value < 2**53:
        raise ValueError("Invalid productivity item identifier.")
    return value


class ProductivityStore:
    def __init__(self, root: Path) -> None:
        self.root = root
        self.path = root / ".highhx-productivity.sqlite3"

    @contextmanager
    def transaction(self):
        if self.path.is_symlink():
            raise ValueError("Productivity storage must be a local file.")
        try:
            fd = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        except FileExistsError:
            pass
        else:
            os.close(fd)
        with closing(sqlite3.connect(self.path, timeout=8)) as connection, connection:
            connection.row_factory = sqlite3.Row
            connection.execute("PRAGMA foreign_keys = ON")
            connection.execute("BEGIN IMMEDIATE")
            version = connection.execute("PRAGMA user_version").fetchone()[0]
            if version == 0:
                for statement in SCHEMA:
                    connection.execute(statement)
                connection.execute("PRAGMA user_version = 1")
            if version <= 1:
                for statement in REMINDER_SCHEMA:
                    connection.execute(statement)
                connection.execute("PRAGMA user_version = 2")
            elif version != 2:
                raise ValueError("This productivity database needs a compatible HIGHHXAPP version.")
            yield connection

    @staticmethod
    def _exists(connection, table, value):
        key = identifier(value)
        if not connection.execute(f"SELECT 1 FROM {table} WHERE id = ?", (key,)).fetchone():
            raise ValueError("This item no longer exists.")
        return key

    def choices(self):
        if not (self.root / ".highhx-projects.sqlite3").is_file():
            return []
        with ProjectStore(self.root).transaction() as connection:
            projects = {row["id"]: {**dict(row), "tasks": []} for row in connection.execute(
                "SELECT id,name FROM projects ORDER BY name")}
            for task in connection.execute("SELECT id,project,title FROM tasks ORDER BY title"):
                projects[task["project"]]["tasks"].append({"id": task["id"], "title": task["title"]})
            return list(projects.values())

    def _entry(self, connection, data, stopped):
        project, task = identifier(data.get("project"), True), identifier(data.get("task"), True)
        project_name, task_name = "", ""
        if project or task:
            with ProjectStore(self.root).transaction() as source:
                if not project:
                    raise ValueError("Choose a project before choosing a task.")
                item = source.execute("SELECT name FROM projects WHERE id = ?", (project,)).fetchone()
                if item is None:
                    raise ValueError("This project does not exist.")
                project_name = item["name"]
                if task:
                    item = source.execute("SELECT title FROM tasks WHERE id = ? AND project = ?", (task, project)).fetchone()
                    if item is None:
                        raise ValueError("This task does not belong to the project.")
                    task_name = item["title"]
        name = text(data.get("title", ""), 180) or task_name or project_name
        if not name:
            raise ValueError("Enter a label for this time entry.")
        return connection.execute(
            "INSERT INTO time_entries(title,project,task,project_name,task_name,stopped) VALUES (?,?,?,?,?,?)",
            (name, project, task, project_name, task_name, stopped),
        ).lastrowid

    @staticmethod
    def _active(connection, now):
        entry = connection.execute("SELECT * FROM time_entries WHERE stopped = 0").fetchone()
        if not entry:
            return None
        row = connection.execute(
            "SELECT sum(CASE WHEN end IS NOT NULL THEN end-start ELSE 0 END) closed, "
            "max(CASE WHEN end IS NULL THEN start END) opened FROM time_segments WHERE entry = ?", (entry["id"],)
        ).fetchone()
        return {**dict(entry), "seconds": row["closed"] or 0, "running_since": row["opened"], "server_now": now}

    def _time(self, connection, action, data, now):
        active = self._active(connection, now)
        if action == "timer":
            return {"active": active}
        if action == "start":
            if active:
                raise ValueError("Stop the current timer first.")
            key = self._entry(connection, data, 0)
            connection.execute("INSERT INTO time_segments(entry,start) VALUES (?,?)", (key, now))
        elif action == "manual":
            start, end = timestamp(data.get("start")), timestamp(data.get("end"))
            if end <= start or end > now + 60 or end - start > 86400 * 31:
                raise ValueError("Use an elapsed range of up to 31 days.")
            key = self._entry(connection, data, 1)
            connection.execute("INSERT INTO time_segments(entry,start,end) VALUES (?,?,?)", (key, start, end))
        else:
            if not active:
                raise ValueError("There is no active timer.")
            entry = active["id"]
            if action == "resume":
                if active["running_since"] is not None:
                    raise ValueError("The timer is already running.")
                connection.execute("INSERT INTO time_segments(entry,start) VALUES (?,?)", (entry, now))
            else:
                if action == "pause" and active["running_since"] is None:
                    raise ValueError("The timer is already paused.")
                connection.execute("UPDATE time_segments SET end = max(start,?) WHERE entry = ? AND end IS NULL",
                                   (now, entry))
                if action == "stop":
                    connection.execute("UPDATE time_entries SET stopped = 1 WHERE id = ?", (entry,))
        return {"active": self._active(connection, now)}

    def _report(self, connection, data, now):
        begin, finish = timestamp(data.get("from")), timestamp(data.get("to"))
        if not 0 < finish - begin <= 86400 * 32:
            raise ValueError("Choose a reporting period of up to 32 days.")
        rows = [dict(row) for row in connection.execute("""
            SELECT e.id,e.title,e.project,e.task,e.project_name,e.task_name,
                sum(max(0,min(coalesce(s.end,?),?)-max(s.start,?))) AS seconds
            FROM time_segments s JOIN time_entries e ON e.id = s.entry
            WHERE s.start < ? AND coalesce(s.end,?) > ?
            GROUP BY e.id ORDER BY min(s.start) DESC
        """, (now, finish, begin, finish, now, begin))]
        return {"rows": rows, "seconds": sum(row["seconds"] for row in rows)}

    def _habit(self, connection, action, data):
        if action == "habits":
            start, end = day(data.get("start")), day(data.get("end"))
            if start > end or (date.fromisoformat(end) - date.fromisoformat(start)).days > 365:
                raise ValueError("Choose a habit range within one year.")
            today = day(data.get("today"))
            yesterday = (date.fromisoformat(today) - timedelta(days=1)).isoformat()
            habits = {row["id"]: {**dict(row), "days": [], "current": 0, "longest": 0} for row in connection.execute(
                "SELECT * FROM habits ORDER BY id")}
            for value, key in connection.execute("SELECT day,habit FROM habit_log WHERE day BETWEEN ? AND ?",
                                                  (start, end)):
                habits[key]["days"].append(value)
            for record in connection.execute("""
                SELECT habit, max(length) longest,
                    max(CASE WHEN finish IN (?,?) THEN length ELSE 0 END) current
                FROM (
                    SELECT habit, max(day) finish, count(*) length FROM (
                        SELECT habit,day,julianday(day) - row_number() OVER(PARTITION BY habit ORDER BY day) sequence
                        FROM habit_log WHERE day <= ?
                    ) GROUP BY habit,sequence
                ) GROUP BY habit
            """, (today, yesterday, today)):
                habits[record["habit"]].update(current=record["current"], longest=record["longest"])
            return {"habits": list(habits.values())}
        name = text(data.get("name", ""), 100, required=True) if action == "habit_save" else None
        if action == "habit_save" and data.get("id") is None:
            connection.execute("INSERT INTO habits(name,added) VALUES (?,?)", (name, day(data.get("today"))))
        else:
            key = self._exists(connection, "habits", data.get("id"))
            if action == "habit_delete":
                connection.execute("DELETE FROM habits WHERE id = ?", (key,))
            elif action == "habit_save":
                connection.execute("UPDATE habits SET name = ? WHERE id = ?", (name, key))
            else:
                value, today = day(data.get("day")), day(data.get("today"))
                if value > today:
                    raise ValueError("Future days cannot be completed.")
                removed = connection.execute("DELETE FROM habit_log WHERE habit = ? AND day = ?", (key, value))
                if not removed.rowcount:
                    connection.execute("INSERT INTO habit_log VALUES (?,?)", (key, value))
        return {"ok": True}

    def _goal(self, connection, action, data):
        if action == "goals":
            rows = {row["id"]: {**dict(row), "milestones": []} for row in connection.execute("SELECT * FROM goals ORDER BY id")}
            for milestone in connection.execute("SELECT * FROM goal_milestones ORDER BY id"):
                rows[milestone["goal"]]["milestones"].append(dict(milestone))
            return {"goals": list(rows.values())}
        if action == "goal_save":
            values = (text(data.get("name", ""), 120, required=True), text(data.get("details", ""), 8000),
                      day(data.get("due"), optional=True))
            if data.get("id") is None:
                connection.execute("INSERT INTO goals(name,details,due) VALUES (?,?,?)", values)
            else:
                key = self._exists(connection, "goals", data.get("id"))
                connection.execute("UPDATE goals SET name=?,details=?,due=? WHERE id=?", (*values, key))
        elif action in ("goal_delete", "goal_milestone"):
            key = self._exists(connection, "goals", data.get("id"))
            if action == "goal_delete":
                connection.execute("DELETE FROM goals WHERE id = ?", (key,))
            else:
                connection.execute("INSERT INTO goal_milestones(goal,name) VALUES (?,?)",
                                   (key, text(data.get("name", ""), 140, required=True)))
        else:
            key = self._exists(connection, "goal_milestones", data.get("id"))
            if action == "goal_milestone_toggle":
                connection.execute("UPDATE goal_milestones SET done=1-done WHERE id=?", (key,))
            else:
                connection.execute("DELETE FROM goal_milestones WHERE id=?", (key,))
        return {"ok": True}

    def _planner(self, connection, action, data):
        if action == "planner":
            start, end = day(data.get("start")), day(data.get("end"))
            if start > end or (date.fromisoformat(end) - date.fromisoformat(start)).days > 45:
                raise ValueError("Choose a planner range within 46 days.")
            items = connection.execute("SELECT * FROM planner WHERE day BETWEEN ? AND ? ORDER BY day,id", (start, end))
            return {"items": [dict(item) for item in items]}
        if action == "planner_save":
            values = (text(data.get("title", ""), 250, required=True), day(data.get("day")))
            if data.get("id") is None:
                connection.execute("INSERT INTO planner(title,day) VALUES (?,?)", values)
            else:
                key = self._exists(connection, "planner", data.get("id"))
                connection.execute("UPDATE planner SET title=?,day=? WHERE id=?", (*values, key))
        else:
            key = self._exists(connection, "planner", data.get("id"))
            if action == "planner_toggle":
                connection.execute("UPDATE planner SET done=1-done WHERE id=?", (key,))
            else:
                connection.execute("DELETE FROM planner WHERE id=?", (key,))
        return {"ok": True}

    def _reminders(self, connection, operation, data, now):
        service = LocalReminders(connection)
        if operation in ("reminders", "notifications"):
            service.tick(now)
            inbox = service.inbox(operation == "notifications")
            if operation == "notifications":
                return {"inbox": inbox}
            reminders = [dict(row) for row in connection.execute("SELECT * FROM reminders ORDER BY enabled DESC,scheduled")]
            return {"reminders": reminders, "inbox": inbox}
        if operation == "reminder_save":
            service.save(text(data.get("title", ""), 180, required=True), data.get("local"),
                         data.get("zone"), data.get("cadence", ""), identifier(data.get("id"), True))
        elif operation == "reminder_delete":
            key = self._exists(connection, "reminders", data.get("id"))
            connection.execute("DELETE FROM reminders WHERE id = ?", (key,))
        elif operation == "notification_read":
            key = self._exists(connection, "reminder_inbox", data.get("id"))
            connection.execute("UPDATE reminder_inbox SET seen = 1 WHERE id = ?", (key,))
        return {"ok": True}

    def due_alerts(self):
        now = datetime.now()
        tasks = ProjectStore(self.root).due_items(now)
        followups = CRMStore(self.root).followups(now.date().isoformat()) if now.hour >= 9 else []
        if not self.path.is_file() and not tasks and not followups:
            return []
        with self.transaction() as connection:
            service = LocalReminders(connection)
            alerts = service.tick(int(now.timestamp()))
            for task in tasks:
                due = datetime.combine(date.fromisoformat(task["due"]), datetime.min.time()).replace(hour=9)
                overdue = due.date() < now.date()
                if overdue and now.hour < 9:
                    continue
                phase = "overdue" if overdue else "due"
                alert = service.log(f"project:{task['id']}:{task['due']}:{phase}", task["title"],
                    task["project_name"] + (" · Overdue" if overdue else " · Due today"),
                    int(due.timestamp()))
                if alert:
                    alerts.append(alert)
            for item in followups:
                due = datetime.combine(date.fromisoformat(item["date"]),datetime.min.time()).replace(hour=9)
                alert = service.log(f"crm:{item['id']}:{item['date']}",item["name"],"CRM follow-up",int(due.timestamp()))
                if alert:
                    alerts.append(alert)
            return alerts

    def action(self, data):
        operation = data.get("action")
        if operation == "choices":
            return {"projects": self.choices()}
        if operation == "notifications" and not self.path.is_file():
            return {"inbox": []}
        now = int(time())
        with self.transaction() as connection:
            if operation in ("timer", "start", "pause", "resume", "stop", "manual"):
                return self._time(connection, operation, data, now)
            if operation == "report":
                return self._report(connection, data, now)
            if operation in ("reminders", "reminder_save", "reminder_delete", "notification_read", "notifications"):
                return self._reminders(connection, operation, data, now)
            if operation in ("habits", "habit_save", "habit_delete", "habit_toggle"):
                return self._habit(connection, operation, data)
            if operation in ("goals", "goal_save", "goal_delete", "goal_milestone",
                             "goal_milestone_toggle", "goal_milestone_delete"):
                return self._goal(connection, operation, data)
            if operation in ("planner", "planner_save", "planner_toggle", "planner_delete"):
                return self._planner(connection, operation, data)
            raise ValueError("Unknown productivity action.")
