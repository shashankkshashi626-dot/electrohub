# Ohmnest

A multi-vendor marketplace for electronic components in India: storefront, customer accounts, seller portal, administration and engineering tools.

Built with Next.js (App Router), React, TypeScript and PostgreSQL.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20.9 or newer. You do not need to install PostgreSQL.

```
npm install
npm run local
```

This runs three websites:

| Website | Address |
|---|---|
| Shop | http://localhost:3000 |
| Administration | http://admin.localhost:3000 |
| Sellers | http://seller.localhost:3000 |

Each has its own login. The first start takes about a minute: it creates `.env` with fresh secrets, starts a private PostgreSQL in `.data/`, creates the tables and adds the catalogue. Press Ctrl+C to stop. Your data stays in `.data/`; delete that folder and `.env` to start again.

### Create the administrator

Keep `npm run local` running. In a second terminal:

```
npm run admin:create -- you@example.com
```

Log in at http://admin.localhost:3000. The dashboard lists what to set up before launch.

### Make a first sale

The catalogue starts with 35 real products and no prices, because prices only come from sellers.

1. As administrator, open **Platform settings** and turn on cash on delivery. **Shop website** controls the banner, home page, menu and whether the shop takes orders.
2. In another browser or a private window, create a second account and open **Become a Supplier**. Attach any PDF as the document.
3. As administrator, approve the application under **Seller verification**.
4. As the seller, add a delivery method under **Delivery and settings**, then list a product.
5. As administrator, approve the offer under **Products**. It can now be bought.

Emails such as password resets are printed in the terminal until you connect an email provider.

## Commands

| Command | What it does |
|---|---|
| `npm run local` | Private database and development server |
| `npm run websites:save` | Save the shop, owner and seller websites in three folders under `websites/` |
| `npm run websites` | Run those three folders together, on ports 3001, 3002 and 3003 |
| `npm run dev` | Development server only, using the database in `.env` |
| `npm run build`, `npm start` | Production build and server |
| `npm run db:migrate` | Apply new files from `db/migrations` and create the application role |
| `npm run db:seed` | Add missing reference data. Never overwrites edits |
| `npm run admin:create -- EMAIL` | Create or promote an administrator |
| `npm run lint`, `npm run typecheck` | Code checks |
| `npm test` | Unit and database tests, using their own throwaway database |
| `npm run test:e2e` | Browser tests. Run `npm run build` first, and `npx playwright install chromium` once |

## Where things are

| Path | Contents |
|---|---|
| `src/app/(store)` | Public pages, cart, checkout, shared projects |
| `src/app/account`, `src/app/seller`, `src/app/admin` | The three portals |
| `src/server` | Database access and business rules. Never sent to the browser |
| `src/actions` | Form handlers: check the input and the role, then call `src/server` |
| `src/lib` | Pure logic: pricing, order steps, compatibility rules, computer parts that fit together, Indian formats |
| `src/components` | Shared interface parts |
| `db/migrations`, `db/seed` | Schema, row-level security and starting catalogue |

## How the main parts work

- **Products and offers are separate.** `products` holds one technical record per part. `seller_products` holds each seller's price, and `inventory` its stock.
- **Prices are never taken from the browser.** `src/server/orders.ts` recalculates every order inside a locked transaction and refuses it if the total the customer saw has changed.
- **Orders split by seller.** One `orders` row has a `seller_orders` row per seller, each with its own items, status, shipment, invoice and commission.
- **An offer can be bought** only when the seller and the listing are approved and the seller has an active delivery method.
- **Specifications carry a source.** Each is marked as manufacturer, distributor or seller.

To add a table or column, create the next numbered file in `db/migrations`. Never edit one that has already run.

More: [Deployment](docs/DEPLOYMENT.md), [Security checklist](docs/SECURITY.md), [Limitations and external accounts](docs/LIMITATIONS.md), [Test results](docs/TEST-RESULTS.md).
