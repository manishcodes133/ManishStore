# ManishStore — Architecture Assessment & Implementation Plan

_Phase 1 deliverable. Written 2026-12-11 against commit `f82d72c`._

## 1. Current state (legacy Vite site)

| Area | What exists |
|---|---|
| Tooling | Vite 5.2 (only dependency), vanilla JS ES modules, no framework, no tests, no lint |
| Pages | One page, `index.html` (~400 lines). Nav links to `about.html`, `product.html`, `contact.html` and `addTocart.html`, but none of those pages exist |
| Styling | `style.css` (~22 KB) holds every style; Font Awesome comes from a CDN |
| Data | `api/products.json`: 6 products, imported at build time (no real API) |
| Logic | `main.js` → `public/homeProductCard.js` copies `<template id="productTemplate">` once per product |
| Assets | 16 images in `public/images/` (~8.5 MB in total) |

### Bugs and defects

1. **Product cards are mostly empty.** Only `name` is written into each card. Image, category, description, price and stock stay blank.
2. The code reads `immage` but the JSON field is `image`. The image paths `../images/x.png` are also wrong, because Vite serves `public/` at `/`.
3. The card template repeats the "Total stock available" block. The +/− quantity buttons do nothing, and there's no add-to-cart.
4. **The HTML isn't valid:** the nav `<ul>`s are nested wrongly and never closed, and there are stray `</div></div></div></section>` closing tags after the promo section.
5. Links go to 4 pages that don't exist. The cart counter is hard-coded to `0`.
6. The JSON data has copy-paste errors: Speakers and Television reuse the Headphones and Smartwatch descriptions. Prices are in USD, but Cashfree takes INR.
7. **Leftover tutorial branding:** the page text still mentions "Thapa eComStore", "Thapa Store", "Manish EduHub" and alt text "thapa technical home page". All of it has to go before this becomes a portfolio project.
8. Content and performance: `heroSection.svg` is 1.9 MB (a raster image embedded in an SVG), and `heroImage.png` and `ecompost.png` are 1.4–1.9 MB each. None are optimised or lazy-loaded. The footer image is hot-linked from `postimg.cc`.
9. Spelling mistakes in the UI text ("gurantee", "Show now").

### Unused files

`counter.js`, `javascript.svg`, `public/vite.svg` (leftovers from the Vite starter), `public/images/heroImage.png`, `log.png`, `logos.png`, `shopping.png` (no page uses them).

### Security

- `npm audit`: 6 vulnerabilities (1 moderate, 5 high), all in build-time dependencies (esbuild, rollup, postcss, nanoid, source-map-js) that come in through Vite 5.2. None of them reach the shipped bundle. The rewrite replaces this toolchain anyway.
- No secrets in the repo. No backend, so there's no server-side attack surface yet.
- `README.md` is UTF-16 encoded, so it shows up garbled on GitHub.

### What's worth keeping

- The product images: laptop, phone, headphones, watch, speakers, TV, mobiles, logo.
- The 6 products, which become the start of the seed data once the copy is fixed and the prices are in INR.
- The information architecture: an announcement bar, hero, promo tiles, policy strip, products, why-choose-us and footer. All of these carry over to the new homepage.

## 2. Target architecture

```
ManishStore/
├── legacy/                 # original Vite site, moved here untouched (still runnable)
├── frontend/               # Next.js (App Router) + TypeScript + Tailwind + Framer Motion + Lucide
│   └── src/
│       ├── app/            # routes: (shop), product/[slug], cart, checkout, account/*, admin/*
│       ├── components/     # ui/ (design system primitives), product/, layout/, admin/
│       ├── lib/            # typed API client, auth helpers, formatters
│       └── hooks/, store/  # cart & wishlist state (server-synced)
├── backend/                # FastAPI + SQLAlchemy 2 + Alembic + Pydantic v2
│   └── app/
│       ├── api/v1/         # thin routers only
│       ├── core/           # settings, security, logging, errors
│       ├── models/ schemas/ repositories/ services/
│       ├── integrations/   # cashfree client, redis
│       ├── middleware/     # rate limit, request id, CSRF
│       ├── db/             # session, base, seed
│       └── tests/
├── docker-compose.yml      # mysql, redis, backend, frontend
├── .github/workflows/      # lint + test + build
└── docs/
```

