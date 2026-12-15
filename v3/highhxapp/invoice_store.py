"""Invoice documents, minor-unit arithmetic, numbering and payment linkage."""

import json
import re

from .finance_store import FinanceStore, finance_date, finance_text, parse_amount


def quantity(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{1,6}(?:\.\d{1,3})?", value.strip()):
        raise ValueError("Use a positive quantity with up to three decimal places.")
    whole, _, fraction = value.strip().partition(".")
    units = int(whole) * 1000 + int(fraction.ljust(3, "0"))
    if not units:
        raise ValueError("Line item quantity must be positive.")
    return units


def percentage(value):
    return parse_amount(value or "0", 2, signed=True)


def invoice_totals(items, discount, tax):
    lines = [(int(item["unit"]) * item["quantity"] + 500) // 1000 for item in items]
    subtotal = sum(lines)
    if discount > subtotal:
        raise ValueError("The invoice discount cannot exceed its subtotal.")
    taxable = subtotal - discount
    tax_amount = (taxable * tax + 5000) // 10000
    return {"subtotal": subtotal, "discount_amount": discount, "tax_amount": tax_amount,
            "total": taxable + tax_amount, "line_totals": lines}


class InvoiceStore:
    def __init__(self, root):
        self.ledger = FinanceStore(root)

    def _decode(self, connection, row):
        row = dict(row)
        row["scale"] = self.ledger._scale(connection, row["currency"])
        row["items"] = json.loads(row["items"])
        amounts = invoice_totals(row["items"],row["discount"],row["tax"])
        row["payments"] = [dict(payment) for payment in connection.execute("""
            SELECT p.id,t.day,t.amount,a.name AS account_name FROM invoice_payments p
            JOIN transactions t ON t.id=p.transaction_id JOIN accounts a ON a.id=t.account
            WHERE p.invoice=? ORDER BY t.day,p.id
        """,(row["id"],))]
        row["paid"] = sum(payment["amount"] for payment in row["payments"])
        row["outstanding"] = amounts["total"]-row["paid"]
        row.update(amounts)
        return row

    def _invoice(self, connection, data):
        sender = finance_text(data.get("sender"), 1800, require=True)
        customer = finance_text(data.get("customer"), 180, require=True)
        address = finance_text(data.get("address",""), 1800)
        terms = finance_text(data.get("terms",""), 3000)
        issued, due = finance_date(data.get("issued")), finance_date(data.get("due"))
        if due < issued:
            raise ValueError("The due date must be on or after the issue date.")
        currency = data.get("currency")
        scale = self.ledger._scale(connection,currency)
        items = data.get("items")
        if not isinstance(items,list) or not 1 <= len(items) <= 100:
            raise ValueError("Add between one and 100 line items.")
        result = []
        for item in items:
            if not isinstance(item,dict):
                raise ValueError("Invalid invoice line item.")
            unit = parse_amount(item.get("unit"),scale,signed=True)
            if unit < 0:
                raise ValueError("Line item prices cannot be negative.")
            result.append({"name":finance_text(item.get("name"),300,require=True),
                           "quantity":quantity(item.get("quantity")), "unit":str(unit)})
        discount = parse_amount(data.get("discount") or "0",scale,signed=True)
        tax = percentage(data.get("tax"))
        if not 0 <= tax <= 10000 or discount < 0:
            raise ValueError("Tax must be from 0% to 100% and the discount must be nonnegative.")
        totals = invoice_totals(result,discount,tax)
        key = data.get("id")
        values = (currency,issued,due,sender,customer,address,terms,tax,discount,json.dumps(result,ensure_ascii=False))
        if key is None:
            sequence = connection.execute("SELECT next FROM invoice_sequence WHERE singleton=1").fetchone()[0]
            connection.execute("UPDATE invoice_sequence SET next=next+1 WHERE singleton=1")
            key = connection.execute(
                "INSERT INTO invoices(number,currency,issued,due,sender,customer,address,terms,tax,discount,items) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?)",(f"INV-{sequence:05}",*values)).lastrowid
        else:
            prior = self._decode(connection,self.ledger._row(connection,"invoices",key))
            if prior["payments"] and prior["currency"] != currency:
                raise ValueError("A paid invoice cannot change currencies.")
            if prior["paid"] > totals["total"]:
                raise ValueError("The invoice total cannot fall below payments already received.")
            connection.execute(
                "UPDATE invoices SET currency=?,issued=?,due=?,sender=?,customer=?,address=?,terms=?,tax=?,discount=?,items=? WHERE id=?",
                (*values,key),
            )
        return {"id":key}

    def _pay(self, connection, data):
        invoice = self._decode(connection,self.ledger._row(connection,"invoices",data.get("id")))
        account = self.ledger._row(connection,"accounts",data.get("account"))
        if account["currency"] != invoice["currency"]:
            raise ValueError("The receiving account must use the invoice currency.")
        amount = parse_amount(data.get("amount"),invoice["scale"])
        if amount > invoice["outstanding"]:
            raise ValueError("The payment exceeds the outstanding balance.")
        day = finance_date(data.get("day"))
        if day < invoice["issued"]:
            raise ValueError("The payment date cannot precede the invoice.")
        transaction = self.ledger._insert(connection,day,("income",account["id"],None,None,amount,
            "Payment for " + invoice["number"] + " · " + invoice["customer"]))
        connection.execute("INSERT INTO invoice_payments(invoice,transaction_id) VALUES (?,?)",(invoice["id"],transaction))

    def _template(self, connection, data):
        name = finance_text(data.get("name"),100,require=True)
        invoice = self._decode(connection,self.ledger._row(connection,"invoices",data.get("id")))
        model = {key:invoice[key] for key in ("sender","terms","currency","tax","scale")}
        connection.execute("INSERT INTO invoice_templates(name,configuration) VALUES (?,?) "
            "ON CONFLICT(name) DO UPDATE SET configuration=excluded.configuration",
            (name,json.dumps(model,ensure_ascii=False)))

    def action(self,data):
        operation = data.get("action")
        with self.ledger.database.transaction() as connection:
            if operation == "list":
                invoices = [self._decode(connection,row) for row in connection.execute("SELECT * FROM invoices ORDER BY id DESC LIMIT 1000")]
                templates = [{"id":row["id"],"name":row["name"],**json.loads(row["configuration"])}
                             for row in connection.execute("SELECT * FROM invoice_templates ORDER BY name")]
                return {"invoices":invoices,"templates":templates}
            if operation == "save":
                return self._invoice(connection,data)
            if operation == "pay":
                self._pay(connection,data)
            elif operation == "template":
                self._template(connection,data)
            elif operation == "delete":
                invoice = self._decode(connection,self.ledger._row(connection,"invoices",data.get("id")))
                if invoice["payments"]:
                    raise ValueError("Reverse linked payments before deleting this invoice.")
                connection.execute("DELETE FROM invoices WHERE id=?",(invoice["id"],))
            elif operation == "reverse":
                payment = self.ledger._row(connection,"invoice_payments",data.get("id"))
                connection.execute("DELETE FROM invoice_payments WHERE id=?",(payment["id"],))
                connection.execute("DELETE FROM transactions WHERE id=?",(payment["transaction_id"],))
            else:
                raise ValueError("Unknown invoice action.")
            return {"ok":True}
