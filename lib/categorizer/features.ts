// The same steps as ml/features.py, because the model only understands notes that
// were prepared like the ones it learned from. tests/unit/categorizer.test.ts compares them.

/** The wrapping that banks put around a name. It says how it was paid, not what for. */
const NOISE = new Set(
  "ach and at auto axis axisbank axl bank bharatpe by card co com cr credit credited debit debited dr ecs for from googlepay gpay hdfc hdfcbank ibl icici icicibank id idfc imps in ind india kotak limited llp ltd mandate mob nach neft no of okaxis okhdfcbank okicici oksbi on online p2a p2m p2p paid pay payment paytm phonepe pos private purchase pvt received ref rtgs sbi sbin sent the to tp tran transfer transferred txn upi utib utr via www ybl yes yesb".split(" ")
);

export function wordsOf(note: string) {
  const text = note
    .toLowerCase()
    .normalize("NFKD")
    .replace(/['’\u0300-\u036f]/g, "")
    .replace(/[^\s/@-]+@[^\s/-]+/g, " ");
  const found = (text.match(/[a-z]+/g) ?? []).filter((w) => w.length > 1);
  const telling = found.filter((w) => !NOISE.has(w));
  return telling.length ? telling : found.filter((w) => w === "auto");
}

function fnv(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/** Slot -> value, with a total length of 1. Empty when the note says nothing. */
export function featuresOf(words: string[], size: number) {
  const counts = new Map<number, number>();
  const add = (name: string) => {
    const h = fnv(name);
    counts.set(h % size, (counts.get(h % size) ?? 0) + (h >>> 31 ? 1 : -1));
  };
  words.forEach((w, i) => {
    add(`w ${w}`);
    if (i > 0) add(`b ${words[i - 1]} ${w}`);
    const padded = `<${w}>`;
    for (const n of [3, 4, 5]) for (let at = 0; at + n <= padded.length; at++) add(`c ${padded.slice(at, at + n)}`);
  });
  const length = Math.hypot(...counts.values());
  return length ? new Map([...counts].map(([slot, v]) => [slot, v / length])) : new Map<number, number>();
}
