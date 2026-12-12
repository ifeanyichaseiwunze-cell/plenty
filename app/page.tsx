"use client";
import { useCallback, useEffect, useState } from "react";
import { snapAndTag } from "@/lib/snap";
import { addItems, createPantry, deleteItem, getStock, giveOut, joinPantry, type Pantry } from "@/lib/pantry";
import { askInventory, planDistribution, translateIntake } from "@/lib/assistant";
import { CATEGORIES, getLowItems, type Item, type StockItem } from "@/lib/inventory";

type Tab = "snap" | "stock" | "ask" | "plan" | "translate";
const TABS: { id: Tab; label: string }[] = [
  { id: "snap", label: "📷 Snap" },
  { id: "stock", label: "📦 Stock" },
  { id: "ask", label: "💬 Ask" },
  { id: "plan", label: "🗓️ Plan" },
  { id: "translate", label: "🌎 Translate" },
];

const btn = "border rounded px-3 py-2 disabled:opacity-50";
const input = "border rounded p-2";

export default function Home() {
  const [pantry, setPantry] = useState<Pantry | null>(null);
  const [tab, setTab] = useState<Tab>("snap");
  const [stock, setStock] = useState<StockItem[]>([]);

  // Remember the pantry between visits (storage can be blocked, so it's wrapped in try/catch)
  useEffect(() => {
    try {
      const saved = localStorage.getItem("pantry");
      if (saved) setPantry(JSON.parse(saved));
    } catch {}
  }, []);

  const refresh = useCallback(async () => {
    if (pantry) setStock(await getStock(pantry.id));
  }, [pantry]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  function enter(p: Pantry) {
    setPantry(p);
    try {
      localStorage.setItem("pantry", JSON.stringify(p));
    } catch {}
  }

  if (!pantry) return <JoinScreen onEnter={enter} />;

  return (
    <main className="p-6 max-w-3xl mx-auto space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{pantry.name}</h1>
        <span className="text-sm text-gray-500">
          {pantry.role} · code {pantry.code}
        </span>
      </header>
      <nav className="flex gap-2 flex-wrap">
        {TABS.map((t) => (
          <button key={t.id} className={`${btn} ${tab === t.id ? "bg-black text-white" : ""}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      {tab === "snap" && <SnapTab pantryId={pantry.id} onSaved={refresh} />}
      {tab === "stock" && <StockTab pantry={pantry} stock={stock} onChange={refresh} />}
      {tab === "ask" && <AskTab stock={stock} />}
      {tab === "plan" && <PlanTab pantryName={pantry.name} stock={stock} />}
      {tab === "translate" && <TranslateTab />}
    </main>
  );
}

function JoinScreen({ onEnter }: { onEnter: (p: Pantry) => void }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState("");

  async function join() {
    const p = await joinPantry(code);
    if (p) onEnter(p);
    else setMessage("No pantry with that code.");
  }

  async function create() {
    if (!name.trim()) return setMessage("Give your pantry a name.");
    onEnter(await createPantry(name.trim(), address.trim()));
  }

  return (
    <main className="p-6 max-w-md mx-auto space-y-6">
      <h1 className="text-3xl font-bold">Plenty</h1>
      <section className="space-y-2">
        <h2 className="font-semibold">Join your pantry</h2>
        <input className={input} placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className={`${btn} ml-2`} onClick={join}>Join</button>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Or start a new pantry</h2>
        <input className={`${input} w-full`} placeholder="Pantry name" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={`${input} w-full`} placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
        <button className={btn} onClick={create}>Create pantry</button>
      </section>
      {message && <p className="text-red-500">{message}</p>}
    </main>
  );
}

function SnapTab({ pantryId, onSaved }: { pantryId: string; onSaved: () => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const photo = e.target.files?.[0];
    if (!photo) return;
    setLoading(true);
    setMessage("");
    try {
      setItems(await snapAndTag(photo));
    } catch (err) {
      setMessage("Couldn't read that photo: " + String(err));
    }
    setLoading(false);
  }

  function updateItem(i: number, field: keyof Item, value: string) {
    const copy = [...items];
    copy[i] = { ...copy[i], [field]: field === "quantity" ? Number(value) : value };
    setItems(copy);
  }

  async function save() {
    await addItems(pantryId, items);
    setItems([]);
    setMessage("Added to stock!");
    onSaved();
  }

  return (
    <section className="space-y-3">
      <p>Snap a photo of a donation. Check the list, fix anything, then save.</p>
      <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} />
      {loading && <p>Looking at the photo...</p>}
      {message && <p>{message}</p>}
      {items.map((item, i) => (
        <div key={i} className="flex gap-2">
          <input className={`${input} w-16`} type="number" value={item.quantity} onChange={(e) => updateItem(i, "quantity", e.target.value)} />
          <input className={input} value={item.name} onChange={(e) => updateItem(i, "name", e.target.value)} />
          <input className={input} value={item.brand ?? ""} onChange={(e) => updateItem(i, "brand", e.target.value)} />
          <select className={input} value={item.category} onChange={(e) => updateItem(i, "category", e.target.value)}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <button onClick={() => setItems(items.filter((_, j) => j !== i))}>❌</button>
        </div>
      ))}
      {items.length > 0 && <button className={btn} onClick={save}>Add to stock</button>}
    </section>
  );
}

function StockTab({ pantry, stock, onChange }: { pantry: Pantry; stock: StockItem[]; onChange: () => void }) {
  const low = new Set(getLowItems(stock).map((i) => i.id));
  const isAdmin = pantry.role === "admin";
  const sorted = [...stock].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

  return (
    <section>
      <table className="w-full text-left">
        <thead>
          <tr><th>Item</th><th>Category</th><th>Qty</th>{isAdmin && <th />}</tr>
        </thead>
        <tbody>
          {sorted.map((i) => (
            <tr key={i.id} className={low.has(i.id) ? "text-red-600" : ""}>
              <td>{i.name}{i.brand ? ` (${i.brand})` : ""}{low.has(i.id) && " · low"}</td>
              <td>{i.category}</td>
              <td>{i.quantity}</td>
              {isAdmin && (
                <td className="space-x-2">
                  <button onClick={async () => { await giveOut(pantry.id, i.id, 1); onChange(); }} disabled={i.quantity < 1}>−1</button>
                  <button onClick={async () => { await deleteItem(pantry.id, i.id); onChange(); }}>Remove</button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {stock.length === 0 && <p>No stock yet. Snap a donation to start.</p>}
    </section>
  );
}

function AskTab({ stock }: { stock: StockItem[] }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);

  async function ask() {
    setLoading(true);
    setAnswer(await askInventory(question, stock).catch((e) => "Error: " + String(e)));
    setLoading(false);
  }

  return (
    <section className="space-y-3">
      <p>Ask about what&apos;s on the shelves. Answers come only from your live stock.</p>
      <input className={`${input} w-full`} placeholder="Do we have anything gluten-free?" value={question} onChange={(e) => setQuestion(e.target.value)} />
      <button className={btn} onClick={ask} disabled={loading || !question.trim()}>Ask</button>
      {loading && <p>Thinking...</p>}
      {answer && <p className="whitespace-pre-wrap">{answer}</p>}
    </section>
  );
}

function PlanTab({ pantryName, stock }: { pantryName: string; stock: StockItem[] }) {
  const [goal, setGoal] = useState("Plan this Saturday's distribution and tell me what to ask donors for.");
  const [result, setResult] = useState<{ answer: string; steps: { tool: string }[] } | null>(null);
  const [loading, setLoading] = useState(false);

  async function plan() {
    setLoading(true);
    setResult(await planDistribution(goal, pantryName, stock).catch((e) => ({ answer: "Error: " + String(e), steps: [] })));
    setLoading(false);
  }

  return (
    <section className="space-y-3">
      <p>The planner checks your inventory on its own, finds low stock, and drafts a donation request.</p>
      <textarea className={`${input} w-full`} rows={2} value={goal} onChange={(e) => setGoal(e.target.value)} />
      <button className={btn} onClick={plan} disabled={loading}>Plan</button>
      {loading && <p>Planning...</p>}
      {result && (
        <div className="space-y-2">
          {result.steps.length > 0 && (
            <p className="text-sm text-gray-500">Tools used: {result.steps.map((s) => s.tool).join(" → ")}</p>
          )}
          <p className="whitespace-pre-wrap">{result.answer}</p>
        </div>
      )}
    </section>
  );
}

function TranslateTab() {
  const [text, setText] = useState("");
  const [english, setEnglish] = useState("");
  const [loading, setLoading] = useState(false);

  async function translate() {
    setLoading(true);
    setEnglish(await translateIntake(text).catch((e) => "Error: " + String(e)));
    setLoading(false);
  }

  return (
    <section className="space-y-3">
      <p>Paste a Spanish intake note. It translates on your device when your browser supports it.</p>
      <textarea className={`${input} w-full`} rows={4} placeholder="Familia de cuatro, un bebé, sin gluten..." value={text} onChange={(e) => setText(e.target.value)} />
      <button className={btn} onClick={translate} disabled={loading || !text.trim()}>Translate</button>
      {loading && <p>Translating...</p>}
      {english && <p className="whitespace-pre-wrap">{english}</p>}
    </section>
  );
}
