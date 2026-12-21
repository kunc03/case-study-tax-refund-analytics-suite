// server/app.ts
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";

// src/taxRefundClaimEngine.ts
var MIN_ELIGIBLE_YEN = 5e3;
var MAX_RECEIPT_AGE_DAYS = 90;
function parseTaxReceiptQrPayload(rawQr) {
  const parts = rawQr.trim().split("|");
  if (parts.length !== 7 || parts[0] !== "TAXQR:v1") {
    throw new Error("Unsupported tax-refund QR payload format");
  }
  const merchantCode = parts[1].trim();
  const receiptNo = parts[2].trim();
  const purchaseDateIso = parts[3].trim();
  const taxIncludedYen = Number.parseInt(parts[4], 10);
  const taxRate = Number.parseInt(parts[5], 10);
  const category = parts[6].trim();
  if (!merchantCode || !receiptNo || !/^\d{4}-\d{2}-\d{2}$/.test(purchaseDateIso)) {
    throw new Error("Missing or malformed receipt identifiers/date");
  }
  if (!Number.isFinite(taxIncludedYen) || taxIncludedYen <= 0) {
    throw new Error("Receipt amount must be a positive integer");
  }
  if (taxRate !== 8 && taxRate !== 10) {
    throw new Error("Tax rate must be 8 or 10 percent");
  }
  if (category !== "general" && category !== "consumable") {
    throw new Error("Receipt category must be general or consumable");
  }
  return {
    merchantCode,
    receiptNo,
    purchaseDateIso,
    taxIncludedYen,
    taxRatePct: taxRate,
    category
  };
}
function evaluateTaxRefundEligibility(receipts, claimDateIso, handlingFeeBps = 150) {
  if (receipts.length === 0) {
    return {
      eligible: false,
      ineligibleReason: "At least one receipt is required",
      grossTaxIncludedYen: 0,
      estimatedTaxYen: 0,
      handlingFeeYen: 0,
      netRefundYen: 0
    };
  }
  const claimMs = Date.parse(`${claimDateIso}T00:00:00Z`);
  for (const r of receipts) {
    const purchaseMs = Date.parse(`${r.purchaseDateIso}T00:00:00Z`);
    const ageDays = (claimMs - purchaseMs) / (1e3 * 60 * 60 * 24);
    if (ageDays < 0 || ageDays > MAX_RECEIPT_AGE_DAYS) {
      return {
        eligible: false,
        ineligibleReason: `Receipt ${r.receiptNo} is outside the ${MAX_RECEIPT_AGE_DAYS}-day claim window`,
        grossTaxIncludedYen: 0,
        estimatedTaxYen: 0,
        handlingFeeYen: 0,
        netRefundYen: 0
      };
    }
  }
  let grossTaxIncludedYen = 0;
  let estimatedTaxYen = 0;
  for (const r of receipts) {
    grossTaxIncludedYen += r.taxIncludedYen;
    const taxPortion = Math.floor(r.taxIncludedYen * r.taxRatePct / (100 + r.taxRatePct));
    estimatedTaxYen += taxPortion;
  }
  if (grossTaxIncludedYen < MIN_ELIGIBLE_YEN) {
    return {
      eligible: false,
      ineligibleReason: `Combined receipt total must reach at least ${MIN_ELIGIBLE_YEN} JPY`,
      grossTaxIncludedYen,
      estimatedTaxYen,
      handlingFeeYen: 0,
      netRefundYen: 0
    };
  }
  const handlingFeeYen = Math.floor(grossTaxIncludedYen * handlingFeeBps / 1e4);
  const netRefundYen = Math.max(0, estimatedTaxYen - handlingFeeYen);
  return {
    eligible: true,
    grossTaxIncludedYen,
    estimatedTaxYen,
    handlingFeeYen,
    netRefundYen
  };
}
function advanceClaimWizard(state, claimDateIso) {
  switch (state.step) {
    case "scan_receipts": {
      const calc = evaluateTaxRefundEligibility(state.receipts, claimDateIso);
      if (!calc.eligible) {
        throw new Error(calc.ineligibleReason ?? "Receipts are not eligible");
      }
      return { ...state, step: "passport_details" };
    }
    case "passport_details": {
      if (!state.passportNumberMasked || !state.nationalityCode) {
        throw new Error("Passport number and nationality code are required");
      }
      return { ...state, step: "payout_method" };
    }
    case "payout_method": {
      if (!state.payoutChannel) {
        throw new Error("Payout channel selection is required");
      }
      return { ...state, step: "review_confirm" };
    }
    case "review_confirm": {
      return {
        ...state,
        step: "submitted",
        submittedRefId: `CLAIM-${claimDateIso.replaceAll("-", "")}-${state.receipts.length}`
      };
    }
    case "submitted":
      throw new Error("Claim has already been submitted");
  }
}

