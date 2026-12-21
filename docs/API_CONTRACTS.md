# API Contracts — VortexPay Tax & Risk Suite Dummy Backend

All backend logic executes deterministically in memory via `server/app.ts` and reuses pure TypeScript engines from `src/`.

## 1. Tourist Tax-Refund QR Endpoints

- `GET /api/tax-refund/state` — Returns current `ClaimWizardState`, calculated `RefundCalculation`, and historical committed claims.
- `POST /api/tax-refund/reset` — Starts a fresh `scan_receipts` session.
- `POST /api/tax-refund/scan` — Parses structured `TAXQR:v1|...` payloads (`parseTaxReceiptQrPayload`), appends non-duplicate receipts, and recalculates net refund (`400 ERR_QR_PARSE` on invalid format).
- `POST /api/tax-refund/advance` — Validates step gates (`advanceClaimWizard`) across minimum 5,000 JPY threshold, 90-day expiry window, passport fields, and payout channel (`422 ERR_WIZARD_GATE` on failure).

## 2. Portfolio Performance & Risk Analytics Endpoints

- `POST /api/analytics/evaluate` — Accepts `{ strategyId, riskFreeAnnualPct, customReturnsPct? }` and computes cumulative return %, annualized return %, annualized volatility %, max drawdown %, Sharpe ratio (`computePortfolioRiskMetrics`), indexed NAV series, and allocation buckets.
- `GET /api/analytics/export.csv?strategy=<id>` — Downloads RFC-4180 CSV NAV & drawdown telemetry.
