# Deployment

One server running Docker: MySQL, Redis, the API and the storefront, behind a reverse proxy that provides HTTPS.

## 1. Settings

```bash
cp .env.example .env
```

Change these before the first start (MySQL passwords are stored when its volume is created):

| Variable | Value |
|---|---|
| `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` | Long random passwords |
| `JWT_SECRET` | At least 32 random characters |
| `SITE_URL` | The storefront's public address, e.g. `https://shop.example.com` |
| `PUBLIC_API_URL` | The API's public address, e.g. `https://api.example.com` |
| `CORS_ORIGINS` | The same as `SITE_URL` |
| `MEDIA_BASE_URL` | `PUBLIC_API_URL` followed by `/api/v1/media` |
| `COOKIE_DOMAIN` | The shared parent domain, e.g. `.example.com`, when the site and API use different subdomains |
| `CASHFREE_*` | See [Payments](#5-payments) |

`docker-compose.prod.yml` sets `APP_ENV=production` itself, which turns on secure cookies.

## 2. First start

The storefront is built from the catalogue, so the database needs products before it can build.

```bash
# A short name for the two compose files
dc="docker compose -f docker-compose.yml -f docker-compose.prod.yml"

# 1. Database, Redis and API (migrations run on start)
$dc up -d --build backend

# 2. Load the demo catalogue. This also adds the coupons WELCOME10 and FLAT500.
#    The seed refuses to run in production, hence the override for this one command.
$dc run --rm -e APP_ENV=development backend python -m app.db.seed

# 3. Create your admin account
$dc exec backend python -m app.scripts.create_admin --email you@example.com

# 4. Storefront (builds on start; wait for "healthy" in `$dc ps`)
$dc up -d --build web
```

The catalogue is demo data with mostly fictional brands. Replace it in the admin dashboard before selling anything, and switch off the demo coupons.

## 3. Reverse proxy and HTTPS

The containers listen on `127.0.0.1` only: the storefront on `WEB_PORT` (3000) and the API on `API_PORT` (8000). Point a proxy such as Caddy or nginx at them. With Caddy, which gets certificates by itself:

```
shop.example.com {
    reverse_proxy 127.0.0.1:3000
}
api.example.com {
    reverse_proxy 127.0.0.1:8000
}
```

Rate limits are per client address. Through Docker the API sees the proxy as the Docker gateway, so every visitor shares one limit until you set `FORWARDED_ALLOW_IPS=*` in `.env`. Do that only while the API port stays bound to `127.0.0.1` and the proxy replaces any `X-Forwarded-For` sent by the client. Caddy does this by default; in nginx use `proxy_set_header X-Forwarded-For $remote_addr;`.

## 4. Updates and backups

```bash
git pull
$dc up -d --build
```

The storefront is unavailable while it rebuilds.

Back up the database and the uploaded images regularly:

```bash
$dc exec -T mysql sh -c 'mysqldump --single-transaction -u root -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' > backup.sql
$dc cp backend:/app/media ./media-backup
```

## 5. Payments

Without `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY`, paying returns "payments unavailable". Test with sandbox keys (`CASHFREE_ENV=sandbox`) first, then switch to `CASHFREE_ENV=production` with live keys. Cashfree posts webhooks to `PUBLIC_API_URL`, so it must be reachable from the internet. The real sandbox flow has not been tested yet.

## Trying it on your own machine

The same commands work with `SITE_URL=http://localhost:3000` and `PUBLIC_API_URL=http://localhost:8000`. One limitation: images uploaded in the admin dashboard do not show in the storefront there, because the storefront container cannot fetch them from `localhost`.
