# QSM Trading — Inventory & Accounting System

Production-ready foundation for the QSM Trading platform: a premium
light-green (Light Green + Mint Green + Forest Green + White) admin
application with secure administrator authentication. Inventory, purchasing,
sales, shipping and accounting modules are added on top of this foundation.

## Architecture

```
QSM-Trading/
├── Backend/                 Node.js + Express + TypeScript API
│   ├── src/
│   │   ├── config/          Environment validation, structured logging
│   │   ├── database/        MongoDB (Mongoose) connection management
│   │   ├── modules/auth/    Controller, service, routes, validation, types
│   │   ├── middlewares/     Auth, CSRF, rate limiting, errors, request IDs
│   │   ├── models/          Admin, Session, AuditLog
│   │   ├── utils/           Errors, responses, session tokens
│   │   ├── constants/       Cookie names and roles
│   │   ├── types/           Express request augmentation
│   │   ├── app.ts           Express application configuration
│   │   └── server.ts        Startup, index creation, graceful shutdown
│   ├── scripts/
│   │   └── create-admins.ts Private initial-admin provisioning (no HTTP route)
│   └── tests/               Vitest + Supertest (in-memory MongoDB)
└── frontend/                React + TypeScript + Vite
    ├── src/
    │   ├── app/             Router (lazy-loaded routes)
    │   ├── components/ui/   shadcn/ui-style primitives (Button, Input, …)
    │   ├── components/shared/ Logo, StatusBadge, NotFoundPage
    │   ├── features/auth/   Login page, protected route, service, schemas
    │   ├── features/dashboard/  Admin dashboard
    │   ├── features/account/    Change password
    │   ├── layouts/         Forest-green admin shell (sidebar + top bar)
    │   ├── lib/             Axios API client with CSRF handling
    │   └── styles/          Design tokens (Tailwind CSS v4 theme)
    └── e2e/                 Playwright end-to-end tests
```

### Technology stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui-style
  components, React Router, Axios, TanStack Query, React Hook Form, Zod,
  Lucide React, Sonner, date-fns, Inter font.
- **Backend:** Node.js, Express 5, TypeScript, MongoDB Atlas, Mongoose, Zod,
  bcryptjs, secure HTTP-only cookie sessions, Helmet, CORS allowlist,
  express-rate-limit, Pino logging, Compression, Cookie Parser, csrf-csrf.
- **Testing:** Vitest, Supertest, React Testing Library, User Event,
  Playwright, mongodb-memory-server (tests never touch a real database).

### Design system

All colors are centralized as design tokens in `frontend/src/styles/index.css`:

| Token | HEX | Purpose |
|---|---|---|
| Forest Green | `#174B35` | Sidebar, headings, strong accents |
| Primary Green | `#48A878` | Primary buttons, active states |
| Mint Green | `#DDF3E5` | Selected backgrounds, highlights |
| Pale Green | `#F4F9F5` | Application background |
| White | `#FFFFFF` | Cards, forms, tables, modals |
| Dark Text | `#202D25` | Primary text |
| Secondary Text | `#6B7C71` | Descriptions |
| Border | `#E5EDE7` | Dividers and borders |

Status colors: Success `#16A36A`, Warning `#F59E0B`, Danger `#DC4545`,
Information `#3685C8`. Status is always shown with a text label, never color
alone. Components must use the token utilities (`bg-forest`, `bg-primary`,
`bg-mint`, `bg-pale`, `text-ink`, `text-secondary`, `border-line`) instead of
hard-coded hex values.

## Prerequisites

- Node.js 20 or newer
- A MongoDB Atlas cluster (or any MongoDB 7+ instance) with a dedicated
  database user

## MongoDB Atlas setup

1. Create a cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Database Access**, create a dedicated user with read/write access
   to the `qsm_trading` database only.
3. Under **Network Access**, allow your server's IP address (avoid
   `0.0.0.0/0` in production).
4. Copy the connection string; it becomes `MONGODB_URI` in `Backend/.env`.

## Installation

```bash
cd Backend && npm install
cd ../frontend && npm install
```

## Environment variables

Backend — copy `Backend/.env.example` to `Backend/.env`:

| Variable | Purpose |
|---|---|
| `NODE_ENV` | `development`, `test`, or `production` |
| `PORT` | API port (default `5000`) |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `CORS_ORIGINS` | Comma-separated exact frontend origins |
| `CSRF_SECRET` | Long random secret (min. 32 characters) |
| `COOKIE_SECURE` | Empty = auto (on in production); or `true`/`false` |
| `COOKIE_SAMESITE` | `lax`, `strict`, or `none` (see deployment notes) |
| `SESSION_TTL_HOURS` | Session lifetime (default `12`) |
| `BCRYPT_ROUNDS` | Password hashing cost (default `12`) |
| `LOGIN_MAX_ATTEMPTS` / `LOGIN_LOCK_MINUTES` | Account lockout policy |
| `LOGIN_RATE_LIMIT_MAX` | Login requests per 15 minutes per IP |
| `TRUST_PROXY` | Number of trusted proxies (set behind a load balancer) |

Frontend — copy `frontend/.env.example` to `frontend/.env`:

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Backend API base, e.g. `http://localhost:5000/api/v1` |

Never commit real `.env` files; they are git-ignored.

## Create the two initial administrators

There is **no public registration**. QSM Trading starts with exactly two
`SUPER_ADMIN` accounts, created by a private script:

1. Run the provisioning script in an interactive terminal:

   ```bash
   cd Backend
   npm run create-admins
   ```