// src/riskAnalyticsEngine.ts
var TRADING_DAYS_PER_YEAR = 252;
function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
function computePortfolioRiskMetrics(dailyReturnsPct, riskFreeAnnualPct = 2) {
  if (dailyReturnsPct.length < 2) {
    throw new Error("At least 2 daily return observations are required");
  }
  let nav = 1;
  let peak = 1;
  let maxDrawdown = 0;
  const decimalReturns = [];
  for (const pct of dailyReturnsPct) {
    if (!Number.isFinite(pct) || pct <= -100) {
      throw new Error(`Invalid daily return percentage: ${pct}`);
    }
    const r = pct / 100;
    decimalReturns.push(r);
    nav *= 1 + r;
    if (nav > peak) {
      peak = nav;
    }
    const drawdown = (peak - nav) / peak;
    if (drawdown > maxDrawdown) {
      maxDrawdown = drawdown;
    }
  }
  const n = decimalReturns.length;
  const meanDaily = decimalReturns.reduce((acc, r) => acc + r, 0) / n;
  const variance = decimalReturns.reduce((acc, r) => acc + (r - meanDaily) ** 2, 0) / (n - 1);
  const dailyStdDev = Math.sqrt(variance);
  const cumulativeReturn = nav - 1;
  const annualizedReturn = nav ** (TRADING_DAYS_PER_YEAR / n) - 1;
  const annualizedVolatility = dailyStdDev * Math.sqrt(TRADING_DAYS_PER_YEAR);
  const riskFreeDecimal = riskFreeAnnualPct / 100;
  const sharpe = annualizedVolatility === 0 ? 0 : (annualizedReturn - riskFreeDecimal) / annualizedVolatility;
  return {
    observations: n,
    cumulativeReturnPct: roundTo(cumulativeReturn * 100, 2),
    annualizedReturnPct: roundTo(annualizedReturn * 100, 2),
    annualizedVolatilityPct: roundTo(annualizedVolatility * 100, 2),
    maxDrawdownPct: roundTo(maxDrawdown * 100, 2),
    sharpeRatio: roundTo(sharpe, 3)
  };
}

