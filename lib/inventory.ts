// Pure inventory helpers (no Firebase), so they can be unit tested.

export type Category = "canned" | "grain" | "baby" | "produce" | "hygiene" | "other";

export const CATEGORIES: Category[] = ["canned", "grain", "baby", "produce", "hygiene", "other"];

export type Item = {
  name: string;
  category: string;
  quantity: number;
  brand?: string;
};

export type StockItem = Item & { id: string };

// How many of each category a pantry wants on hand before it counts as "low"
export const LOW_AT: Record<string, number> = { baby: 10, canned: 20, grain: 15, produce: 10, hygiene: 10 };

// Firestore document id for an item, so "Black Beans" and "black beans" share one stock row
export function itemId(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, "-");
}

// Items below their category threshold, lowest first
export function getLowItems(stock: StockItem[]): StockItem[] {
  return stock
    .filter((i) => i.quantity < (LOW_AT[i.category] ?? 10))
    .sort((a, b) => a.quantity - b.quantity);
}

// Turns Gemini's reply into clean items: strips ```json fences, drops bad rows,
// fixes unknown categories and non-positive counts
export function parseItemsJson(text: string): Item[] {
  const clean = text.replace(/```json|```/g, "").trim();
  const data: unknown = JSON.parse(clean);
  if (!Array.isArray(data)) throw new Error("Expected a JSON array of items");
  return data
    .filter((row) => row && typeof row.name === "string" && row.name.trim() !== "")
    .map((row) => ({
      name: String(row.name).trim().toLowerCase(),
      brand: typeof row.brand === "string" ? row.brand.trim() : "",
      category: CATEGORIES.includes(row.category) ? row.category : "other",
      quantity: Number.isFinite(Number(row.quantity)) && Number(row.quantity) > 0 ? Math.round(Number(row.quantity)) : 1,
    }));
}

// Compact text version of the stock, used as grounding context for the model (RAG over live inventory)
export function formatStock(stock: StockItem[]): string {
  if (stock.length === 0) return "(no items in stock)";
  return [...stock]
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
    .map((i) => `- ${i.name}${i.brand ? ` (${i.brand})` : ""} | ${i.category} | qty ${i.quantity}`)
    .join("\n");
}

// Plain-text donation request for the items that are running low
export function draftDonationRequest(pantryName: string, low: StockItem[]): string {
  if (low.length === 0) return `${pantryName} is fully stocked right now. Thank you for your support!`;
  const lines = low.map((i) => `- ${i.name} (we have ${i.quantity}, need ${(LOW_AT[i.category] ?? 10) - i.quantity}+ more)`);
  return [
    `Hi neighbors! ${pantryName} is running low on a few items this week:`,
    ...lines,
    "Drop-offs are welcome during open hours. Thank you for helping us keep shelves full!",
  ].join("\n");
}
