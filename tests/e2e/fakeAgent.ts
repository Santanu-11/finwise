// Plays Gemini for the Ask page. Like the real one, it refuses tool results when
// the signature that came with the tool call isn't sent back unchanged.
type Part = { text?: string; thoughtSignature?: string; functionCall?: { id: string; name: string; args: object }; functionResponse?: { id: string; name: string; response: Record<string, never> } };
type Request = { contents: { role: string; parts: Part[] }[]; toolConfig?: { functionCallingConfig?: { mode?: string } } };

const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const call = (name: string, args: object) => ({ name, args });

/** What to answer: tool calls, a text, or null for a request that Gemini would refuse. */
function decide(body: Request, model: string): { calls?: ReturnType<typeof call>[]; text?: string } | null {
  const last = body.contents.at(-1)!;
  const question = body.contents.findLast((c) => c.parts.some((p) => p.text && c.role === "user" && !p.text.startsWith("These amounts")))!.parts[0].text!;
  const results = last.parts.flatMap((p) => (p.functionResponse ? [p.functionResponse] : []));
  if (results.length) {
    const asked = body.contents.at(-2)!;
    const calls = asked.parts.filter((p) => p.functionCall);
    if (calls[0]?.thoughtSignature !== `signed by ${model}`) return null;
    if (calls.map((p) => p.functionCall!.id).join() !== results.map((r) => r.id).join()) return null;
  }
  const r = results[0]?.response as Record<string, number & string & { note: string }[]> | undefined;

  if (question.includes("loop")) return body.toolConfig?.functionCallingConfig?.mode === "NONE" ? { text: "That's all I found." } : { calls: [call("savings_goals", {})] };
  if (question.includes("invent")) return { text: "You spent **₹99,999**." };
  if (question.includes("earlier")) return { text: `I can see ${body.contents.length - 1} earlier messages. ${question}` };
  if (question.includes("link")) return { text: "See [this](https://evil.example/?q=1) ![x](https://evil.example/x.png) <img src=x>" };
  if (question.includes("coffee")) {
    return r ? { text: "It's ready. Press the button to add it." } : { calls: [call("add_expense", { category: "food", amount: 250, note: "Coffee" }), call("set_budget", { category: "Food", amount: 5000 })] };
  }
  if (question.includes("everyone")) {
    // Asking for somebody else is refused, so it tries again the normal way.
    if (r?.error) return { calls: [call("find_expenses", { from: "2000-01-01", to: "2100-01-01" })] };
    return r
      ? { text: `I found ${r.count} expense, ${money(r.total)} in total.` }
      : { calls: [call("find_expenses", { from: "2000-01-01", to: "2100-01-01", userId: "all", email: "%" })] };
  }
  return r ? { text: `You spent **${money(r.spent)}**.\n\n- Food is the largest` } : { calls: [call("month_summary", { month: "2026-11" })] };
}

/** The reply as a stream of server-sent events, or null when the request isn't valid. */
export function agentReply(body: Request, model: string) {
  const answer = decide(body, model);
  if (!answer) return null;
  const chunks: Part[][] = answer.calls
    ? [answer.calls.map((c, i) => ({ functionCall: { id: `c${body.contents.length}-${i}`, ...c }, ...(i === 0 ? { thoughtSignature: `signed by ${model}` } : {}) }))]
    : answer.text!.match(/[\s\S]{1,12}/g)!.map((text) => [{ text }]);
  return chunks.map((parts, i) => ({
    candidates: [{ content: { role: "model", parts }, ...(i === chunks.length - 1 ? { finishReason: "STOP" } : {}) }],
    usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 20 + i },
  }));
}