2. Type each administrator's name and password when prompted. Password
   typing is hidden, each password is confirmed, and the policy is
   12+ characters with uppercase, lowercase, a number, and a symbol.

Administrator passwords are **never written to `.env`** or any other file:
they are prompted for, bcrypt-hashed into MongoDB, and exist nowhere else.
For a client deployment, the client runs this script on their own server
and types their own passwords — they never share them with the developer.

The script is safe to rerun: existing accounts are never overwritten, and it
refuses to create further administrators once setup is complete. Admins sign
in with **Admin Name + Password** only (no email).

## Development

```bash
# Terminal 1 — backend (Nodemon + tsx, development only)
cd Backend && npm run dev

# Terminal 2 — frontend
cd frontend && npm run dev
```

Frontend: <http://localhost:5173> · API: <http://localhost:5000/api/v1>

## Production build

```bash
cd Backend && npm run build && npm start        # compiled JS, no Nodemon
cd frontend && npm run build                     # static files in dist/
```

Serve `frontend/dist` with any static host and configure an SPA fallback so
unknown paths return `index.html` (required for React Router deep links).

### CORS and cookie deployment notes

- Set `CORS_ORIGINS` to the exact production frontend origin(s).
- If the frontend and API share a registrable domain (e.g.
  `app.example.com` + `api.example.com`), `COOKIE_SAMESITE=lax` works.
- If they are on different domains, browsers treat the session cookie as
  cross-site: set `COOKIE_SAMESITE=none` and `COOKIE_SECURE=true`, and serve
  the API over HTTPS. `SameSite=None` cookies are rejected without `Secure`.
- In production, `NODE_ENV=production` makes cookies HTTPS-only by default
  and suppresses stack traces in error responses.

## API endpoints

Base path: `/api/v1`. Responses use a consistent shape:
`{ success, message, data? }` on success and
`{ success: false, message, code, requestId }` on error.

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | — | Health status (no sensitive details) |
| GET | `/auth/csrf` | — | Issue a CSRF token for mutating requests |
| POST | `/auth/login` | — | Sign in with admin name + password |
| GET | `/auth/me` | Cookie | Current authenticated admin |
| POST | `/auth/logout` | Cookie + CSRF | Revoke the current session |
| POST | `/auth/change-password` | Cookie + CSRF | Change password; revokes all sessions |
| GET/POST/PATCH | `/vehicles`, `/vehicles/:id`, `/vehicles/vin/:vin` | Cookie (+CSRF) | Vehicle registry; unique normalized VIN |
| GET/POST/PATCH | `/auction-purchases`, `/local-purchases` (+`/:id`) | Cookie (+CSRF) | Purchases with itemized acquisition costs |
| GET/POST | `/auction-sales`, `/local-sales` (+`/:id`, `/:id/cancel`) | Cookie (+CSRF) | Sales with net proceeds and realized profit/loss |
| GET/POST | `/purchase-payments`, `/sale-payments` (+`/:id/reverse`) | Cookie (+CSRF) | Multiple payments, balances, reversals |
| GET | `/reports/profit-loss`, `/reports/trading-summary`, `/reports/monthly-trading` | Cookie | Aggregation-based trading reports |

## Auction Trading module

Vehicles are bought from Japanese auctions or the local Japanese market and
sold through either channel — purchase source and selling channel are
independent fields, so all four combinations work. All money is integer JPY;
the backend recalculates every figure (frontend numbers are previews only):

- Total Acquisition Cost = purchase price + buyer fee + commission + related
  charges + transportation + other direct expenses + purchase tax.
- Net Sale Proceeds = gross selling price − selling expenses.
- Realized Profit/Loss = net proceeds − total acquisition cost.
- Margin = profit ÷ net proceeds × 100.

VIN/chassis numbers are normalized and unique across the whole system
(database unique index). One purchase and one active sale per vehicle;
posted payments are never deleted — corrections use reversal records, and
sale cancellation (after reversing received payments) returns the vehicle to
stock. Sale/payment creation accepts an `Idempotency-Key` header (or
`idempotencyKey` body field) so duplicate submissions cannot double-post.
Multi-collection writes run in MongoDB transactions, so production must use
MongoDB Atlas (replica set) — a standalone mongod cannot run them.

Mutating requests must send the CSRF token in the `x-csrf-token` header. The
frontend API client (`frontend/src/lib/api.ts`) handles this automatically,
including token rotation after login/logout.

## Security

- Passwords hashed with bcrypt; hashes are never returned by the API.
- Sessions are random tokens stored only as SHA-256 hashes in MongoDB,
  delivered in HTTP-only cookies; nothing auth-related is kept in
  `localStorage`.
- Login rate limiting, atomic account lockout after repeated failures,
  generic login errors (no admin-name enumeration), timing-equalized
  password checks.
- CSRF double-submit protection (csrf-csrf), strict CORS allowlist, Helmet
  headers, request body size limits, Zod validation with strict schemas
  (mass-assignment safe), NoSQL-injection-safe queries.
- Audit log records login success/failure, logout, password changes,
  lockouts, and provisioning — never passwords, tokens, or hashes.
- The backend is always the final authority for authentication; frontend
  route guards are UX only.

## Testing

```bash
cd Backend && npm test        # API + auth tests (in-memory MongoDB)
cd frontend && npm test       # component tests (React Testing Library)
```

End-to-end tests (Playwright) run against real servers and a **dedicated
test database** — never production:

```bash
cd frontend
npx playwright install chromium   # first time only
E2E_ADMIN_NAME="…" E2E_ADMIN_PASSWORD="…" npm run test:e2e
```

Also available in both packages: `npm run typecheck` and `npm run lint`.
