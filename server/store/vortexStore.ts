import {
  advanceClaimWizard,
  evaluateTaxRefundEligibility,
  parseTaxReceiptQrPayload,
} from '../../src/taxRefundClaimEngine.ts';
import { computePortfolioRiskMetrics } from '../../src/riskAnalyticsEngine.ts';
import { createSeedVortexDb, type VortexDatabase } from '../seed/vortexSeed.ts';

export class StoreHttpError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, message: string, code = 'ERR_VORTEX') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

let _db: VortexDatabase | null = null;

export function getVortexDb(): VortexDatabase {
  if (!_db) {
    _db = createSeedVortexDb();
  }
  return _db;
}

export function resetVortexDb(nowMs = Date.now()): VortexDatabase {
  _db = createSeedVortexDb(nowMs);
  return _db;
}

export function getTaxRefundState() {
  const db = getVortexDb();
  const quote = evaluateTaxRefundEligibility(db.wizard.receipts, db.claimDateIso);
  return {
    claimDateIso: db.claimDateIso,
    wizard: db.wizard,
    quote,
    claimsHistory: db.claimsHistory,
  };
}

export function resetTaxRefundWizard(nowMs = Date.now()) {
  const db = getVortexDb();
  db.claimDateIso = new Date(nowMs).toISOString().slice(0, 10);
  db.wizard = {
    step: 'scan_receipts',
    receipts: [],
    passportNumberMasked: null,
    nationalityCode: null,
    payoutChannel: null,
    submittedRefId: null,
  };
  return getTaxRefundState();
}

export function scanTaxReceiptQr(rawQr: string) {
  const db = getVortexDb();
  if (db.wizard.step !== 'scan_receipts') {
    throw new StoreHttpError(409, 'Reset claim wizard before scanning additional receipts', 'ERR_STEP_LOCKED');
  }

  let parsed;
  try {
    parsed = parseTaxReceiptQrPayload(rawQr);
  } catch (err: any) {
    throw new StoreHttpError(400, err?.message || 'Malformed QR payload', 'ERR_QR_PARSE');
  }

  const dup = db.wizard.receipts.some((r) => r.receiptNo === parsed.receiptNo);
  if (!dup) {
    db.wizard.receipts.push(parsed);
  }

  return {
    added: parsed,
    ...getTaxRefundState(),
  };
}

export function advanceTaxRefundWizardStep(input: {
  passportNumberMasked?: string;
  nationalityCode?: string;
  payoutChannel?: 'card' | 'ewallet';
} = {}) {
  const db = getVortexDb();

  if (db.wizard.step === 'passport_details') {
    db.wizard.passportNumberMasked = input.passportNumberMasked?.trim() || null;
    db.wizard.nationalityCode = input.nationalityCode?.trim() || null;
  }
  if (db.wizard.step === 'payout_method') {
    db.wizard.payoutChannel = input.payoutChannel || null;
  }

  try {
    db.wizard = advanceClaimWizard(db.wizard, db.claimDateIso);
  } catch (err: any) {
    throw new StoreHttpError(422, err?.message || 'Step validation gate rejected', 'ERR_WIZARD_GATE');
  }

  if (db.wizard.step === 'submitted') {
    const quote = evaluateTaxRefundEligibility(db.wizard.receipts, db.claimDateIso);
    db.claimsHistory.unshift({
      ...db.wizard,
      claimDateIso: db.claimDateIso,
      quote,
      submittedAtIso: new Date().toISOString(),
    });
  }

  return getTaxRefundState();
}

export function evaluateStrategyAnalytics(input: {
  strategyId?: string;
  riskFreeAnnualPct?: number;
  customReturnsPct?: number[];
} = {}) {
  const db = getVortexDb();
  const stratKey = input.strategyId || 'balanced';
  const preset = db.strategies[stratKey] || db.strategies.balanced!;

  const dailyReturnsPct =
    Array.isArray(input.customReturnsPct) && input.customReturnsPct.length >= 2
      ? input.customReturnsPct
      : preset.dailyReturnsPct;

  const riskFreeAnnualPct = Number.isFinite(input.riskFreeAnnualPct)
    ? Number(input.riskFreeAnnualPct)
    : 2.0;

  let metrics;
  try {
    metrics = computePortfolioRiskMetrics(dailyReturnsPct, riskFreeAnnualPct);
  } catch (err: any) {
    throw new StoreHttpError(400, err?.message || 'Invalid return series', 'ERR_RISK_MATH');
  }

  const navSeries: number[] = [1.0];
  const drawdownSeries: number[] = [0];
  let nav = 1.0;
  let peak = 1.0;
  for (const pct of dailyReturnsPct) {
    nav *= 1 + pct / 100;
    if (nav > peak) peak = nav;
    const dd = Math.round(((peak - nav) / peak) * 10000) / 100;
    navSeries.push(Math.round(nav * 10000) / 10000);
    drawdownSeries.push(dd);
  }

  return {
    strategyId: preset.strategyId,
    strategyName:
      Array.isArray(input.customReturnsPct) && input.customReturnsPct.length >= 2
        ? `${preset.strategyName} (Custom Scenario)`
        : preset.strategyName,
    riskFreeAnnualPct,
    dailyReturnsPct,
    metrics,
    navSeries,
    drawdownSeries,
    allocations: preset.allocations,
  };
}

export function exportAnalyticsCsv(strategyId = 'balanced'): string {
  const result = evaluateStrategyAnalytics({ strategyId });
  const lines = [
    'session,dailyReturnPct,indexedNav,drawdownPct',
    ...result.dailyReturnsPct.map((ret, i) =>
      [i + 1, ret, result.navSeries[i + 1] ?? 1, result.drawdownSeries[i + 1] ?? 0].join(','),
    ),
  ];
  return lines.join('\n');
}
