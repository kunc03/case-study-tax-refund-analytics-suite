import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  FileCheck,
  QrCode,
  Receipt,
  RotateCcw,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { ClaimWizardState, RefundCalculation } from '../../src/types.ts';

interface ClaimRecord extends ClaimWizardState {
  claimDateIso: string;
  quote: RefundCalculation;
  submittedAtIso?: string;
}

const isoDaysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

const PRESET_QR_PAYLOADS = [
  {
    label: 'Ginza Tech Duty-Free (¥18,700 · 10%)',
    payload: `TAXQR:v1|GINZA-TECH|REC-9012|${isoDaysAgo(3)}|18700|10|general`,
  },
  {
    label: 'Osaka Pharma & Cosmetics (¥6,480 · 8%)',
    payload: `TAXQR:v1|OSAKA-PHARM|REC-4418|${isoDaysAgo(2)}|6480|8|consumable`,
  },
  {
    label: 'Under-Threshold Snack (¥3,200 · 8%)',
    payload: `TAXQR:v1|KYOTO-SWEETS|REC-1029|${isoDaysAgo(1)}|3200|8|consumable`,
  },
  {
    label: 'Expired >90d Receipt Test',
    payload: `TAXQR:v1|NARITA-SHOP|REC-OLD9|${isoDaysAgo(120)}|15000|10|general`,
  },
];

const STEPS: Array<{ key: ClaimWizardState['step']; label: string }> = [
  { key: 'scan_receipts', label: '1. Scan QR' },
  { key: 'passport_details', label: '2. Passport' },
  { key: 'payout_method', label: '3. Payout' },
  { key: 'review_confirm', label: '4. Confirm' },
  { key: 'submitted', label: '5. Receipt' },
];

