import model from "./model.json";
import { featuresOf, wordsOf } from "./features";

const weights = new Int8Array(Buffer.from(model.weights, "base64"));

/** The most likely category of a note, and how sure the model is. Null when the note has no words it can read. */
export function predict(note: string) {
  const features = featuresOf(wordsOf(note), model.size);
  if (features.size === 0) return null;
  const scores = model.categories.map((_, c) => {
    let score = model.bias[c];
    for (const [slot, value] of features) score += weights[c * model.size + slot] * model.scale * value;
    return score;
  });
  const top = Math.max(...scores);
  const total = scores.reduce((sum, s) => sum + Math.exp(s - top), 0);
  return { category: model.categories[scores.indexOf(top)], confidence: 1 / total };
}

export type Suggestion = { category: string; from: "you" | "model" };

/**
 * Suggests a category for each note, or null when it isn't sure enough. What the
 * user chose for the same name before always wins: only they know that the
 * campus store sells them snacks and not books.
 */
export function suggestCategories(notes: string[], earlier: { note: string; category: string }[]): (Suggestion | null)[] {
  const key = (note: string) => wordsOf(note).join(" ");
  const own = new Map<string, string>();
  // The newest expense comes first, and the first one counts.
  for (const e of earlier) if (key(e.note) && !own.has(key(e.note))) own.set(key(e.note), e.category);

  return notes.map((note) => {
    const chosen = own.get(key(note));
    if (chosen) return { category: chosen, from: "you" };
    const guess = predict(note);
    return guess && guess.confidence >= model.threshold ? { category: guess.category, from: "model" } : null;
  });
}
