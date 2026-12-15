"""Local finance ledger with integer amounts, atomic transfers and month budgets."""

from calendar import monthrange
from datetime import date, timedelta
import csv
from io import StringIO
from pathlib import Path
import re

from .local_database import LocalDatabase
from .invoice_schema import INVOICE_SCHEMA


SCHEMA = (
    """CREATE TABLE currencies (
        code TEXT PRIMARY KEY, scale INTEGER NOT NULL CHECK(scale BETWEEN 0 AND 3))""",
    """CREATE TABLE accounts (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        currency TEXT NOT NULL REFERENCES currencies(code), opening INTEGER NOT NULL)""",
    """CREATE TABLE categories (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE,
        kind TEXT NOT NULL CHECK(kind IN ('income','expense')), UNIQUE(name,kind))""",
    """CREATE TABLE transactions (
        id INTEGER PRIMARY KEY, day TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('income','expense','transfer')),
        account INTEGER NOT NULL REFERENCES accounts(id), destination INTEGER REFERENCES accounts(id),
        category INTEGER REFERENCES categories(id), amount INTEGER NOT NULL CHECK(amount > 0),
        description TEXT NOT NULL, receipt TEXT,
        CHECK ((kind = 'transfer' AND destination IS NOT NULL AND destination != account AND category IS NULL)
        OR (kind != 'transfer' AND destination IS NULL)))""",
    """CREATE TABLE budgets (
        month TEXT NOT NULL, category INTEGER NOT NULL REFERENCES categories(id), currency TEXT NOT NULL REFERENCES currencies(code),
        amount INTEGER NOT NULL CHECK(amount > 0), PRIMARY KEY(month,category,currency))""",
    """CREATE TABLE savings (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL, account INTEGER NOT NULL REFERENCES accounts(id),
        target INTEGER NOT NULL CHECK(target > 0), due TEXT NOT NULL)""",
    """CREATE TABLE recurring (
        id INTEGER PRIMARY KEY, next_day TEXT NOT NULL, anchor INTEGER NOT NULL,
        cadence TEXT NOT NULL CHECK(cadence IN ('daily','weekly','monthly')),
        kind TEXT NOT NULL CHECK(kind IN ('income','expense','transfer')),
        account INTEGER NOT NULL REFERENCES accounts(id), destination INTEGER REFERENCES accounts(id),
        category INTEGER REFERENCES categories(id), amount INTEGER NOT NULL CHECK(amount > 0), description TEXT NOT NULL)""",
    "CREATE INDEX ledger_dates ON transactions(day DESC,id DESC)",
    "CREATE INDEX ledger_accounts ON transactions(account,day)",
)


def finance_text(value, maximum, *, require=False):
    if not isinstance(value, str):
        raise ValueError("Expected a text value.")
    value = value.strip()
    if len(value) > maximum or require and not value:
        raise ValueError("Enter a valid name or description within the field length.")
    return value


def finance_date(value, optional=False):
    if optional and value in ("", None):
        return ""
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError("Choose a valid calendar date.")
    return date.fromisoformat(value).isoformat()


def finance_month(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}", value):
        raise ValueError("Choose a budget month.")
    finance_date(value + "-01")
    return value


def parse_amount(value, scale, *, signed=False):
    if not isinstance(value, str) or not re.fullmatch(r"[+-]?\d{1,12}(?:\.\d{1,3})?", value.strip()):
        raise ValueError("Enter an amount using digits and a decimal point.")
    value = value.strip()
    negative = value.startswith("-")
    whole, _, fractional = value.lstrip("+-").partition(".")
    if len(fractional) > scale:
        raise ValueError(f"This currency supports {scale} decimal places.")
    minor = int(whole) * 10**scale + (int(fractional.ljust(scale, "0")) if scale else 0)
    if not signed and (negative or not minor):
        raise ValueError("Enter a positive amount.")
    return -minor if negative else minor


def format_amount(value, scale):
    sign = "-" if value < 0 else ""
    digits = str(abs(value)).rjust(scale + 1, "0")
    return sign + (digits[:-scale] + "." + digits[-scale:] if scale else digits)


