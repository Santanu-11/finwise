import { FunctionCallingConfigMode, GoogleGenAI, type Content, type Part } from "@google/genai";
import type { Model } from "./types";

/** Gemini as a model for the agent. */
export const geminiModel = (name: string, timeoutMs: number): Model => ({
  name,
  timeoutMs,
  start(system, messages, tools) {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const contents: Content[] = messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] }));

    return {
      async *step(results, mayCallTools, signal, remark) {
        const answers: Content[] = results.length
          ? [{ role: "user", parts: results.map((r) => ({ functionResponse: { id: r.id, name: r.name, response: r.response } })) }]
          : [];
        if (remark) answers.push({ role: "user", parts: [{ text: remark }] });
        const stream = await ai.models.generateContentStream({
          model: name,
          contents: [...contents, ...answers],
          config: {
            systemInstruction: system,
            temperature: 0.2,
            ...(tools.length
              ? {
                  tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters })) }],
                  toolConfig: { functionCallingConfig: { mode: mayCallTools ? FunctionCallingConfigMode.AUTO : FunctionCallingConfigMode.NONE } },
                }
              : {}),
            abortSignal: signal,
          },
        });

        // Kept exactly as received: Gemini refuses a tool result when the
        // signature that came with the call isn't sent back.
        const parts: Part[] = [];
        let usage;
        for await (const chunk of stream) {
          usage = chunk.usageMetadata ?? usage;
          for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
            parts.push(part);
            if (part.functionCall?.name) yield { type: "call", call: { id: part.functionCall.id, name: part.functionCall.name, args: part.functionCall.args } };
            else if (part.text && !part.thought) yield { type: "text", text: part.text };
          }
        }
        // Only now, so a step that failed can be tried again.
        contents.push(...answers);
        if (parts.length) contents.push({ role: "model", parts });
        if (usage) yield { type: "usage", usage: { input: usage.promptTokenCount ?? 0, output: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0) } };
      },
    };
  },
});