export const TaxRefundTab: React.FC = () => {
  const [wizard, setWizard] = useState<ClaimWizardState | null>(null);
  const [quote, setQuote] = useState<RefundCalculation | null>(null);
  const [claimsHistory, setClaimsHistory] = useState<ClaimRecord[]>([]);
  const [customQr, setCustomQr] = useState('TAXQR:v1|SHIBUYA-FLAG|REC-8821|2026-12-20|22000|10|general');
  const [passport, setPassport] = useState('****8821');
  const [nationality, setNationality] = useState('IDN');
  const [payout, setPayout] = useState<'card' | 'ewallet'>('card');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const loadState = async () => {
    const res = await fetch('/api/tax-refund/state');
    if (res.ok) {
      const json = await res.json();
      setWizard(json.wizard);
      setQuote(json.quote);
      setClaimsHistory(json.claimsHistory || []);
    }
  };

  useEffect(() => {
    void loadState();
  }, []);

  const scanQr = async (payload: string) => {
    setNotice(null);
    const res = await fetch('/api/tax-refund/scan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rawQr: payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice({ ok: false, text: json.message || 'QR rejected' });
      return;
    }
    setWizard(json.wizard);
    setQuote(json.quote);
    setNotice({ ok: true, text: `Scanned ${json.added.merchantCode} (${json.added.receiptNo}).` });
  };

  const resetWizard = async () => {
    setNotice(null);
    const res = await fetch('/api/tax-refund/reset', { method: 'POST' });
    if (res.ok) {
      const json = await res.json();
      setWizard(json.wizard);
      setQuote(json.quote);
    }
  };

  const advanceStep = async () => {
    setNotice(null);
    const res = await fetch('/api/tax-refund/advance', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        passportNumberMasked: passport,
        nationalityCode: nationality,
        payoutChannel: payout,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice({ ok: false, text: json.message || 'Validation gate blocked step advance' });
      return;
    }
    setWizard(json.wizard);
    setQuote(json.quote);
    setClaimsHistory(json.claimsHistory || claimsHistory);
    if (json.wizard.step === 'submitted') {
      setNotice({ ok: true, text: `Tax-refund claim ${json.wizard.submittedRefId} committed cleanly.` });
    }
  };

  if (!wizard || !quote) {
    return <div className="py-10 text-center text-xs text-slate-500">Loading Duty-Free QR Claim Engine...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header Stepper */}
      <div className="rounded-2xl border border-sky-200 bg-gradient-to-r from-slate-900 via-slate-900 to-sky-950 p-6 text-white shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-300">
              <QrCode className="h-3.5 w-3.5" /> Duty-Free QR Refund Engine
            </span>
            <h2 className="mt-2 text-xl font-extrabold tracking-tight">
              Multi-Step Tourist Consumption Tax Claim &amp; Tier Validator
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void resetWizard()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold hover:bg-white/20 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> New Claim Wizard
          </button>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {STEPS.map((st, idx) => {
            const currentIdx = STEPS.findIndex((s) => s.key === wizard.step);
            const active = idx === currentIdx;
            const completed = idx < currentIdx || wizard.step === 'submitted';
            return (
              <div
                key={st.key}
                className={`rounded-xl border px-3 py-2 text-center text-xs font-bold transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/30 text-white'
                    : completed
                      ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                {st.label}
              </div>
            );
          })}
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
            notice.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {notice.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Wizard Controls & Receipts */}
        <div className="space-y-5 lg:col-span-7">
          {wizard.step === 'scan_receipts' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900">Step 1: Scan Duty-Free QR Receipt Payloads</h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PRESET_QR_PAYLOADS.map((p) => (
                  <button
                    key={p.payload}
                    type="button"
                    onClick={() => void scanQr(p.payload)}
                    className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-sky-50 hover:border-sky-300 cursor-pointer"
                  >
                    <QrCode className="h-4 w-4 shrink-0 text-sky-600" />
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={customQr}
                  onChange={(e) => setCustomQr(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-950 px-3 py-2 font-mono text-xs text-sky-300"
                />
                <button
                  type="button"
                  onClick={() => void scanQr(customQr)}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Parse QR
                </button>
              </div>
            </div>
          )}

          {wizard.step === 'passport_details' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900">Step 2: Masked Traveler Passport Verification</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Masked Passport No. (Synthetic)</label>
                  <input
                    type="text"
                    value={passport}
                    onChange={(e) => setPassport(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">ISO Nationality Code</label>
                  <select
                    value={nationality}
                    onChange={(e) => setNationality(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold"
                  >
                    <option value="IDN">IDN — Indonesia</option>
                    <option value="SGP">SGP — Singapore</option>
                    <option value="VNM">VNM — Vietnam</option>
                    <option value="USA">USA — United States</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {wizard.step === 'payout_method' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900">Step 3: Disbursement Rail</h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setPayout('card')}
                  className={`flex items-center gap-2 rounded-xl border p-4 font-bold cursor-pointer ${
                    payout === 'card' ? 'border-sky-600 bg-sky-50 text-sky-900' : 'border-slate-200 text-slate-700'
                  }`}
                >
                  <CreditCard className="h-5 w-5 text-sky-600" />
                  <div>
                    <p>Credit Card Refund</p>
                    <p className="font-normal text-[11px] text-slate-500">Zero extra settlement delay</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setPayout('ewallet')}
                  className={`flex items-center gap-2 rounded-xl border p-4 font-bold cursor-pointer ${
                    payout === 'ewallet' ? 'border-sky-600 bg-sky-50 text-sky-900' : 'border-slate-200 text-slate-700'
                  }`}
                >
                  <Wallet className="h-5 w-5 text-emerald-600" />
                  <div>
                    <p>Cross-Border E-Wallet</p>
                    <p className="font-normal text-[11px] text-slate-500">Instant FX credit</p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {wizard.step === 'review_confirm' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2 text-xs">
              <h3 className="text-sm font-extrabold text-slate-900">Step 4: Final Customs Attestation &amp; Submit</h3>
              <p className="text-slate-600">
                Traveler: <strong className="font-mono">{passport}</strong> ({nationality}) · Payout:{' '}
                <strong className="uppercase">{payout}</strong> · Receipts: <strong>{wizard.receipts.length}</strong>
              </p>
              <p className="text-slate-500">
                Ready to commit net payout of <strong>&yen;{quote.netRefundYen.toLocaleString()}</strong> to dummy clearing
                ledger.
              </p>
            </div>
          )}

          {wizard.step === 'submitted' && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 space-y-2 text-xs text-emerald-950">
              <div className="flex items-center gap-2 text-base font-extrabold">
                <FileCheck className="h-5 w-5 text-emerald-600" />
                Claim Committed: <span className="font-mono">{wizard.submittedRefId}</span>
              </div>
              <p>Disbursable Refund Total: <strong>&yen;{quote.netRefundYen.toLocaleString()}</strong></p>
            </div>
          )}

          {/* Receipts Basket Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                <Receipt className="h-4 w-4 text-sky-600" /> Scanned Receipts Basket ({wizard.receipts.length})
              </h3>
              {wizard.receipts.length > 0 && wizard.step === 'scan_receipts' && (
                <button
                  type="button"
                  onClick={() => void resetWizard()}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" /> Clear
                </button>
              )}
            </div>

            {wizard.receipts.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">No receipts scanned yet.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
                    <th className="py-2">Merchant / No</th>
                    <th className="py-2">Date</th>
                    <th className="py-2">Tier</th>
                    <th className="py-2 text-right">Tax-Incl (JPY)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {wizard.receipts.map((r) => (
                    <tr key={r.receiptNo}>
                      <td className="py-2.5 font-bold text-slate-800">
                        {r.merchantCode} <span className="font-mono font-normal text-slate-500">({r.receiptNo})</span>
                      </td>
                      <td className="py-2.5 font-mono text-slate-600">{r.purchaseDateIso}</td>
                      <td className="py-2.5">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                          {r.taxRatePct}% {r.category}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold">&yen;{r.taxIncludedYen.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Right: Live Calculation Breakdown + Advance Gate */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900">Eligibility &amp; Tax Refund Calculation</h3>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Eligibility Gate (&ge; &yen;5,000, &le; 90d)</span>
                <span className={`font-extrabold ${quote.eligible ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {quote.eligible ? 'ELIGIBLE' : 'INELIGIBLE'}
                </span>
              </div>
              {quote.ineligibleReason && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800 font-semibold">
                  {quote.ineligibleReason}
                </div>
              )}
              <div className="flex justify-between border-t border-slate-100 pt-2.5">
                <span className="text-slate-500">Gross Tax-Included Total</span>
                <span className="font-mono font-bold">&yen;{quote.grossTaxIncludedYen.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Estimated Consumption Tax (8%/10%)</span>
                <span className="font-mono font-bold text-sky-700">&yen;{quote.estimatedTaxYen.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Clearing Fee (1.50%)</span>
                <span className="font-mono text-rose-600">-&yen;{quote.handlingFeeYen.toLocaleString()}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-extrabold text-slate-900">
                <span>Net Refund Payout</span>
                <span className="font-mono text-emerald-600">&yen;{quote.netRefundYen.toLocaleString()}</span>
              </div>
            </div>

            {wizard.step !== 'submitted' && (
              <button
                type="button"
                onClick={() => void advanceStep()}
                className="w-full rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-sky-700 cursor-pointer"
              >
                {wizard.step === 'review_confirm' ? 'Confirm & Commit Refund Claim' : 'Validate Gate & Continue'}
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">Recent Committed Claims</h3>
            <div className="space-y-2 text-xs">
              {claimsHistory.map((c) => (
                <div key={c.submittedRefId} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                  <div>
                    <p className="font-mono font-bold text-slate-800">{c.submittedRefId}</p>
                    <p className="text-[11px] text-slate-500">
                      {c.nationalityCode} · {c.receipts.length} receipts · {c.payoutChannel}
                    </p>
                  </div>
                  <span className="font-mono font-extrabold text-emerald-700">
                    &yen;{c.quote.netRefundYen.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
