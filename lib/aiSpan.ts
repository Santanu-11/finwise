/** One thing that happened while the AI worked: a call to a model, or a tool that ran. */
export type Span = {
  kind: "model" | "tool";
  name: string;
  /** Milliseconds after the start. */
  at: number;
  ms: number;
  /** Tokens in and out, only for a model. */
  input?: number;
  output?: number;
  /** Only when it went wrong: a status or a short reason, never a message that could quote the user. */
  error?: string;
};

/** The status that a service answered with, or the kind of error. */
export function shortReason(err: unknown) {
  const { status, name } = (err ?? {}) as { status?: unknown; name?: string };
  return typeof status === "number" ? String(status) : (name ?? "Error");
}
