# Plenty

A free web app that helps small food pantries track donations without spreadsheets. Volunteers snap a photo of a donation box, Gemini reads every item in it, and the volunteer reviews the list before it's added to the pantry's live inventory.

Built for Google's **#BuildHybridAI** hackathon.

## What it does

- **Snap-and-tag donation logging:** take a photo and Gemini vision returns a structured list of items, each with name, brand and size, category and quantity. The prompt forces JSON-only output so the response can be parsed straight into inventory.
- **Review before saving:** volunteers can fix a name, change a count or remove an item before anything is written.
- **Fast, reliable uploads:** photos are resized in the browser to 1024px JPEGs before upload, and the AI call retries with backoff, which removed the timeouts we hit with full-size phone photos.
- **Live inventory:** each pantry keeps its stock in Firestore, and counts use atomic increments so two volunteers logging at once never overwrite each other.
- **Low-stock detection:** per-category thresholds flag items that are running out, so pantry staff know what to ask donors for.
- **Simple pantry login:** each pantry gets a 6-digit code, and volunteers join with that code through Firebase anonymous auth, with no accounts or passwords for volunteers to manage.

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | Next.js, React, TypeScript, Tailwind CSS |
| AI | Gemini via Firebase AI Logic |
| Backend | Firebase: Firestore, Auth, App Check |

## Project structure

```
app/page.tsx     join a pantry, snap a donation, review and save items
lib/snap.ts      image resizing, retry logic and the Gemini snap-and-tag call
lib/pantry.ts    pantry codes, stock updates and low-stock detection
lib/firebase.ts  Firebase, App Check and Gemini model setup
```

## Running it locally

1. Create a Firebase project with Firestore, Anonymous Auth, App Check and Firebase AI Logic turned on.
2. Copy your web config into `.env.local`:
   ```
   NEXT_PUBLIC_FIREBASE_API_KEY=...
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
   NEXT_PUBLIC_FIREBASE_APP_ID=...
   ```
3. Run:
   ```bash
   npm install
   npm run dev
   ```
   Then open http://localhost:3000.

## Roadmap

- On-device inference with cloud fallback, so client data stays on the volunteer's phone
- Spanish-to-English intake translation
- An AI agent that checks stock, flags low items and drafts donation requests
- Firestore security rules with admin and volunteer roles, Vitest tests and GitHub Actions CI/CD