### Key decisions

| Decision | Choice | Why |
|---|---|---|
| Language | **TypeScript** on the frontend | Typed API contracts are important for checkout and payment code |
| Auth | Short-lived JWT access token + rotating refresh token, both in **httpOnly, Secure, SameSite=Lax cookies**. CSRF is double-submit for writes. Passwords hashed with Argon2 | Tokens never reach JS (XSS-safe). RBAC via a `roles` table |
| Money | Stored as `DECIMAL(10,2)` in **INR** | Cashfree settles in INR. Floats are never used for money |
| Pricing authority | The backend recomputes the cart total, coupon and shipping from the DB when the order is created. The client total is ignored | Required by the spec |
| Payments | Order → `PENDING_PAYMENT` → Cashfree order is created server-side → the frontend opens Cashfree's JS checkout using only `payment_session_id` → the order becomes `PAID` **only** after the webhook (HMAC-SHA256 signature checked) or a server-side `GET /orders/{id}/payments` check | No trust in redirects or query params |
| Idempotency | Unique `cf_order_id` and unique `(provider, provider_payment_id)` on `payments`. Webhook events are recorded with a unique event key. Order status changes use `SELECT … FOR UPDATE` | Prevents an order being processed twice |
| Inventory | Stock is reserved by decrementing it inside the order transaction (row lock), and released when a payment fails or expires | Prevents overselling |
| Redis | (1) product/category list cache with invalidation on admin writes, (2) rate-limit counters, (3) refresh-token denylist / session revocation, (4) search suggestion cache | Only where it actually helps |
| Images | Uploads stored on local disk volume behind `/media`, served via Next `<Image>` | Easy to swap for S3 later; no cloud needed to run |

### Database tables

`roles`, `users`, `addresses`, `categories` (self-referencing parent), `products` (sku unique, slug unique, brand, price, compare_at_price, is_active, specs JSON), `product_images`, `inventory` (1:1 product, quantity, reserved), `carts`, `cart_items` (unique cart+product), `wishlists` (unique user+product), `coupons` (code unique, type, value, min_order, usage limits, validity window), `orders` (order_number unique, status, money snapshot, address snapshot JSON), `order_items` (price snapshot), `payments` (unique cf ids, status, raw payload), `payment_events` (unique webhook event key), `reviews` (unique user+product, verified-purchase flag).

Indexes go on every foreign key, `products(category_id, is_active, price)`, `products(created_at)`, `orders(user_id, created_at)`, and a FULLTEXT index on `products(name, description, brand)` for search.

## 3. Phased plan

| Phase | Deliverable | How it's checked |
|---|---|---|
| 1 | This document; legacy site moved to `legacy/` and still runs | `npm run dev` in `legacy/` |
| 2 | Next.js app, design tokens (type scale, spacing, colour), UI primitives (Button, Input, Badge, Skeleton, Toast, Dialog, Drawer, EmptyState) | Build passes, lint is clean |
| 3 | Homepage (all 14 sections), listing pages with filters, sort and pagination, search with suggestions, product detail page. All pages read from the **real API** | Playwright smoke test |
| 4 | FastAPI skeleton, models, Alembic migrations, seed data, catalog endpoints, Swagger, docker-compose with MySQL and Redis | pytest + the `/docs` page |
| 5 | Register, login, refresh and logout; RBAC; server-side cart with a guest cart merged on login; coupons; checkout that creates the order | pytest auth and checkout tests |
| 6 | Cashfree sandbox: create order, verify, webhook, plus failed, pending and duplicate paths | Unit tests with signed webhook fixtures; manual sandbox test **(needs your test keys)** |
| 7 | Customer account pages and the admin dashboard (KPIs, charts, product, order, customer and coupon management, image upload) | Tests that admin routes reject non-admins |
| 8 | Redis caching, rate limiting, image optimisation, query tuning | Cache hit/miss tests |
| 9 | Full pytest suite, Vitest component tests, Playwright checkout flow, GitHub Actions CI | CI passes |
| 10 | Final review, `README`, `.env.example`, production compose profile, deployment notes | Fresh-clone setup works |

