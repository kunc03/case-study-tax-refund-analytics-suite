import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  advanceClaimWizard,
  evaluateTaxRefundEligibility,
  parseTaxReceiptQrPayload,
} from '../src/taxRefundClaimEngine.ts'
import { computePortfolioRiskMetrics } from '../src/riskAnalyticsEngine.ts'
import type { ClaimWizardState } from '../src/types.ts'

describe('taxRefundClaimEngine', () => {
  it('parses QR payload, checks threshold eligibility, and enforces wizard step gates', () => {
    const r1 = parseTaxReceiptQrPayload('TAXQR:v1|SHOP-TYO|REC-001|2026-06-01|11000|10|general')
    const r2 = parseTaxReceiptQrPayload('TAXQR:v1|SHOP-OSK|REC-002|2026-06-02|5400|8|consumable')

    const quote = evaluateTaxRefundEligibility([r1, r2], '2026-06-10', 150)
    assert.equal(quote.eligible, true)
    assert.equal(quote.grossTaxIncludedYen, 16_400)
    assert.equal(quote.estimatedTaxYen, 1_400) // 1000 + 400
    assert.equal(quote.handlingFeeYen, 246)
    assert.equal(quote.netRefundYen, 1_154)

    let wizard: ClaimWizardState = {
      step: 'scan_receipts',
      receipts: [r1, r2],
      passportNumberMasked: null,
      nationalityCode: null,
      payoutChannel: null,
      submittedRefId: null,
    }

    wizard = advanceClaimWizard(wizard, '2026-06-10')
    assert.equal(wizard.step, 'passport_details')

    assert.throws(() => advanceClaimWizard(wizard, '2026-06-10'), /Passport number/)

    wizard = { ...wizard, passportNumberMasked: '****8821', nationalityCode: 'IDN' }
    wizard = advanceClaimWizard(wizard, '2026-06-10')
    assert.equal(wizard.step, 'payout_method')

    wizard = { ...wizard, payoutChannel: 'card' }
    wizard = advanceClaimWizard(wizard, '2026-06-10')
    wizard = advanceClaimWizard(wizard, '2026-06-10')
    assert.equal(wizard.step, 'submitted')
    assert.equal(wizard.submittedRefId, 'CLAIM-20260610-2')
  })

  it('rejects expired receipts older than 90 days', () => {
    const oldReceipt = parseTaxReceiptQrPayload(
      'TAXQR:v1|SHOP-TYO|REC-OLD|2026-01-01|15000|10|general',
    )
    const result = evaluateTaxRefundEligibility([oldReceipt], '2026-06-10')
    assert.equal(result.eligible, false)
    assert.ok(result.ineligibleReason?.includes('90-day'))
  })
})

describe('riskAnalyticsEngine', () => {
  it('computes cumulative return, max drawdown, volatility, and Sharpe ratio deterministically', () => {
    const metrics = computePortfolioRiskMetrics([2.0, -4.0, 3.0, 1.5, -1.0], 2.0)

    assert.equal(metrics.observations, 5)
    assert.ok(metrics.cumulativeReturnPct > 1.2 && metrics.cumulativeReturnPct < 1.5)
    assert.equal(metrics.maxDrawdownPct, 4.0)
    assert.ok(metrics.annualizedVolatilityPct > 0)
    assert.ok(Number.isFinite(metrics.sharpeRatio))
  })
})
