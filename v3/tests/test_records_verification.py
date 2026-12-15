"""Integration checks for project records, time entries, and the local ledger."""

from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from highhxapp.finance_store import FinanceStore
from highhxapp.invoice_store import InvoiceStore
from highhxapp.productivity_store import ProductivityStore
from highhxapp.project_store import ProjectStore


class RecordVerification(unittest.TestCase):
    def setUp(self):
        fixture = TemporaryDirectory()
        self.addCleanup(fixture.cleanup)
        self.root = Path(fixture.name)

    def test_ledger_balances_transfers_budgets_savings_search_and_receipts(self):
        store = FinanceStore(self.root)

        def act(action, **fields):
            return store.action({"action": action, **fields})

        checking = act("account", name="Checking", currency="USD", opening="100.00", scale=2)["id"]
        savings = act("account", name="Reserve", currency="USD", opening="0", scale=2)["id"]
        category = act("category", name="Fuel", kind="expense")["id"]
        act("transaction", account=checking, kind="income", amount="37.55", day="2025-03-01", description="Wages")
        expense = act("transaction", account=checking, kind="expense", amount="10.22", day="2025-03-02",
                      category=category, description="FUEL receipt")["id"]
        act("transaction", account=checking, destination=savings, kind="transfer", amount="20.00", day="2025-03-03")
        act("budget", category=category, currency="USD", month="2025-03", amount="15.00")
        act("savings", name="Emergency reserve", account=savings, amount="50.00")
        assets = self.root / "_assets"
        assets.mkdir()
        (assets / "receipt.txt").write_text("paid", encoding="utf-8")
        act("receipt", id=expense, name="receipt.txt")

        report = act("overview", after="2025-03-01", before="2025-03-31", month="2025-03")
        self.assertEqual({row["name"]: row["balance"] for row in report["accounts"]}, {"Checking": 10733, "Reserve": 2000})
        self.assertEqual([(row["income"], row["expense"]) for row in report["flows"]], [(3755, 1022)])
        self.assertEqual(report["budgets"][0]["used"], 1022)
        self.assertEqual(report["budgets"][0]["amount"], 1500)
        self.assertEqual(report["savings"][0]["target"], 5000)
        self.assertEqual(report["savings"][0]["balance"], 2000)
        found = act("transactions", account=checking, kind="expense", query="fuel",
                    after="2025-03-02", before="2025-03-02")["rows"]
        self.assertEqual([(row["id"], row["receipt"]) for row in found], [(expense, "receipt.txt")])

    def test_invoice_numbering_decimal_discount_tax_templates_and_payments(self):
        ledger = FinanceStore(self.root)
        account = ledger.action({"action": "account", "name": "Checking", "currency": "USD", "scale": 2})["id"]
        invoice = InvoiceStore(self.root)
        document = {"action": "save", "sender": "Studio", "customer": "Example client", "currency": "USD",
                    "issued": "2025-03-01", "due": "2025-03-14", "discount": "0.01", "tax": "10",
                    "items": [{"name": "Editing", "quantity": "1.5", "unit": "2.05"}]}
        key = invoice.action(document)["id"]
        second = invoice.action(document)["id"]
        self.assertNotEqual(key, second)
        invoice.action({"action": "template", "id": key, "name": "Studio default"})
        invoice.action({"action": "pay", "id": key, "account": account, "day": "2025-03-05", "amount": "1.00"})
        result = invoice.action({"action": "list"})
        by_id = {row["id"]: row for row in result["invoices"]}
        original = by_id[key]
        self.assertEqual([original["number"], by_id[second]["number"]], ["INV-00001", "INV-00002"])
        self.assertEqual((original["total"], original["paid"], original["outstanding"]), (338, 100, 238))
        self.assertEqual(result["templates"][0]["sender"], "Studio")
        with self.assertRaisesRegex(ValueError, "exceeds"):
            invoice.action({"action": "pay", "id": key, "account": account, "day": "2025-03-05", "amount": "2.39"})
        invoice.action({"action": "reverse", "id": original["payments"][0]["id"]})
        self.assertEqual(ledger.action({"action": "catalog"})["accounts"][0]["balance"], 0)

    def test_project_subtasks_dependencies_recurrence_exports_and_time_association(self):
        projects = ProjectStore(self.root)
        project = projects.action({"action": "create", "name": "Fixture project"})["id"]

        def act(action, **fields):
            return projects.action({"action": action, "project": project, **fields})

        parent_data = {"title": "Prepare", "status": "todo", "start": "2025-01-29", "due": "2025-01-31",
                       "recurrence": "monthly", "priority": "high", "assignee": "Casey", "labels": ["release"]}
        parent = act("save_task", task=parent_data)["id"]
        child = act("save_task", task={"title": "Execute", "parent": parent, "dependencies": [parent], "points": 8})["id"]
        state = act("load")
        tasks = {task["id"]: task for task in state["tasks"]}
        self.assertEqual(tasks[child]["parent"], parent)
        self.assertEqual(tasks[child]["dependencies"], [parent])
        self.assertEqual(tasks[child]["points"], 8)
        for field in ["title", "priority", "assignee", "labels", "start", "due"]:
            self.assertEqual(tasks[parent][field], parent_data[field])
        current = {"revision": tasks[parent]["revision"], **parent_data}
        with self.assertRaises(ValueError):
            act("save_task", id=parent, task={**current, "dependencies": [child]})
        act("comment", id=child, body="Ready to verify")
        (self.root / "_assets").mkdir()
        (self.root / "_assets" / "fixture.txt").write_text("attachment")
        act("attach", id=child, name="fixture.txt")
        act("save_task", id=parent, task={**current, "status": "done"})
        state = act("load")
        successors = [task for task in state["tasks"] if task["title"] == "Prepare" and task["id"] != parent]
        self.assertEqual([(task["due"], task["status"]) for task in successors], [("2025-02-28", "backlog")])
        self.assertTrue(any("Commented" in event["summary"] for event in state["activity"]))
        self.assertEqual(len(act("export")["project"]["tasks"]), 3)

        productivity = ProductivityStore(self.root)
        productivity.action({"action": "manual", "project": project, "task": child,
                             "start": "2025-03-06T09:00:00+05:30", "end": "2025-03-06T10:00:00+05:30"})
        result = productivity.action({"action": "report", "from": "2025-03-06T04:00:00Z", "to": "2025-03-06T05:00:00Z"})
        self.assertEqual(result["seconds"], 1800)
        self.assertEqual((result["rows"][0]["project_name"], result["rows"][0]["task_name"]), ("Fixture project", "Execute"))