### What I need from you

- **Cashfree sandbox App ID and Secret Key** (Phase 6). You put them in `backend/.env`, which git ignores. They never go in code. Without them, payment code is covered by unit tests with signed test payloads, but the real sandbox checkout can't be tested end to end.
- A public webhook URL is only needed to test webhooks against Cashfree itself (for example with an ngrok tunnel). Otherwise, the order is verified server-side when the customer returns from Cashfree.

## 4. Progress log

### Phase 2: Frontend foundation (2026-12-11)
- Legacy site moved to `legacy/` without changes; it still builds there.
- `frontend/` created: Next.js 16.5 (App Router, Cache Components), TypeScript, Tailwind v4, Framer Motion, Lucide. No other runtime dependencies.
- Design system: see [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).
- Homepage: announcement bar, navbar (search, mobile menu, cart drawer), hero, categories, featured products, best sellers, promo banners, benefits, testimonials, newsletter, footer.
- Data layer: `features/catalog/api.ts` switches between FastAPI and development seed data through `CATALOG_SOURCE`.
- Supporting routes so no link is broken: a basic `/products` listing (category + search), a basic `/products/[slug]` page, and `/wishlist`.
- Deferred on purpose: filters, sorting, pagination, gallery and reviews (Phase 3); checkout (Phase 5); newsletter persistence (needs the backend).

### Phase 3: Product discovery & details (2026-12-11)
- **Shared query module** (`frontend/src/features/catalog/query.ts`): URL parsing and validation, serialisation, filtering, sorting, facets, pagination and search matching. Pure functions used by the URL, the fixture source and the HTTP source.
- **Listing** (`/products`): filters for category, brand (multi-select), min/max price and availability; sorting by recommended, newest, price ascending/descending and name; page size 4/8/12/24/48; pagination; active filter chips with Clear all; product count; mobile filter sheet. The URL is the only source of state, so every view can be shared and bookmarked.
- **Search**: header combobox following the WAI-ARIA pattern, with debounced (200 ms) cancellable suggestions, name and brand matching, highlighted matches, arrow/Enter/Escape keys, recent searches stored on the device, and a no-results state. Search terms are also highlighted on the listing.
- **Product page**: gallery (thumbnails and arrows appear when a product has more than one image; full-screen view), price, stock, SKU, quantity limited to stock and the per-line cap of 10, Add to cart, Buy now, wishlist, share (native share sheet or copied link), description, specifications from source data only, delivery and returns, related products (same category or brand, clearly labelled fallback), recently viewed, and schema.org JSON-LD.
- **Cart rules**: `cartActions.add` reports added / capped / limit_reached / out_of_stock, and every add-to-cart button uses one hook (`useAddToCart`) for its notification.

#### API contract the Phase 4 backend must implement
| Endpoint | Notes |
|---|---|
| `GET /api/v1/products` | Query: `q`, `category`, `brand` (repeatable), `min_price`, `max_price`, `in_stock=1`, `featured=1`, `slug` (repeatable), `sort` (`featured`, `newest`, `price_asc`, `price_desc`, `name_asc`, `best_selling`), `page`, `page_size` (≤48). Returns `{items, page, pageSize, total, totalPages, facets: {brands[{value,label,count}], priceRange{min,max}\|null, inStockCount}}`. Facets are computed over q + category only. |
| `GET /api/v1/products/{slug}` | 404 when unknown |
| `GET /api/v1/products/{slug}/related?limit=` | Same category, then same brand |
| `GET /api/v1/search/suggestions?q=&limit=` | Matches name or brand; `{query, products[], brands[]}` |
| `GET /api/v1/categories` | Includes `productCount` and `startingPrice` |

