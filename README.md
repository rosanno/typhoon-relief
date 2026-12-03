# Typhoon Relief & Evacuation Tracker

A web app for barangay and municipal offices to coordinate disaster response: register households, track evacuation center capacity live, log relief distribution without duplicate claims, and flag vulnerable residents. Residents and volunteers get a public status page showing which centers are open and how full they are.

**Stack:** React + TypeScript + Tailwind (Vite PWA) · Node/Express + WebSocket · PostgreSQL · Leaflet/OpenStreetMap

## Quick start

Requires Node 20+ and Docker (for PostgreSQL).

```bash
docker compose up -d                       # PostgreSQL 16 on :5432 (user/pass/db: relief)

cd server
cp .env.example .env
npm install
npm run db:seed                            # applies schema + loads demo data (omit seed: npm run db:migrate)
npm run user:create -- admin "a-strong-password" admin "Your Name"   # first administrator
npm run dev                                # API + WebSocket on :4000

cd ../client                               # in a second terminal
npm install
npm run dev                                # http://localhost:5173
```

- Public page: `http://localhost:5173/`
- Staff area: `http://localhost:5173/staff` (sign in with the account you created; add more under Staff → Account)

## Features

| #   | Feature                                                                              | Where                          |
| --- | ------------------------------------------------------------------------------------ | ------------------------------ |
| 1   | Evacuation center CRUD with capacity and live occupancy                              | Staff → Centers                |
| 2   | Household and resident registry, vulnerability flags (senior, infant, PWD, pregnant) | Staff → Households, Vulnerable |
| 3   | Check-in / check-out by QR scan or manual code                                       | Staff → Check-in               |
| 4   | Relief log; a household can claim each item once per round                           | Staff → Relief                 |
| 5   | Public map and status page, live via WebSocket with polling fallback                 | `/`                            |
| 6   | Summary dashboard and CSV export (centers, households, vulnerable, distributions)    | Staff → Dashboard              |

## How the key parts work

**Seniors and infants are derived, not stored.** `residents_view` computes `is_senior` (60+) and `is_infant` (under 2) from the birthdate, so flags never go stale. PWD and pregnancy are manual checkboxes.

**Occupancy is computed, not counted by hand.** A center's occupancy is the number of open check-ins. A partial unique index guarantees one person is in at most one center, and check-in locks the center row (`FOR UPDATE`) so concurrent scans cannot overfill it. Staff can override a full center with "Admit anyway".

**Duplicate relief claims are blocked in the database.** `UNIQUE (household_id, item, round)` is the guard; the API turns a violation into a clear "DO NOT GIVE" message.

**Offline behavior (PWA).**

- The service worker precaches the app shell, and map tiles are cached as they are viewed, so pages open with no signal.
- The public page keeps the last known center data in IndexedDB and shows an "offline" badge.
- Staff writes (register household, check-in/out, relief) go into an on-device queue when the server is unreachable. Each carries a client-generated UUID that the server treats as an idempotency key, so replays after a dropped response never double-register or double-claim.
- The queue syncs automatically on reconnect and every 20 s. Actions the server rejects for good (for example a duplicate claim made offline) are shown in a red banner for staff to resolve.
- Read pages fall back to the last cached response.

**Trade-off to know about:** capacity and duplicate-claim rules can only be enforced by the server, so offline check-ins and claims are validated when they sync. The UI says so when it queues something.

## Security notes (read before real use)

- Staff sign in with personal accounts (scrypt-hashed passwords, 14-day sessions stored hashed in the database, lockout after 5 failed logins). Roles: **staff** can register households, check people in/out and log relief; **admin** can also edit centers, delete households, export CSV and manage accounts. Run behind HTTPS so passwords and tokens are not sent in the clear. Signing in needs a connection; once signed in, the app keeps working offline.
- Locked out of every admin account? Run `npm run user:create -- <username> <new-password> admin` to reset it.
- Registry data contains personal and health-related information. Run behind HTTPS, restrict database access, and follow the Data Privacy Act of 2012 (RA 10173) and your LGU's data-handling policy.
- The public endpoint (`/api/public/centers`) exposes only center name, location, capacity, occupancy and status; no resident data.

## API

Public: `GET /api/public/centers`, WebSocket `/ws` (pushes `{type:'centers'}` on every change)

Auth: `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/password`

Staff (header `Authorization: Bearer <token>`); admin-only: `/api/users`, writes to `/api/centers`, `DELETE /api/households/:id`, `/api/reports/export/:kind`: `/api/centers` (CRUD), `/api/households` (list/search, get, create, delete), `/api/residents?vulnerable=1`, `POST /api/checkins`, `POST /api/checkins/checkout`, `GET /api/checkins/center/:id`, `/api/distributions`, `/api/reports/summary`, `/api/reports/export/:kind`

## Project layout

```
docker-compose.yml        PostgreSQL
server/db/                schema.sql, seed.sql
server/src/               index.ts, db.ts, realtime.ts, http.ts, routes/*
client/src/lib/           api.ts, queue.ts (offline queue), useCenters.ts, hooks.ts
client/src/pages/         PublicStatus, Dashboard, Centers, Households, Vulnerable, CheckIn, Relief
```

## Ideas for next steps

Per-user auth and roles, an audit log, SMS alerts, multi-language labels (Filipino, Bicol, Cebuano), background sync via service worker for closed-tab replays, and a QR-based resident self-registration form.
