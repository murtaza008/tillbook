# Tillbook

Tillbook is inventory and point of sale for small retail shops: a fast, keyboard-first till that scans barcodes, takes cash, card or bank transfer, and prints an 80 mm receipt or an A4 invoice, backed by a stock ledger that records every unit in and out. Owners get a live dashboard, sales and product reports with Excel export, customer history and an activity log of every change. Staff can run the till and handle returns but never see buying prices or profit, and the API enforces that on every endpoint.

**[Live demo →](https://tillbook-navy.vercel.app)** · one click signs you in as the shop owner or as a cashier. The demo shop resets every morning with 90 days of history that ends today.

| Demo account | Email                     | Password        |
| ------------ | ------------------------- | --------------- |
| Admin        | `admin@demo.tillbook.app` | `tillbook-demo` |
| Staff        | `staff@demo.tillbook.app` | `tillbook-demo` |

The app and its API run together on Vercel. After a quiet spell the first request takes a second or two longer while the API starts.

![Dashboard with today's sales, a 30-day sales and profit chart, payment methods, top products and low stock](client/public/screenshots/dashboard-dark-1600.webp)

| Point of sale                                                                                                 | Inventory                                                                                                     |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ![The till with search results, a cart and the checkout button](client/public/screenshots/pos-light-800.webp) | ![The product list with stock levels, prices and filters](client/public/screenshots/inventory-light-800.webp) |
| **Reports**                                                                                                   | **Returns**                                                                                                   |
| ![Sales report by day with totals and an Excel export](client/public/screenshots/reports-light-800.webp)      | ![The returns list with reasons and refund methods](client/public/screenshots/returns-light-800.webp)         |

## Features

**Till (POS)**

- Search by name, SKU or brand, or scan a barcode: results in a few milliseconds on a 600-product catalogue
- Keyboard first: <kbd>F2</kbd> search, <kbd>Enter</kbd> add, <kbd>+</kbd>/<kbd>−</kbd> quantity, <kbd>F4</kbd> discount, <kbd>F9</kbd> checkout
- Line and cart discounts (percent or amount), optional tax, quick cash buttons and change due
- Cash, card or bank transfer; attach or quick-create a customer
- The cart survives a refresh; a sale is never recorded twice, even if the network drops mid-checkout
- Stock limits checked live, and the sale is refused if prices changed since the till loaded them

**Receipts and invoices**

- 80 mm thermal receipt sized to its content, printed straight from the till
- A4 PDF invoice generated on the server with the shop's logo and details

**Inventory**

- Products with categories, brands, barcodes, buying and selling price, reorder level and price history
- Receive deliveries by scanning, adjust for damage or loss, and see every movement with who did it
- Low-stock and out-of-stock alerts in the sidebar, the dashboard and their own list
- Import hundreds of products from Excel or CSV: map the columns, preview new, updated and invalid rows (duplicate SKUs flagged), then import; a template is provided

**Sales, returns and customers**

- Every invoice with filters by date, payment, cashier and status, plus running totals
- Partial or full returns against the original invoice, never more than was sold; stock goes back up and the refund is recorded
- Customer records with lifetime spend, visits and purchase history

**Owner tools**

- Live dashboard: today versus the same weekday last week, 30-day or 12-month sales and profit, payment mix, top products, low stock and recent sales
- Sales report by day or month, and a product report with quantity, returns, net sales, profit and margin, sortable by any column; both export to Excel
- Activity log of every change, with a before-and-after view
- Shop settings (name, address, logo, currency, tax, receipt footer, default reorder level) that flow into receipts, invoices and the whole app
- User management with admin and staff roles

**Everywhere**

- Live updates: a sale on one till updates the dashboard and stock on every other screen (Socket.IO on a Node server, short polling on Vercel)
- Command palette (<kbd>Ctrl</kbd>+<kbd>K</kbd>) to jump to any page, product or invoice
- Light and dark themes (or follow the system), switched with a reveal that spreads from the button; receipts always print light
- Hover any product, invoice, customer, number or chart bar for its details: the breakdown behind a KPI, a day in a report, a product's margin and stock
- Motion that helps rather than decorates: page transitions, numbers that count to their new value, charts that draw in, a "+1" that flies to the cart; all off with reduced motion
- Pages load before they're opened (preloaded while idle and on hover), so moving around the app is instant
- WCAG 2.1 AA in both themes: checked by an automated accessibility test on every page and dialog; fully usable with the keyboard

**Landing page**

- A scroll-driven 3D story of a sale (three.js): products float round a till, one is scanned, the receipt prints, the shelf runs low, and the boxes rise into a sales chart; hover a box for its price and stock
- Real screenshots of the app in the visitor's theme, feature cards with small live demos, smooth inertial scrolling
- The 3D scene loads after the headline, pauses off screen and falls back to a still image without WebGL

## Stack

| Layer   | Technology                                                                                                                                                                                                 |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Client  | React 19 with the React Compiler, Vite 8, React Router 8, TanStack Query 5, TanStack Table 9, Tailwind CSS 4, Radix UI, React Hook Form + Zod, Recharts, cmdk, Motion, three.js + React Three Fiber, Lenis |
| Server  | Node.js, Express 5, Mongoose 9, Socket.IO, pdfkit, ExcelJS, SheetJS, pino, helmet                                                                                                                          |
| Data    | MongoDB Atlas (replica set, so multi-document transactions)                                                                                                                                                |
| Shared  | `@tillbook/shared`: money maths, sale totals, Zod schemas and constants used by both client and server                                                                                                     |
| Testing | Vitest, Supertest, mongodb-memory-server, Playwright, axe-core                                                                                                                                             |
| Hosting | One Vercel project (static client on the CDN, Express API as a Vercel Function), MongoDB Atlas, daily demo reset with Vercel Cron                                                                          |

Everything is plain JavaScript (ES modules, JSX), with Zod schemas at every boundary.

## Architecture

```
tillbook/
├── api/index.js       Vercel Function entry: runs the Express app from server/
├── vercel.json        one Vercel project for both: build, function, rewrites, cron
├── client/            React app (Vite)
│   ├── src/pages/     one lazy-loaded chunk per route
│   ├── src/features/  POS, receipts, sales, stock, reports… (components, API hooks, logic)
│   ├── src/components/ui/  design system (Button, Dialog, DataTable, Segmented…)
│   └── e2e/           Playwright tests, including the accessibility scan
├── server/            Express API
│   ├── src/routes/    HTTP layer: validation, auth, role checks
│   ├── src/services/  business logic and transactions
│   ├── src/serializers/  role-aware output (what staff may see)
│   ├── src/models/    Mongoose schemas
│   ├── seed/          the demo shop snapshot
│   └── tests/         API tests on an in-memory MongoDB
└── shared/            money, sale maths, schemas and constants for both sides
```

```mermaid
flowchart LR
  B[Browser] -- "pages, /assets" --> V[Vercel CDN]
  B -- "/api/* on the same domain" --> F[Vercel Function: Express API]
  B -. "live events, every 4 s" .-> F
  F -- "transactions" --> M[(MongoDB Atlas)]
  C[Vercel Cron] -- "daily demo reset" --> F
```

A request goes route → validation (Zod) → `requireAuth` / `requireRole` → service → serializer. Services own all business rules and run every multi-document change in a MongoDB transaction. Serializers decide per role which fields leave the server.

## Key decisions

**Stock is a ledger, not a number.** Every change (sale, return, delivery, adjustment, import) writes a `StockMovement` with the quantity, the reason, the document it came from and who did it, through one function, `applyMovements`, inside the same transaction as the change itself. `Product.stock` is a cached running total that can always be checked against the ledger and rebuilt from it (`npm run reconcile -w server -- --fix`). The product drawer shows the history line by line, and a test checks the ledger always balances.

**Sales snapshot their cost.** Each sale line stores the buying price at the moment of sale, next to the selling price and discounts. Changing a product's cost later never rewrites past profit, and returns refund exactly what was charged for that line. Money is stored as integer minor units (cents) and all sale maths lives in `shared/src/sale.js`, so the till's totals and the server's totals come from the same code. The server recomputes everything and refuses the sale if the client's expected total differs.

**Role-aware serializers.** Staff must never see buying prices, cost or profit. Rather than hiding fields in the UI, every response goes through a serializer that drops cost fields for staff, cost sorting and filters are refused, and admin-only endpoints return 403. An API test signs in as staff, calls every endpoint staff can reach, and fails if any cost field appears anywhere in any response, including sales, returns and live events.

**Transactions everywhere money or stock moves.** A sale reserves stock, takes the next invoice number from an atomic counter (`INV-000123`, never reused), writes the sale and its ledger entries, and logs the activity in one transaction. If anything fails, nothing is written, and a test proves it. Each sale carries a client-generated id, so a retried checkout returns the original sale instead of charging twice. Live updates are broadcast only after the transaction commits.

**Report definitions.** Net sales = gross − discounts − refunds, excluding tax. Returns count on the day they happen, not on the day of the original sale. Days and months are grouped in the viewer's time zone.

**One deploy, two live-update transports.** The app and the API are one Vercel project on one domain, so the auth cookies are first-party (`SameSite=Lax`, `httpOnly`, `Secure`) and there is no CORS. The API is the same Express app either way: `api/index.js` wraps it as a Vercel Function, and `server/src/index.js` runs it as a normal Node server. Functions can't hold a websocket open, so on Vercel each live event is written to a small `LiveEvent` collection (kept for 10 minutes), and signed-in clients poll `GET /api/v1/realtime/events` every 4 seconds while the tab is visible. On a Node server the same events go over Socket.IO. `/api/v1/health` tells the client which transport to use, and the Socket.IO client is downloaded only when it's needed. Events carry ids and totals only, never cost; screens refetch what they show.

**Auth.** bcrypt password hashes; a 15-minute access token and a 7-day refresh token, both in `httpOnly` cookies. Refresh tokens rotate on every use, and reusing an old one ends that session. Sign-in is rate limited per IP.

**A realistic demo, built by the real code.** The demo shop's 90 days of history (about 1,900 sales, returns, deliveries and adjustments) is generated by running the actual sale, return and stock services against an in-memory database with a simulated clock, so reports, the ledger and stock always agree. The result is stored as a compressed snapshot (`server/seed/demo-snapshot.json.gz`). Loading it shifts every date by whole weeks so the history ends today (Saturdays stay busy), which takes seconds instead of replaying 1,900 transactions.

## Local setup

Requires Node.js 22.22 or newer (the repo pins 26 LTS in `.nvmrc`) and a MongoDB Atlas cluster (the free tier works). Atlas is a replica set, which transactions need. A standalone local `mongod` won't do.

```bash
git clone <your fork> tillbook && cd tillbook
npm install

cp server/.env.example server/.env
# Set MONGODB_URI, and JWT_ACCESS_SECRET / JWT_REFRESH_SECRET (32+ characters each):
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

npm run seed -w server -- --yes   # loads the demo shop. WIPES the database named in MONGODB_DB
npm run dev                       # API on http://localhost:4000, app on http://localhost:5173
```

In development, Vite proxies `/api` and `/socket.io` to the API, so `client/.env.local` is not needed.

## Scripts

| Command                               | What it does                                                               |
| ------------------------------------- | -------------------------------------------------------------------------- |
| `npm run dev`                         | API and client together with live reload                                   |
| `npm run check`                       | Lint, format check, all unit and API tests, production build               |
| `npm test`                            | Unit and API tests in every workspace                                      |
| `npm run test:e2e`                    | Playwright end-to-end and accessibility tests (starts its own API)         |
| `E2E_RUNTIME=vercel npm run test:e2e` | The same suite against the Vercel Function entry (live updates by polling) |
| `npm run build`                       | Production build of the client                                             |
| `npm run lint` / `npm run format`     | ESLint / Prettier                                                          |
| `npm run seed -w server -- --yes`     | Replace the database with the demo shop                                    |
| `npm run seed:build -w server`        | Regenerate the demo snapshot by simulating 90 days (about 2 minutes)       |
| `npm run reconcile -w server`         | Check every product's stock against the ledger (`-- --fix` rebuilds it)    |
| `npm run screenshots -w client`       | Re-capture the landing page and README screenshots                         |

## Testing

- **Unit (Vitest):** money helpers, sale totals with line and cart discounts and tax, profit after returns, returnable quantities, ledger balance, date ranges, chart scales, till search speed.
- **API (Vitest + Supertest on mongodb-memory-server):** authentication and token rotation, staff never see cost or profit on any endpoint, overselling is rejected, returns can't exceed what was sold (including two returns at once), a failed sale writes nothing, invoice numbers are sequential, imports, reports, the demo reset, and live events.
- **End to end (Playwright):** staff log in, scan a barcode, check out with cash and see the receipt; an admin processes a return and stock goes back up; the Excel import preview flags a duplicate SKU; plus products, stock, customers, settings, dashboard and reports.
- **Accessibility:** an axe-core scan of every page, the till and its dialogs, against WCAG 2.1 AA.

CI (GitHub Actions) runs lint, format check, all tests and the build, then the Playwright suite twice: once against the Node server (Socket.IO) and once against the Vercel Function entry (polling). It runs on every push and pull request.

## Deployment

One **Vercel** project serves everything from one domain: the React build from the CDN and the Express API as a single Vercel Function (`api/index.js`). The data lives in **MongoDB Atlas**, and a **Vercel Cron** job resets the demo every day. `vercel.json` holds all the settings.

1. **Atlas**
   - Create a database user.
   - Under Network Access, allow `0.0.0.0/0`: Vercel Functions have no fixed outbound IP.
   - Copy the connection string.
2. **Vercel**
   - Import the GitHub repo and leave Root Directory as the repository root.
   - Add these environment variables:

     | Variable                                  | Value                                                                     |
     | ----------------------------------------- | ------------------------------------------------------------------------- |
     | `MONGODB_URI`                             | The Atlas connection string                                               |
     | `MONGODB_DB`                              | `tillbook_demo`: the daily reset wipes it, so keep it apart from dev data |
     | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Two different random strings, 32+ characters each                         |
     | `DEMO_MODE`                               | `true`                                                                    |
     | `CRON_SECRET`                             | A random string, 24+ characters: Vercel Cron sends it to the reset        |

   - Under Settings → Functions, set the region closest to your Atlas cluster, e.g. `iad1` for AWS `us-east-1`.
   - Deploy.
3. **Load the demo shop once:**

   ```bash
   curl -H "Authorization: Bearer <CRON_SECRET>" https://<your-app>.vercel.app/api/v1/demo/reset
   ```

   After that, the cron job resets it every day at 10:00 UTC.

On Vercel:

- The database connects on the first request of each function instance, and the connection is reused after that.
- Live updates use polling (see [Key decisions](#key-decisions)).
- Vercel limits request bodies to 4.5 MB, which caps the size of an import file.
- Rate limits are counted per function instance.

To run the API somewhere else, use `npm start -w server` with the same variables. That's a long-running Node server, so live updates use Socket.IO. If the app is served from a different domain than the API, set `VITE_API_URL` at build time, plus `COOKIE_SAMESITE=none` and `CLIENT_ORIGIN` on the server. If something proxies `/api` to it, set `TRUST_PROXY=2`.

Notes:

- `npm audit` reports a moderate advisory in `uuid` (v8), pulled in by ExcelJS 4.4.0, the latest release. It affects `v3`/`v5`/`v6` with a caller-supplied buffer. ExcelJS only calls `v4()` without one, so the vulnerable path is never reached. npm `overrides` can't replace it inside this workspace.
