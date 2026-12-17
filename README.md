# Classroom Quiz — AI-Powered Live Teacher-Paced Quiz Application

A full-stack MERN + Socket.IO + Google Gemini classroom quiz platform where teachers author or AI-generate multiple-choice quizzes and run real-time, teacher-paced live sessions joined by students via a room code.

---

## Key Features

### Teacher Features
- **Invite-Only Registration & Auth:** Individual teacher accounts protected by `TEACHER_INVITE_CODE`, bcrypt password hashing, and expiring JWT tokens.
- **Quiz Management:** Create, edit, publish, duplicate, and delete quizzes (`draft` / `published`).
- **Question Management:** Manual question builder with 4 unique non-empty options (`A–D`), single correct answer, marks, difficulty, explanation, and drag-free Up/Down ordering.
- **AI Question Generation (Gemini):** Backend-only `@google/genai` integration using `GEMINI_MODEL` from `.env` with schema-based JSON validation. Teachers review, edit, or remove generated questions before saving.
- **Session Integrity Rules:**
  - Published quizzes cannot be edited once they have sessions (use **Duplicate** instead).
  - Quizzes with active (`waiting` or `live`) sessions cannot be deleted.
  - Deleting any other quiz prompts for confirmation and removes its questions, sessions, participants, answers, and results.

### Student Features
- **Room Join & Roll Number Uniqueness:** Mobile-first join page requiring join code, name, and unique roll number per session.
- **Persistent Reconnect:** Participant token saved in browser `localStorage` so refreshes or reconnects return students to the waiting room or current question.
- **Join Lock:** New joins lock automatically once the quiz starts; existing students with valid tokens can rejoin seamlessly.
- **Zero-Spoiler Experience:** Shows only `Question X of Y`, immutable one-time submission, waiting screen after submission, and completion-only end screen. Correct answers, explanations, and scores are never sent to students.

### Live Pacing & Results
- **Teacher Live Console:** Join code display, live student online/offline list, answered/unanswered counters, and a real-time A–D bar chart (spoiler-free on projector screens during live play).
- **Double-Click & Waiting Guards:** Server enforces `expectedQuestionIndex` and disables **Next** / **End Quiz** until every active student has answered.
- **Teacher Overrides (Confirmed):** **Remove student** (disconnects & excludes from results) and **Skip waiting** (awards 0 marks for that question). No countdown timers anywhere.
- **Results & CSV Export:** Automatically calculates score, total marks, percentage, and `Submitted` / `Partial` / `Not submitted` status on End Quiz, with per-question accuracy, answer breakdown, and formula-injection-safe CSV export.

---

## Tech Stack

- **Frontend (`client/`):** React, Vite, JavaScript, React Router, Axios, plain CSS, `socket.io-client`
- **Backend (`server/`):** Node.js, Express (ES modules), Mongoose, MongoDB Atlas (`classroom_quiz`), Socket.IO, `@google/genai`, `bcryptjs`, `jsonwebtoken`, `helmet`, `express-rate-limit`

### MongoDB Collections (`classroom_quiz`)
- `users` — Teacher accounts
- `quizzes` — Quiz metadata and stats
- `questions` — Multiple-choice questions linked to quizzes
- `sessions` — Live runs with unique `joinCode` and snapshotted `questionOrder`
- `participants` — Students per session with unique `(session, rollNumberNormalized)` and hashed token
- `answers` — Student responses with unique `(session, participant, question)`
- `results` — Final computed scores and breakdowns per `(session, participant)`

---

## Project Structure

```text
classroom-quiz-app/
├── .gitignore
├── package.json
├── README.md
├── client/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       ├── main.jsx
│       ├── api/
│       ├── components/
│       ├── context/
│       ├── hooks/
│       ├── pages/
│       │   ├── student/
│       │   └── teacher/
│       └── utils/
└── server/
    ├── .env.example
    ├── package.json
    └── src/
        ├── app.js
        ├── index.js
        ├── config/
        ├── controllers/
        ├── middleware/
        ├── models/
        ├── routes/
        ├── services/
        ├── socket/
        └── utils/
```

---

## Setup & Running Locally

### 1. Install Dependencies
```powershell
cd classroom-quiz-app
npm run install:all
```

### 2. Configure Environment Variables
Copy the example files and fill in your secrets:
- `server/.env.example` → `server/.env`
  - `MONGODB_URI` (or `MONGO_URI`) — MongoDB Atlas connection string
  - `MONGODB_DB_NAME=classroom_quiz`
  - `JWT_SECRET` — Strong random string (32+ chars)
  - `JWT_EXPIRES_IN=12h`
  - `TEACHER_INVITE_CODE` — Required for teacher sign-up
  - `GEMINI_API_KEY` — Google Gemini API key (backend-only)
  - `GEMINI_MODEL` — e.g. `gemini-3.5-flash-lite`
- `client/.env.example` → `client/.env`
  - `VITE_API_URL=http://localhost:5000/api`
  - `VITE_SOCKET_URL=http://localhost:5000`

### 3. Run Development Servers
```powershell
npm run dev
```
- Client runs at `http://localhost:5173`
- Server & Socket.IO run at `http://localhost:5000`

### 4. Production Client Build
```powershell
npm run build:client
```

---

## Security Summary
- **Ownership & Auth:** Every teacher route verifies JWT auth and checks `quiz.teacher` / `session.teacher` ownership. Teacher Socket.IO connections authenticate on handshake and verify session ownership.
- **Student Isolation:** Student endpoints and socket events sanitize payloads to strip `correctAnswer`, `explanation`, `marks`, and scores. Participant tokens are hashed with SHA-256 before storage.
- **Database & Concurrency Guards:** Atomic conditional updates with `expectedQuestionIndex` prevent double-click question skipping; unique indexes enforce one roll number per session and one answer per `(session, participant, question)`.
- **Rate Limiting:** Applied to auth (`/api/auth/login`, `/api/auth/register`), student join (`/api/sessions/join`), and Gemini generation (`/api/ai/generate-questions`).
- **CSV Formula Injection Protection:** Leading `=`, `+`, `-`, `@`, tab, and carriage return values are prefixed with `'` in exported CSV files.
