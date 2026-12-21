import React, { useEffect, useState } from 'react';
import { BarChart3, Download, Printer, TrendingUp } from 'lucide-react';
import type { PortfolioRiskMetrics } from '../../src/types.ts';

interface FundAllocation {
  bucket: string;
  principalM: number;
  topupM: number;
  yieldPct: number;
  weightPct: number;
  color: string;
}

interface AnalyticsPayload {
  strategyId: string;
  strategyName: string;
  riskFreeAnnualPct: number;
  dailyReturnsPct: number[];
  metrics: PortfolioRiskMetrics;
  navSeries: number[];
  drawdownSeries: number[];
  allocations: FundAllocation[];
}

const STRATEGIES = [
  { id: 'balanced', label: 'Vortex Balanced Multi-Asset Reserve' },
  { id: 'growth', label: 'Pacific High-Beta Equity Growth' },
  { id: 'stress', label: '2026 Volatile Rate-Shock Stress Test' },
];

export const RiskAnalyticsTab: React.FC = () => {
  const [strategyId, setStrategyId] = useState('balanced');
  const [riskFree, setRiskFree] = useState(2.0);
  const [customSeriesInput, setCustomSeriesInput] = useState('');
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [errMsg, setErrMsg] = useState('');

  const evaluate = async (strat = strategyId, rf = riskFree, customCsv = '') => {
    setErrMsg('');
    const body: Record<string, any> = { strategyId: strat, riskFreeAnnualPct: rf };
    if (customCsv.trim()) {
      const parsed = customCsv
        .split(',')
        .map((v) => Number.parseFloat(v.trim()))
        .filter((n) => Number.isFinite(n));
      if (parsed.length >= 2) {
        body.customReturnsPct = parsed;
      } else {
        setErrMsg('Provide at least 2 numeric daily return percentages separated by commas.');
        return;
      }
    }
    const res = await fetch('/api/analytics/evaluate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrMsg(json.message || 'Analytics evaluation error');
      return;
    }
    setData(json);
    setCustomSeriesInput(json.dailyReturnsPct.join(', '));
  };

  useEffect(() => {
    void evaluate('balanced', 2.0, '');
  }, []);

  if (!data) {
    return <div className="py-10 text-center text-xs text-slate-500">Computing risk metrics...</div>;
  }

  // Build responsive SVG path coordinates for NAV & Drawdown curves
  const navMin = Math.min(...data.navSeries) * 0.99;
  const navMax = Math.max(...data.navSeries) * 1.01;
  const navSpan = Math.max(0.001, navMax - navMin);
  const navPoints = data.navSeries
    .map((val, i) => {
      const x = (i / Math.max(1, data.navSeries.length - 1)) * 560;
      const y = 150 - ((val - navMin) / navSpan) * 130;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-6">
      {/* Control Strip */}
      <div className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
              <TrendingUp className="h-3.5 w-3.5" /> Portfolio Risk &amp; Yield Analytics
            </span>
            <h2 className="mt-2 text-xl font-extrabold tracking-tight">{data.strategyName}</h2>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/analytics/export.csv?strategy=${encodeURIComponent(strategyId)}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold hover:bg-white/20"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold hover:bg-indigo-500 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> Print Snapshot
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 items-end text-xs">
          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold uppercase text-indigo-200 mb-1">Preset Strategy</label>
            <select
              value={strategyId}
              onChange={(e) => {
                setStrategyId(e.target.value);
                void evaluate(e.target.value, riskFree, '');
              }}
              className="w-full rounded-xl border border-indigo-400/30 bg-white/10 px-3 py-2 font-semibold text-white"
            >
              {STRATEGIES.map((s) => (
                <option key={s.id} value={s.id} className="text-slate-900">
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold uppercase text-indigo-200 mb-1">Risk-Free (%)</label>
            <input
              type="number"
              step="0.5"
              value={riskFree}
              onChange={(e) => setRiskFree(Number(e.target.value))}
              className="w-full rounded-xl border border-indigo-400/30 bg-white/10 px-3 py-2 font-mono font-bold text-white"
            />
          </div>
          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold uppercase text-indigo-200 mb-1">Daily Returns (% CSV)</label>
            <input
              type="text"
              value={customSeriesInput}
              onChange={(e) => setCustomSeriesInput(e.target.value)}
              className="w-full rounded-xl border border-indigo-400/30 bg-slate-950/60 px-3 py-2 font-mono text-indigo-100"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() => void evaluate(strategyId, riskFree, customSeriesInput)}
              className="w-full rounded-xl bg-sky-500 px-3 py-2 font-extrabold text-slate-950 hover:bg-sky-400 cursor-pointer"
            >
              Recompute
            </button>
          </div>
        </div>
      </div>

      {errMsg && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700">{errMsg}</div>}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-slate-400">Cumulative Return</p>
          <p className={`mt-1 text-2xl font-extrabold ${data.metrics.cumulativeReturnPct >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {data.metrics.cumulativeReturnPct >= 0 ? '+' : ''}{data.metrics.cumulativeReturnPct}%
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-slate-400">Annualized Return</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{data.metrics.annualizedReturnPct}%</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-slate-400">Annualized Volatility</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-600">{data.metrics.annualizedVolatilityPct}%</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-slate-400">Max Drawdown</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-600">-{data.metrics.maxDrawdownPct}%</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-slate-400">Sharpe Ratio</p>
          <p className="mt-1 text-2xl font-extrabold text-indigo-600">{data.metrics.sharpeRatio}</p>
        </div>
      </div>

      {/* NAV Curve & Allocation Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
              <BarChart3 className="h-4 w-4 text-indigo-600" /> Indexed NAV Trajectory ({data.metrics.observations} Sessions)
            </h3>
            <span className="font-mono text-xs text-slate-500">Base 1.000 &rarr; {data.navSeries[data.navSeries.length - 1]?.toFixed(3)}</span>
          </div>
          <svg viewBox="0 0 560 170" className="w-full h-52 overflow-visible bg-slate-50 rounded-xl border border-slate-100 p-2">
            <polyline fill="none" stroke="#4F46E5" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" points={navPoints} />
          </svg>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 lg:col-span-5">
          <h3 className="text-sm font-extrabold text-slate-900">Institutional Fund Allocation Table</h3>
          <div className="space-y-3">
            {data.allocations.map((row) => (
              <div key={row.bucket} className="space-y-1 text-xs">
                <div className="flex items-center justify-between font-bold text-slate-800">
                  <span>{row.bucket}</span>
                  <span className="font-mono">{row.weightPct}% · +{row.yieldPct}% YTD</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${row.weightPct}%`, backgroundColor: row.color }} />
                </div>
                <p className="text-[11px] text-slate-500">
                  Principal: ${row.principalM}M &middot; Inflow: ${row.topupM}M
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
