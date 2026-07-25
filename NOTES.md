# Chat App — Complete Study Notes
# Everything you need to explain in your final presentation

---

## HOW THE APP EVOLVES (The Big Story)

```
Phase 1: REST API — "You ask, I answer"
  Problem: You must manually refresh to see new messages.

Phase 2: Polling — "I keep asking every 10 seconds"
  Problem: Wasteful — makes requests even when nothing changed.
           100 users × 6 req/min = 600 useless requests/min.

Phase 3: WebSocket — "Server pushes instantly"
  Problem: Hard to scale. 1 server can't hold millions of connections.

Phase 4: Background Jobs + AI — "Smart automation"
  BullMQ + Redis + Gemini AI generates daily chat summaries.
  Jobs run in the background so they don't slow down the API.

Phase 5: Distributed Workers — "Scale it like production"
  Split into separate queues + workers. Each scales independently.
```

---

## GIT BRANCH STRUCTURE

```bash
main                          # initial scaffolding
feature/rest-chat             # Phase 1: REST only, no real-time
feature/chat-polling          # Phase 2: + setInterval polling (YOU ARE HERE)
feature/chat-websocket        # Phase 3: + Socket.IO WebSocket
feature/chat-summary          # Phase 4: + BullMQ + Gemini AI
```

### HOW TO SWITCH PHASES:
```bash
git checkout feature/rest-chat       # show Phase 1
git checkout feature/chat-polling    # show Phase 2
git checkout feature/chat-websocket  # show Phase 3
git checkout feature/chat-summary    # show Phase 4
```

### HOW TO SEE EXACTLY WHAT CHANGED BETWEEN PHASES:
```bash
# What did Phase 2 add on top of Phase 1?
git diff feature/rest-chat feature/chat-polling

# What did Phase 3 add on top of Phase 2?
git diff feature/chat-polling feature/chat-websocket
```

---

## RUNNING THE APP

```bash
# Terminal 1 — Backend (port 3000)
cd backend
npm run start:dev        # watches files, auto-restarts on save

# Terminal 2 — Frontend (port 3001)
cd frontend
npm run dev

# Database GUI (see all data visually)
cd backend
npx prisma studio        # opens http://localhost:5555
```

---

## HOW TO TEST — STEP BY STEP

### TEST PHASE 1 (REST API):
> Branch: feature/rest-chat

1. Go to http://localhost:3001
2. Register a new user (name, email, password)
3. You're now on the Groups page
4. Click "New Group" → create "Test Group"
5. Click Open → you're in the chat
6. Type a message → click Send
7. **PROOF it's Phase 1:** Open a second browser tab with the SAME URL.
   Send a message in tab 1. Tab 2 does NOT update automatically.
   You must manually refresh tab 2 to see the message.
   **This is the Phase 1 problem.**

### TEST PHASE 2 (Polling):
> Branch: feature/chat-polling

1. Open http://localhost:3001 in two browser windows side by side
2. Log in as User A in window 1
3. Register a NEW account (User B) in window 2
4. Both join the same group
5. User A sends a message
6. **Watch the header in window 2** — it shows a countdown "Next fetch in 9s, 8s, 7s..."
7. When it hits 0 → message appears in window 2 automatically!
8. **This is the Phase 2 improvement** — no manual refresh needed.
9. **Check browser DevTools** (F12 → Network tab):
   Every 10 seconds you'll see a new GET request to `/groups/:id/messages`
   Even when no new messages arrived. That's the inefficiency.

### WHAT TO SHOW IN YOUR PRESENTATION:
- Open DevTools → Network tab
- Wait 30 seconds → show 3 identical GET requests firing automatically
- Say: "This is polling. Every 10 seconds, regardless of whether anything changed"
- Say: "With 100 users, that's 600 requests per minute doing nothing useful"
- Say: "Phase 3 fixes this with WebSockets — server pushes only when something changes"

---

## FOLDER STRUCTURE

