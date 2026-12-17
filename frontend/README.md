# ManishStore frontend

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS v4 · Framer Motion · Lucide.

## Structure

```
src/
├── app/                     # Routes only: compose features, no business logic
│   ├── layout.tsx           # Fonts, providers, announcement bar, navbar, footer
│   ├── page.tsx             # Homepage: each data section has Suspense + error boundary
│   ├── products/            # Listing (filters, sort, pagination) and [slug] detail (+ loading, not-found)
│   ├── api/                 # Route handlers the browser calls: search/suggestions, products?slug=
│   ├── wishlist/            # Saved items (device-local until accounts exist)
│   ├── error.tsx  not-found.tsx  icon.svg  globals.css (design tokens)
├── components/
│   ├── ui/                  # Design-system primitives
│   ├── layout/              # Navbar, footer, logo, announcement bar
│   ├── motion/              # Reveal animation
│   └── providers/           # Toasts, MotionConfig
├── features/                # Feature modules: types, data access, components
│   ├── catalog/             # types.ts · query.ts (shared filter/sort/URL logic) · api.ts (cached reads)
│   │                        # sources/{http,fixtures} · components/{listing,detail} · recently-viewed.ts
│   ├── search/              # Header combobox, debounced suggestions, search history
│   ├── cart/                # Guest cart store + drawer
│   ├── wishlist/            # Guest wishlist store + view
│   ├── home/                # Homepage sections
│   ├── newsletter/          # Server Function + form
│   └── testimonials/
├── lib/
│   ├── api/                 # apiRequest (timeouts, ApiError), serverApi, browserApi, internalApi
│   ├── config.ts            # Environment parsing (server vs NEXT_PUBLIC_)
│   └── format.ts site.ts cn.ts local-store.ts
└── data/fixtures/           # DEVELOPMENT seed data (from legacy/api/products.json)
```

## Data flow

Listing state lives in the URL (`?q=&category=&brand=&min_price=&max_price=&in_stock=1&sort=&page=&page_size=`). `parseProductQuery` validates it and `toSearchParams` writes it back; the HTTP source sends the same parameters to FastAPI.

Components call `features/catalog/api.ts` (`getProducts`, `getProduct`, `getCategories`). That module picks a **source** from `CATALOG_SOURCE`:

- `fixtures` (default for now): seed data with the same query semantics as the API.
- `api`: FastAPI at `API_BASE_URL` (`/api/v1/products`, `/categories`, …).

Reads are cached with `"use cache"` and tagged (`products`, `categories`), so admin writes can invalidate them with `revalidateTag` later.

The cart and wishlist live in `localStorage` for now. Their prices are display snapshots only: the backend re-prices everything at checkout (Phase 5).

## Scripts

`npm run dev` · `npm run build` · `npm start` · `npm run lint`
