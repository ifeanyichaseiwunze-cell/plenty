import { getAgentModel, getModel, withRetry } from "./firebase";
import { formatStock, type StockItem } from "./inventory";
import { runAgentLoop, type ModelTurn } from "./tools";

// Translates a Spanish intake note to English. Uses the hybrid model, so it runs on-device when it can.
export async function translateIntake(text: string): Promise<string> {
  const prompt =
    "Translate this food pantry intake note from Spanish to English. Keep names, numbers and dietary needs exactly. " +
    "Reply with only the translation.\n\n" + text;
  const result = await withRetry(() => getModel().generateContent(prompt));
  return result.response.text().trim();
}

// Answers a volunteer's question using ONLY the pantry's live stock as context (RAG over inventory)
export async function askInventory(question: string, stock: StockItem[]): Promise<string> {
  const prompt =
    "Answer the volunteer's question using only the inventory below. If the inventory doesn't answer it, say you don't know.\n\n" +
    `Inventory:\n${formatStock(stock)}\n\nQuestion: ${question}`;
  const result = await withRetry(() => getModel().generateContent(prompt));
  return result.response.text().trim();
}

// Runs the planning agent: Gemini picks tools (check inventory, find low stock, draft a request) in a loop
export async function planDistribution(goal: string, pantryName: string, stock: StockItem[]) {
  const chat = getAgentModel().startChat();
  const send = async (message: string | { name: string; response: Record<string, unknown> }[]): Promise<ModelTurn> => {
    const payload = typeof message === "string" ? message : message.map((m) => ({ functionResponse: m }));
    const result = await withRetry(() => chat.sendMessage(payload));
    const calls = result.response.functionCalls() ?? [];
    return {
      functionCalls: calls.map((c) => ({ name: c.name, args: (c.args ?? {}) as Record<string, unknown> })),
      text: calls.length === 0 ? result.response.text() : undefined,
    };
  };
  return runAgentLoop(goal, { pantryName, stock }, send);
}
