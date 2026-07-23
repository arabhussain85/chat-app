# Chat App — Complete Study Notes
# Everything you need to explain in your final presentation

---

## HOW TO READ THIS FILE
- Each section = one concept
- "WHERE" = which file, which line
- "WHY" = why we did it this way
- "HOW TO CHANGE" = what you'd touch if requirements changed
- "EXPLAIN IT AS" = how to say it in your presentation

---

## THE BIG PICTURE — HOW THE APP EVOLVES

```
Phase 1: REST API
  Client asks → Server answers → Connection closes
  Problem: You only see new messages if you refresh manually.

Phase 2: Polling
  Client asks every 10 seconds automatically
  Problem: Wasteful — 99% of requests return nothing new.

Phase 3: WebSocket (real-time)
  Permanent pipe — server PUSHES messages to client instantly
  Problem: Hard to scale to millions of users on one server.

Phase 4: AI Summary (background jobs)
  A scheduled job runs every 24 hours → reads messages → asks Gemini AI → posts summary
  Problem solved: Off-load heavy AI work to a background queue (BullMQ).
```

---

## FOLDER STRUCTURE

```
chat-app/
├── backend/          ← NestJS (Node.js) server
│   ├── src/
│   │   ├── main.ts              ← App entry point. Starts the server.
│   │   ├── app.module.ts        ← ROOT module. Lists every feature.
│   │   ├── database/            ← Prisma connection to PostgreSQL
│   │   ├── auth/                ← Register + Login APIs
│   │   ├── groups/              ← Create/Join/List groups
│   │   ├── messages/            ← Send/Get messages
│   │   ├── chat/                ← WebSocket gateway (Phase 3)
│   │   └── summary/             ← BullMQ AI jobs (Phase 4)
│   └── prisma/
│       └── schema.prisma        ← Database table definitions
│
└── frontend/         ← Next.js (React) app
    └── src/
        ├── app/
        │   ├── auth/page.tsx        ← Login & Register page
        │   ├── groups/page.tsx      ← List of groups
        │   └── groups/[id]/page.tsx ← The actual chat screen
        ├── lib/
        │   ├── api.ts               ← All HTTP calls (axios)
        │   ├── auth.ts              ← Save/read JWT token
        │   └── socket.ts            ← WebSocket connection (Phase 3)
        └── types/index.ts           ← TypeScript shapes (User, Group, Message)
```

---

## PHASE 1 — REST API

### What is REST?
REST = Representational State Transfer.
It's a style of building APIs using HTTP.
Every action is a URL + HTTP method:

| What you want to do  | Method | URL                          |
|----------------------|--------|------------------------------|
| Register a new user  | POST   | /auth/register               |
| Login               | POST   | /auth/login                  |
| Create a group      | POST   | /groups                      |
| Get all groups      | GET    | /groups                      |
| Join a group        | POST   | /groups/:id/join             |
| Send a message      | POST   | /groups/:id/messages         |
| Get messages        | GET    | /groups/:id/messages         |

### What is NestJS?
NestJS is a framework for Node.js that organizes your code into:
- **Controllers** — handle incoming HTTP requests (the "door")
- **Services** — contain the business logic (the "brain")
- **Modules** — group related Controllers + Services into a "box"

Request flow:
```
Browser → Controller → Service → Database (Prisma) → PostgreSQL
                ↑
         Guards (JWT check)
```

---

### FILE-BY-FILE BREAKDOWN — BACKEND

#### `backend/src/main.ts`
**What it does:** Starts the entire NestJS app on port 3000.
**Key lines to know:**
```typescript
app.enableCors()
// Allows the frontend (localhost:3001) to call the backend (localhost:3000)
// Without this, browsers block cross-origin requests (CORS policy)

app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }))
// Every incoming request body is automatically validated
// whitelist: true → strips out any fields that aren't in the DTO
// transform: true → converts "3" (string) to 3 (number) automatically

app.useGlobalFilters(new GlobalExceptionFilter())
// Catches any error thrown anywhere in the app and sends a clean JSON response
```
**HOW TO CHANGE:** Change `port` to use a different port number.