```
chat-app/
├── NOTES.md                        ← YOU ARE HERE
├── backend/
│   ├── .env                        ← secret keys (never commit this)
│   ├── prisma/
│   │   └── schema.prisma           ← database table definitions
│   └── src/
│       ├── main.ts                 ← starts the server
│       ├── app.module.ts           ← root module (lists all features)
│       ├── database/
│       │   └── database.service.ts ← Prisma client wrapper
│       ├── auth/
│       │   ├── auth.controller.ts  ← POST /auth/register, /auth/login
│       │   ├── auth.service.ts     ← register + login logic
│       │   ├── auth.module.ts      ← wires auth together
│       │   ├── dto/                ← validation shapes
│       │   ├── guards/             ← JwtAuthGuard (protects routes)
│       │   └── strategies/         ← JWT verification logic
│       ├── groups/
│       │   ├── groups.controller.ts← GET/POST /groups
│       │   ├── groups.service.ts   ← create, join, leave, list
│       │   └── groups.module.ts
│       ├── messages/
│       │   ├── messages.controller.ts← GET/POST /groups/:id/messages
│       │   ├── messages.service.ts ← send, get with pagination
│       │   └── messages.module.ts
│       ├── chat/                   ← Phase 3: WebSocket gateway
│       └── summary/                ← Phase 4: BullMQ AI jobs
│
└── frontend/
    └── src/
        ├── app/
        │   ├── layout.tsx          ← wraps every page (html, body tags)
        │   ├── page.tsx            ← "/" → redirects to /groups
        │   ├── auth/page.tsx       ← login & register form
        │   ├── groups/page.tsx     ← list all groups
        │   └── groups/[id]/page.tsx← the chat screen
        ├── lib/
        │   ├── api.ts              ← ALL http calls (axios)
        │   ├── auth.ts             ← save/read JWT + user from localStorage
        │   └── socket.ts           ← WebSocket connection (Phase 3+)
        └── types/index.ts          ← TypeScript interfaces
```

---

## PHASE 1 — REST API — DEEP DIVE

### What is REST?
REST = Representational State Transfer.
A style of API design where: URL = resource, HTTP method = action.

| Action               | Method | URL                          | Auth needed? |
|----------------------|--------|------------------------------|--------------|
| Register             | POST   | /auth/register               | No           |
| Login                | POST   | /auth/login                  | No           |
| Create group         | POST   | /groups                      | Yes (JWT)    |
| Get all groups       | GET    | /groups                      | Yes          |
| Get group details    | GET    | /groups/:id                  | Yes          |
| Join a group         | POST   | /groups/:id/join             | Yes          |
| Leave a group        | DELETE | /groups/:id/leave            | Yes          |
| Send a message       | POST   | /groups/:id/messages         | Yes          |
| Get messages         | GET    | /groups/:id/messages         | Yes          |

### Request Journey (Full Trace):
```
1. User types "hello" → clicks Send
2. frontend/src/app/groups/[id]/page.tsx → handleSend()
3. frontend/src/lib/api.ts → sendMessage(groupId, "hello")
   → axios.post('http://localhost:3000/groups/5/messages', { content: "hello" })
   → Automatically adds header: Authorization: Bearer eyJ...
4. backend/src/auth/guards/jwt-auth.guard.ts
   → reads Bearer token → verifies signature → finds user in DB
   → sets request.user = { id: 3, name: "Arab", email: "..." }
5. backend/src/messages/messages.controller.ts → create()
   → @CurrentUser() gets user from request.user
   → calls messagesService.create(3, 5, { content: "hello" })
6. backend/src/messages/messages.service.ts → create()
   → checks GroupMember table: is user 3 in group 5?
   → db.message.create({ content: "hello", userId: 3, groupId: 5 })
7. Response: 201 Created { id: 42, content: "hello", user: {...} }
8. Frontend: clear input, fetchMessages() to show the new message
```

### KEY CONCEPTS — PHASE 1:

**NestJS Module System:**
```
Module = a box that groups related code
├── Controller = handles HTTP requests ("the door")
├── Service = business logic ("the brain")
└── Module imports other Modules it needs

AppModule (root)
├── DatabaseModule
├── AuthModule
├── GroupsModule
└── MessagesModule
```

**What is Prisma (ORM)?**
ORM = Object-Relational Mapper. Turns TypeScript into SQL.
```typescript
// You write:
db.message.findMany({ where: { groupId: 5 }, take: 50 })

// Prisma generates:
SELECT * FROM messages WHERE group_id = 5 LIMIT 50;
```
HOW TO CHANGE THE DATABASE:
1. Edit `backend/prisma/schema.prisma`
2. Run: `cd backend && npx prisma migrate dev --name what_you_changed`
3. Prisma generates the SQL + updates TypeScript types automatically