### Phase 4: Backend and database (2026-12-11)

- **Structure.** `backend/app/{api/v1/endpoints, core, db, models, schemas, repositories, services, middleware, integrations, tests}`. Route handlers only parse input and call services. Services hold the business rules, and repositories hold all SQL.
- **Schema.** The first Alembic migration creates: roles, users, addresses, categories, brands, products, product_images, product_specifications, inventory, carts, cart_items, wishlists, coupons, orders, order_items, payments, payment_events, reviews and newsletter_subscribers. Keys are foreign keys with explicit `ON DELETE` rules. Check constraints cover prices, quantities, ratings and discounts. Unique keys cover SKUs, slugs, cart lines, order idempotency keys, provider payment ids and webhook event keys. Money is `DECIMAL(10,2)`. All timestamps are UTC (MySQL runs at `+00:00`, and the API serialises them with `Z`). Inventory keeps `quantity` and `reserved` apart, so checkout in Phase 5 can reserve stock inside a transaction.
- **Endpoints (`/api/v1`).** `GET /products` takes the same query parameters as the frontend URL: q, category, brand, min_price, max_price, in_stock, featured, sort, page, page_size and slug. It returns items, pagination and facets. The other endpoints are `GET /products/{slug}`, `GET /products/{slug}/related`, `GET /categories`, `GET /search/suggestions`, `POST /newsletter/subscriptions` (202, with the same reply for new and existing addresses), `GET /reviews/featured` (approved 4–5 star reviews only; first name only; empty until real reviews exist), `GET /health/live` and `GET /health/ready`. Swagger is at `/api/v1/docs`.
- **Platform.** Settings come from the environment through pydantic-settings, and nothing secret is in code. Errors use a single shape, `{detail, code}`, and validation errors return 422 with `errors[]`. Every request gets an `X-Request-ID` and one structured log line. Responses carry security headers. CORS reads an allow-list from the environment. GZip is on. Each request runs in one database transaction, committed or rolled back in `get_db`.
- **Seed data.** `python -m app.db.seed` loads the six development products from `app/db/seed_data/catalog.json`. It is idempotent and refuses to run when `APP_ENV=production`. No reviews or ratings are seeded.
- **Docker.** `docker-compose.yml` runs MySQL 8.4, Redis 7.4 and the API. All ports are bound to 127.0.0.1 and services start only once dependencies are healthy. The API image runs as non-root uid 10001 and applies migrations on start.
- **Frontend.** With `CATALOG_SOURCE=api`, the site reads only from FastAPI. The newsletter form now subscribes for real. Testimonials hide when the API has no approved reviews.
- **Testing.** pytest runs 55 tests against a real MySQL test database, each inside a rolled-back savepoint. They cover filters, sorting, pagination, facets, validation, detail, related, suggestions, newsletter, reviews, health, error shape and headers. The migration round trip (upgrade, downgrade, upgrade) and `alembic check` are clean, and ruff is clean. The browser suites (26 Phase 3 tests and 6 Phase 2 tests) pass against the live API.
- **Local note.** On the development machine another project uses ports 8000 and 3307, so the local `.env` sets `API_PORT=8001`.


### Phase 5: Accounts, cart and checkout (2026-12-17)

