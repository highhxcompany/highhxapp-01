"""Persist wall-clock reminder schedules and an idempotent local alert inbox."""

from calendar import monthrange
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


REMINDER_SCHEMA = (
    """CREATE TABLE reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, wall TEXT NOT NULL, zone TEXT NOT NULL,
        cadence TEXT NOT NULL CHECK(cadence IN ('','daily','weekly','monthly')),
        anchor INTEGER NOT NULL, scheduled INTEGER NOT NULL, enabled INTEGER NOT NULL DEFAULT 1)""",
    """CREATE TABLE reminder_inbox (
        id INTEGER PRIMARY KEY, source TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
        body TEXT NOT NULL, scheduled INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0)""",
    "CREATE INDEX reminder_schedule ON reminders(enabled,scheduled)",
)


class LocalReminders:
    def __init__(self, connection) -> None:
        self.connection = connection

    @staticmethod
    def _wall(value, zone):
        if not isinstance(value, str) or len(value) != 16 or not isinstance(zone, str) or len(zone) > 100:
            raise ValueError("Choose a valid reminder date, time, and time zone.")
        try:
            location = ZoneInfo(zone)
            local = datetime.fromisoformat(value)
            if local.tzinfo is not None or local.year < 1970:
                raise ValueError()
            return local, location
        except (ZoneInfoNotFoundError, ValueError) as error:
            raise ValueError("Invalid reminder date or time zone.") from error

    @staticmethod
    def _epoch(wall, zone):
        return int(wall.replace(tzinfo=zone).timestamp())

    def _skip(self, wall, zone, cadence, anchor, now):
        today = datetime.fromtimestamp(now, zone).replace(tzinfo=None)
        if cadence in ("daily", "weekly"):
            step = 7 if cadence == "weekly" else 1
            days = max(0, (today.date() - wall.date()).days)
            future = wall + timedelta(days=(days // step) * step)
            return future if self._epoch(future, zone) > now else future + timedelta(days=step)
        months = max(0, (today.year-wall.year)*12 + today.month-wall.month)
        def add_months(count):
            year, month = divmod(wall.year * 12 + wall.month - 1 + count, 12)
            return wall.replace(year=year, month=month+1, day=min(anchor, monthrange(year, month+1)[1]))
        future = add_months(months)
        return future if self._epoch(future, zone) > now else add_months(months + 1)

    def save(self, title, wall, zone, cadence, key=None):
        if cadence not in ("", "daily", "weekly", "monthly"):
            raise ValueError("Choose a supported reminder cadence.")
        local, location = self._wall(wall, zone)
        values = (title, local.isoformat(timespec="minutes"), zone, cadence, local.day, self._epoch(local, location))
        if key is None:
            self.connection.execute("INSERT INTO reminders(title,wall,zone,cadence,anchor,scheduled) VALUES (?,?,?,?,?,?)", values)
        elif not self.connection.execute(
            "UPDATE reminders SET title=?,wall=?,zone=?,cadence=?,anchor=?,scheduled=?,enabled=1 WHERE id=?",
            (*values, key),
        ).rowcount:
            raise ValueError("This reminder no longer exists.")

    def tick(self, now):
        alerts = []
        for row in self.connection.execute("""
            SELECT * FROM reminders WHERE enabled = 1 AND scheduled <= ? ORDER BY scheduled LIMIT 50
        """, (now,)).fetchall():
            alert = self.log(
                f"personal:{row['id']}:{row['scheduled']}", row["title"], "Personal reminder", row["scheduled"],
            )
            if alert:
                alerts.append(alert)
            if row["cadence"]:
                wall, zone = self._wall(row["wall"], row["zone"])
                future = self._skip(wall, zone, row["cadence"], row["anchor"], now)
                self.connection.execute("UPDATE reminders SET wall = ?, scheduled = ? WHERE id = ?",
                    (future.isoformat(timespec="minutes"), self._epoch(future, zone), row["id"]))
            else:
                self.connection.execute("UPDATE reminders SET enabled = 0 WHERE id = ?", (row["id"],))
        return alerts

    def log(self, source, title, body, scheduled):
        cursor = self.connection.execute("""
            INSERT OR IGNORE INTO reminder_inbox(source,title,body,scheduled) VALUES (?,?,?,?)
        """, (source, title, body, scheduled))
        if cursor.rowcount:
            return {"id": cursor.lastrowid, "title": title, "body": body, "scheduled": scheduled}
        return None

    def inbox(self, unread=False):
        query = "SELECT id,title,body,scheduled,seen FROM reminder_inbox"
        if unread:
            query += " WHERE seen = 0"
        return [dict(row) for row in self.connection.execute(query + " ORDER BY id DESC LIMIT 100")]
