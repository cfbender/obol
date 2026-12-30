# Obol

Obol is a self-hosted personal finance app written in Blood (`v0.0.28`).

- Run `blood guide` for syntax and core laws, `blood guide std` for stdlib signatures, and `blood map --sig '<pkg>.*'` for dependency APIs.
- Run `blood check` and `blood test` from the repository root after edits.
- Store all money values as signed `i64` cents (outflows negative, inflows positive; asset balances positive, liabilities negative) and transaction dates as ISO `YYYY-MM-DD`.