// server/seed/vortexSeed.ts
var isoDaysAgo = (days, nowMs = Date.now()) => new Date(nowMs - days * 864e5).toISOString().slice(0, 10);
function createSeedVortexDb(nowMs = Date.now()) {
  const claimDateIso = isoDaysAgo(0, nowMs);
  const initialReceipt = {
    merchantCode: "GINZA-TECH",
    receiptNo: "REC-9012",
    purchaseDateIso: isoDaysAgo(2, nowMs),
    taxIncludedYen: 18700,
    taxRatePct: 10,
    category: "general"
  };
  return {
    claimDateIso,
    wizard: {
      step: "scan_receipts",
      receipts: [initialReceipt],
      passportNumberMasked: null,
      nationalityCode: null,
      payoutChannel: null,
      submittedRefId: null
    },
    claimsHistory: [
      {
        step: "submitted",
        claimDateIso,
        receipts: [
          {
            merchantCode: "SHINJUKU-DEPT",
            receiptNo: "REC-7004",
            purchaseDateIso: isoDaysAgo(5, nowMs),
            taxIncludedYen: 33e3,
            taxRatePct: 10,
            category: "general"
          }
        ],
        passportNumberMasked: "****4419",
        nationalityCode: "SGP",
        payoutChannel: "card",
        submittedRefId: `CLAIM-${claimDateIso.replaceAll("-", "")}-1`,
        quote: {
          eligible: true,
          grossTaxIncludedYen: 33e3,
          estimatedTaxYen: 3e3,
          handlingFeeYen: 495,
          netRefundYen: 2505
        },
        submittedAtIso: new Date(nowMs - 864e5).toISOString()
      }
    ],
    strategies: {
      balanced: {
        strategyId: "balanced",
        strategyName: "Vortex Balanced Multi-Asset Reserve",
        dailyReturnsPct: [0.45, -0.18, 0.62, 0.31, -0.12, 0.54, 0.28, -0.35, 0.49, 0.41, 0.22, -0.09],
        allocations: [
          { bucket: "Sovereign Short-Duration Notes", principalM: 42.5, topupM: 6.2, yieldPct: 4.8, weightPct: 40, color: "#0ea5e9" },
          { bucket: "Money Market Clearing Liquidity", principalM: 28, topupM: 4.5, yieldPct: 3.9, weightPct: 28, color: "#10b981" },
          { bucket: "Blue-Chip Asia Dividend Basket", principalM: 21, topupM: 3.1, yieldPct: 9.4, weightPct: 22, color: "#6366f1" },
          { bucket: "FX Hedged Cash Collateral", principalM: 9.5, topupM: 1.4, yieldPct: 3.1, weightPct: 10, color: "#f59e0b" }
        ]
      },
      growth: {
        strategyId: "growth",
        strategyName: "Pacific High-Beta Equity Growth",
        dailyReturnsPct: [1.35, -0.95, 1.82, 0.74, -1.45, 2.1, -0.62, 1.15, 0.88, -0.4, 1.62, 0.91],
        allocations: [
          { bucket: "Industrial Automation Equities", principalM: 48, topupM: 9, yieldPct: 14.6, weightPct: 46, color: "#6366f1" },
          { bucket: "Regional Semiconductor Supply", principalM: 31, topupM: 5.5, yieldPct: 17.2, weightPct: 30, color: "#0ea5e9" },
          { bucket: "Cross-Border Fintech Rails", principalM: 16, topupM: 2.2, yieldPct: 11.4, weightPct: 16, color: "#10b981" },
          { bucket: "Cash Buffer", principalM: 8, topupM: 0.5, yieldPct: 3, weightPct: 8, color: "#94a3b8" }
        ]
      },
      stress: {
        strategyId: "stress",
        strategyName: "2026 Volatile Rate-Shock Stress Test",
        dailyReturnsPct: [0.8, -2.6, -1.9, -2.1, 1.4, -1.2, 2.3, -1.5, 0.6, -0.8, 1.9, 0.4],
        allocations: [
          { bucket: "Floating-Rate Treasury Hedges", principalM: 35, topupM: 7, yieldPct: 5.2, weightPct: 38, color: "#0ea5e9" },
          { bucket: "Defensive Utilities Basket", principalM: 29, topupM: 3, yieldPct: 2.1, weightPct: 32, color: "#10b981" },
          { bucket: "Cyclical Export Exposure", principalM: 18, topupM: -2.4, yieldPct: -3.8, weightPct: 20, color: "#f43f5e" },
          { bucket: "Volatility Reserve Cash", principalM: 10, topupM: 4, yieldPct: 3.6, weightPct: 10, color: "#f59e0b" }
        ]
      }
    }
  };
}

