# ScholarFlow

A study planner for students, in English and Arabic. Students keep their subjects, homework and exams in one place, and an AI feature turns them into a timed study plan for the day.

> **Status:** runs locally; not deployed. The AI feature needs your own Gemini API key, and the app needs a Firebase project (see [Setup](#setup)).

## Features

- **AI study schedule:** sends today's available hours, goal, subjects, open tasks and upcoming exams to Gemini and gets back a timed plan with study sessions and breaks. The response must follow a JSON schema; the server then drops any item with an invalid time or type before it reaches the page.
- **Tasks, subjects and exams:** add, edit and complete them; data is saved per user in Firestore.
- **Dashboard:** today's tasks, completion rate and a daily study tip. The weekly study-hours chart shows sample data (labelled in the app) because study time is not tracked yet.
- **Pomodoro timer** and an inspiration page with rotating study affirmations.
- **Sign-in** with Google or email and password (Firebase Authentication).
- **English and Arabic interface**, with right-to-left layout for Arabic.
- **Browser notifications** when a plan is ready or a task is completed (the browser asks for permission the first time).

## Architecture

```text
Browser (React + Vite)
 ├── Firebase Auth + Firestore  ── user data (rules: each user reads and writes only their own documents)
 └── POST /api/schedule ──► Express server (server/) ──► Gemini API
                              holds GEMINI_API_KEY, validates input,
                              limits each visitor to 10 requests/hour,
                              parses and checks the AI output
```

The Gemini key stays on the server. An earlier version followed the AI Studio template and built the key into the browser JavaScript, where any visitor could copy it; the server route replaces that.

## Project structure

```text
src/
  pages/        Dashboard, Tasks, Schedule (AI), Inspiration, Login, Landing
  components/   Layout, Pomodoro timer
  context/      auth, language (EN/AR), toast messages
  services/     scheduleApi.ts — calls the server's /api/schedule
  lib/          Firebase setup, helpers
server/
  app.ts        Express app: /api/schedule, Gemini call, rate limit
  index.ts      starts the server (Vite dev middleware, or dist/ with --prod)
shared/
  schedule.ts   request validation, prompt, AI-output parsing (used by server and tests)
tests/          Vitest tests (no API key or network needed)
firestore.rules Firestore security rules
```

## Setup

Requires Node.js 20+.

```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
```

1. **Gemini key:** create a free key at [Google AI Studio](https://aistudio.google.com/apikey) and set `GEMINI_API_KEY` in `.env`. Without it the app still runs; only the AI schedule is disabled.
2. **Firebase:** `firebase-applet-config.json` points to the original Firebase project. To use your own, create a Firebase project with Authentication (Google + Email/Password) and Firestore, replace the values in that file, and deploy `firestore.rules`.

## Run

```bash
npm run dev       # http://localhost:3000 (React app + API, with hot reload)
npm run build     # build the front end into dist/
npm start         # serve dist/ and the API (production mode)
```

## Tests

```bash
npm test          # 24 tests
npm run lint      # TypeScript type check
```

- **Request validation:** hours, list sizes and text lengths are bounded, so one request cannot produce a huge prompt.
- **AI output parsing:** invalid times, unknown types and empty activities are dropped; items are sorted by time.
- **API route** (with a fake AI): success, invalid input, missing key, AI failure or empty output, and the rate limit.
- **Key safety:** the Vite config does not inject `GEMINI_API_KEY` into the browser bundle.

**Not covered by automated tests:** the real Gemini call (needs a key) and the React pages.

## Known limitations

- `/api/schedule` is protected by a per-IP rate limit, not by sign-in. Before a public deployment it should verify the user's Firebase ID token.
- `npm audit` reports `@grpc/grpc-js` inside the Firebase SDK. npm's only suggested fix downgrades Firebase to v9 (breaking); the package is used for Node's gRPC transport, not by Firestore in the browser.
- The rate limiter keeps counts in memory, so it resets when the server restarts and does not work across several server instances.

## Future improvements

- Verify Firebase ID tokens on `/api/schedule`.
- Track actual study time so the dashboard chart shows real data.
- Scheduled reminders before exam dates.
- Component tests for the schedule page.

## Author

Shaimaa AlQahwaji · [GitHub](https://github.com/shaimaa204)
