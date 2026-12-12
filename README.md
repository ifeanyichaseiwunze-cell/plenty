# Plenty

**Snap a photo of a donation box and it's in your food pantry's inventory.**

A free web app for small food pantries. Volunteers take one photo of what came in, Gemini reads every item, and a planning assistant tells you what you're running low on and writes the donation request for you.

## Why I built it

I reached out to food pantries around me in Wylie, Rockwall and Rowlett, TX, and the same thing kept coming up: small pantries are run by volunteers, and keeping track of what's on the shelves is slow, manual work. Somebody has to count every can, write it down, and then figure out what to ask donors for.

So I wanted to make logging a donation take one photo instead of ten minutes of typing. I started Plenty for Google's #BuildHybridAI hackathon, hit a bug right before the deadline and missed the submission, then kept going and finished it after.

## What it does

- **📷 Snap-and-tag:** take a photo of a donation and Gemini turns it into a list: item, brand and size, category and how many. You check it, fix anything it got wrong, and save.
- **📦 Live stock:** every pantry has its own inventory. Anything running low shows up in red.
- **🗓️ Planning assistant:** ask something like "plan Saturday's distribution" and the AI checks the inventory on its own, finds what's low and drafts a message to donors. It shows you which tools it used, so you can see it didn't just make things up.
- **💬 Ask the shelves:** "do we have anything for babies?" gets answered from your real stock only. If the stock doesn't answer it, it says it doesn't know.
- **🌎 Spanish to English:** paste a Spanish intake note and get it in English.
- **🔑 No accounts:** a pantry gets a 6-digit code. Volunteers type it in and they're in.

## How it works

```mermaid
flowchart LR
    A[Volunteer snaps a photo] --> B[Shrink to 1024px in the browser]
    B --> C{Gemini Nano on this device?}
    C -->|yes| D[Run on the phone]
    C -->|no| E[Gemini in the cloud]
    D --> F[JSON list of items]
    E --> F
    F --> G[Volunteer reviews it]
    G --> H[(Firestore stock)]
    H --> I[Planning agent + Ask tab]
```

**The AI runs on your device when it can.** I used Firebase AI Logic in hybrid mode. If the browser supports Gemini Nano, the model runs right on the volunteer's phone or laptop, so intake notes about clients never leave the device. If it doesn't, it falls back to Gemini in the cloud automatically.

**The planning assistant is an agent, not one prompt.** I gave Gemini three tools: check inventory, find low stock and draft a donation request. The model decides which ones to call, my code runs them against the real stock and sends the results back, and it keeps going until it has an answer. I capped it at 5 steps so it can't loop forever.

**I don't trust the model's output blindly.** The prompt forces it to reply with JSON only, but models still slip sometimes, so every row goes through a parser that strips extra formatting, drops rows with no name, fixes made-up categories and turns bad counts into 1. Then a person still reviews it before it's saved.

## Decisions I made

- **Review before saving.** AI vision is good, not perfect. A volunteer fixing one wrong count is way better than bad numbers in the inventory.
- **Atomic stock updates.** Counts change with Firestore's `increment()`, so if two volunteers log donations at the same time, neither one overwrites the other.
- **Volunteers can only add.** In the security rules, volunteers can add stock, but only pantry admins can hand items out, lower counts or delete anything. Counts can never go below zero, and the database rejects categories that don't exist. App Check blocks requests that don't come from the app.
- **Shrinking photos in the browser.** Full-size phone photos kept timing out, so I resize them to 1024px JPEGs before upload and retry failed AI calls with a growing wait.

## What I used

- **Frontend:** Next.js, React, TypeScript, Tailwind CSS
- **AI:** Gemini through Firebase AI Logic (hybrid on-device + cloud), function calling
- **Backend:** Firebase (Firestore, Anonymous Auth, App Check, Hosting)
- **Testing:** Vitest for the logic and the agent loop, plus the Firestore emulator to test the security rules
- **CI/CD:** GitHub Actions runs lint, tests, security rules tests and the build on every push, then deploys to Firebase Hosting from `main`

## Tests

The agent loop is tested with a fake model, so I can check it runs the right tools in the right order without calling Gemini. The security rules tests prove a volunteer can't lower counts, delete stock or make themselves an admin.

```bash
npm test            # unit tests
npm run test:rules  # security rules tests (starts the Firestore emulator, needs Java)
```

## Run it yourself

1. Make a Firebase project and turn on Firestore, Anonymous Auth, App Check and Firebase AI Logic.
2. Copy `.env.example` to `.env.local` and paste in your Firebase web config.
3. Run:
   ```bash
   npm install
   npm run dev   # http://localhost:3000
   ```

## What I learned

- How to let a model call tools in a loop, and how to test that loop without paying for API calls.
- Security rules are where the real permissions live. Hiding a button in the UI doesn't stop anyone.
- Plan for the model being wrong: validate its output and keep a person in the loop for anything that changes data.