// server/store/vortexStore.ts
var StoreHttpError = class extends Error {
  statusCode;
  code;
  constructor(statusCode, message, code = "ERR_VORTEX") {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
};
var _db = null;
function getVortexDb() {
  if (!_db) {
    _db = createSeedVortexDb();
  }
  return _db;
}
function getTaxRefundState() {
  const db = getVortexDb();
  const quote = evaluateTaxRefundEligibility(db.wizard.receipts, db.claimDateIso);
  return {
    claimDateIso: db.claimDateIso,
    wizard: db.wizard,
    quote,
    claimsHistory: db.claimsHistory
  };
}
function resetTaxRefundWizard(nowMs = Date.now()) {
  const db = getVortexDb();
  db.claimDateIso = new Date(nowMs).toISOString().slice(0, 10);
  db.wizard = {
    step: "scan_receipts",
    receipts: [],
    passportNumberMasked: null,
    nationalityCode: null,
    payoutChannel: null,
    submittedRefId: null
  };
  return getTaxRefundState();
}
function scanTaxReceiptQr(rawQr) {
  const db = getVortexDb();
  if (db.wizard.step !== "scan_receipts") {
    throw new StoreHttpError(409, "Reset claim wizard before scanning additional receipts", "ERR_STEP_LOCKED");
  }
  let parsed;
  try {
    parsed = parseTaxReceiptQrPayload(rawQr);
  } catch (err) {
    throw new StoreHttpError(400, err?.message || "Malformed QR payload", "ERR_QR_PARSE");
  }
  const dup = db.wizard.receipts.some((r) => r.receiptNo === parsed.receiptNo);
  if (!dup) {
    db.wizard.receipts.push(parsed);
  }
  return {
    added: parsed,
    ...getTaxRefundState()
  };
}
function advanceTaxRefundWizardStep(input = {}) {
  const db = getVortexDb();
  if (db.wizard.step === "passport_details") {
    db.wizard.passportNumberMasked = input.passportNumberMasked?.trim() || null;
    db.wizard.nationalityCode = input.nationalityCode?.trim() || null;
  }
  if (db.wizard.step === "payout_method") {
    db.wizard.payoutChannel = input.payoutChannel || null;
  }
  try {
    db.wizard = advanceClaimWizard(db.wizard, db.claimDateIso);
  } catch (err) {
    throw new StoreHttpError(422, err?.message || "Step validation gate rejected", "ERR_WIZARD_GATE");
  }
  if (db.wizard.step === "submitted") {
    const quote = evaluateTaxRefundEligibility(db.wizard.receipts, db.claimDateIso);
    db.claimsHistory.unshift({
      ...db.wizard,
      claimDateIso: db.claimDateIso,
      quote,
      submittedAtIso: (/* @__PURE__ */ new Date()).toISOString()
    });
  }
  return getTaxRefundState();
}
function evaluateStrategyAnalytics(input = {}) {
  const db = getVortexDb();
  const stratKey = input.strategyId || "balanced";
  const preset = db.strategies[stratKey] || db.strategies.balanced;
  const dailyReturnsPct = Array.isArray(input.customReturnsPct) && input.customReturnsPct.length >= 2 ? input.customReturnsPct : preset.dailyReturnsPct;
  const riskFreeAnnualPct = Number.isFinite(input.riskFreeAnnualPct) ? Number(input.riskFreeAnnualPct) : 2;
  let metrics;
  try {
    metrics = computePortfolioRiskMetrics(dailyReturnsPct, riskFreeAnnualPct);
  } catch (err) {
    throw new StoreHttpError(400, err?.message || "Invalid return series", "ERR_RISK_MATH");
  }
  const navSeries = [1];
  const drawdownSeries = [0];
  let nav = 1;
  let peak = 1;
  for (const pct of dailyReturnsPct) {
    nav *= 1 + pct / 100;
    if (nav > peak) peak = nav;
    const dd = Math.round((peak - nav) / peak * 1e4) / 100;
    navSeries.push(Math.round(nav * 1e4) / 1e4);
    drawdownSeries.push(dd);
  }
  return {
    strategyId: preset.strategyId,
    strategyName: Array.isArray(input.customReturnsPct) && input.customReturnsPct.length >= 2 ? `${preset.strategyName} (Custom Scenario)` : preset.strategyName,
    riskFreeAnnualPct,
    dailyReturnsPct,
    metrics,
    navSeries,
    drawdownSeries,
    allocations: preset.allocations
  };
}
function exportAnalyticsCsv(strategyId = "balanced") {
  const result = evaluateStrategyAnalytics({ strategyId });
  const lines = [
    "session,dailyReturnPct,indexedNav,drawdownPct",
    ...result.dailyReturnsPct.map(
      (ret, i) => [i + 1, ret, result.navSeries[i + 1] ?? 1, result.drawdownSeries[i + 1] ?? 0].join(",")
    )
  ];
  return lines.join("\n");
}

// server/app.ts
var DIST_DIR = resolve(process.cwd(), "dist");
var MIME_MAP = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png"
};
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(JSON.stringify(data));
}
async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}
function serveStaticAsset(pathname, res) {
  if (!existsSync(DIST_DIR)) return false;
  const normalized = pathname === "/" ? "/index.html" : pathname;
  const candidate = resolve(join(DIST_DIR, normalized.replace(/^\/+/, "")));
  if (!candidate.startsWith(DIST_DIR)) return false;
  const target = existsSync(candidate) && statSync(candidate).isFile() ? candidate : join(DIST_DIR, "index.html");
  if (!existsSync(target)) return false;
  const mime = MIME_MAP[extname(target)] || "application/octet-stream";
  res.writeHead(200, { "content-type": mime });
  res.end(readFileSync(target));
  return true;
}
async function handleVortexRequest(req, res) {
  const method = (req.method || "GET").toUpperCase();
  const url = new URL(req.url || "/", "http://127.0.0.1");
  const rewrittenPath = url.searchParams.get("__kb_path");
  const pathname = rewrittenPath !== null ? `/api/${rewrittenPath.replace(/^\/+/, "")}` : url.pathname;
  try {
    if (method === "GET" && pathname === "/api/health") {
      return sendJson(res, 200, {
        status: "ok",
        service: "vortexpay-tax-risk-dummy-backend",
        mode: "synthetic-in-memory",
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    if (method === "GET" && pathname === "/api/tax-refund/state") {
      return sendJson(res, 200, getTaxRefundState());
    }
    if (method === "POST" && pathname === "/api/tax-refund/reset") {
      return sendJson(res, 200, resetTaxRefundWizard());
    }
    if (method === "POST" && pathname === "/api/tax-refund/scan") {
      const body = await readJsonBody(req);
      return sendJson(res, 200, scanTaxReceiptQr(String(body.rawQr || "")));
    }
    if (method === "POST" && pathname === "/api/tax-refund/advance") {
      const body = await readJsonBody(req);
      return sendJson(res, 200, advanceTaxRefundWizardStep(body));
    }
    if (method === "POST" && pathname === "/api/analytics/evaluate") {
      const body = await readJsonBody(req);
      return sendJson(res, 200, evaluateStrategyAnalytics(body));
    }
    if (method === "GET" && pathname === "/api/analytics/export.csv") {
      const strat = url.searchParams.get("strategy") || "balanced";
      const csv = exportAnalyticsCsv(strat);
      res.writeHead(200, {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="vortexpay-${strat}-risk.csv"`
      });
      res.end(csv);
      return;
    }
    if (!pathname.startsWith("/api/") && serveStaticAsset(pathname, res)) {
      return;
    }
    return sendJson(res, 404, { error: "Not Found", path: pathname });
  } catch (err) {
    if (err instanceof StoreHttpError) {
      return sendJson(res, err.statusCode, { error: err.code, message: err.message });
    }
    return sendJson(res, 500, { error: "ERR_INTERNAL", message: err?.message || "Internal Server Error" });
  }
}

// server/vercel.ts
function handler(req, res) {
  return handleVortexRequest(req, res);
}
export {
  handler as default
};
