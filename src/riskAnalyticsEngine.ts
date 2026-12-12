import type { PortfolioRiskMetrics } from './types.ts'

const TRADING_DAYS_PER_YEAR = 252

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

/**
 * Computes deterministic portfolio return, annualized volatility, maximum drawdown,
 * and Sharpe ratio from a daily percentage-return series (e.g., [1.2, -0.5, 0.8]).
 */
export function computePortfolioRiskMetrics(
  dailyReturnsPct: readonly number[],
  riskFreeAnnualPct = 2.0,
): PortfolioRiskMetrics {
  if (dailyReturnsPct.length < 2) {
    throw new Error('At least 2 daily return observations are required')
  }

  let nav = 1.0
  let peak = 1.0
  let maxDrawdown = 0

  const decimalReturns: number[] = []
  for (const pct of dailyReturnsPct) {
    if (!Number.isFinite(pct) || pct <= -100) {
      throw new Error(`Invalid daily return percentage: ${pct}`)
    }
    const r = pct / 100
    decimalReturns.push(r)
    nav *= 1 + r
    if (nav > peak) {
      peak = nav
    }
    const drawdown = (peak - nav) / peak
    if (drawdown > maxDrawdown) {
      maxDrawdown = drawdown
    }
  }

  const n = decimalReturns.length
  const meanDaily = decimalReturns.reduce((acc, r) => acc + r, 0) / n
  const variance =
    decimalReturns.reduce((acc, r) => acc + (r - meanDaily) ** 2, 0) / (n - 1)
  const dailyStdDev = Math.sqrt(variance)

  const cumulativeReturn = nav - 1
  const annualizedReturn = nav ** (TRADING_DAYS_PER_YEAR / n) - 1
  const annualizedVolatility = dailyStdDev * Math.sqrt(TRADING_DAYS_PER_YEAR)
  const riskFreeDecimal = riskFreeAnnualPct / 100

  const sharpe =
    annualizedVolatility === 0
      ? 0
      : (annualizedReturn - riskFreeDecimal) / annualizedVolatility

  return {
    observations: n,
    cumulativeReturnPct: roundTo(cumulativeReturn * 100, 2),
    annualizedReturnPct: roundTo(annualizedReturn * 100, 2),
    annualizedVolatilityPct: roundTo(annualizedVolatility * 100, 2),
    maxDrawdownPct: roundTo(maxDrawdown * 100, 2),
    sharpeRatio: roundTo(sharpe, 3),
  }
}