class FinanceStore:
    def __init__(self, root: Path) -> None:
        self.database = LocalDatabase(root / ".highhx-finance.sqlite3", (SCHEMA, INVOICE_SCHEMA))
        self.assets = root / "_assets"

    @staticmethod
    def _row(connection, table, key):
        if type(key) is not int or not 0 < key < 2**53:
            raise ValueError("Choose an existing finance item.")
        row = connection.execute(f"SELECT * FROM {table} WHERE id = ?", (key,)).fetchone()
        if not row:
            raise ValueError("This finance item no longer exists.")
        return row

    @staticmethod
    def _scale(connection, currency):
        if not isinstance(currency, str) or not re.fullmatch(r"[A-Z]{3}", currency):
            raise ValueError("Use a three-letter currency code.")
        row = connection.execute("SELECT scale FROM currencies WHERE code=?", (currency,)).fetchone()
        if row is None:
            raise ValueError("Create an account using this currency first.")
        return row[0]

    def _account(self, connection, data):
        name = finance_text(data.get("name"), 100, require=True)
        key = data.get("id")
        if key is not None:
            self._row(connection, "accounts", key)
            connection.execute("UPDATE accounts SET name = ? WHERE id=?", (name,key))
            return {"id": key}
        code = finance_text(data.get("currency"), 3, require=True).upper()
        scale = data.get("scale")
        if not re.fullmatch(r"[A-Z]{3}", code) or type(scale) is not int or not 0 <= scale <= 3:
            raise ValueError("Enter a currency code with zero through three decimal places.")
        connection.execute("INSERT OR IGNORE INTO currencies(code,scale) VALUES (?,?)", (code,scale))
        if self._scale(connection, code) != scale:
            raise ValueError("This currency is already configured with a different scale.")
        opening = parse_amount(data.get("opening", "0"), scale, signed=True)
        return {"id": connection.execute("INSERT INTO accounts(name,currency,opening) VALUES (?,?,?)",
                                         (name,code,opening)).lastrowid}

    def _category(self, connection, data):
        name, kind = finance_text(data.get("name"), 100, require=True), data.get("kind")
        if kind not in ("income","expense"):
            raise ValueError("Choose an income or expense category.")
        key = data.get("id")
        if key is not None:
            prior = self._row(connection, "categories", key)
            if prior["kind"] != kind:
                raise ValueError("Create a new category to use a different category type.")
            connection.execute("UPDATE categories SET name=? WHERE id=?", (name,key))
        else:
            key = connection.execute("INSERT INTO categories(name,kind) VALUES (?,?)", (name,kind)).lastrowid
        return {"id": key}

    def _entry_values(self, connection, data):
        kind = data.get("kind")
        if kind not in ("income","expense","transfer"):
            raise ValueError("Choose income, expense, or transfer.")
        account = self._row(connection, "accounts", data.get("account"))
        destination, category = data.get("destination"), data.get("category")
        if kind == "transfer":
            other = self._row(connection, "accounts", destination)
            if account["id"] == other["id"] or account["currency"] != other["currency"]:
                raise ValueError("Transfers require different accounts using the same currency.")
            category = None
        else:
            destination = None
            if category is not None and self._row(connection, "categories", category)["kind"] != kind:
                raise ValueError("The category must match the transaction type.")
        amount = parse_amount(data.get("amount"), self._scale(connection, account["currency"]))
        return kind, account["id"], destination, category, amount, finance_text(data.get("description", ""), 2000)

    @staticmethod
    def _insert(connection, day, values, receipt=None):
        return connection.execute(
            "INSERT INTO transactions(day,kind,account,destination,category,amount,description,receipt) VALUES (?,?,?,?,?,?,?,?)",
            (day, *values, receipt),
        ).lastrowid

    def _transaction(self, connection, data):
        values = self._entry_values(connection, data)
        day = finance_date(data.get("day"))
        key = data.get("id")
        if key is None:
            key = self._insert(connection, day, values)
        else:
            self._row(connection, "transactions", key)
            self._editable_transaction(connection,key)
            connection.execute("UPDATE transactions SET day=?,kind=?,account=?,destination=?,category=?,amount=?,description=? WHERE id=?",
                               (day,*values,key))
        return {"id": key}

    @staticmethod
    def _editable_transaction(connection,key):
        if connection.execute("SELECT 1 FROM invoice_payments WHERE transaction_id=?", (key,)).fetchone():
            raise ValueError("Manage this transaction from the invoice’s payment history.")

    def _repeat(self, connection, data):
        values = self._entry_values(connection, data)
        next_day = finance_date(data.get("next_day"))
        cadence = data.get("cadence")
        if cadence not in ("daily","weekly","monthly"):
            raise ValueError("Choose a recurrence interval.")
        key = data.get("id")
        if key is None:
            key = connection.execute(
                "INSERT INTO recurring(next_day,anchor,cadence,kind,account,destination,category,amount,description) "
                "VALUES (?,?,?,?,?,?,?,?,?)", (next_day, int(next_day[-2:]), cadence, *values),
            ).lastrowid
        else:
            self._row(connection, "recurring", key)
            connection.execute(
                "UPDATE recurring SET next_day=?,anchor=?,cadence=?,kind=?,account=?,destination=?,category=?,amount=?,description=? WHERE id=?",
                (next_day, int(next_day[-2:]), cadence, *values, key),
            )
        return {"id": key}

    @staticmethod
    def _advance(day, anchor, cadence):
        if cadence != "monthly":
            return day + timedelta(days=7 if cadence == "weekly" else 1)
        year, month = divmod(day.year * 12 + day.month, 12)
        return day.replace(year=year, month=month+1, day=min(anchor, monthrange(year, month+1)[1]))

    def _post_recurring(self, connection):
        today = date.today()
        rules = connection.execute("SELECT * FROM recurring WHERE next_day <= ? ORDER BY next_day LIMIT 500",
                                   (today.isoformat(),)).fetchall()
        remaining = 500
        for rule in rules:
            day = date.fromisoformat(rule["next_day"])
            values = tuple(rule[field] for field in ("kind","account","destination","category","amount","description"))
            while day <= today and remaining:
                self._insert(connection, day.isoformat(), values)
                day = self._advance(day, rule["anchor"], rule["cadence"])
                remaining -= 1
            connection.execute("UPDATE recurring SET next_day=? WHERE id=?", (day.isoformat(), rule["id"]))
            if not remaining:
                break

    @staticmethod
    def _accounts(connection):
        accounts = {row["id"]: {**dict(row), "balance": row["opening"]} for row in connection.execute(
            "SELECT a.*,c.scale FROM accounts a JOIN currencies c ON c.code=a.currency ORDER BY a.name")}
        for row in connection.execute("SELECT account,destination,kind,amount FROM transactions"):
            accounts[row["account"]]["balance"] += row["amount"] if row["kind"] == "income" else -row["amount"]
            if row["destination"] is not None:
                accounts[row["destination"]]["balance"] += row["amount"]
        return list(accounts.values())

    def _rows(self, connection, data, *, exporting=False):
        after = finance_date(data.get("after"), True)
        before = finance_date(data.get("before"), True)
        if after and before and after > before:
            raise ValueError("The start date must be on or before the end date.")
        kind, account = data.get("kind") or "", data.get("account")
        query = finance_text(data.get("query", ""), 150)
        if kind not in ("","income","expense","transfer"):
            raise ValueError("Choose a valid transaction filter.")
        if account is not None:
            self._row(connection, "accounts", account)
        limit = 10000 if exporting else 100
        offset = data.get("offset", 0)
        if type(offset) is not int or not 0 <= offset <= 100000:
            raise ValueError("Transaction offset is out of range.")
        connection.create_function("fold", 1, lambda value: value.casefold() if isinstance(value, str) else "",
                                   deterministic=True)
        rows = connection.execute("""
            SELECT t.*, a.name account_name, d.name destination_name, c.name category_name,
                   a.currency, u.scale
            FROM transactions t JOIN accounts a ON a.id=t.account JOIN currencies u ON a.currency=u.code
              LEFT JOIN accounts d ON d.id=t.destination LEFT JOIN categories c ON c.id=t.category
            WHERE (?='' OR t.day>=?) AND (?='' OR t.day<=?) AND (?='' OR t.kind=?)
              AND (? IS NULL OR t.account=? OR t.destination=?)
              AND (?='' OR instr(fold(t.description),fold(?))>0 OR instr(fold(coalesce(c.name,'')),fold(?))>0)
            ORDER BY t.day DESC,t.id DESC LIMIT ? OFFSET ?
        """, (after,after,before,before,kind,kind,account,account,account,query,query,query,limit+1,offset)).fetchall()
        return {"rows":[dict(row) for row in rows[:limit]], "more":len(rows)>limit, "offset":offset, "pageSize":limit}

    def _overview(self, connection, data):
        after, before = finance_date(data.get("after")), finance_date(data.get("before"))
        if after > before or (date.fromisoformat(before)-date.fromisoformat(after)).days>370:
            raise ValueError("Choose a report range within one year.")
        flows = {}
        daily = {}
        for row in connection.execute("""
            SELECT t.day,t.kind,t.amount,a.currency,c.scale FROM transactions t JOIN accounts a ON a.id=t.account
              JOIN currencies c ON c.code=a.currency WHERE t.day BETWEEN ? AND ? AND t.kind!='transfer'
        """, (after,before)):
            result = flows.setdefault(row["currency"], {"currency":row["currency"],"scale":row["scale"],"income":0,"expense":0})
            result[row["kind"]] += row["amount"]
            point = daily.setdefault((row["day"], row["currency"]),
                {"day":row["day"],"currency":row["currency"],"income":0,"expense":0,"scale":row["scale"]})
            point[row["kind"]] += row["amount"]
        month = finance_month(data.get("month"))
        expenses = {}
        for entry in connection.execute("""
            SELECT t.category,a.currency,t.amount FROM transactions t JOIN accounts a ON a.id=t.account
            WHERE t.kind='expense' AND t.category IS NOT NULL AND t.day BETWEEN ? AND ?
        """, (month + "-01", month + "-31")):
            key = (entry["category"], entry["currency"])
            expenses[key] = expenses.get(key, 0) + entry["amount"]
        budgets = [{**dict(row), "used": expenses.get((row["category"], row["currency"]), 0)}
                   for row in connection.execute("""
            SELECT b.*,c.name AS category_name,u.scale
            FROM budgets b JOIN categories c ON c.id=b.category JOIN currencies u ON u.code=b.currency
            WHERE b.month=? ORDER BY c.name
        """, (month,))]
        accounts = self._accounts(connection)
        names = {row["id"]:row for row in accounts}
        savings = [{**dict(row), "balance":names[row["account"]]["balance"],"currency":names[row["account"]]["currency"],
                   "scale":names[row["account"]]["scale"]} for row in connection.execute("SELECT * FROM savings ORDER BY id")]
        return {"accounts":accounts,"flows":list(flows.values()),
                "daily":sorted(daily.values(),key=lambda row:(row["day"],row["currency"])), "budgets":budgets,"savings":savings}

    def _csv_import(self, connection, source):
        if not isinstance(source, str) or len(source) > 5000000:
            raise ValueError("CSV import is limited to 5 MB.")
        accounts = {row["name"].casefold():row["id"] for row in self._accounts(connection)}
        categories = {(row["name"].casefold(), row["kind"]):row["id"]
                      for row in connection.execute("SELECT * FROM categories")}
        reader = csv.DictReader(StringIO(source.lstrip("\ufeff")))
        expected = {"date","kind","account","destination","category","amount","description"}
        if not expected.issubset(reader.fieldnames or []):
            raise ValueError("Required CSV headers are date, kind, account, destination, category, amount, description.")
        count = 0
        for row in reader:
            if count >= 10000:
                raise ValueError("Import up to 10,000 transactions at once.")
            get = lambda key: (row.get(key) or "").strip()
            try:
                kind = get("kind")
                category = categories.get((get("category").casefold(),kind))
                if get("category") and category is None:
                    raise ValueError("Create the named category first.")
                values = self._entry_values(connection, {"kind":kind,"account":accounts.get(get("account").casefold()),
                    "destination":accounts.get(get("destination").casefold()),"category":category,"amount":get("amount"),
                    "description":get("description")})
                self._insert(connection, finance_date(get("date")), values)
            except ValueError as error:
                raise ValueError(f"CSV row {reader.line_num}: {error}") from error
            count += 1
        return {"added":count}

    def _csv_export(self, connection, data):
        report = self._rows(connection, {**data,"offset":0}, exporting=True)
        if report["more"]:
            raise ValueError("Filter to 10,000 transactions or fewer before exporting.")
        stream = StringIO()
        writer = csv.writer(stream)
        writer.writerow(["date","kind","account","destination","category","amount","description","currency"])
        def plain(value):
            return "'" + value if value and re.match(r"^[\s]*[=+@-]",value) else value or ""
        for row in report["rows"]:
            writer.writerow([row["day"],row["kind"],plain(row["account_name"]),plain(row["destination_name"]),
                plain(row["category_name"]),format_amount(row["amount"],row["scale"]),plain(row["description"]),row["currency"]])
        return {"csv":stream.getvalue()}

    def action(self, data):
        action = data.get("action")
        with self.database.transaction() as connection:
            if action in ("catalog","overview","transactions","csv_export"):
                self._post_recurring(connection)
            if action == "catalog":
                return {"accounts":self._accounts(connection),
                        "currencies":[dict(row) for row in connection.execute("SELECT * FROM currencies ORDER BY code")],
                        "categories":[dict(row) for row in connection.execute("SELECT * FROM categories ORDER BY name")],
                        "recurring":[dict(row) for row in connection.execute("SELECT * FROM recurring ORDER BY next_day")]}
            if action == "account": return self._account(connection,data)
            if action == "category": return self._category(connection,data)
            if action == "transaction": return self._transaction(connection,data)
            if action == "transactions": return self._rows(connection,data)
            if action == "overview": return self._overview(connection,data)
            if action == "csv_import": return self._csv_import(connection,data.get("csv"))
            if action == "csv_export": return self._csv_export(connection,data)
            if action == "recurring": return self._repeat(connection,data)
            if action == "budget":
                category = self._row(connection,"categories",data.get("category"))
                if category["kind"] != "expense": raise ValueError("Budgets apply to expense categories.")
                currency, month = data.get("currency"), finance_month(data.get("month"))
                amount = parse_amount(data.get("amount"),self._scale(connection,currency))
                connection.execute("INSERT INTO budgets VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET amount=excluded.amount",
                                   (month,category["id"],currency,amount))
            elif action == "delete_budget":
                category = self._row(connection,"categories",data.get("category"))
                connection.execute("DELETE FROM budgets WHERE month=? AND category=? AND currency=?",
                                   (finance_month(data.get("month")),category["id"],data.get("currency")))
            elif action == "savings":
                account = self._row(connection,"accounts",data.get("account"))
                values = (finance_text(data.get("name"),100,require=True),account["id"],
                          parse_amount(data.get("amount"),self._scale(connection,account["currency"])),
                          finance_date(data.get("due"),True))
                if data.get("id") is None:
                    connection.execute("INSERT INTO savings(name,account,target,due) VALUES (?,?,?,?)",values)
                else:
                    row = self._row(connection,"savings",data["id"])
                    connection.execute("UPDATE savings SET name=?,account=?,target=?,due=? WHERE id=?",(*values,row["id"]))
            elif action == "receipt":
                item = self._row(connection,"transactions",data.get("id"))
                name = data.get("name")
                if name is not None:
                    name = finance_text(name,120,require=True)
                    file = self.assets/name
                    if "/" in name or "\\" in name or name.startswith(".") or self.assets.is_symlink() or file.is_symlink() or not file.is_file():
                        raise ValueError("Receipt not found in this vault.")
                connection.execute("UPDATE transactions SET receipt=? WHERE id=?",(name,item["id"]))
            elif action in ("delete_transaction","delete_savings","delete_recurring"):
                table = {"delete_transaction":"transactions","delete_savings":"savings","delete_recurring":"recurring"}[action]
                row = self._row(connection,table,data.get("id"))
                if table == "transactions":
                    self._editable_transaction(connection,row["id"])
                connection.execute(f"DELETE FROM {table} WHERE id = ?",(row["id"],))
            else:
                raise ValueError("Unknown finance action.")
            return {"ok":True}

    def asset_names(self):
        if not self.database.path.is_file():
            return set()
        with self.database.transaction() as connection:
            return {row[0] for row in connection.execute("SELECT DISTINCT receipt FROM transactions WHERE receipt IS NOT NULL")}


def finance_json(value):
    """Transport integer minor units as strings to preserve precision in JavaScript."""
    money = {"opening", "balance", "target", "used", "income", "expense", "amount", "discount", "subtotal", "discount_amount",
             "tax_amount", "total", "paid", "outstanding"}
    if isinstance(value, dict):
        return {key: [str(amount) for amount in item] if key == "line_totals"
                else str(item) if key in money and type(item) is int else finance_json(item)
                for key, item in value.items()}
    if isinstance(value, list):
        return [finance_json(item) for item in value]
    return value