- **Auth.** Register, login, refresh and logout under `/api/v1/auth`. Passwords are hashed with Argon2id. A sign-in is a 15-minute JWT access cookie plus a 30-day opaque refresh cookie (path `/api/v1/auth`), both httpOnly and SameSite=Lax. Refresh tokens are stored as SHA-256 digests in `auth_sessions` and replaced on every use. An old token replayed more than 30 seconds after rotation revokes the whole sign-in; within 30 seconds it is treated as two tabs racing. Logout revokes the sign-in, so a copied access token stops working at once. Login answers the same way for unknown emails and wrong passwords, and always runs a hash check.
- **CSRF.** Double submit: `GET /auth/session` returns the token and sets the readable `ms_csrf` cookie. Every write to auth, cart, checkout, orders and admin must echo it in `X-CSRF-Token`. It is replaced at every sign-in.
- **RBAC.** `current_user` / `admin_user` dependencies. Admin coupon endpoints (`GET/POST /admin/coupons`) are the first admin routes. Create an admin with `python -m app.scripts.create_admin --email …` (asks for the password).
- **Cart.** Server-side, per account or per guest (`ms_cart` httpOnly cookie). Lines are priced from the database on every read and capped at available stock and 10 per line; lines that can no longer be bought are flagged `hasIssue`. At sign-in the guest cart is merged into the account cart. The frontend imports any old localStorage cart once.
- **Checkout.** `POST /checkout/quote` prices the cart with an optional coupon. `POST /checkout` (header `Idempotency-Key`) locks the customer's cart, then the stock rows in product-id order, then the coupon; re-checks stock; reserves units with an atomic `UPDATE … WHERE quantity - reserved >= n`; snapshots prices and the address; and creates a `pending_payment` order. Shipping: free when the subtotal after discount is ₹999 or more, otherwise ₹99. `POST /orders/{number}/cancel` releases the stock and the coupon use.
- **Coupons.** Percent (with optional cap) or fixed; minimum order; overall and per-customer limits; start/end window. Seeded for development: `WELCOME10`, `FLAT500`.
- **Isolation level.** The engine runs at READ COMMITTED. Under REPEATABLE READ a live test of 8 concurrent checkouts for the last 3 units deadlocked (gap locks from a locking read on a not-yet-existing idempotency key) and lost a reservation update. After the fix the same test reserves exactly 3 and rejects 5 with `cart_changed`; 6 simultaneous submits with one key create one order. Remaining deadlocks or lock timeouts return 409 `busy_retry`.
- **Frontend.** `lib/api/store-api.ts` adds the CSRF header, refreshes an expired access token once and retries. New pages: `/login`, `/register`, `/checkout`, `/orders`, `/orders/[orderNumber]`; account menu in the navbar; cart drawer links to checkout. Cart, sign-in and checkout need the backend (`CATALOG_SOURCE` only switches the catalogue).
- **Tests.** 89 pytest tests (34 new: auth, cart, checkout, coupons, RBAC). Not yet done: login rate limiting (Phase 8), payment (Phase 6), account/address management pages (Phase 7).

### Phase 7: Admin dashboard (2026-12-18)

Customer account pages (profile, address book) are **not** part of this step; only the admin side was built.

