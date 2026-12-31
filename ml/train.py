"""Trains the category model, tests it, and writes it to lib/categorizer/model.json.

    pip install -r ml/requirements.txt
    node ml/get-data.mjs
    python ml/train.py
"""
import base64
import json
import pathlib
import random
import time

import numpy as np
from scipy.sparse import csr_matrix
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score

from data import people, places, public_test, typed, wrap
from features import SIZE, features, words
from labels import BRANDS, CATEGORIES, PHRASES, RULES

HERE = pathlib.Path(__file__).parent
WANTED_PRECISION = 0.9  # a suggestion has to be right nine times out of ten
rng = random.Random(7)


def matrix(texts):
    rows, columns, values = [], [], []
    for i, text in enumerate(texts):
        for column, value in features(text).items():
            rows.append(i)
            columns.append(column)
            values.append(value)
    return csr_matrix((values, (rows, columns)), shape=(len(texts), SIZE))


# --- Three separate groups of names: to learn from, to choose settings with, and to test with once.
known = places()
names = sorted(known)
rng.shuffle(names)
tenth = len(names) // 10
test_names, choose_names, learn_names = names[:tenth], names[tenth : 2 * tenth], names[2 * tenth :]

texts = [wrap(n, rng) for n in learn_names]
labels = [known[n] for n in learn_names]
weights = [1.0] * len(texts)
for text, category in typed():
    for _ in range(6):  # there are few of these, and they are used often
        texts.append(wrap(text, rng))
        labels.append(category)
        weights.append(3.0)
# A payment to a person says nothing about what it was for.
strangers = [wrap(p, rng) for p in people(1500, rng)]
texts += strangers
labels += ["Other"] * len(strangers)
weights += [1.0] * len(strangers)

learn = matrix(texts)
choose_texts, choose_labels = [wrap(n, rng) for n in choose_names], np.array([known[n] for n in choose_names])
choose = matrix(choose_texts)

best = None
for c in (0.3, 1, 3):
    started = time.time()
    model = LogisticRegression(C=c, max_iter=500).fit(learn, labels, sample_weight=weights)
    right = (model.predict(choose) == choose_labels).mean()
    print(f"C={c}: {right:.1%} on the names for choosing, {time.time() - started:.0f} s")
    if best is None or right > best[0] + 0.002:  # a simpler model wins a tie
        best = (right, c, model)
_, chosen_c, model = best

# --- One byte per weight is enough, and makes the file eight times smaller.
order = [list(model.classes_).index(c) for c in CATEGORIES]
scale = np.abs(model.coef_).max() / 127
small = np.round(model.coef_[order] / scale).astype(np.int8)
bias = model.intercept_[order]


def predict(rows):
    scores = rows @ (small.T * scale) + bias
    scores = np.exp(scores - scores.max(axis=1, keepdims=True))
    scores /= scores.sum(axis=1, keepdims=True)
    return np.array(CATEGORIES)[scores.argmax(axis=1)], scores.max(axis=1)


guess, sure = predict(choose)
threshold = next(t for t in np.arange(0.3, 1, 0.01) if (guess == choose_labels)[sure >= t].mean() >= WANTED_PRECISION)
threshold = round(float(threshold), 2)


# --- The comparison: known names first, then telling words.
def by_rules(text):
    own = words(text)
    joined = f" {' '.join(own)} "
    for table in (BRANDS, PHRASES):
        for category, entries in table.items():
            if any(f" {' '.join(words(e))} " in joined for e in entries if words(e)):
                return category
    return next((category for category, tell in RULES.items() if any(w in tell for w in own)), None)


def judge(texts, truth):
    truth = np.array(truth)
    started = time.perf_counter()
    guess, sure = predict(matrix(texts))
    per_note = (time.perf_counter() - started) / len(texts) * 1000
    rules = np.array([by_rules(t) or "" for t in texts])
    speaks, ruled = sure >= threshold, rules != ""
    return {
        "notes": len(texts),
        "model": {
            "right": float((guess == truth).mean()),
            "macroF1": float(f1_score(truth, guess, average="macro", labels=sorted(set(truth)), zero_division=0)),
            "suggests": float(speaks.mean()),
            "rightWhenItSuggests": float((guess == truth)[speaks].mean()),
            "msPerNote": per_note,
        },
        "rules": {"right": float((rules == truth).mean()), "suggests": float(ruled.mean()), "rightWhenItSuggests": float((rules == truth)[ruled].mean())},
        "perCategory": {c: {"notes": int((truth == c).sum()), "found": float((guess == c)[truth == c].mean())} for c in CATEGORIES if (truth == c).any()},
    }


test_texts, test_labels = [wrap(n, rng) for n in test_names], [known[n] for n in test_names]
public = public_test()
results = {
    "learnedFrom": len(learn_names),
    "C": chosen_c,
    "threshold": threshold,
    "shops": judge(test_texts, test_labels),
    "public": judge([t for t, _ in public], [c for _, c in public]),
}
(HERE / "results.json").write_text(json.dumps(results, indent=1) + "\n", encoding="utf-8")

(HERE.parent / "lib" / "categorizer" / "model.json").write_text(
    json.dumps({"categories": CATEGORIES, "size": SIZE, "scale": float(scale), "threshold": threshold, "bias": [round(float(b), 5) for b in bias], "weights": base64.b64encode(small.tobytes()).decode()}) + "\n",
    encoding="utf-8",
)

# --- A few notes for the test that compares this with the TypeScript version, and a sample for Gemini.
check = ["UPI/DR/123456789012/SRI BALAJI MEDICALS/HDFC/sribalaji@ybl/Payment", "Haldiram's", "auto", "चाय", "", "Café Coffee Day", "UPI/RAHUL SHARMA/x", "Uber trip 24-12"] + test_texts[:40]
guess, sure = predict(matrix(check))
(HERE / "check.json").write_text(json.dumps([{"text": t, "category": str(g), "confidence": round(float(s), 4)} for t, g, s in zip(check, guess, sure)], ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

sample = []
for source, rows in (("shops", list(zip(test_texts, test_labels))), ("public", public)):
    rows = rng.sample(rows, 200)
    guess, sure = predict(matrix([t for t, _ in rows]))
    sample += [{"source": source, "text": t, "category": c, "model": str(g), "confidence": round(float(s), 4)} for (t, c), g, s in zip(rows, guess, sure)]
(HERE / "sample.json").write_text(json.dumps(sample, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

for name in ("shops", "public"):
    r = results[name]
    print(f"\n{name}: {r['notes']} notes")
    print(f"  model  {r['model']['right']:.1%} right. Suggests for {r['model']['suggests']:.0%}, and is right in {r['model']['rightWhenItSuggests']:.1%} of those")
    print(f"  rules  {r['rules']['right']:.1%} right. Suggest for {r['rules']['suggests']:.0%}, and are right in {r['rules']['rightWhenItSuggests']:.1%} of those")
print(f"\nC={chosen_c}, threshold {threshold}")