---

#### `backend/prisma/schema.prisma`
**What it does:** Defines the DATABASE TABLES.
Every `model` = one table in PostgreSQL.

```prisma
model User {
  id        Int      @id @default(autoincrement())  // primary key, auto-increments
  name      String
  email     String   @unique                         // no two users same email
  password  String?                                  // ? = nullable (Google users have no password)
  createdAt DateTime @default(now())                 // auto-set when record created
  
  memberships GroupMember[]   // a user can be in many groups (one-to-many)
  messages    Message[]       // a user can send many messages
  
  @@index([email])   // index on email = faster lookup when we search by email
}

model Group {
  id      Int    @id @default(autoincrement())
  name    String
  ownerId Int               // which user created this group (foreign key)
  
  members  GroupMember[]
  messages Message[]
}

model GroupMember {
  userId  Int
  groupId Int
  role    String  @default("member")  // "admin" or "member"
  
  user  User  @relation(...)    // links back to User table
  group Group @relation(...)    // links back to Group table
  
  @@unique([userId, groupId])   // a user can only join a group ONCE
}

model Message {
  id      Int         @id @default(autoincrement())
  content String
  type    MessageType @default(USER)   // USER or SYSTEM (AI summary)
  
  userId  Int?    // ? = nullable — SYSTEM messages have no user
  groupId Int
  
  @@index([groupId, createdAt])  // speeds up "get last 50 messages in group X"
}
```

**WHY RELATIONSHIPS?**
Without foreign keys, you'd store groupId in messages manually and nothing would stop you
from putting an invalid groupId. Foreign keys enforce that the group MUST exist.

**HOW TO CHANGE:**
- Add a column → add it to the model → run `npx prisma migrate dev --name add_column_name`
- Prisma auto-generates the SQL for you.
- After migration, `npx prisma generate` regenerates the TypeScript client.

**HOW TO RUN MIGRATION:**
```bash
cd backend
npx prisma migrate dev --name your_change_name
```

---

#### `backend/src/database/database.service.ts`
```typescript
@Injectable()
export class DatabaseService extends PrismaClient implements OnModuleInit {
  async onModuleInit() {
    await this.$connect(); // opens the DB connection when app starts
  }
}
```
**What it does:** Wraps PrismaClient so it works with NestJS's dependency injection.
**HOW TO USE:** Inject it anywhere: `constructor(private db: DatabaseService)`
Then use: `this.db.user.findMany()`, `this.db.message.create()`, etc.

---

#### `backend/src/auth/auth.service.ts`
**What it does:** Register and Login logic.

**REGISTER flow:**
```
1. Check email not already used → throw ConflictException if it is
2. Hash the password: bcrypt.hash(password, 10)
   - "10" = salt rounds. More rounds = slower but more secure.
   - We NEVER store plain text passwords.
3. Save user to DB
4. Generate JWT token and return it
```

**LOGIN flow:**
```
1. Find user by email
2. bcrypt.compare(plainPassword, hashedPassword) → true/false
3. If match → generate JWT token
```

