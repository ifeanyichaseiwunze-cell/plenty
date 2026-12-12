// Security rules tests. Run with `npm run test:rules` (starts the Firestore emulator).
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc, increment } from "firebase/firestore";

const runRules = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
let env: RulesTestEnvironment;

describe.skipIf(!runRules)("firestore.rules", () => {
  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: "demo-plenty",
      firestore: { rules: readFileSync("firestore.rules", "utf8") },
    });
  });
  afterAll(async () => env?.cleanup());

  beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "pantries/p1"), { name: "Pantry", address: "Wylie, TX", code: "123456", ownerId: "admin" });
      await setDoc(doc(db, "pantries/p1/members/admin"), { role: "admin" });
      await setDoc(doc(db, "pantries/p1/members/vol"), { role: "volunteer" });
      await setDoc(doc(db, "pantries/p1/stock/rice"), { name: "rice", category: "grain", quantity: 10 });
    });
  });

  const as = (uid: string) => env.authenticatedContext(uid).firestore();

  it("lets a volunteer add stock", async () => {
    await assertSucceeds(setDoc(doc(as("vol"), "pantries/p1/stock/rice"), { quantity: increment(5) }, { merge: true }));
  });

  it("blocks a volunteer from lowering a count", async () => {
    await assertFails(setDoc(doc(as("vol"), "pantries/p1/stock/rice"), { quantity: increment(-5) }, { merge: true }));
  });

  it("blocks a volunteer from deleting stock", async () => {
    await assertFails(deleteDoc(doc(as("vol"), "pantries/p1/stock/rice")));
  });

  it("lets an admin hand items out and delete them", async () => {
    await assertSucceeds(setDoc(doc(as("admin"), "pantries/p1/stock/rice"), { quantity: increment(-5) }, { merge: true }));
    await assertSucceeds(deleteDoc(doc(as("admin"), "pantries/p1/stock/rice")));
  });

  it("never allows a negative count, even for admins", async () => {
    await assertFails(setDoc(doc(as("admin"), "pantries/p1/stock/rice"), { quantity: increment(-50) }, { merge: true }));
  });

  it("rejects stock with a made-up category", async () => {
    await assertFails(setDoc(doc(as("vol"), "pantries/p1/stock/gum"), { name: "gum", category: "candy", quantity: 3 }));
  });

  it("hides stock from people who are not members", async () => {
    await assertFails(getDoc(doc(as("stranger"), "pantries/p1/stock/rice")));
  });

  it("blocks a volunteer from making themself an admin", async () => {
    await assertFails(setDoc(doc(as("stranger"), "pantries/p1/members/stranger"), { role: "admin" }));
  });

  it("lets a new person join as a volunteer", async () => {
    await assertSucceeds(setDoc(doc(as("newbie"), "pantries/p1/members/newbie"), { role: "volunteer" }));
  });
});
