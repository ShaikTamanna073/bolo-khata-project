# Bolo Khata (बोलो खाता)

A voice-first ledger for kirana shopkeepers. Say an entry in Hindi-English, hear it read back, confirm by voice, and it is saved. Built for the *India Runs on Voice* hackathon (Scaler × Wispr Flow), Round 2.

## Problem
Kirana owners keep udhaar (credit) and stock in their heads or in paper notebooks. Ledger apps need typing, forms and English, so many never use them.

## Core flow
1. Tap the mic and say: "रमेश को 200 उधार दिया, 2 किलो चावल".
2. The app repeats: "रमेश, 200 रुपये उधार, 2 किलो चावल। सही है?"
3. Say "हाँ" to save, or "नहीं" to fix only the name, amount or item. The app announces the new balance.
4. Ask by voice: "सबसे ज़्यादा उधार किसका है", "रमेश का कितना बाकी है", "रमेश ने कुल कितना लिया और कितना लौटाया", "कल क्या कम पड़ेगा", "हफ्ते का हिसाब".

## Run locally (no keys needed)
```
npm install
npm run dev
```
Open the printed link in Chrome or Edge and allow the microphone. Without a mic, use the example buttons at the bottom.

## Run with Docker Compose
Install Docker Desktop, then run:
```
docker compose up
```
Open `http://localhost:3000` in Chrome or Edge and allow microphone access.

## Deploy (free live link)
Import this GitHub repo on vercel.com or netlify.com. Build command `npm run build`, output folder `dist`.

## How it works
- Speech in and out: browser Web Speech API. Choose Hindi or English (India) with the voice-language selector; the interface and ledger labels remain Hindi. No server or API keys (`.env.example` is empty on purpose).
- Parsing: rule-based (Hindi/English number words, credit/payment phrases, units, fuzzy name matching). No LLM, so it is predictable and free.
- Data: browser localStorage, preloaded with 5 customers and 15 entries.
- Due summary: shows each customer’s outstanding amount, total credit given, total repayments, and per-customer taken/returned totals.
- Code: `src/lib/ledger.ts` (parsing and balances), `src/lib/voice.ts` (speech), `src/App.tsx` (the flow and screen).

## When things go wrong
| Case | What the app does |
|---|---|
| Silence | Asks again, then shows tap buttons |
| Amount missing or low confidence | Never guesses; asks "कितने रुपये?" |
| Unknown name | Asks "नया ग्राहक है?" before adding |
| Misheard entry | "नहीं" lets you fix only the name, amount or item |
| Amount over ₹50,000 | Extra spoken confirmation |
| No mic / unsupported browser | Message, example buttons and tap fallback |
| Wrong entry saved | "पलटें" button (10 seconds) or say "undo" |

## Honest limits
- Browser speech recognition quality varies by accent and noise; every entry is confirmed before saving.
- Not tested with real shopkeepers yet.
- Not built yet: two customers with the same name, server sync, WhatsApp voice notes.
- Data stays on one device. A real launch needs a backend, consent and secure storage of customers' credit data.
