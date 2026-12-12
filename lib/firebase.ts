import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { initializeAppCheck, ReCaptchaV3Provider, type AppCheck } from "firebase/app-check";
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, Schema } from "firebase/ai";
import { TOOL_DESCRIPTIONS } from "./tools";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

const CLOUD_MODEL = "gemini-3.8-flash";

// App Check makes sure AI and database calls come from this app, not a script with a stolen API key
let appCheck: AppCheck | null = null;
function ensureAppCheck() {
  if (appCheck || typeof window === "undefined") return;
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
  if (!siteKey) (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  appCheck = initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(siteKey ?? "debug"),
    isTokenAutoRefreshEnabled: true,
  });
}

// Hybrid model: runs Gemini Nano on the volunteer's device when the browser supports it,
// and falls back to Gemini in the cloud when it doesn't. Client data stays on the device when possible.
let hybridModel: ReturnType<typeof getGenerativeModel> | null = null;
export function getModel() {
  if (hybridModel) return hybridModel;
  ensureAppCheck();
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  hybridModel = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    inCloudParams: { model: CLOUD_MODEL },
  });
  return hybridModel;
}

// Cloud model with tools turned on, used by the planning agent (tool calling needs the cloud model)
let agentModel: ReturnType<typeof getGenerativeModel> | null = null;
export function getAgentModel() {
  if (agentModel) return agentModel;
  ensureAppCheck();
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  agentModel = getGenerativeModel(ai, {
    model: CLOUD_MODEL,
    systemInstruction:
      "You help a small food pantry plan distribution days. Use the tools to check real inventory before answering. " +
      "Never invent stock numbers. Keep answers short and practical.",
    tools: [
      {
        functionDeclarations: [
          {
            name: "check_inventory",
            description: TOOL_DESCRIPTIONS.check_inventory,
            parameters: Schema.object({
              properties: { query: Schema.string({ description: "Item name or category, e.g. 'rice' or 'baby'" }) },
            }),
          },
          { name: "find_low_stock", description: TOOL_DESCRIPTIONS.find_low_stock },
          { name: "draft_donation_request", description: TOOL_DESCRIPTIONS.draft_donation_request },
        ],
      },
    ],
  });
  return agentModel;
}

// Retries a flaky network/AI call with a growing wait between tries
export async function withRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === tries - 1) throw err;
      await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
    }
  }
  throw new Error("unreachable");
}
