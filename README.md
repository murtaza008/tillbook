# Tillbook

Inventory and point of sale for small retail shops. Stock is tracked as a ledger, every sale snapshots its cost, and staff never see buying prices or profit.

> Work in progress. A full README with screenshots, architecture notes and the live demo link is added at the end of the build.

## Stack

- **Client:** React 19 (React Compiler), Vite 8, React Router 8, TanStack Query, Tailwind CSS 4, Radix UI primitives, cmdk, sonner
- **Server:** Node.js, Express 5, Mongoose 9 on MongoDB Atlas, Zod, pino
- **Shared:** `@tillbook/shared` workspace with money helpers and constants used by both sides
- **Tooling:** npm workspaces, ESLint 10, Prettier, Vitest, Supertest, Playwright, GitHub Actions

## Local setup

Requires Node.js 22.22+ (24 LTS recommended) and a MongoDB Atlas cluster.

```bash
npm install
cp server/.env.example server/.env   # then set MONGODB_URI
npm run dev                          # API on :4000, client on :5173
```

## Scripts

| Command            | What it does                                 |
| ------------------ | -------------------------------------------- |
| `npm run dev`      | Run API and client together with live reload |
| `npm run lint`     | ESLint across all workspaces                 |
| `npm run format`   | Prettier write                               |
| `npm test`         | Unit and API tests in every workspace        |
| `npm run build`    | Production build of the client               |
| `npm run test:e2e` | Playwright end-to-end tests                  |
| `npm run check`    | Lint, format check, tests and build          |
