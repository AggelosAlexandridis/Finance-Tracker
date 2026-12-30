# Architecture

How the code is organised, what the database looks like and how your data is kept safe. Back to the [README](../README.md).

## Project layout

```
tracker/
├── app/                    the web app (React + Vite, Yarn 4)
│   ├── src/
│   │   ├── calc.ts         all the money math (loans, goals, months), no UI code
│   │   ├── store.ts        loading/saving, undo, sync with the server
│   │   ├── api.ts          API address (VITE_API_URL), sign in / sign out
│   │   ├── types.ts        the types of plans, months, loans…
│   │   ├── Root.tsx        finds out who is signed in, or shows the sign-in screen
│   │   ├── App.tsx         top bar, tabs, plan selection
│   │   └── components/     one file per screen + shared pieces
│   ├── dist/               the built app (pnpm build)
│   ├── Dockerfile          production image (nginx)
│   └── nginx.conf
├── server/                 Fastify + Prisma (SQLite), pnpm
│   ├── server.ts           entry point
│   ├── prisma/
│   │   ├── schema.prisma   the database tables
│   │   └── migrations/     how the tables are created/changed
│   ├── src/
│   │   ├── app.ts          Fastify setup: routes + serving app/dist
│   │   ├── routes/         /api/data, /api/history, /api/login…
│   │   ├── auth.ts         sessions (the sign-in cookie)
│   │   ├── users.ts        accounts and passwords
│   │   ├── document.ts     app data ⇄ table rows (pure functions)
│   │   ├── store.ts        load/save in one transaction, conflicts, history, backups
│   │   ├── legacy.ts       one-time import from older versions of the server
│   │   ├── db.ts           the Prisma client
│   │   └── config.ts       PORT, HOST, DATA_DIR… in one place
│   ├── scripts/backup.ts
│   ├── generated/          Prisma client (created by `prisma generate`, not edited)
│   ├── Dockerfile          production image (API)
│   └── data/               YOUR DATA: app.db (+ backups/)
├── docs/                   deployment and architecture notes, screenshots
├── docker-compose.yml      production: both images + the data volume
├── .env.example            settings for the server container (first account, allowed sites)
└── package.json            shortcuts so everything runs from this folder (pnpm run tag: build + push images)
```

## Database

SQLite file `server/data/app.db`, managed with Prisma (`server/prisma/schema.prisma`):

| Table | What's in it |
|---|---|
| `User`, `Session` | accounts (scrypt password hashes) and signed-in devices |
| `Plan` | each plan: whose it is, name, currency, default income, months shown |
| `MonthIncome` | income for a month when it differs from the default |
| `FixedExpense`, `FixedExpenseItem` | fixed expenses (every N months) and their breakdown |
| `FixedExpenseSkip` | months where a fixed expense is skipped or edited |
| `Expense`, `ExpenseItem` | one-off expenses per month and their breakdown |
| `Loan`, `LoanPayment`, `LoanInterestOverride` | loans, what is paid each month, interest from bank statements |
| `Goal`, `GoalContribution` | goals and what goes into them each month |
| `Purchase` | things to buy: price, first payment month and number of monthly payments |
| `Meta` | per user: the revision number of their data (stops stale saves) |
| `Snapshot` | version history, per user |

`Plan.id` is `<userId>:<key>`, where `key` is the id the app uses. Rows that belong to a plan are keyed by `(planId, id)`, because a copied plan keeps the ids of the plan it was copied from.

The app still loads and saves all of one person's plans in one request; the server turns that into rows (and back) inside a single transaction. So undo, offline edits and conflict protection work exactly as before, and the tables are always consistent.

**Changing the tables:** edit `prisma/schema.prisma`, then in `server/` run `pnpm prisma migrate dev --name what-changed` (creates a migration) and update `src/document.ts` to match. `pnpm start` applies new migrations and regenerates the Prisma client automatically.

## Data safety

- A save is one transaction: either everything is written or nothing.
- Every save carries a revision number. If another tab or device saved in between, the save is refused, so an old tab can never overwrite newer data. The app then loads the latest version, shows a notice, and keeps the refused change in the browser's localStorage (`tracker-rejected-change:<userId>`); Settings → "Unsaved change in this browser" can bring it back.
- Closing a tab mid-save doesn't lose the last edit: the tab sends its newest state as it closes, and the server accepts it on top of that tab's own unconfirmed save (each save carries a tab id and a counter; `Meta.lastClient/lastBaseRev/lastSeq`).
- Edits made while the server was down are sent when it's back, and an empty server database never wipes a browser's copy (the browser sends it back).
- References to things that no longer exist (e.g. a skip for a deleted fixed expense) are dropped on save instead of failing it.
- **Version history** (`Snapshot` table): every version for 7 days, then one per hour for 90 days, then one per day. Settings → Version history restores any of them (Undo works).
- If the server is unreachable, edits are kept in the browser and retried every 5 seconds.
- Settings → Export gives you a JSON backup of all plans, and Import restores one.

**Backups:** run `pnpm backup` (safe while the server runs) and copy `server/data/backups/` somewhere else, e.g. nightly:

```cron
0 3 * * *  cd /path/to/tracker && pnpm backup >/dev/null
```

Older versions of the server stored the data as `data.json` and later `tracker.db`. On first start the server imported them; the old files are in `server/data/migrated-json/` and `server/data/migrated/` and are no longer used.
