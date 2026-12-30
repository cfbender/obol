# Obol

Self-hosted personal finance app written in [Blood](https://github.com/anomalyco/blood) (`v0.0.28`).

## Build and test

Requires Blood `0.0.28`, `clang`, and `lld` (run `.agents/setup` on Debian/Ubuntu x86-64).

```sh
blood pkg fetch
blood check
blood lint
blood test --release
blood build obol.main --release -o obol
```

## Quick start (Monarch CSV import)

```sh
./obol init ./obol.db
./obol import-monarch-tx ./obol.db transactions.csv
./obol import-monarch-balances ./obol.db balances.csv
./obol summary ./obol.db
./obol serve ./obol.db --host 127.0.0.1 --port 8080
```

For per-account balance exports where credit card or loan debt is listed as a positive number:

```sh
./obol import-monarch-balances ./obol.db card.csv --account "Chase Sapphire Reserve" --negate
```

## HTTP API (Slice 1, read-only)

- `GET /healthz`
- `GET /api/v1/accounts`
- `GET /api/v1/categories`
- `GET /api/v1/transactions` (`account_id`, `category_id`, `from`, `to`, `q`, `needs_review`, `include_hidden`, `limit`, `offset`)
- `GET /api/v1/net-worth` (`from`, `to`, forward-filled per account)
- `GET /api/v1/cashflow` (`from`, `to`, excluding hidden rows and transfer categories)
