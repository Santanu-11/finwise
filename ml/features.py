"""Turns a note into numbers. lib/categorizer/features.ts does exactly the same, and a test compares the two."""
import re
import unicodedata
from collections import Counter
from math import sqrt

SIZE = 1 << 14

# The wrapping that banks put around a name. It says how it was paid, not what for.
NOISE = set(
    "upi neft imps rtgs ach nach ecs pos p2a p2m p2p dr cr tp ref no txn utr id mob tran payment paid pay to for at via from by on of in the and transfer transferred "
    "sent received debit credit debited credited auto mandate card purchase online india ind pvt ltd limited private llp co com www bank "
    "hdfc icici sbi sbin axis kotak yes yesb idfc utib hdfcbank icicibank axisbank okaxis okhdfcbank okicici oksbi ybl ibl axl paytm phonepe gpay googlepay bharatpe".split()
)
KEEP_IF_ALONE = {"auto"}


def words(text):
    text = unicodedata.normalize("NFKD", text.lower())  # é becomes e and an accent, which isn't a letter
    text = re.sub(r"['’\u0300-\u036f]", "", text)
    text = re.sub(r"[^\s/@-]+@[^\s/-]+", " ", text)  # UPI addresses, but not the name in front of them
    found = [w for w in re.findall(r"[a-z]+", text) if len(w) > 1]
    return [w for w in found if w not in NOISE] or [w for w in found if w in KEEP_IF_ALONE]


def fnv(text):
    """FNV-1a. Python's own hash() differs in every run."""
    h = 0x811C9DC5
    for byte in text.encode("ascii"):
        h = ((h ^ byte) * 0x01000193) & 0xFFFFFFFF
    return h


def features(text):
    """Whole words, pairs of words, and pieces of 3 to 5 letters, so “medicals” still helps with “medicose”."""
    ws = words(text)
    names = [f"w {w}" for w in ws] + [f"b {a} {b}" for a, b in zip(ws, ws[1:])]
    for w in ws:
        padded = f"<{w}>"
        names += [f"c {padded[i:i + n]}" for n in (3, 4, 5) for i in range(len(padded) - n + 1)]
    counts = Counter()
    for name in names:
        h = fnv(name)
        # The sign lets two names in the same slot cancel out instead of adding up.
        counts[h % SIZE] += 1 if h >> 31 else -1
    length = sqrt(sum(v * v for v in counts.values()))
    return {i: v / length for i, v in counts.items() if v} if length else {}