- **Access.** `/admin/*` API routes sit behind one router-level `admin_user` dependency, so a route added later cannot forget the check. A signed-out request gets 401, a customer 403. The admin check runs before the CSRF check. `test_admin.py` reads the OpenAPI schema and runs every admin route as a signed-out visitor and as a customer, so a new route is covered automatically. The frontend shell also hides the dashboard from non-admins, but that is only a convenience.
- **Dashboard.** `GET /admin/dashboard?days=7|30|90`: revenue, orders, average order value, new customers (each against the previous period of the same length), a daily revenue series, orders by status, top products, low stock and recent orders. Revenue counts `paid`, `processing`, `shipped` and `delivered` orders (`SOLD_ORDER_STATUSES`). Days are India time (UTC+05:30, via `CONVERT_TZ` with a numeric offset, which needs no time-zone tables). Gaps are filled with zero-revenue days so the chart is continuous.
- **Products.** List with search, category, visibility and stock filters and sorting; create, edit, archive (`isActive`), feature, and stock edit. There is no delete: archiving keeps order history. Stock can't be set below the units held by unpaid orders (`stock_below_reserved`). Brands are created on first use. Image URLs must be site paths (`/images/…`) or files uploaded here; other hosts are refused.
- **Orders.** List and detail, plus `POST /admin/orders/{number}/status` with an explicit transition table: pending → paid / cancelled; paid → processing / refunded; processing → shipped / refunded; shipped → delivered; delivered → refunded. `payment_failed` is only ever set by the payment flow. Stock effects: marking paid turns held units into sold ones (`quantity` and `reserved` both drop); cancelling releases held units and the coupon use (same code as the customer cancel); a refund before shipping restocks; a refund after delivery does not (returned goods need inspecting). **No money moves**: refunds are recorded here and issued through the payment provider in Phase 6. The customer isn't emailed (there is no email sending yet).
- **Customers.** List with order counts and total spent; deactivate/reactivate. Deactivating revokes every sign-in of that account at once. An admin can't deactivate their own account.
- **Coupons.** The Phase 5 list/create routes plus `PATCH /admin/coupons/{id}` (pause, resume, description, usage limit, end date). A usage limit can't go below the uses already made.
- **Uploads.** `POST /admin/uploads` (multipart, ≤ 5 MB). Every file is decoded with Pillow and re-encoded as WebP under a random name: SVG and non-images are refused, EXIF (including GPS) is dropped, camera rotation is applied, and images over 40 megapixels or 2000 px are rejected or shrunk. Files live in `MEDIA_DIR` (a named Docker volume) and are served at `/api/v1/media/…` with a one-year immutable cache header. Set `MEDIA_BASE_URL` to the API's public address. In production, put the media directory on durable storage (or move it to object storage); the volume is local to one host.
- **Frontend.** Routes moved into a `(shop)` group so the store and the dashboard have separate frames. `/admin`, `/admin/orders[/number]`, `/admin/products[/new|/id]`, `/admin/customers`, `/admin/coupons`. List filters live in the URL. Charts are hand-drawn SVG with a hover crosshair, keyboard arrows and a "view as table" alternative. `next.config.ts` allows `next/image` to load uploads from the API host.
- **Tests.** 154 pytest tests (61 new). `next build` passes (84 pages).
- **Not done / known limits.** No audit log of admin actions; no email to customers on status changes; no bulk actions or CSV export; categories can't yet be edited from the dashboard; the order status buttons trust a single admin at a time (a second admin acting on a stale page gets a clear 409 and the page reloads).

### Phase 7 (completed): customer account pages (2026-12-18)

- **Profile and password.** `/account` shows the name and mobile number (`PATCH /account/profile`) and a password change (`POST /account/password`). Changing the password signs out every other browser; the one that made the change gets a fresh session.
- **Address book.** `/account/addresses` lists, adds, edits, removes and sets the default address (`/account/addresses` endpoints). Up to 10 addresses. The first one saved becomes the default; removing the default promotes the most recently used one. Addresses belong to their owner only: another customer's address id returns 404.
- **Shared form.** Checkout and the address book use the same fields and validation (`features/checkout/address-fields.tsx`).
- **Tests.** 18 new pytest tests across account and cache. Live checks with `curl` covered profile, addresses, default handling and password change against a throwaway customer, which was then removed.

### Phase 8: caching, rate limits, images and query tuning (2026-12-18)

- **Catalogue cache (Redis).** Product list, product detail, related products, categories and search suggestions are cached for up to 5 minutes. Keys include a catalogue version; every write that changes what the storefront shows bumps it (admin product create/edit/archive/restock, order status changes, checkout, cancellation), so older entries become unreachable at once. If Redis is down, requests go to the database.
- **Rate limits (Redis, per client address).** Sign-in: 10 per 5 minutes. Registration: 5 per hour. Password change: 5 per 10 minutes. Checkout: 20 per minute. Over the limit returns 429 with code `rate_limited`. If Redis is down, limits are not enforced.
- **Images.** Next serves AVIF and WebP to browsers that support them; uploads are already capped at 2000 px and re-encoded as WebP.
- **Query tuning.** `EXPLAIN` on the hot storefront and order queries: the category listing, order history and review lookups already use their indexes. The default featured-first listing did a filesort, so migration `a7c3e91f0b24` adds `ix_products_active_featured`.
- **Known limits.** Cache invalidation runs inside the request, before the database commit, so a read that lands in that gap can cache the old data under the new version until the 5-minute expiry. Rate limits use the connecting address, so behind a reverse proxy they need the proxy's forwarded address configured. Payment confirmation (Phase 6) must call `invalidate_catalog()` when it marks an order paid, because paid sales change the best-selling sort.
- **Tests.** 172 pytest tests pass (18 new). `alembic check` reports no drift.

