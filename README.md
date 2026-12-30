# Obol

Self-hosted personal finance app written in [Blood](https://github.com/anomalyco/blood) (`v0.0.28`).

## Build and test

Requires Blood `0.0.28`, `clang`, and `lld` (including `wasm-ld`; run `.agents/setup` on Debian/Ubuntu x86-64).

```sh
blood pkg fetch
blood check
blood lint
blood test --release
blood build obol.main --release -o obol
./wasm/build.sh
```

## Quick start (Monarch CSV import + Web UI)

```sh
./obol init ./obol.db
./obol import-monarch-tx ./obol.db transactions.csv
./obol import-monarch-balances ./obol.db balances.csv
./obol summary ./obol.db
./obol serve ./obol.db --host 127.0.0.1 --port 8080 --static-dir ./wasm/dist
```

Open `http://127.0.0.1:8080/` for the Blood-to-Wasm dashboard (Overview, Accounts, Transactions, inline category editing, splits, and review queue).

For per-account balance exports where credit card or loan debt is listed as a positive number:

```sh
./obol import-monarch-balances ./obol.db card.csv --account "Chase Sapphire Reserve" --negate
```

## HTTP API

- `GET /`, `/accounts`, `/transactions`, `/assets/*` (Blood Wasm dashboard)
- `GET /healthz`
- `GET /api/v1/accounts`
- `GET /api/v1/categories`
- `GET /api/v1/transactions` (`account_id`, `category_id`, `from`, `to`, `q`, `needs_review`, `include_hidden`, `limit`, `offset`)
- `PATCH /api/v1/transactions/{id}` (`category_id`, `merchant_name`, `notes`, `needs_review`, `is_hidden`; requires `X-Obol-Client: web`)
- `PUT /api/v1/transactions/{id}/splits` (`splits: [{ category_id, amount_cents, notes }]`, sum validated against parent; requires `X-Obol-Client: web`)
- `GET /api/v1/net-worth` (`from`, `to`, forward-filled per account)
- `GET /api/v1/cashflow` (`from`, `to`, excluding hidden rows and transfer categories)
