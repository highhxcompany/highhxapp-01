"""Create calendar notes in the same vault as regular Markdown documents."""

from datetime import date, timedelta
from pathlib import Path


class PeriodicNotes:
    def __init__(self, root: Path) -> None:
        self.root = root

    def open(self, period: str, today: date) -> str:
        if period == "week":
            year, number, _ = today.isocalendar()
            key = f"{year}-W{number:02d}"
            monday = today - timedelta(days=today.weekday())
            content = f"{key}\n\n{monday.isoformat()} to {(monday + timedelta(days=6)).isoformat()}\n"
            folder = "Weekly"
        elif period == "month":
            key = today.strftime("%Y-%m")
            content = f"{key}\n\n## {today:%B %Y}\n"
            folder = "Monthly"
        else:
            raise ValueError("Unknown note period")
        directory = self.root / folder
        if directory.is_symlink():
            raise ValueError("Periodic notes require a local vault folder")
        directory.mkdir(exist_ok=True)
        note = directory / (key + ".md")
        if note.is_symlink():
            raise ValueError("Periodic note must be a local Markdown file")
        try:
            with note.open("x", encoding="utf-8") as stream:
                stream.write(content)
        except FileExistsError:
            if not note.is_file():
                raise ValueError("The periodic note path is occupied") from None
        return note.relative_to(self.root).as_posix()