### Phase 6: Cashfree payments (2026-12-18)

- **Flow.** Checkout still creates a `pending_payment` order and reserves its stock. The customer then pays from the order page: `POST /orders/{number}/payment` creates a Cashfree order (one per attempt, `<order number>-<attempt>`) and returns a payment session. The storefront opens Cashfree's checkout, and Cashfree returns the customer to the order page, which asks the server to sync (`POST /orders/{number}/payment/sync`).
- **Only confirmed payments settle an order.** A success from the signed webhook or from the sync turns the order `paid`, consumes the reserved stock, and refreshes the catalogue cache. Failures set `payment_failed`, which can be retried or cancelled. A still-pending or dropped payment leaves the order unpaid.
- **Webhook** (`POST /payments/cashfree/webhook`, public and signed). The `x-webhook-signature` header is the base64 HMAC-SHA256 of the timestamp and the raw body, checked against the secret key in constant time. Timestamps more than five minutes old are refused. Every distinct event is stored once in `payment_events`, so redeliveries change nothing. Locks are taken on the payment and the order before settling.
- **Safety checks.** The amount must equal the order total or nothing is settled. A success after the customer cancelled leaves the order cancelled and logs that a refund is needed.
- **Configuration.** `CASHFREE_ENV` (`sandbox` or `production`), `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `SITE_URL`, `PUBLIC_API_URL`. With no keys, paying returns 503 and everything else works as before.
- **Tests.** 19 new pytest tests with a fake Cashfree client and real HMAC signatures over the exact bytes sent: start, retries, valid, bad, changed and stale signatures, redelivery, amount mismatch, failures and retry, drop-off, late success after cancel, sync and privacy. 191 backend tests pass.
- **Not done.** No live sandbox test yet: it needs your Cashfree sandbox keys. Webhooks need a public URL in local testing. There are no refunds (a late payment for a cancelled order is logged for a manual refund). Admins can still set an order to `paid` by hand, which bypasses Cashfree.

### Phase 9: tests and CI (2026-12-18)

- **Backend.** 191 pytest tests against real MySQL.
- **Components.** 19 Vitest tests (Testing Library, jsdom): price and search helpers, the API client's CSRF and refresh retries, address rules, sign-up validation, and the order page's payment states.
- **End to end.** One Playwright test (`frontend/e2e/checkout.spec.ts`): register, add to cart, check out, confirm the order can be paid, cancel it.
- **CI.** `.github/workflows/ci.yml` runs on pushes to `main` and on pull requests: ruff, `alembic check` and pytest; ESLint, type check and Vitest; then the Playwright test against a freshly seeded API and a production build.

### Phase 10: release preparation (2026-12-18)

- **Production setup.** `docker-compose.prod.yml` adds the storefront (`frontend/Dockerfile`) and runs the API in production mode. The storefront builds when its container starts, because product pages are prerendered from the API.
- **Docs.** [DEPLOYMENT.md](DEPLOYMENT.md), a current README with a quick start, and `.env.example` defaults that match each other (ports 3000 and 8000).
- **Fresh-clone check.** A clean copy set up with the production files: migrations, seed, storefront build and page requests all worked.
- **Open.** The Playwright checkout test fails in CI; the Cashfree sandbox flow still needs real test keys.
