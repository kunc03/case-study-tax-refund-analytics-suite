import type { ClaimWizardState, RefundCalculation } from '../../src/types.ts';

export interface CommittedTaxClaim extends ClaimWizardState {
  claimDateIso: string;
  quote: RefundCalculation;
  submittedAtIso: string;
}

export interface FundStrategyPreset {
  strategyId: string;
  strategyName: string;
  dailyReturnsPct: number[];
  allocations: Array<{
    bucket: string;
    principalM: number;
    topupM: number;
    yieldPct: number;
    weightPct: number;
    color: string;
  }>;
}

export interface VortexDatabase {
  claimDateIso: string;
  wizard: ClaimWizardState;
  claimsHistory: CommittedTaxClaim[];
  strategies: Record<string, FundStrategyPreset>;
}

const isoDaysAgo = (days: number, nowMs = Date.now()) =>
  new Date(nowMs - days * 86_400_000).toISOString().slice(0, 10);

export function createSeedVortexDb(nowMs = Date.now()): VortexDatabase {
  const claimDateIso = isoDaysAgo(0, nowMs);

  const initialReceipt = {
    merchantCode: 'GINZA-TECH',
    receiptNo: 'REC-9012',
    purchaseDateIso: isoDaysAgo(2, nowMs),
    taxIncludedYen: 18700,
    taxRatePct: 10 as const,
    category: 'general' as const,
  };

  return {
    claimDateIso,
    wizard: {
      step: 'scan_receipts',
      receipts: [initialReceipt],
      passportNumberMasked: null,
      nationalityCode: null,
      payoutChannel: null,
      submittedRefId: null,
    },
    claimsHistory: [
      {
        step: 'submitted',
        claimDateIso,
        receipts: [
          {
            merchantCode: 'SHINJUKU-DEPT',
            receiptNo: 'REC-7004',
            purchaseDateIso: isoDaysAgo(5, nowMs),
            taxIncludedYen: 33000,
            taxRatePct: 10,
            category: 'general',
          },
        ],
        passportNumberMasked: '****4419',
        nationalityCode: 'SGP',
        payoutChannel: 'card',
        submittedRefId: `CLAIM-${claimDateIso.replaceAll('-', '')}-1`,
        quote: {
          eligible: true,
          grossTaxIncludedYen: 33000,
          estimatedTaxYen: 3000,
          handlingFeeYen: 495,
          netRefundYen: 2505,
        },
        submittedAtIso: new Date(nowMs - 86_400_000).toISOString(),
      },
    ],
    strategies: {
      balanced: {
        strategyId: 'balanced',
        strategyName: 'Vortex Balanced Multi-Asset Reserve',
        dailyReturnsPct: [0.45, -0.18, 0.62, 0.31, -0.12, 0.54, 0.28, -0.35, 0.49, 0.41, 0.22, -0.09],
        allocations: [
          { bucket: 'Sovereign Short-Duration Notes', principalM: 42.5, topupM: 6.2, yieldPct: 4.8, weightPct: 40, color: '#0ea5e9' },
          { bucket: 'Money Market Clearing Liquidity', principalM: 28.0, topupM: 4.5, yieldPct: 3.9, weightPct: 28, color: '#10b981' },
          { bucket: 'Blue-Chip Asia Dividend Basket', principalM: 21.0, topupM: 3.1, yieldPct: 9.4, weightPct: 22, color: '#6366f1' },
          { bucket: 'FX Hedged Cash Collateral', principalM: 9.5, topupM: 1.4, yieldPct: 3.1, weightPct: 10, color: '#f59e0b' },
        ],
      },
      growth: {
        strategyId: 'growth',
        strategyName: 'Pacific High-Beta Equity Growth',
        dailyReturnsPct: [1.35, -0.95, 1.82, 0.74, -1.45, 2.1, -0.62, 1.15, 0.88, -0.4, 1.62, 0.91],
        allocations: [
          { bucket: 'Industrial Automation Equities', principalM: 48.0, topupM: 9.0, yieldPct: 14.6, weightPct: 46, color: '#6366f1' },
          { bucket: 'Regional Semiconductor Supply', principalM: 31.0, topupM: 5.5, yieldPct: 17.2, weightPct: 30, color: '#0ea5e9' },
          { bucket: 'Cross-Border Fintech Rails', principalM: 16.0, topupM: 2.2, yieldPct: 11.4, weightPct: 16, color: '#10b981' },
          { bucket: 'Cash Buffer', principalM: 8.0, topupM: 0.5, yieldPct: 3.0, weightPct: 8, color: '#94a3b8' },
        ],
      },
      stress: {
        strategyId: 'stress',
        strategyName: '2026 Volatile Rate-Shock Stress Test',
        dailyReturnsPct: [0.8, -2.6, -1.9, -2.1, 1.4, -1.2, 2.3, -1.5, 0.6, -0.8, 1.9, 0.4],
        allocations: [
          { bucket: 'Floating-Rate Treasury Hedges', principalM: 35.0, topupM: 7.0, yieldPct: 5.2, weightPct: 38, color: '#0ea5e9' },
          { bucket: 'Defensive Utilities Basket', principalM: 29.0, topupM: 3.0, yieldPct: 2.1, weightPct: 32, color: '#10b981' },
          { bucket: 'Cyclical Export Exposure', principalM: 18.0, topupM: -2.4, yieldPct: -3.8, weightPct: 20, color: '#f43f5e' },
          { bucket: 'Volatility Reserve Cash', principalM: 10.0, topupM: 4.0, yieldPct: 3.6, weightPct: 10, color: '#f59e0b' },
        ],
      },
    },
  };
}
