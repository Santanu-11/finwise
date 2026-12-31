import type { Currency } from "../currency";
import type { BudgetPlan, Expense, Goal } from "../types";
import type { Action } from "./actions";

/** One user's own data. The model never sees or chooses whose it is. */
export interface FinanceData {
  /** Both days included. */
  expenses(from: string, to: string): Promise<Expense[]>;
  plan(): Promise<BudgetPlan>;
  goals(): Promise<Goal[]>;
}

export type ToolContext = { data: FinanceData; today: string; currency: Currency };

/** A figure behind an answer, ready to show. */
export type Fact = { label: string; value: string };

/** A change the agent prepared. Only the user can carry it out. */
export type Proposal = { title: string; details: Fact[]; button: string; done: string; action: Action };

export type ToolOutput = {
  /** What the model gets to read. */
  result: Record<string, unknown>;
  /** What the user sees under "How I worked this out". */
  facts: Fact[];
  proposal?: Proposal;
};

export type ToolCall = { id?: string; name: string; args: unknown };
export type ToolResult = ToolCall & { response: Record<string, unknown> };
export type Message = { role: "user" | "model"; text: string };
export type Usage = { input: number; output: number };
export type ToolSpec = { name: string; description: string; parameters: unknown };

export type ModelEvent = { type: "text"; text: string } | { type: "call"; call: ToolCall } | { type: "usage"; usage: Usage };

/** One question being answered. It remembers what the model said between steps. */
export interface ModelSession {
  /** `remark` is for the model only, such as a mistake it has to correct. */
  step(results: ToolResult[], mayCallTools: boolean, signal: AbortSignal, remark?: string): AsyncIterable<ModelEvent>;
}
/** Anything that can call tools: Gemini, a second provider, or a script in a test. */
export interface Model {
  name: string;
  timeoutMs: number;
  start(system: string, messages: Message[], tools: ToolSpec[]): ModelSession;
}

/** What happens while a question is answered, in order. Sent to the browser line by line. */
export type AgentEvent =
  | { type: "tool"; id: number; label: string }
  /** `retried` when the model asked for something impossible and gets to correct it. */
  | { type: "tool_done"; id: number; ok: boolean; retried?: boolean; facts: Fact[]; ms: number }
  | { type: "proposal"; proposal: Proposal }
  /** Text of a later step replaces that of an earlier one. */
  | { type: "text"; step: number; text: string }
  /** The model failed and another one starts over. */
  | { type: "restart" }
  | { type: "done"; stats: AgentStats }
  | { type: "error"; message: string };

export type AgentStats = {
  model: string;
  steps: number;
  tools: string[];
  usage: Usage;
  ms: number;
  /** How often the model had to write its answer again. */
  corrections: number;
  /** Amounts in the answer that no tool returned. */
  unsupported: string[];
};
