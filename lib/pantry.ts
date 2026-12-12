import { signInAnonymously } from "firebase/auth";
import {
  collection, addDoc, serverTimestamp, query, where, getDocs, getDoc, doc, setDoc, increment, deleteDoc,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { itemId, type Item, type StockItem } from "./inventory";

export type Role = "admin" | "volunteer";
export type Pantry = { id: string; name: string; address: string; code: string; role: Role };

function makeCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

async function signIn(): Promise<string> {
  const cred = auth.currentUser ? { user: auth.currentUser } : await signInAnonymously(auth);
  return cred.user.uid;
}

// Creates a pantry; whoever creates it becomes its admin
export async function createPantry(name: string, address: string): Promise<Pantry> {
  const uid = await signIn();
  const code = makeCode();
  const ref = await addDoc(collection(db, "pantries"), { name, address, code, ownerId: uid, createdAt: serverTimestamp() });
  await setDoc(doc(db, "pantries", ref.id, "members", uid), { role: "admin", joinedAt: serverTimestamp() });
  return { id: ref.id, name, address, code, role: "admin" };
}

// Joins a pantry by its 6-digit code as a volunteer (keeps an existing admin role)
export async function joinPantry(code: string): Promise<Pantry | null> {
  const uid = await signIn();
  const snap = await getDocs(query(collection(db, "pantries"), where("code", "==", code.trim())));
  if (snap.empty) return null;
  const p = snap.docs[0];
  const memberRef = doc(db, "pantries", p.id, "members", uid);
  const existing = await getDoc(memberRef);
  const role: Role = existing.exists() ? (existing.data().role as Role) : "volunteer";
  if (!existing.exists()) await setDoc(memberRef, { role, joinedAt: serverTimestamp() });
  const d = p.data();
  return { id: p.id, name: d.name, address: d.address, code: d.code, role };
}

// Adds donated items. increment() is atomic, so two volunteers logging at once never overwrite each other.
export async function addItems(pantryId: string, items: Item[]) {
  for (const item of items) {
    await setDoc(
      doc(db, "pantries", pantryId, "stock", itemId(item.name)),
      {
        name: item.name.toLowerCase(),
        category: item.category,
        quantity: increment(item.quantity),
        brand: item.brand ?? "",
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  }
}

// Hands items out on distribution day (atomic decrement). Security rules block going below zero.
export async function giveOut(pantryId: string, id: string, amount: number) {
  await setDoc(doc(db, "pantries", pantryId, "stock", id), { quantity: increment(-amount), updatedAt: serverTimestamp() }, { merge: true });
}

// Removes an item entirely. Only admins are allowed to do this (see firestore.rules).
export async function deleteItem(pantryId: string, id: string) {
  await deleteDoc(doc(db, "pantries", pantryId, "stock", id));
}

export async function getStock(pantryId: string): Promise<StockItem[]> {
  const snap = await getDocs(collection(db, "pantries", pantryId, "stock"));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Item) }));
}
