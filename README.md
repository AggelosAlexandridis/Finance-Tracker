<div align="center">

# 💶 Tracker

**See where your money goes, month by month, before you spend it.**

A self-hosted budget planner for income, expenses, loans and savings goals.

![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-000000?logo=fastify&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

[Features](#-features) · [Quick start](#-quick-start) · [Commands](#-commands) · [Deployment](docs/DEPLOYMENT.md) · [Architecture](docs/ARCHITECTURE.md)

<img src="docs/screenshots/overview.png" alt="Overview with every income and expense line, month by month" width="900">

</div>

## Why Tracker?

Most budget apps tell you what you already spent. Tracker looks ahead: enter your income, regular bills, loans and goals once, and it shows what will be left over in every month to come. You can see when a loan is paid off, whether a goal is on track, and which months will be tight while there is still time to change them.

## ✨ Features

- 📅 **Month-by-month planning**: income, fixed and one-off expenses, loan payments and savings, with the leftover for each month.
- 🔁 **Fixed expenses**: every month, every few months or once a year. Skip or change one for a single month, or change it from a month onwards.
- 🧾 **Pay in parts**: split a purchase over several months, with or without interest.
- 🛒 **Things to buy**: list what you want, pick a month, pay at once or in parts (e.g. 3 with Klarna), and see what you need each month.
- 🏦 **Loans**: fixed installments or any amount you like, monthly or daily interest, a full schedule and a payoff date. Correct the interest from your bank statement when it differs.
- 🎯 **Savings goals**: set a target and an optional deadline, and see whether you will make it or how much more a month you need.
- 🔀 **Several plans**: copy your plan, try "what if I pay the loan off faster?" and compare the spare cash.
- 👥 **Accounts**: everyone signs in to their own private plans, and an admin adds people.
- ↩️ **Hard to lose data**: undo and redo, version history, JSON export and import, and offline edits that sync when the server is back.
- 🌗 **Light, dark or automatic theme**, plus keyboard shortcuts.

## 📸 Screenshots

| Months | Loans |
|:---:|:---:|
| <img src="docs/screenshots/months.png" alt="One month with income, expenses and leftover"> | <img src="docs/screenshots/loans.png" alt="A loan with its month-by-month schedule"> |
| **Goals** | **Summary, light theme** |
| <img src="docs/screenshots/goals.png" alt="Savings goals with their progress"> | <img src="docs/screenshots/overview-light.png" alt="Overview summary in the light theme"> |

<sub>The screenshots use made-up data.</sub>

## 🚀 Quick start

You need **Node 24**, **pnpm** and **Yarn 4** (`corepack enable` gets you the last two).

```bash
git clone https://github.com/AggelosAlexandridis/Finance-Tracker.git
cd Finance-Tracker

pnpm run setup
ADMIN_USERNAME=me ADMIN_PASSWORD=choose-a-password pnpm start
```

Open **http://127.0.0.1:3001** and sign in. The first start creates that account as the admin. If you leave out the password, the server makes one up and prints it in the log once.

For a real server, follow the [deployment guide](docs/DEPLOYMENT.md).

## 🧰 Commands

Run these from the project folder.

| Command | What it does |
|---|---|
| `pnpm start` | update the database and start the app and API on port 3001 |
| `pnpm build` | build the app into `app/dist` |
| `pnpm dev:server` | API with automatic restart |
| `pnpm dev` | app with live reload on port 5173 (run it next to `dev:server`) |
| `pnpm typecheck` | check the types of the app and the server |
| `pnpm backup` | copy the database into `server/data/backups/` |
| `pnpm user list` | list the accounts |
| `pnpm user password <username>` | set a new random password, if you can't sign in |
| `pnpm studio` | browse the database in Prisma Studio |

## ⚙️ Configuration

The server reads these environment variables:

| Variable | Default | What it is |
|---|---|---|
| `ADMIN_USERNAME` | `admin` | username of the first account, used on the first start only |
| `ADMIN_PASSWORD` | made up | its password, at least 8 characters |
| `PORT` / `HOST` | `3001` / `127.0.0.1` | where the server listens |
| `DATA_DIR` | `server/data` | where the database and backups live |
| `DIST_DIR` | `app/dist` | the built app to serve |
| `CORS_ORIGINS` | none | sites allowed to call the API from another host, comma-separated |
| `LOG_LEVEL` | `info` | how much the server logs |

## 🏗️ How it's built

```
app/      React + Vite web app: screens, money calculations, offline sync
server/   Fastify API with Prisma and SQLite: accounts, plans, version history
docs/     deployment and architecture guides
```

Both parts are written in TypeScript. The [architecture notes](docs/ARCHITECTURE.md) cover the code layout, the database tables and how saves stay safe across tabs and devices.

## ⌨️ Keyboard shortcuts

| Keys | Action |
|---|---|
| <kbd>←</kbd> <kbd>→</kbd> | previous / next month |
| <kbd>Ctrl</kbd> + <kbd>Z</kbd> | undo |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> | redo |
| <kbd>Esc</kbd> | close the open panel |

---

<div align="center">
Made by <a href="https://github.com/AggelosAlexandridis">Aggelos Alexandridis</a>
</div>
