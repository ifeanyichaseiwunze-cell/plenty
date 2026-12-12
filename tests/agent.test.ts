import { describe, it, expect } from "vitest";
import { runAgentLoop, runTool, type ModelTurn } from "../lib/tools";
import type { StockItem } from "../lib/inventory";

const ctx = {
  pantryName: "Amazing Grace Pantry",
  stock: [
    { id: "rice", name: "rice", category: "grain", quantity: 40 },
    { id: "formula", name: "baby formula", category: "baby", quantity: 2 },
  ] as StockItem[],
};

describe("runTool", () => {
  it("check_inventory finds items by name or category", () => {
    expect(runTool("check_inventory", { query: "baby" }, ctx)).toEqual({
      query: "baby",
      matches: [{ name: "baby formula", category: "baby", quantity: 2 }],
    });
  });

  it("find_low_stock lists only low items", () => {
    expect(runTool("find_low_stock", {}, ctx)).toEqual({ low: [{ name: "baby formula", category: "baby", quantity: 2 }] });
  });

  it("returns an error for an unknown tool instead of crashing", () => {
    expect(runTool("delete_everything", {}, ctx)).toEqual({ error: "Unknown tool: delete_everything" });
  });
});

describe("runAgentLoop", () => {
  it("runs the tools the model picks, sends results back, and returns its final answer", async () => {
    const sent: unknown[] = [];
    const turns: ModelTurn[] = [
      { functionCalls: [{ name: "find_low_stock", args: {} }] },
      { functionCalls: [{ name: "draft_donation_request", args: {} }] },
      { text: "Ask donors for baby formula before Saturday." },
    ];
    const fakeModel = async (msg: unknown) => {
      sent.push(msg);
      return turns.shift()!;
    };
    const result = await runAgentLoop("Plan Saturday's distribution", ctx, fakeModel);
    expect(result.answer).toBe("Ask donors for baby formula before Saturday.");
    expect(result.steps.map((s) => s.tool)).toEqual(["find_low_stock", "draft_donation_request"]);
    expect(sent[1]).toEqual([{ name: "find_low_stock", response: { low: [{ name: "baby formula", category: "baby", quantity: 2 }] } }]);
  });

  it("stops after the step limit if the model keeps calling tools", async () => {
    const loopForever = async () => ({ functionCalls: [{ name: "find_low_stock", args: {} }] });
    const result = await runAgentLoop("loop", ctx, loopForever, 3);
    expect(result.steps).toHaveLength(3);
    expect(result.answer).toBe("Stopped after too many steps.");
  });
});
