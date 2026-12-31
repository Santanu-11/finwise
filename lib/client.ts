import { signOut } from "next-auth/react";

const UNREACHABLE = "Can't reach the server. Check your connection and try again.";

/** An answer other than "it worked". The message can be shown to the user. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

/** Somebody else changed it first, so what is on the screen is old. */
export const isOutdated = (err: unknown) => err instanceof ApiError && err.status === 409;

/**
 * Gives the same id for as long as the content is the same. When a request is
 * sent again after a lost connection, the server knows that it had it already.
 */
export function requestIds() {
  let last = { content: "", id: "" };
  return {
    of(content: unknown) {
      const text = JSON.stringify(content);
      if (text !== last.content) last = { content: text, id: newId() };
      return last.id;
    },
    /** After it worked: the same content again is meant as something new. */
    done: () => void (last = { content: "", id: "" }),
  };
}

/** crypto.randomUUID only exists on https and localhost, and a phone in the same network uses neither. */
export function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + x.toString(16).padStart(2, "0")).join("");
}

/** Calls our API. Always throws an Error with a message that can be shown to the user. */
export async function request<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      ...(body === undefined
        ? {}
        : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error(UNREACHABLE);
  }
  const json = await res.json().catch(() => null);
  if (res.status === 401) void signOut({ callbackUrl: "/signin?error=SessionExpired" });
  if (!res.ok || json === null) throw new ApiError(json?.error ?? "Something went wrong. Please try again.", res.status);
  return json as T;
}

/** Calls an API that answers line by line, and hands over each line as it arrives. */
export async function requestStream<T>(url: string, body: unknown, signal: AbortSignal, onLine: (line: T) => void) {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new Error(UNREACHABLE);
  }
  if (!res.ok || !res.body) {
    if (res.status === 401) void signOut({ callbackUrl: "/signin?error=SessionExpired" });
    throw new Error((await res.json().catch(() => null))?.error ?? "Something went wrong. Please try again.");
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    const lines = (rest + (value ?? "")).split("\n");
    rest = done ? "" : lines.pop()!;
    for (const line of lines) if (line) onLine(JSON.parse(line) as T);
    if (done) return;
  }
}

export const messageOf = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong. Please try again.";