**What is a JWT?**
JWT = JSON Web Token. A signed string = "I am user #3".
```
eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOjMsImVtYWlsIjoiYUBiLmNvbSJ9.SIGNATURE
     HEADER              PAYLOAD (user id, email)               SIGNATURE
```
- PAYLOAD is base64-encoded (anyone can decode it, but can't fake it)
- SIGNATURE proves the server created it (needs JWT_SECRET to forge)
- We store it in localStorage → attach to every request as `Authorization: Bearer ...`

**What is bcrypt?**
Password hashing. We NEVER store plain passwords.
```typescript
bcrypt.hash("password123", 10)  // → "$2b$10$xyz..." (stored in DB)
bcrypt.compare("password123", "$2b$10$xyz...") // → true/false
```
"10" = cost factor. Higher = slower = harder to brute-force.

**What are Transactions?**
```typescript
this.db.$transaction(async (tx) => {
  const group = await tx.group.create(...)      // Step 1
  await tx.groupMember.create(...)              // Step 2
})
// If step 2 fails → step 1 is ROLLED BACK automatically
// "All or nothing" — no partial data
```

**What are Database Indexes?**
```prisma
@@index([groupId, createdAt])
```
Without index: scan ALL messages to find group 5's → O(n) = slow
With index: jump directly to group 5 → O(log n) = fast
We added indexes on: groupId, email, ownerId, [groupId, createdAt]

**What is Pagination?**
```typescript
const skip = (page - 1) * limit   // page 1 → skip 0 | page 2 → skip 50
findMany({ skip, take: limit })
// Response: { data: Message[], meta: { total, page, totalPages } }
```
Why: Don't load 10,000 messages at once. Load 50 at a time.

**What is CORS?**
```typescript
app.enableCors()  // in main.ts
```
Browsers block requests from different origins by default.
Frontend: localhost:3001 | Backend: localhost:3000 → different ports = blocked.
enableCors() says "allow all origins" (OK for dev, restrict in production).

**What is ValidationPipe?**
```typescript
app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }))
```
- `whitelist: true` → strips unknown fields (security: user can't inject extra data)
- `transform: true` → converts types (URL param "3" → number 3)
- DTOs with class-validator decorators define the rules: `@IsEmail()`, `@MinLength(6)`

---

## PHASE 2 — POLLING — DEEP DIVE

### WHERE IS THE POLLING CODE?
**File:** `frontend/src/app/groups/[id]/page.tsx`
**Lines:** the `setInterval` block inside `useEffect`

```typescript
// ← THIS IS ALL OF PHASE 2. NOTHING ELSE CHANGED.
intervalRef.current = setInterval(() => {
  fetchMessages();   // same API call as Phase 1
}, 10000);           // every 10,000ms = 10 seconds

return () => {
  clearInterval(intervalRef.current);  // cleanup on page leave
};
```

**That's it. Zero backend changes.** The backend just receives more GET requests.

### Why useRef instead of useState for the interval?
- `useState` → when value changes, component RE-RENDERS (screen updates)
- `useRef` → when value changes, NO re-render
- The interval ID doesn't need to show on screen → useRef is correct
- If we used useState, every timer tick would cause an unnecessary re-render

### Why do we return a cleanup function?
```typescript
useEffect(() => {
  intervalRef.current = setInterval(...)
  return () => clearInterval(intervalRef.current) // ← CLEANUP
}, [])
```
Without cleanup: user navigates to another page → interval keeps running in background.
Result: memory leak + API calls to a page the user isn't even on.
The return function runs when the component "unmounts" (user leaves the page).

### Visual Proof of Polling:
The chat header shows "Next fetch in 9s, 8s, 7s..." counting down.
When it hits 0: new GET request fires, messages refresh, countdown resets to 10.
Open DevTools → Network tab → watch GET requests fire every 10 seconds.

### Polling Pros vs Cons:
| Pro                        | Con                                          |
|----------------------------|----------------------------------------------|
| Simple (no new tech)       | Wasteful (requests fire even with no changes)|
| Works on any browser       | Delay: up to 10s to see new messages         |
| Easy to debug              | Scales badly: N users × 6 req/min            |
| No persistent connection   | Server CPU used on pointless empty responses |

---

## PHASE 3 — WEBSOCKET — PLAN

**Branch:** `feature/chat-websocket` (built from `feature/chat-polling`)

### The Problem with Polling:
100 users in a chat → 600 requests/minute → server works constantly even when nobody is talking.

### The WebSocket Solution:
One persistent connection per user.
Server only sends data WHEN something actually happens.

### How Socket.IO works:
```
Phase 2 (Polling):
  Client → "any messages?" → Server: "no" → Connection closes
  Client → "any messages?" → Server: "no" → Connection closes
  Client → "any messages?" → Server: "YES here it is" → Connection closes

Phase 3 (WebSocket):
  Client ←————————————————————→ Server   (permanent pipe stays open)
  User B sends message
  Server instantly → Client A: "new-message: { content: 'hello' }"
  No asking. Server PUSHES.
```

### Named Events (Socket.IO):
```
Client emits:              Server handles:
join-room { groupId }  →   puts socket in room "group:5"
send-message { ... }   →   saves to DB, broadcasts to room

Server emits:              Client listens:
joined { groupId }     ←   confirms room join
new-message { ... }    ←   new message arrived (from anyone)
error { message }      ←   something went wrong
```

### What Changes:
```
BACKEND — NEW file: src/chat/chat.gateway.ts
  - @WebSocketGateway class
  - handleConnection() → verify JWT from handshake
  - @SubscribeMessage('join-room') → put socket in room
  - @SubscribeMessage('send-message') → save + broadcast

FRONTEND — CHANGED: src/app/groups/[id]/page.tsx
  - REMOVE setInterval (polling gone)
  - CONNECT: getSocket(token) → socket = io('http://localhost:3000')
  - JOIN ROOM: socket.emit('join-room', { groupId })
  - LISTEN: socket.on('new-message', msg => setMessages(prev => [...prev, msg]))
  - SEND: socket.emit('send-message', { groupId, content }) instead of axios

NEW file: src/lib/socket.ts
  - singleton Socket.IO connection
  - getSocket(token) / disconnectSocket()
```

### What to Demo:
- Open two browser windows
- User A sends message → User B sees it INSTANTLY (no 10s wait)
- Open DevTools → Network → WS tab → watch the persistent connection
- Compare: Phase 2 had GET requests every 10s. Phase 3 has ONE connection, zero polling.

---

## PHASE 4 — AI DAILY SUMMARY — PLAN

**Branch:** `feature/chat-summary` (built from `feature/chat-websocket`)

### The Goal:
Every 24 hours, automatically:
1. Find all groups that had messages today
2. For each active group: read all messages from last 24h
3. Send them to Gemini AI → get a bullet-point summary
4. Post the summary as a SYSTEM message in the group (visible to all users)

### Example Summary Posted to the Chat:
```
🤖 AI Daily Summary (July 23)
• Team discussed authentication module implementation
• Prisma migration issue was identified and resolved
• Frontend polling was replaced with WebSocket connection
• Next session: Phase 4 BullMQ integration
```

### Tools Used:
- **BullMQ** = job queue library (like a to-do list for servers)
- **Redis** = in-memory storage that BullMQ uses to store the queue
- **Gemini AI** = Google's AI that reads messages and writes the summary

### Why BullMQ instead of just a cron job?
```typescript
// BAD: do it inline in an API request
app.post('/trigger-summary', async () => {
  const summary = await callGeminiAI(messages) // takes 5 seconds!
  // API is blocked for 5 seconds → users experience slowness
})

// GOOD: put it in a queue, worker handles it separately
app.post('/trigger-summary', async () => {
  await queue.add('generate-summary', { groupId: 5 }) // instant
  return { message: 'job queued' }
  // Worker picks up the job in the background → AI call happens separately
})
```
**Rule:** Anything slow (AI calls, emails, file processing) → put in a queue.

### How BullMQ Works:
```
Queue (stored in Redis)
│
├── Job: summarize group 5    ← added by scheduler
├── Job: summarize group 12   ← added by scheduler
└── Job: summarize group 8    ← added by scheduler

Worker (separate process)
│
├── picks up "group 5" → fetches messages → calls Gemini → posts summary
├── picks up "group 12" → fetches messages → calls Gemini → posts summary
└── picks up "group 8" → ...
```

### What Changes:
```
BACKEND — NEW files:
  src/summary/summary.module.ts    ← registers BullMQ queue + worker
  src/summary/summary.processor.ts ← Worker: does the actual AI work
  src/summary/summary.service.ts   ← creates jobs, posts summary to chat

BACKEND — UPDATED: app.module.ts
  import BullModule (connected to Redis)
  import SummaryModule

NEW env var needed:
  GEMINI_API_KEY=your-api-key-from-google
```

### The BullMQ Repeatable Job:
```typescript
// Runs automatically every 24 hours
await queue.add('chat-summary-scheduler', {}, {
  repeat: { pattern: '0 0 * * *' } // cron: midnight every day
})
```

### What to Demo:
- Show BullMQ dashboard (Bull Board) with jobs queued
- Trigger a summary manually (don't wait 24h for demo)
- Show AI summary appearing in the chat as a SYSTEM message
- Explain: "the API never slowed down — this ran in the background"

---

## DATABASE — HOW TO MANAGE

### View tables visually:
```bash
cd backend && npx prisma studio
# Opens http://localhost:5555 — browse/edit all data
```

### Add a new column:
1. Edit `backend/prisma/schema.prisma`
2. `cd backend && npx prisma migrate dev --name describe_the_change`
3. Prisma auto-generates SQL and updates TypeScript types

### Common Prisma commands:
```bash
npx prisma migrate dev       # apply schema changes to dev DB
npx prisma migrate status    # check if DB is up to date
npx prisma studio            # visual DB browser
npx prisma generate          # regenerate TypeScript client (after manual edits)
npx prisma migrate reset     # ⚠️ WIPE ALL DATA and re-apply migrations
```

---

## ENVIRONMENT VARIABLES — backend/.env

```bash
DATABASE_URL="postgresql://user:pass@localhost:5432/chat_app"
# → Prisma uses this to connect to PostgreSQL
# HOW TO CHANGE: update user/pass/dbname. Run: npx prisma migrate dev

JWT_SECRET="your-super-secret-key"
# → Used to sign and verify JWT tokens
# HOW TO CHANGE: update value → ALL existing tokens become invalid (users logged out)

JWT_EXPIRES_IN="7d"
# → How long a token lasts. "1d"=1 day, "7d"=7 days, "1h"=1 hour

REDIS_HOST="localhost"
REDIS_PORT="6379"
# → Where Redis is running (used by BullMQ in Phase 4)

GEMINI_API_KEY="your-key-from-google"
# → Google AI key for generating summaries (Phase 4)
# GET IT: console.cloud.google.com or aistudio.google.com
```

---

## ANSWERS TO LIKELY PRESENTATION QUESTIONS

**Q: What is an ORM? Why use Prisma?**
ORM = Object-Relational Mapper. Lets you write TypeScript instead of raw SQL.
Prisma gives you type-safe database queries. If you mistype a field name, TypeScript catches it at compile time, not at runtime.

**Q: What is database indexing? Why did you add it?**
Without index: database scans every row to find group 5's messages → slow with big data.
With index `@@index([groupId])`: database has a sorted lookup structure → find instantly.
We also added `@@index([groupId, createdAt])` for "get last N messages in a group" — the most common query in a chat app.

**Q: Why use transactions?**
Creating a group needs 2 DB writes: create the group + add creator as member.
Without transaction: if step 2 crashes, you have a group with no admin. Bad state.
With `$transaction()`: if any step fails, all steps roll back. Database stays consistent.

**Q: What is the difference between Phase 1 and Phase 2?**
Phase 1: User must manually refresh to see new messages.
Phase 2: Frontend calls `setInterval(fetchMessages, 10000)` — automatically re-fetches every 10 seconds. Zero backend changes.
Trade-off: better UX but more server load.

**Q: Why is polling bad at scale?**
1000 users × 6 requests/min = 6000 requests/minute just to check for new messages.
Most return empty. Server is busy doing pointless work.
WebSockets (Phase 3) eliminate this: server only sends data when something actually changes.

**Q: What is a WebSocket?**
HTTP: one request → one response → connection closes. Client must ask for everything.
WebSocket: persistent two-way connection. Server can send data WITHOUT client asking.
Perfect for chat: when User A sends a message, server instantly pushes it to User B.

**Q: What is BullMQ? Why not just use setTimeout?**
`setTimeout` is in-memory — if server crashes, the job is lost.
BullMQ stores jobs in Redis — jobs survive server restarts.
BullMQ also handles: retries on failure, multiple workers, job prioritization, monitoring.

**Q: Why use background jobs for AI summaries?**
Gemini AI call takes 2-5 seconds. If done inside an HTTP request, the API is blocked.
Background job: HTTP request returns instantly → worker handles the slow work separately.
Users never experience slowness from AI operations.

**Q: How does JWT authentication work end-to-end?**
1. User logs in → server verifies password → creates JWT with user id inside → sends to client
2. Client stores JWT in localStorage
3. Every future request: client sends `Authorization: Bearer <token>` header
4. Server's JwtAuthGuard reads header → verifies signature → extracts user id
5. Controller receives `@CurrentUser()` = the actual user from DB
6. If token is invalid/expired: 401 Unauthorized is returned, controller never runs

---

## PHASE 4 — DAILY AI CHAT SUMMARY (BullMQ + Redis + Gemini)

### The Big Idea

Every 24 hours, a background robot:
1. Wakes up (triggered by BullMQ repeatable job)
2. Finds every group that had messages in the last 24h
3. Sends those messages to Google Gemini AI
4. Posts the AI's summary back as a SYSTEM message
5. Broadcasts it live via WebSocket to all connected users

Users see a purple "AI Daily Summary" card appear in the chat — automatically, with no one pressing a button.

---

### New Concepts — Deep Explanation

#### Redis
- An in-memory database — data is stored in RAM (not disk) so reads/writes are 10-100x faster than PostgreSQL
- Used by BullMQ as its storage backend — every job, status, retry count is a Redis key
- Check what's in Redis: `redis-cli KEYS "bull:*"` → see all BullMQ keys

#### BullMQ — How It Works
```
PRODUCER (SummaryScheduler)
  queue.add('chat-summary-scheduler', {}, { repeat: { every: 86400000 } })
  ↓
REDIS stores the job under: bull:chat-summary:waiting
  ↓
WORKER (SummaryProcessor) polls Redis, picks up the job
  ↓
process(job) runs your code
  ↓
Job marked as 'completed' or 'failed' in Redis
```

The PRODUCER and WORKER are completely separate. Producer just drops the job in Redis and walks away. Worker picks it up when ready. This is why background jobs don't block your API.

#### Repeatable Jobs
BullMQ stores the schedule IN REDIS — not in your code's memory.
So if the server restarts, the schedule is still there. It was saved when `queue.add(..., { repeat: { every: 86400000 } })` first ran.
The scheduler does NOT run on the server restart — BullMQ reads from Redis and continues from where it left off.

#### Vercel AI SDK
A thin wrapper that:
1. Formats your prompt into the correct JSON body for each AI provider
2. Adds authentication headers automatically (uses your GEMINI_API_KEY)
3. Makes the HTTPS POST to `https://generativelanguage.googleapis.com/...`
4. Parses the response and returns just the `.text` string

```typescript
import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';

const google = createGoogleGenerativeAI({ apiKey: 'AIza...' });
const { text } = await generateText({
  model: google('gemini-2.0-flash'),
  prompt: 'Summarize this chat...',
});
```

#### SYSTEM Messages
Messages with `type: 'SYSTEM'` in the DB have `userId: null` (no real user).
The chat UI already handles this — `type === 'SYSTEM'` renders as the purple AI card.
The Prisma schema has `userId Int?` (nullable) specifically for this.

---

### File Map — Phase 4

```
backend/src/summary/
  summary.module.ts      → NestJS module: registers queue + providers
  summary.scheduler.ts   → Runs on startup, adds repeatable job to Redis
  summary.processor.ts   → Worker: picks up jobs, orchestrates the flow
  summary.service.ts     → Calls Gemini API, returns summary text
  summary.controller.ts  → POST /summary/trigger-now (for testing/demo)

backend/.env
  GEMINI_API_KEY = your key from aistudio.google.com
  REDIS_HOST     = localhost
  REDIS_PORT     = 6379
```

---

### The Exact Job Flow (line by line)

**Step 1 — App starts**
`SummaryScheduler.onModuleInit()` runs automatically (NestJS lifecycle hook).
It calls `queue.add('chat-summary-scheduler', {}, { repeat: { every: 86400000 } })`.
BullMQ writes the job schedule to Redis. Done. The scheduler's job is finished.

**Step 2 — 24 hours later**
BullMQ reads Redis, sees the job is due, creates a new job entry.
`SummaryProcessor.process(job)` is called automatically.

**Step 3 — Find active groups**
```typescript
const since = new Date(Date.now() - 24 * 60 * 60 * 1000); // 24h ago
const activeGroups = await this.db.message.findMany({
  where: { type: 'USER', createdAt: { gte: since } },
  select: { groupId: true },
  distinct: ['groupId'],   // like SQL DISTINCT — no duplicates
});
```

**Step 4 — For each group: fetch, summarize, save, broadcast**
```typescript
// Fetch messages
const messages = await this.db.message.findMany({
  where: { groupId, type: 'USER', createdAt: { gte: since } },
  include: { user: { select: { name: true } } },
});

// Call Gemini
const summaryText = await this.summaryService.generateSummary(formatted, group.name);

// Save as SYSTEM message
const savedMessage = await this.db.message.create({
  data: { content: fullContent, type: 'SYSTEM', groupId, userId: null },
  include: { user: { select: { id: true, name: true, avatar: true } } },
});

// Broadcast via WebSocket
this.chatGateway.broadcastSystemMessage(groupId, savedMessage);
```

---

### How to Test Without Waiting 24 Hours

```bash
# 1. Get a JWT token (login via frontend, or register a test user):
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Test","email":"t@t.com","password":"password123"}'

# 2. Copy the token from the response, then:
curl -X POST http://localhost:3000/summary/trigger-now \
  -H "Authorization: Bearer YOUR_TOKEN_HERE"

# 3. Watch the backend terminal — you'll see:
# [SummaryProcessor] Found N active group(s)
# [SummaryService]   Calling Gemini for group "..." (X messages)
# [SummaryProcessor] ✅ Summary posted to group "..."

# 4. Open the chat in the browser — purple AI card appears instantly
```

---

### Gemini API Key — How to Get a Working Key

The free tier key may show "quota exceeded" (limit: 0). To get one that works:
1. Go to aistudio.google.com → "Get API Key" → "Create API key"
2. Standard keys start with `AIza...`
3. Paste it in `backend/.env` as `GEMINI_API_KEY=AIza...`
4. Restart the backend: `npm run start:dev`

The code has a **fallback summary** built in — if Gemini fails, it generates a basic summary from the messages directly (no AI needed). This ensures the demo always works.

---

### Presentation Q&A — Phase 4

**Q: What is BullMQ and why do we use it instead of setTimeout?**
`setTimeout` lives in Node.js memory. If the server crashes, restarts, or deploys, all scheduled timeouts are lost — jobs just disappear.
BullMQ stores every job in Redis (a separate database). Jobs survive server crashes, restarts, and deploys. BullMQ also gives you: automatic retries on failure, job status tracking, multiple workers processing in parallel, and a built-in dashboard.

**Q: What is the role of Redis in this system?**
Redis is BullMQ's storage. Every job in the queue is a key in Redis.
- `bull:chat-summary:waiting` → jobs waiting to be picked up
- `bull:chat-summary:active` → jobs currently being processed
- `bull:chat-summary:completed` → finished jobs (kept briefly for debugging)
- `bull:chat-summary:failed` → failed jobs (kept for retry or inspection)
Run `redis-cli KEYS "bull:*"` to see them live.

**Q: How does the AI summary actually get into the chat?**
1. Worker calls Gemini API → gets text back
2. Worker saves it to DB as `{ type: 'SYSTEM', userId: null }`
3. Worker calls `chatGateway.broadcastSystemMessage(groupId, message)`
4. Gateway calls `this.server.to('group:2').emit('new-message', message)`
5. Every browser in that room receives the event
6. Frontend's `socket.on('new-message', ...)` fires → `setQueryData` → React re-renders → purple card appears

**Q: What is a repeatable job and how does it know when to run?**
When you call `queue.add('job-name', {}, { repeat: { every: 86400000 } })`, BullMQ writes the schedule to Redis.
Every time the job runs and completes, BullMQ calculates: `lastRun + interval = nextRun`, and schedules the next occurrence.
The job schedule lives in Redis — not in your Node.js process — so it persists across restarts.

**Q: What happens if Gemini is unavailable?**
The `try/catch` in `processGroup()` catches any Gemini error.
It falls back to `buildFallbackSummary()` which builds a basic summary directly from the messages (no AI).
The job still completes successfully — a summary still gets posted.
BullMQ marks the job as `completed` (not `failed`), so it's not retried unnecessarily.

**Q: Why is the AI call in a background job and not in the HTTP request?**
Gemini takes 2-5 seconds. If a user hits an endpoint that waits for Gemini, they wait 5 seconds for a response — terrible UX.
In a background job: the HTTP endpoint returns instantly (`"job queued"`), and the actual work happens asynchronously in the worker.
The result appears in the chat UI via WebSocket push — no polling needed.


---

## PHASE 5 — DISTRIBUTED WORKERS AND BULLMQ FLOWS

### The Big Idea

Phase 4 was one worker doing everything. Phase 5 splits every step into its own queue and worker. A BullMQ FlowProducer creates a tree of jobs where each level waits for the level below it to finish first.

---

### New Concept: BullMQ FlowProducer

Normal BullMQ (Phase 4):
```
queue.add('job', data)
Worker picks it up → runs process() → done
```

BullMQ Flows (Phase 5):
```
flowProducer.add({
  parent: { name: 'group-summary', queue: 'group-summary-queue' },
  children: [
    { name: 'publish-summary', queue: 'publish-queue', children: [
      { name: 'save-summary', queue: 'save-queue', children: [
        { name: 'generate-ai-summary', queue: 'ai-queue', children: [
          { name: 'fetch-messages', queue: 'fetch-queue' }  ← runs FIRST
        ]}
      ]}
    ]}
  ]
})
```

All jobs are added to Redis atomically (in one operation). BullMQ then:
1. Puts children in "waiting" state → workers process them
2. Puts parent in "waiting-children" state → blocked until all children done
3. As each child completes, BullMQ checks: "are all siblings done?"
4. When ALL children done → parent moves to "waiting" → parent worker picks it up

---

### Job States in BullMQ

```
waiting          → job is ready to be processed by a worker
active           → a worker is currently running process()
waiting-children → parent job waiting for all children to complete
completed        → process() returned successfully, result stored in Redis
failed           → process() threw an error, retrying or dead
```

You can see these in Redis:
```bash
redis-cli KEYS "bull:fetch-queue:*"
redis-cli KEYS "bull:ai-queue:*"
```

---

### How Data Passes Between Workers

Each worker's `process()` returns a value. That value is stored in Redis.
The next worker reads it via `job.getChildrenValues()`:

```
fetch.worker.ts   → returns: FetchedMessage[]
                             ↓ stored in Redis
ai.worker.ts      → childValues = await job.getChildrenValues()
                  → messages = Object.values(childValues)[0]  // the array
                  → calls Gemini, returns: string
                             ↓ stored in Redis
save.worker.ts    → childValues = await job.getChildrenValues()
                  → summaryText = Object.values(childValues)[0]  // the string
                  → saves to DB, returns: message ID (number)
                             ↓ stored in Redis
publish.worker.ts → childValues = await job.getChildrenValues()
                  → messageId = Object.values(childValues)[0]
                  → fetches from DB, broadcasts via WebSocket
```

---

### File Map — Phase 5

```
backend/src/summary-distributed/
  distributed.module.ts              → registers 5 queues + FlowProducer + 6 workers
  distributed-scheduler.service.ts  → registers repeatable job on startup
  distributed.controller.ts         → POST /distributed/trigger-now

  workers/
    scheduler.worker.ts      → @Processor('scheduler-queue')
                               finds active groups, calls flowProducer.add()

    group-summary.worker.ts  → @Processor('group-summary-queue')
                               parent job, runs LAST after all children done

    fetch.worker.ts          → @Processor('fetch-queue')
                               queries messages from DB, returns array

    ai.worker.ts             → @Processor('ai-queue')
                               reads fetch result, calls Gemini, returns text

    save.worker.ts           → @Processor('save-queue')
                               reads AI text, saves SYSTEM message, returns ID

    publish.worker.ts        → @Processor('publish-queue')
                               reads message ID, broadcasts via WebSocket
```

---

### Execution Order (bottom → top in the tree)

```
① fetch-messages    → queries DB → 5 messages found
② generate-ai-summary → reads messages → calls Gemini → summary text
③ save-summary      → reads text → saves to DB → message id:18
④ publish-summary   → reads id → broadcasts → ✅ Broadcasted to room group:2
⑤ group-summary     → parent completes → ✅ Full pipeline complete
```

Each step literally cannot start until the step below it finishes — guaranteed by BullMQ's "waiting-children" state.

---

### Why This Architecture Matters (what to say in the presentation)

**Scalability:** Each queue/worker can be scaled independently.
- AI is slow → run 10 AI workers
- Fetch is fast → 1 fetch worker is enough
- In Phase 4: you had to scale EVERYTHING together even if only AI was slow

**Fault isolation:** If the AI step fails, only the AI job retries. The fetch job (already completed) does NOT re-run. Each step's result is safe in Redis.

**Monitoring:** You can see exactly which step is running, stuck, or failed. In Phase 4 it was a black box.

---

### How to Test (Demo)

```bash
# 1. First send some messages in any group via the browser

# 2. Trigger the distributed flow:
curl -X POST http://localhost:3000/distributed/trigger-now \
  -H "Authorization: Bearer YOUR_TOKEN"

# 3. Watch the backend terminal — you see each worker fire in order:
# [scheduler-queue] Found 1 active group(s)
# [fetch-queue]     Found 5 messages → returning to parent
# [ai-queue]        Summary generated (156 chars)
# [save-queue]      SYSTEM message saved → id:18
# [publish-queue]   ✅ Broadcasted to room group:2

# 4. The purple AI card appears live in the browser chat
```

---

### Presentation Q&A — Phase 5

**Q: What is a BullMQ Flow and how is it different from a regular job?**
A regular job is a single unit of work added to one queue. A BullMQ Flow is a tree of jobs across multiple queues, added atomically. BullMQ tracks parent-child relationships in Redis and guarantees the parent only runs after all children complete.

**Q: What is the "waiting-children" state?**
A special BullMQ state for parent jobs. The parent is in Redis but blocked — its worker won't pick it up until every child job has reached "completed" state. Once the last child finishes, BullMQ automatically moves the parent to "waiting" so a worker can process it.

**Q: How does data flow between workers?**
Each worker's `process()` return value is stored in Redis. The next worker in the chain calls `job.getChildrenValues()` to read those stored results. It's like shared memory, but persisted in Redis so it survives restarts.

**Q: Why use nested flows for sequential execution?**
In a flat flow (all children at the same level), all children run in parallel. Nested flows make each level wait for the level below it first — giving sequential execution. Our pipeline needs sequence (you can't summarize before fetching, can't save before summarizing).

**Q: What happens if one child job fails?**
BullMQ retries the failed child (up to the configured `attempts` count). The parent stays in "waiting-children". If the child exhausts retries, it goes to "failed" state — the parent is never unblocked and also fails. Each failed job is stored in Redis and can be inspected.

**Q: Why can each queue be scaled independently?**
Every worker is a separate process that polls one specific queue. You can run 10 instances of the AI worker (each polling `ai-queue`) while running only 1 instance of the fetch worker. In Phase 4, scaling meant duplicating the entire pipeline.
