-- VortexPay Tax & Risk Suite (Synthetic Schema)
-- Multi-step duty-free tax refund ledger & institutional fund analytics metrics

CREATE TABLE IF NOT EXISTS tax_refund_claims (
  submitted_ref_id TEXT PRIMARY KEY,
  claim_date DATE NOT NULL,
  passport_masked TEXT NOT NULL,
  nationality_code CHAR(3) NOT NULL,
  payout_channel TEXT NOT NULL CHECK (payout_channel IN ('card', 'ewallet')),
  gross_tax_included_yen INT NOT NULL,
  estimated_tax_yen INT NOT NULL,
  handling_fee_yen INT NOT NULL,
  net_refund_yen INT NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tax_refund_receipts (
  id BIGSERIAL PRIMARY KEY,
  claim_ref_id TEXT NOT NULL REFERENCES tax_refund_claims(submitted_ref_id) ON DELETE CASCADE,
  merchant_code TEXT NOT NULL,
  receipt_no TEXT NOT NULL,
  purchase_date DATE NOT NULL,
  tax_included_yen INT NOT NULL,
  tax_rate_pct INT NOT NULL CHECK (tax_rate_pct IN (8, 10)),
  category TEXT NOT NULL CHECK (category IN ('general', 'consumable'))
);

CREATE TABLE IF NOT EXISTS fund_strategies (
  strategy_id TEXT PRIMARY KEY,
  strategy_name TEXT NOT NULL,
  daily_returns_pct JSONB NOT NULL,
  allocations JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
