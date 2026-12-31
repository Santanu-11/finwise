import type { Model, ModelEvent } from "../lib/agent/types";

/** The quota for today is used up. Everything so far is saved. */
export class DailyLimit extends Error {}
/** The model can't be reached at all, so there is no point in going on. */
export class Unusable extends Error {}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const TRIES = 6;
const CALL_TIMEOUT_MS = 90_000;

/** Lets everybody who waits for it through at an even speed. */
export function paceOf(perMinute: number, second = 1000) {
  let next = 0;
  return async () => {
    const at = Math.max(Date.now(), next);
    next = at + (60 / perMinute) * second;
    await sleep(at - Date.now());
  };
}

type Options = {
  turn: () => Promise<void>;
  log?: (text: string) => void;
  /** Shorter pauses for tests. */
  second?: number;
};

/**
 * Keeps a model within its requests per minute, and tries again when it is busy.
 * The app would switch to the backup model instead, but a score has to belong to
 * one model.
 */
export function patient(model: Model, { turn, log = () => {}, second = 1000 }: Options): Model & { busyMs: () => number } {
  let busy = 0;

  return {
    ...model,
    timeoutMs: 60 * 60_000, // the pauses don't count
    /** How long the model has worked in total, without the pauses. */
    busyMs: () => busy,
    start(system, messages, tools) {
      const session = model.start(system, messages, tools);
      return {
        async *step(results, mayCallTools, _, remark) {
          for (let attempt = 1; ; attempt++) {
            await turn();
            const started = Date.now();
            try {
              const events: ModelEvent[] = [];
              for await (const e of session.step(results, mayCallTools, AbortSignal.timeout(CALL_TIMEOUT_MS), remark)) events.push(e);
              busy += Date.now() - started;
              return yield* events;
            } catch (err) {
              const { status = 0, message = "" } = err as { status?: number; message?: string };
              if (status === 429 && /per_?day/i.test(message)) throw new DailyLimit();
              if (status >= 400 && status < 500 && status !== 429 && status !== 408) throw new Unusable(message);
              if (attempt === TRIES) throw new Unusable(`No answer after ${TRIES} tries. ${message}`);
              // Google says how long to wait. Otherwise wait longer each time.
              const asked = Number(/"retryDelay":\s*"([\d.]+)s"/.exec(message.replaceAll('\\"', '"'))?.[1]);
              const seconds = asked ? Math.ceil(asked) + 1 : 5 * 2 ** (attempt - 1);
              log(`${status === 429 ? "Too many requests" : "The model is busy"}, waiting ${seconds} seconds`);
              await sleep(seconds * second);
            }
          }
        },
      };
    },
  };
}