**What is a JWT?**
JWT = JSON Web Token. A signed string that proves "this is user #5".
It has 3 parts: `header.payload.signature`
- payload = `{ sub: 5, email: "a@b.com", iat: 1234, exp: 5678 }`
- signature = proves the server created it (can't be faked without JWT_SECRET)
- The client stores it and sends it with every request in the `Authorization: Bearer <token>` header

**HOW TO CHANGE:**
- Change token expiry: update `JWT_EXPIRES_IN` in `.env` (e.g., "30d" = 30 days)
- Change hash strength: change `10` in `bcrypt.hash(password, 10)` (12 is more secure)

---

#### `backend/src/auth/guards/jwt-auth.guard.ts`
**What it does:** Protects routes. Before any protected controller runs,
this guard reads the Bearer token, verifies it, and puts the user in `request.user`.
**WHERE IT'S USED:** Every controller except auth has `@UseGuards(JwtAuthGuard)`.
**HOW IT WORKS:**
```
Request comes in → Guard reads Authorization header →
JWT verified by passport-jwt strategy →
DatabaseService.findUnique({ where: { id: payload.sub } }) →
If found: request.user = that user → controller runs
If not: 401 Unauthorized is returned
```

---

#### `backend/src/common/decorators/current-user.decorator.ts`
```typescript
export const CurrentUser = createParamDecorator(
  (data, ctx) => ctx.switchToHttp().getRequest().user
)
```
**What it does:** A shortcut to get the logged-in user in any controller method.
Instead of writing `req.user` manually, you write `@CurrentUser() user: any`.
**WHERE IT'S USED:** `groups.controller.ts`, `messages.controller.ts`

---

#### `backend/src/groups/groups.service.ts`
**Key concept: Transactions**
```typescript
return this.db.$transaction(async (tx) => {
  const group = await tx.group.create(...);   // step 1
  await tx.groupMember.create(...);           // step 2
  return group;
});
```
**WHY:** If step 2 fails, step 1 is automatically rolled back.
You never have a group with no members.
A transaction = "all or nothing".

**Indexes used:**
- `@@index([groupId])` on GroupMember → fast lookup "who is in group 5?"
- `@@index([ownerId])` on Group → fast lookup "which groups does user 3 own?"

---

#### `backend/src/messages/messages.service.ts`
**Key concept: Pagination**
```typescript
const skip = (page - 1) * limit;   // page 1 → skip 0, page 2 → skip 50
this.db.message.findMany({ skip, take: limit })
```
**WHY:** Don't load 10,000 messages at once. Load 50 at a time.
`skip` = how many to jump over. `take` = how many to return.
Page 1: skip=0, take=50 → messages 1-50
Page 2: skip=50, take=50 → messages 51-100

**HOW TO CHANGE:**
- Change default page size: change `limit ?? 50` to a different number
- Add cursor-based pagination instead (faster for large datasets): use `cursor` instead of `skip`

---

### FILE-BY-FILE BREAKDOWN — FRONTEND

#### `frontend/src/lib/auth.ts`
**What it does:** Saves/reads/removes the JWT token from localStorage.
```typescript
localStorage.setItem('token', token)   // save after login
localStorage.getItem('token')          // read to check if logged in
localStorage.removeItem('token')       // remove on logout
```
**WHERE IT'S USED:** Called in auth/page.tsx after login/register.
Axios interceptor in api.ts reads it to add to every request.

---

#### `frontend/src/lib/api.ts`
**What it does:** All HTTP calls in one place.
```typescript
const api = axios.create({ baseURL: 'http://localhost:3000' })

// This interceptor runs BEFORE every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
    // This is how the backend knows who you are
  }
  return config
})
```
**WHY ONE FILE?** If the backend URL changes, you change it in ONE place, not everywhere.
**HOW TO CHANGE:**
- Backend moves to port 4000? Change `baseURL: 'http://localhost:4000'`
- Add a new API call: add a new export function at the bottom

---

#### `frontend/src/app/auth/page.tsx`
**What it does:** Login/Register form.
**Key pattern — controlled input:**
```typescript
const [form, setForm] = useState({ name: '', email: '', password: '' })

<input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
```
`...form` = spread operator = copies all existing fields, then overwrites just `email`.
React "controls" the input — the state IS the source of truth.

**Flow on submit:**
```
handleSubmit() →
  isLogin ? login(email, password) : register(name, email, password) →
  save token to localStorage →
  navigate to /groups
```
**BUG WE FIXED:** Password input had `value={form.email}` → changed to `value={form.password}`

---

#### `frontend/src/app/groups/page.tsx`
**What it does:** Shows all groups, lets you create a group or open one.
**Key patterns:**
```typescript
useEffect(() => {
  if (!isLoggedIn()) { router.push('/auth'); return }  // auth guard
  fetchGroups()
}, []) // [] = run once when page loads
```
**HOW TO CHANGE:**
- Show only YOUR groups (not all): change `getGroups()` to call a different endpoint
- Add search: add an input + filter the `groups` array before `.map()`

---

## PHASE 2 — POLLING

### What is Polling?
The frontend automatically re-calls the same API every N seconds.
No backend changes needed — the backend just handles more requests.

**WHERE IT LIVES:** `frontend/src/app/groups/[id]/page.tsx`

```typescript
// useRef stores the interval ID without causing re-render
const intervalRef = useRef<NodeJS.Timeout | null>(null)

useEffect(() => {
  fetchMessages() // load immediately

  // START: call fetchMessages() every 10 seconds
  intervalRef.current = setInterval(() => {
    fetchMessages()
  }, 10000) // 10000 ms = 10 seconds

  // CLEANUP: when user leaves the page, stop the timer
  // Without this, it keeps running forever → memory leak
  return () => {
    if (intervalRef.current) clearInterval(intervalRef.current)
  }
}, [groupId]) // re-run if user navigates to a different group
```

**WHAT IS useRef?**
`useState` → changing value re-renders the component (UI updates)
`useRef` → changing value does NOT re-render (no UI update needed)
We use `useRef` for the interval ID because we don't need to show it on screen.

**PROOF IT'S WORKING:**
The header shows "Last updated: 1:08:33 PM (polling every 10s)"
Watch the time — it updates every 10 seconds automatically.

### Polling: Advantages vs Disadvantages
| Advantage | Disadvantage |
|-----------|--------------|
| Simple — no new tech needed | Wasteful — requests happen even when nothing changed |
| Works everywhere | Server gets more load with more users |
| Easy to debug (just HTTP) | 10s delay — not truly "real-time" |
| No persistent connection needed | 100 users × 6 requests/min = 600 req/min just for updates |

**WHY POLLING IS THE "WRONG" SOLUTION BUT A VALID PHASE:**
It demonstrates WHY WebSockets were invented. The problem gets worse as users scale.
With 1000 users each polling every 10s → 6000 API calls per minute just to check for new messages.
Most of those calls return nothing new.

---

## GIT BRANCH STRUCTURE

```
main
├── feature/rest-chat        ← Phase 1: REST only
├── feature/chat-polling     ← Phase 2: + polling (you are HERE)
├── feature/chat-websocket   ← Phase 3: + WebSocket
└── feature/chat-summary     ← Phase 4: + AI background jobs
```

**HOW TO SWITCH PHASES:**
```bash
git checkout feature/rest-chat      # see Phase 1
git checkout feature/chat-polling   # see Phase 2
git checkout feature/chat-websocket # see Phase 3
git checkout feature/chat-summary   # see Phase 4
```

**HOW TO SEE WHAT CHANGED BETWEEN PHASES:**
```bash
git diff feature/rest-chat feature/chat-polling
# Shows exactly what lines were added for polling
```

---

## DATABASE — HOW TO MANAGE

**View current schema:**
Open `backend/prisma/schema.prisma`

**Add a new column:**
1. Edit schema.prisma (add the field)
2. `cd backend && npx prisma migrate dev --name add_field_name`
3. Code updates automatically (Prisma regenerates types)

**View what's in the database:**
```bash
cd backend && npx prisma studio
# Opens a UI at http://localhost:5555 to browse all tables
```

**Reset the database (WARNING: deletes all data):**
```bash
npx prisma migrate reset
```

---

## ENVIRONMENT VARIABLES — `backend/.env`

```
DATABASE_URL    → PostgreSQL connection string
JWT_SECRET      → Secret key to sign/verify JWT tokens (keep this private!)
JWT_EXPIRES_IN  → "7d" = token expires after 7 days
REDIS_HOST      → Where Redis is running (Phase 4)
GEMINI_API_KEY  → Google AI key (Phase 4)
```

**HOW TO CHANGE:**
- Change the secret: update `JWT_SECRET` → all existing tokens become invalid (users log out)
- Change expiry: update `JWT_EXPIRES_IN` → "1d", "30d", "1h"

---

## HOW A REQUEST TRAVELS (FULL TRACE)

Example: User sends "hello" message

```
1. Frontend (groups/[id]/page.tsx)
   handleSend() is called
   sendMessage(groupId, "hello") is called from api.ts

2. api.ts (frontend/src/lib/api.ts)
   axios.post('http://localhost:3000/groups/5/messages', { content: "hello" })
   Headers: { Authorization: "Bearer eyJ..." }

3. Backend receives HTTP request at port 3000

4. JwtAuthGuard (backend/src/auth/guards/jwt-auth.guard.ts)
   Reads the Bearer token
   Calls JwtStrategy.validate() → finds user in DB
   Sets request.user = { id: 3, name: "Arab", email: "..." }

5. MessagesController (backend/src/messages/messages.controller.ts)
   @Post() create() is called
   @CurrentUser() gets { id: 3, ... } from request.user
   Calls messagesService.create(3, 5, { content: "hello" })

6. MessagesService (backend/src/messages/messages.service.ts)
   Checks GroupMember table: is user 3 in group 5? Yes.
   db.message.create({ content: "hello", userId: 3, groupId: 5, type: "USER" })
   Returns the saved message with user data included

7. Response goes back to frontend
   Status 201 Created
   Body: { id: 42, content: "hello", user: { name: "Arab" }, createdAt: "..." }

8. Frontend
   setContent('')   ← clear the input box
   fetchMessages()  ← re-fetch to show the new message
```

---

## CONCEPTS YOUR PRESENTATION WILL ASK ABOUT

### "What is an ORM?"
ORM = Object-Relational Mapper. Instead of writing raw SQL:
```sql
SELECT * FROM messages WHERE group_id = 5 ORDER BY created_at ASC LIMIT 50;
```
You write TypeScript:
```typescript
db.message.findMany({ where: { groupId: 5 }, orderBy: { createdAt: 'asc' }, take: 50 })
```
Prisma is the ORM. It translates your TypeScript into SQL automatically.

### "What is database indexing?"
An index is like the index at the back of a book.
Without index: to find all messages in group 5, scan ALL messages (slow for big tables).
With `@@index([groupId])`: jump directly to group 5's messages (fast).
We added: `@@index([groupId, createdAt])` → super fast for "get last N messages in a group".

### "What is middleware? What is a guard?"
Middleware = code that runs between the request arriving and the controller handling it.
Guard = a special middleware that returns true/false ("is this request allowed?")
Our `JwtAuthGuard` is a guard → if no valid token, returns 401. Controller never runs.

### "What is CORS?"
Browsers block JavaScript from calling a server on a DIFFERENT domain by default.
Frontend is on `localhost:3001`. Backend is on `localhost:3000`. Different ports = different "origin".
`app.enableCors()` in main.ts tells the backend: "allow requests from any origin".
In production you'd whitelist specific domains: `app.enableCors({ origin: 'https://yourdomain.com' })`

### "Why did we use transactions?"
When creating a group, we need TWO database writes:
1. Create the group
2. Add the creator as a member

If step 1 succeeds but step 2 crashes → we have a group with no members. Bad state.
`this.db.$transaction([...])` → if ANY step fails, ALL steps are rolled back. Consistent state.

### "What is the difference between Phase 1 and Phase 2?"
Phase 1: User has to manually press refresh to see new messages. Like refreshing email.
Phase 2: The browser automatically asks the server "anything new?" every 10 seconds.
No backend changes — only the frontend changed (added `setInterval`).
The trade-off: more server load (6 requests per minute per user), but user experience is better.

---

## RUNNING THE APP

```bash
# Backend (port 3000)
cd backend
npm run start:dev      # dev mode — auto-restarts when you save files

# Frontend (port 3001)
cd frontend
npm run dev

# Database browser (see all data)
cd backend
npx prisma studio      # opens http://localhost:5555
```

**To stop:** Ctrl+C in each terminal.
