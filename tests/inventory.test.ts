import { describe, it, expect } from "vitest";
import { draftDonationRequest, formatStock, getLowItems, itemId, parseItemsJson, type StockItem } from "../lib/inventory";

const stock: StockItem[] = [
  { id: "rice", name: "rice", category: "grain", quantity: 40 },
  { id: "diapers", name: "diapers", category: "baby", quantity: 3 },
  { id: "black-beans", name: "black beans", category: "canned", quantity: 12 },
];

describe("itemId", () => {
  it("normalizes names so the same item shares one stock row", () => {
    expect(itemId("  Black   Beans ")).toBe("black-beans");
  });
});

describe("getLowItems", () => {
  it("returns only items under their category threshold, lowest first", () => {
    expect(getLowItems(stock).map((i) => i.id)).toEqual(["diapers", "black-beans"]);
  });
});

describe("parseItemsJson", () => {
  it("strips code fences and cleans every row", () => {
    const text = '```json\n[{"name":" Black Beans ","brand":"Goya","category":"canned","quantity":6},' +
      '{"name":"soap","category":"cleaning","quantity":0},{"brand":"no name"}]\n```';
    expect(parseItemsJson(text)).toEqual([
      { name: "black beans", brand: "Goya", category: "canned", quantity: 6 },
      { name: "soap", brand: "", category: "other", quantity: 1 },
    ]);
  });

  it("returns an empty list when nothing is in the photo", () => {
    expect(parseItemsJson("[]")).toEqual([]);
  });

  it("throws when the model does not return an array", () => {
    expect(() => parseItemsJson('{"name":"rice"}')).toThrow();
  });
});

describe("formatStock", () => {
  it("lists items grouped by category for the model's context", () => {
    expect(formatStock(stock).split("\n")[0]).toBe("- diapers | baby | qty 3");
    expect(formatStock([])).toBe("(no items in stock)");
  });
});

describe("draftDonationRequest", () => {
  it("asks only for low items, with how many more are needed", () => {
    const msg = draftDonationRequest("Amazing Grace Pantry", getLowItems(stock));
    expect(msg).toContain("diapers (we have 3, need 7+ more)");
    expect(msg).not.toContain("rice");
  });
});
