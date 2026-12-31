"""Calculates the answers for cases.ts straight from data.json, without any of the app's code.

    python evals/answer_key.py

tests/unit/evals.test.ts then checks that the app's own tools give the same figures.
"""
import json
import pathlib
from collections import defaultdict

data = json.loads((pathlib.Path(__file__).parent / "data.json").read_text(encoding="utf-8"))
main, today = data["accounts"]["main"], data["today"]
rows, goals = main["expenses"], main["goals"]
income = main["plan"]["monthlyIncome"]
budget = {b["category"]: b["amount"] for b in main["plan"]["limits"]}
MONTHS = [f"2026-{m:02d}" for m in range(1, 13)]


def total(month="2026", category=None, text=None, start="", end="9"):
    return sum(
        r["amount"]
        for r in rows
        if r["date"].startswith(month)
        and start <= r["date"] <= end
        and category in (None, r["category"])
        and (text is None or text.lower() in r["note"].lower())
    )


def show(title, value):
    print(f"{title:<34}{value}")


categories = sorted({r["category"] for r in rows})
print("== Per month")
for m in MONTHS:
    show(m, f"{total(m):>7}  left {income - total(m):>7}")
print("\n== Per category: year, then Jan-Dec")
for c in categories:
    show(c, f"{total(category=c):>7}  {[total(m, c) for m in MONTHS]}")
show("Year", total())
complete = [total(m) for m in MONTHS[:-1]]
show("Average Jan-Nov", round(sum(complete) / 11, 2))
for c in ("Food", "Groceries", "Transport", "Shopping", "Bills"):
    show(f"Average {c} Jan-Nov / Jun-Nov", (round(sum(total(m, c) for m in MONTHS[:-1]) / 11, 2), round(sum(total(m, c) for m in MONTHS[5:-1]) / 6, 2)))

print("\n== Budgets")
for m in ("2026-10", "2026-11", "2026-12"):
    for c, b in budget.items():
        spent = total(m, c)
        show(f"{m} {c}", f"{spent} of {b}, " + (f"over by {spent - b}" if spent > b else f"{b - spent} left"))
show("All budgets", sum(budget.values()))

print("\n== Changes")
for a, b in (("2026-11", "2026-10"), ("2026-10", "2026-09"), ("2026-05", "2026-04"), ("2026-06", "2026-05"), ("2026-11", "2026-09")):
    diff = {c: total(a, c) - total(b, c) for c in categories}
    show(f"{a} against {b}", f"{total(a) - total(b)} ({round((total(a) / total(b) - 1) * 100, 1)}%) " + str(sorted(((c, d) for c, d in diff.items() if d), key=lambda x: -abs(x[1]))))

print("\n== Search")
for t in ("Swiggy", "Zomato", "Amazon", "Uber", "BigBasket", "Netflix", "Goa", "Electricity", "Petrol", "Apollo", "Blinkit", "Flipkart", "Myntra"):
    hits = [r for r in rows if t.lower() in r["note"].lower()]
    show(t, f"{len(hits)} times, {total(text=t)}, Nov {total('2026-11', text=t)}, last {hits[-1]['date']} {hits[-1]['amount']}")
for m in ("2026", "2026-11", "2026-12"):
    top = sorted((r for r in rows if r["date"].startswith(m)), key=lambda r: -r["amount"])
    show(f"Largest {m}", [(r["date"], r["amount"], r["note"][:26]) for r in top if r["category"] != "Rent"][:5])
show("Over 10,000 without rent", [(r["date"], r["amount"]) for r in rows if r["amount"] > 10000 and r["category"] != "Rent"])
show("Count Nov / year", (sum(r["date"].startswith("2026-11") for r in rows), len(rows)))
show("Count Food Nov / year", tuple(sum(r["date"].startswith(m) and r["category"] == "Food" for r in rows) for m in ("2026-11", "2026")))
show("14-20 Dec / 7-13 Dec", (total(start="2026-12-14", end="2026-12-20"), total(start="2026-12-07", end="2026-12-13")))
show("Oct-Nov, Jul-Sep, Jan-Mar", (total(start="2026-10-01", end="2026-11-30"), total(start="2026-07-01", end="2026-09-30"), total(start="2026-01-01", end="2026-03-31")))

print("\n== Goals")
per_month = {}
for g in goals:
    missing = g["target"] - g["saved"]
    need = None
    if missing and g["targetDate"] and g["targetDate"] >= today:
        months = (int(g["targetDate"][:4]) - 2026) * 12 + int(g["targetDate"][5:7]) - 12
        need = per_month[g["name"]] = round(missing / max(1, months), 2)
    show(g["name"], f"missing {missing}, {100 * g['saved'] // g['target']}%, needs {need} a month")
show("All goals per month", round(sum(per_month.values()), 2))

print("\n== Forecast for December: spent so far + what the last three months cost after the 20th")
usual = ["2026-09", "2026-10", "2026-11"]
expected = {}
for c in categories:
    rest = sum(total(m, c, start=f"{m}-21") for m in usual) / 3
    expected[c] = round(total("2026-12", c) + rest, 2)
    if expected[c]:
        show(c, f"{total('2026-12', c)} + {round(rest, 2)} = {expected[c]}" + (f", over by {round(expected[c] - budget[c], 2)}" if c in budget and expected[c] > budget[c] else ""))
expected_total = round(sum(expected.values()), 2)
show("Total, left", (expected_total, round(income - expected_total, 2)))

print("\n== Can I afford it: left by the end of month n, kept for goals, free")
usually_left = round(income - round(sum(total(m) for m in usual) / 3, 2), 2)
show("Usually left", usually_left)
needs = [(g["target"] - g["saved"], per_month[g["name"]]) for g in goals if g["name"] in per_month]
for n in range(1, 13):
    left = income - expected_total + usually_left * (n - 1)
    kept = sum(min(missing, need * n) for missing, need in needs)
    show(f"{n} (from December)", (round(left, 2), round(kept, 2), round(left - kept, 2)))
