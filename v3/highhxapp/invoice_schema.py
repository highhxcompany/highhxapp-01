"""Version two of the finance ledger adds invoices and linked payments."""

INVOICE_SCHEMA = (
    "CREATE TABLE invoice_sequence (singleton INTEGER PRIMARY KEY CHECK(singleton=1), next INTEGER NOT NULL)",
    "INSERT INTO invoice_sequence VALUES (1,1)",
    """CREATE TABLE invoices (
        id INTEGER PRIMARY KEY AUTOINCREMENT, number TEXT NOT NULL UNIQUE,
        currency TEXT NOT NULL REFERENCES currencies(code), issued TEXT NOT NULL, due TEXT NOT NULL,
        sender TEXT NOT NULL, customer TEXT NOT NULL, address TEXT NOT NULL, terms TEXT NOT NULL,
        tax INTEGER NOT NULL, discount INTEGER NOT NULL, items TEXT NOT NULL)""",
    """CREATE TABLE invoice_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        invoice INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
        transaction_id INTEGER NOT NULL UNIQUE REFERENCES transactions(id) ON DELETE RESTRICT)""",
    """CREATE TABLE invoice_templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        configuration TEXT NOT NULL)""",
)
