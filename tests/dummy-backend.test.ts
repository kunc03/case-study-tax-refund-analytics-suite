import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  advanceTaxRefundWizardStep,
  evaluateStrategyAnalytics,
  exportAnalyticsCsv,
  resetTaxRefundWizard,
  resetVortexDb,
  scanTaxReceiptQr,
  StoreHttpError,
} from '../server/store/vortexStore.ts';

describe('VortexPay Tax & Risk Suite Dummy Backend Store', () => {
  beforeEach(() => {
    resetVortexDb(Date.UTC(2026, 11, 22, 12, 0, 0));
  });

  it('scans QR receipts, blocks under-threshold claims, and completes multi-step wizard commit', () => {
    resetTaxRefundWizard(Date.UTC(2026, 11, 22, 12, 0, 0));

    // Under-threshold ¥3,200 receipt blocks step advance with HTTP 422
    scanTaxReceiptQr('TAXQR:v1|KYOTO-SWEETS|REC-1029|2026-12-20|3200|8|consumable');
    assert.throws(
      () => advanceTaxRefundWizardStep(),
      (err: any) => err instanceof StoreHttpError && err.statusCode === 422,
    );

    // Add qualifying ¥18,700 receipt -> clears ¥5,000 gate and finishes wizard
    scanTaxReceiptQr('TAXQR:v1|GINZA-TECH|REC-9012|2026-12-18|18700|10|general');
    const s2 = advanceTaxRefundWizardStep();
    assert.equal(s2.wizard.step, 'passport_details');

    const s3 = advanceTaxRefundWizardStep({ passportNumberMasked: '****8821', nationalityCode: 'IDN' });
    assert.equal(s3.wizard.step, 'payout_method');

    const s4 = advanceTaxRefundWizardStep({ payoutChannel: 'ewallet' });
    assert.equal(s4.wizard.step, 'review_confirm');

    const s5 = advanceTaxRefundWizardStep();
    assert.equal(s5.wizard.step, 'submitted');
    assert.equal(s5.wizard.submittedRefId, 'CLAIM-20261222-2');
    assert.equal(s5.claimsHistory.length, 2);
  });

  it('evaluates risk metrics, stress scenarios, and CSV exports cleanly', () => {
    const custom = evaluateStrategyAnalytics({
      strategyId: 'stress',
      riskFreeAnnualPct: 2.0,
      customReturnsPct: [2.0, -4.0, 3.0, 1.5, -1.0],
    });
    assert.equal(custom.metrics.observations, 5);
    assert.equal(custom.metrics.maxDrawdownPct, 4.0);
    assert.equal(custom.navSeries.length, 6);

    const csv = exportAnalyticsCsv('balanced');
    assert.ok(csv.includes('session,dailyReturnPct,indexedNav,drawdownPct'));
  });
});
