// The tools the planning agent can call. Kept pure so the agent loop can be tested without Firebase or Gemini.
import { draftDonationRequest, getLowItems, type StockItem } from "./inventory";

export type ToolName = "check_inventory" | "find_low_stock" | "draft_donation_request";

export type ToolContext = {
  pantryName: string;
  stock: StockItem[];
};

// Descriptions the model sees when it decides which tool to call
export const TOOL_DESCRIPTIONS: Record<ToolName, string> = {
  check_inventory: "Look up how many of an item (or a whole category) the pantry has right now.",
  find_low_stock: "List every item that is below its restock threshold, lowest first.",
  draft_donation_request: "Write a short message asking donors for the items that are running low.",
};

// Runs one tool call and returns a JSON-safe result for the model
export function runTool(name: string, args: Record<string, unknown>, ctx: ToolContext): Record<string, unknown> {
  switch (name) {
    case "check_inventory": {
      const query = String(args.query ?? "").trim().toLowerCase();
      const matches = ctx.stock.filter((i) => i.name.includes(query) || i.category === query);
      return { query, matches: matches.map(({ name, category, quantity }) => ({ name, category, quantity })) };
    }
    case "find_low_stock": {
      const low = getLowItems(ctx.stock);
      return { low: low.map(({ name, category, quantity }) => ({ name, category, quantity })) };
    }
    case "draft_donation_request": {
      return { message: draftDonationRequest(ctx.pantryName, getLowItems(ctx.stock)) };
    }
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

// Minimal shape of one model turn: either tool calls to run, or final text
export type ModelTurn = {
  functionCalls?: { name: string; args: Record<string, unknown> }[];
  text?: string;
};

// The agent loop: ask the model, run any tools it picks, send results back, repeat until it answers.
// `send` hides the Gemini chat so this loop can be unit tested with a fake model.
export async function runAgentLoop(
  goal: string,
  ctx: ToolContext,
  send: (message: string | { name: string; response: Record<string, unknown> }[]) => Promise<ModelTurn>,
  maxSteps = 5,
): Promise<{ answer: string; steps: { tool: string; args: Record<string, unknown> }[] }> {
  const steps: { tool: string; args: Record<string, unknown> }[] = [];
  let turn = await send(goal);
  for (let i = 0; i < maxSteps; i++) {
    const calls = turn.functionCalls ?? [];
    if (calls.length === 0) return { answer: turn.text ?? "", steps };
    const results = calls.map((c) => {
      steps.push({ tool: c.name, args: c.args });
      return { name: c.name, response: runTool(c.name, c.args, ctx) };
    });
    turn = await send(results);
  }
  return { answer: turn.text ?? "Stopped after too many steps.", steps };
}
