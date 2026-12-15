"""Compose project and time services for freelance and professional workflows."""

from datetime import date, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from .invoice_store import InvoiceStore
from .productivity_store import ProductivityStore
from .project_store import ProjectStore


class ProfessionalServices:
    def __init__(self, root):
        self.projects = ProjectStore(root)
        self.productivity = ProductivityStore(root)
        self.invoices = InvoiceStore(root)

    @staticmethod
    def amount(value, maximum=Decimal("1000000000")):
        try:
            result = Decimal(str(value))
        except InvalidOperation as error:
            raise ValueError("Enter a decimal amount.") from error
        if not result.is_finite() or not 0 <= result <= maximum:
            raise ValueError("Amount is outside the allowed range.")
        return result

    def action(self, data):
        action = data.get("action")
        if action == "quote":
            hours = self.amount(data["hours"])
            rate = self.amount(data["rate"])
            complexity = self.amount(data["complexity"], Decimal(10))
            expenses = self.amount(data["expenses"])
            margin = self.amount(data["margin"], Decimal(99))
            cost = hours * rate * complexity + expenses
            return {"cost": str(cost.quantize(Decimal(".01"), rounding=ROUND_HALF_UP)),
                    "price": str((cost / (1 - margin / 100)).quantize(Decimal(".01"), rounding=ROUND_HALF_UP))}
        if action in ("timesheet", "hourly_invoice"):
            report = self.productivity.action({"action": "report", "from": data["from"], "to": data["to"]})
            rows = [row for row in report["rows"] if data.get("project") is None or row["project"] == data["project"]]
            if action == "timesheet":
                return {"rows": rows, "seconds": sum(row["seconds"] for row in rows)}
            rows = [row for row in rows]
            if not rows or len(rows) > 100:
                raise ValueError("Select a period containing 1–100 billable time entries.")
            rate = str(self.amount(data["rate"]))
            return self.invoices.action({**data["invoice"], "action": "save", "items": [
                {"name": row["title"], "quantity": str((Decimal(row["seconds"]) / 3600).quantize(Decimal(".001"), rounding=ROUND_HALF_UP)),
                 "unit": rate} for row in rows]})
        if action == "standup":
            day = date.fromisoformat(data["date"])
            project = self.projects.action({"action": "load", "project": data["project"]})
            tasks = project["tasks"]
            done = [t["title"] for t in tasks if (t.get("completed") or "")[:10] == day.isoformat()]
            planned = [t["title"] for t in tasks if t["status"] in ("todo", "doing")]
            unfinished = {t["id"] for t in tasks if t["status"] != "done"}
            blocked = [t["title"] for t in tasks if t["status"] != "done" and unfinished.intersection(t["dependencies"])]
            return {"body": "\n\n".join("## " + heading + "\n" + ("\n".join("- " + title for title in items) or "- None")
                                        for heading, items in (("Completed", done), ("Planned", planned), ("Blocked by dependencies", blocked)))}
        if action == "report":
            day = date.fromisoformat(data["date"])
            period = data["period"]
            if period == "weekly":
                start = day - timedelta(days=day.weekday())
                end = start + timedelta(days=7)
            elif period == "monthly":
                start = day.replace(day=1)
                end = (start + timedelta(days=32)).replace(day=1)
            elif period == "daily":
                start, end = day, day + timedelta(days=1)
            else:
                raise ValueError("Choose a reporting period.")
            report = self.action({"action": "timesheet", "from": start.isoformat() + "T00:00:00Z",
                                  "to": end.isoformat() + "T00:00:00Z"})
            rows = "\n".join(f"- {row['title']} · {row['seconds'] // 60} minutes" for row in report["rows"])
            return {"body": f"## Time recorded (UTC)\n\n{rows}\n\nTotal: {report['seconds'] // 60} minutes"}
        raise ValueError("Unknown professional workspace operation.")
