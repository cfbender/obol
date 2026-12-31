# obol

Self-hosted personal finance app written in [Blood](https://github.com/anomalyco/blood) (`v0.0.28`), with a native SQLite + OpenSSL 3 daemon and a standalone Blood-to-Wasm dashboard.

## Build and test

Requires Blood `0.0.28`, `clang`, `lld` (including `wasm-ld`), and `libssl-dev` (run `.agents/setup` on Debian/Ubuntu x86-64).

```sh
blood pkg fetch
blood check
blood lint
blood test --release
blood build obol.main --release -o obol
./wasm/build.sh
```

## Quick start (Monarch CSV + SimpleFIN Bridge + PayPal CSV)

```sh
./obol init ./obol.db
./obol import-monarch-tx ./obol.db transactions.csv
./obol import-monarch-balances ./obol.db balances.csv
./obol import-paypal ./obol.db paypal-activity.csv
./obol summary ./obol.db

# Claim a one-time SimpleFIN Bridge setup token (writes 0600 secret file)
./obol simplefin-claim ./simplefin.url "$SIMPLEFIN_SETUP_TOKEN"
./obol sync ./obol.db --access-url-file ./simplefin.url --days 30

# Categorize uncategorized transactions with OpenRouter Decisions (Jev by default)
./obol categorize ./obol.db --openrouter-key-file ./openrouter.key --limit 100

# Start web UI + API (optional automatic 12h SimpleFIN sync loop and OpenRouter AI key)
./obol serve ./obol.db --host 127.0.0.1 --port 8080 \
  --static-dir ./wasm/dist \
  --simplefin-url-file ./simplefin.url \
  --openrouter-key-file ./openrouter.key \
  --sync-interval-hours 12
```

Open `http://127.0.0.1:8080/` for the Blood-to-Wasm web app (Dashboard, Accounts & holdings, Transactions, Plan, and Settings with Appearance, Monarch/PayPal CSV import, SimpleFIN sync, OpenRouter AI categorization, and auto-categorization rules). You can also enter and save an OpenRouter API key directly on `/settings` (stored `0600` alongside `obol.db`), or pass `OBOL_OPENROUTER_API_KEY` / `OBOL_OPENROUTER_KEY_FILE`.

For per-account Monarch balance exports where credit card or loan debt is listed as a positive number:

```sh
./obol import-monarch-balances ./obol.db card.csv --account "Chase Sapphire Reserve" --negate
```

## Docker deployment (Traefik + Authelia)

Build the minimal multi-stage `debian:trixie-slim` image (no Node, React, or `curl` at runtime; healthcheck uses `/usr/local/bin/obol healthcheck`):

```sh
docker build -t obol:local .
```

Copy `deploy/env.example` to `deploy/.env`, create `deploy/data` and `deploy/secrets` owned by `10001:10001` (or your `OBOL_UID:OBOL_GID`), claim your SimpleFIN token into `deploy/secrets/simplefin.url`, and merge `deploy/compose.yaml` and `deploy/authelia-access-control.yml` into your Traefik stack:

```sh
docker run --rm --user 10001:10001 -v "$(pwd)/deploy/secrets:/run/secrets" \
  obol:local simplefin-claim /run/secrets/simplefin.url "$SIMPLEFIN_SETUP_TOKEN"
docker compose -f deploy/compose.yaml up -d
```

## HTTP API

- `GET /`, `/accounts`, `/transactions`, `/plan`, `/settings`, `/favicon.svg`, `/assets/*` (Blood Wasm dashboard)
- `GET /healthz`
- `GET /api/v1/accounts`, `PATCH /api/v1/accounts/{id}` (customize `display_name`, `account_type`, `include_in_net_worth`, `is_hidden`, `is_closed`; mutations require `X-Obol-Client: web`)
- `GET /api/v1/categories`, `POST /api/v1/categories`, `PATCH /api/v1/categories/{id}` (category emoji icons and custom categories; mutations require `X-Obol-Client: web`)
- `GET /api/v1/transactions` (`account_id`, `category_id`, `from`, `to`, `q`, `needs_review`, `include_hidden`, `sort`, `limit`, `offset`)
- `POST /api/v1/transactions` (`account_id`, `date`, `amount_cents`, `merchant_name`, `category_id`, `notes`; requires `X-Obol-Client: web`)
- `PATCH /api/v1/transactions/{id}` (`category_id`, `merchant_name`, `notes`, `needs_review`, `is_hidden`; requires `X-Obol-Client: web`)
- `POST /api/v1/transactions/bulk` (`ids`, `category_id`, `needs_review`, `is_hidden`; requires `X-Obol-Client: web`)
- `PUT /api/v1/transactions/{id}/splits` (`splits: [{ category_id, amount_cents, notes }]`, sum validated against parent; requires `X-Obol-Client: web`)
- `GET /api/v1/net-worth` (`from`, `to`, forward-filled per account)
- `GET /api/v1/cashflow` (`from`, `to`, excluding hidden rows and transfer categories)
- `GET /api/v1/budgets` (`month=YYYY-MM`), `PUT /api/v1/budgets/{month}/{category_id}` (planned amount + rollover toggle; requires `X-Obol-Client: web`)
- `GET /api/v1/recurring`, `POST /api/v1/recurring`, `POST /api/v1/recurring/detect`, `DELETE /api/v1/recurring/{id}` (mutations require `X-Obol-Client: web`)
- `GET /api/v1/holdings`, `POST /api/v1/holdings`, `DELETE /api/v1/holdings/{id}` (mutations require `X-Obol-Client: web`)
- `GET /api/v1/sync/status`, `PATCH /api/v1/institutions/{id}` (institution health, `needs_reauth` alerts, custom institution `display_name`, recent sync runs, and active SimpleFIN source; mutations require `X-Obol-Client: web`)
- `POST /api/v1/sync/simplefin/connect`, `DELETE /api/v1/sync/simplefin` (claim a SimpleFIN Setup Token or save an Access URL from Settings with `0600` permissions alongside the DB; requires `X-Obol-Client: web`)
- `POST /api/v1/sync/run` (`{ "days": 30 }`; uses web-saved SimpleFIN credentials or `--simplefin-url-file`; requires `X-Obol-Client: web`)
- `POST /api/v1/imports/monarch/transactions` (`{ "csv": "..." }`; requires `X-Obol-Client: web`)
- `POST /api/v1/imports/monarch/balances` (`{ "csv": "...", "account_name": "", "negate": false }`; requires `X-Obol-Client: web`)
- `POST /api/v1/imports/paypal` (`{ "csv": "...", "account_name": "PayPal" }`; requires `X-Obol-Client: web`)
- `GET /api/v1/rules`, `POST /api/v1/rules`, `DELETE /api/v1/rules/{id}`, `POST /api/v1/rules/apply` (mutations require `X-Obol-Client: web`)
- `GET /api/v1/ai/settings`, `PUT /api/v1/ai/settings`, `POST /api/v1/ai/categorize` (OpenRouter Decisions categorization, default `typesafe/jev-1.13`; mutations require `X-Obol-Client: web`)
