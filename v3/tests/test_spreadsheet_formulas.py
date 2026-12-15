"""Expected results for supported spreadsheet functions and error conditions."""

from datetime import date
import unittest

from highhxapp.sheet_formula import FormulaEngine


FUNCTION_CASES = {
    "FORMULA-001": ("=SUM(A1:A3)", "6"),
    "FORMULA-002": ("=AVERAGE(A1:A3)", "2"),
    "FORMULA-003": ("=COUNT(A1:B3)", "3"),
    "FORMULA-004": ('=COUNTIF(A1:A3,">=2")', "2"),
    "FORMULA-005": ('=SUMIF(A1:A3,">1",A1:A3)', "5"),
    "FORMULA-006": ('=IF(A2>1,"yes",1/0)', "yes"),
    "FORMULA-007": ("=AND(A2>1,A3=3)", "TRUE"),
    "FORMULA-008": ("=OR(A1=3,A3=3)", "TRUE"),
    "FORMULA-009": ("=MIN(A1:A3)", "1"),
    "FORMULA-010": ("=MAX(A1:A3)", "3"),
    "FORMULA-011": ("=ROUND(-2.565,2)", "-2.57"),
    "FORMULA-012": ("=INDEX(A1:B3,2,2)", "pear"),
    "FORMULA-013": ('=MATCH("pear",B1:B3,0)', "2"),
    "FORMULA-014": ("=VLOOKUP(3,A1:B3,2,FALSE)", "banana"),
    "FORMULA-015": ('=XLOOKUP("apple",B1:B3,A1:A3,"missing")', "1"),
    "FORMULA-016": ('=FILTER(B1:B3,A1:A3>1)', "pear"),
    "FORMULA-017": ("=SORT(B1:B3,1,-1)", "pear"),
}


def calculate(expression, extra=None):
    cells = {"A1": "1", "A2": "2", "A3": "3", "B1": "apple", "B2": "pear", "B3": "banana", "D1": expression}
    cells.update(extra or {})
    workbook = {"sheets": [
        {"name": "Main", "cells": {address: {"input": value} for address, value in cells.items()}},
        {"name": "Other Sheet", "cells": {"A1": {"input": "6"}}},
    ]}
    return FormulaEngine(workbook).values("Main")


class SpreadsheetFormulaTests(unittest.TestCase):
    def test_required_functions(self):
        for requirement, (formula, expected) in FUNCTION_CASES.items():
            with self.subTest(requirement=requirement, formula=formula):
                result = calculate(formula)["D1"]
                self.assertFalse(result.get("error"), result)
                self.assertEqual(result["value"], expected)

    def test_array_spills_and_obstructions(self):
        result = calculate('=FILTER(A1:B3,A1:A3>1)')
        self.assertEqual([result[address]["value"] for address in ("D1", "E1", "D2", "E2")],
                         ["2", "pear", "3", "banana"])
        self.assertEqual(calculate("=SORT(A1:A3)", {"D2": "occupied"})["D1"]["value"], "#SPILL!")

    def test_calendar_functions(self):
        cases = {
            "=TODAY()": date.today().isoformat(),
            "=DATE(2024,2,29)": "2024-02-29",
            '=YEAR("2024-02-29")': "2024",
            '=MONTH("2024-02-29")': "2",
            '=DAY("2024-02-29")': "29",
            '=DAYS("2024-03-01","2024-02-28")': "2",
            '=EDATE("2024-01-31",1)': "2024-02-29",
            '=EOMONTH("2024-01-20",1)': "2024-02-29",
        }
        for formula, expected in cases.items():
            with self.subTest(formula=formula):
                self.assertEqual(calculate(formula)["D1"]["value"], expected)

    def test_parser_limits_cycles_and_cross_sheet_references(self):
        self.assertEqual(calculate("='Other Sheet'!$A$1+A2")["D1"]["value"], "8")
        self.assertEqual(calculate("=E1", {"E1": "=D1"})["D1"]["value"], "#CYCLE!")
        self.assertEqual(calculate("=SUM(A1:A20000)")["D1"]["value"], "#REF!")
        payload = '="text" trailing'
        self.assertTrue(calculate(payload)["D1"]["error"])
