"""Reads the downloaded files and makes the examples to learn from."""
import json
import pathlib
import random
from collections import Counter, defaultdict

from features import words
from labels import BRANDS, KIND, PHRASES, PUBLIC

RAW = pathlib.Path(__file__).parent / "data" / "raw"
TAGS = ["shop", "amenity", "healthcare", "leisure", "tourism"]

FIRST = "rahul priya amit neha suresh pooja vikram anita rohan kavya sanjay meera arjun divya karan sneha manoj ritu ajay sunita deepak lakshmi ravi geeta imran fatima joseph harpreet gurpreet mohan".split()
LAST = "sharma verma gupta patel singh kumar reddy nair iyer rao joshi mehta das bose khan shaikh fernandes gill chopra malhotra yadav mishra pillai menon desai jain agarwal choudhary kaur naidu".split()
BANKS = "HDFC ICICI SBI AXIS KOTAK YESB UTIB IDFC PUNB BARB".split()
HANDLES = "okaxis okhdfcbank oksbi okicici ybl ibl paytm axl".split()
CITIES = "DELHI MUMBAI BANGALORE CHENNAI PUNE JAIPUR LUDHIANA KOLKATA HYDERABAD".split()


def places():
    """Each different name once, with its category. Returns name -> category."""
    found = defaultdict(Counter)
    shown = {}
    for line in (RAW / "places.tsv").read_text(encoding="utf-8").split("\n")[1:]:
        _, name, *tags = (line.split("\t") + [""] * 7)[:7]
        categories = {KIND[f"{t}={v}"] for t, v in zip(TAGS, tags) if f"{t}={v}" in KIND}
        key = " ".join(words(name))
        if len(categories) == 1 and key:
            found[key][categories.pop()] += 1
            shown.setdefault(key, name)
    clear = {}
    for key, counts in found.items():
        (category, most), total = counts.most_common(1)[0], sum(counts.values())
        if most / total >= 0.7:  # "New Delhi" is a hotel, a shop and a school
            clear[shown[key]] = category
    return clear


def public_test():
    rows = {r["text"]: PUBLIC[r["category"]] for r in json.loads((RAW / "public_test.json").read_text(encoding="utf-8")) if r["category"] in PUBLIC}
    return list(rows.items())


def wrap(name, rng):
    """Writes a name the way banks do."""
    digits = lambda n: "".join(rng.choice("0123456789") for _ in range(n))
    person = f"{rng.choice(FIRST)}.{digits(3)}@{rng.choice(HANDLES)}"
    own = f"{''.join(words(name))[:18]}@{rng.choice(HANDLES)}"
    bank = rng.choice(BANKS)
    big = name.upper()
    return rng.choice(
        [
            name,
            big,
            f"UPI/DR/{digits(12)}/{big[:20]}/{bank}/{own}/Payment",
            f"UPI-{big[:25]}-{own}-{bank}0{digits(6)}-{digits(12)}-UPI",
            f"UPI/{digits(12)}/{name}/{person}/{bank}",
            f"POS {digits(6)}XXXXXX{digits(4)} {big} {rng.choice(CITIES)}",
            f"IMPS-{digits(12)}-{name}-{bank}",
            f"Paid to {name}",
        ]
    )


def people(count, rng):
    return [f"{rng.choice(FIRST)} {rng.choice(LAST)}".title() for _ in range(count)]


def typed():
    """The brands and phrases from labels.py, as (text, category)."""
    return [(x, c) for table in (BRANDS, PHRASES) for c, xs in table.items() for x in xs]
