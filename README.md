# Plenty

A free web app that helps small food pantries track donations without spreadsheets. Volunteers snap a photo of a donation box, Gemini reads every item in it, and the volunteer reviews the list before it goes into the pantry's live inventory. A planning agent checks stock on its own, flags what's running low and drafts donation requests.

Built for Google's **#BuildHybridAI** hackathon.

## Features

- **Hybrid on-device / cloud AI:** uses Firebase AI Logic in `PREFER_ON_DEVICE` mode, so Gemini Nano runs on the volunteer's device when the browser supports it and falls back to Gemini in the cloud when it doesn't. Client notes stay on the device whenever possible.
- **Snap-and-tag donation logging:** a photo becomes structured inventory rows (name, brand and size, category, quantity). A constrained JSON-only prompt plus a parser that cleans and validates every row keeps bad output out of the database. Photos are resized in the browser to 1024px JPEGs, and AI calls retry with backoff.
- **Planning agent with tool calling:** Gemini decides which tools to call (`check_inventory`, `find_low_stock`, `draft_donation_request`), the app runs them against live stock and sends the results back, and the loop repeats until the model answers. The UI shows which tools it used.
- **Ask your inventory (RAG):** volunteer questions are answered using only the pantry's live stock as context, and the model says it doesn't know when the stock doesn't answer it.
- **Spanish-to-English intake translation**, on-device when possible.
- **Multi-pantry Firestore data model:** each pantry has a 6-digit join code, a members list with roles, and a stock collection. Counts change with atomic `increment()` updates, so two volunteers logging at once never overwrite each other.
- **Role-based security rules:** anyone can join as a volunteer, but only admins can lower counts or delete items, counts can never go negative, and only real categories are accepted. App Check blocks calls that don't come from the app.

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | Next.js (static export), React, TypeScript, Tailwind CSS |
| AI | Gemini via Firebase AI Logic (hybrid on-device + cloud), function calling |
| Backend | Firebase: Firestore, Anonymous Auth, App Check, Hosting |
| Testing | Vitest (unit tests), Firestore emulator + `@firebase/rules-unit-testing` (security rules) |
| CI/CD | GitHub Actions: lint, tests, rules tests, build, then deploy to Firebase Hosting from `main` |

## Project structure

```
app/page.tsx         join/create a pantry, then Snap, Stock, Ask, Plan and Translate tabs
lib/inventory.ts     pure helpers: parse model output, low-stock rules, stock formatting, donation drafts
lib/tools.ts         the agent's tools and the tool-calling loop (pure, unit tested)
lib/assistant.ts     Gemini calls: translation, inventory Q&A, planning agent
lib/snap.ts          image resizing and the snap-and-tag call
lib/pantry.ts        Firestore: pantries, roles, atomic stock updates
lib/firebase.ts      Firebase, App Check, hybrid model and agent model setup
firestore.rules      role-based security rules
tests/               Vitest unit tests + security rules tests
.github/workflows/   CI/CD pipeline
```

## Running it locally

1. Create a Firebase project with Firestore, Anonymous Auth, App Check and Firebase AI Logic turned on.
2. Copy `.env.example` to `.env.local` and fill in your web config.
3. Run:
   ```bash
   npm install
   npm run dev        # http://localhost:3000
   npm test           # unit tests
   npm run test:rules # security rules tests (needs Java for the Firestore emulator)
   ```

## Deploying

Pushing to `main` runs the full pipeline. If every check passes, GitHub Actions deploys the static build to Firebase Hosting. The workflow needs these repository secrets: the `NEXT_PUBLIC_FIREBASE_*` values, `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` and `FIREBASE_SERVICE_ACCOUNT`.
