import type {
  ClaimWizardState,
  ReceiptCategory,
  RefundCalculation,
  ScannedTaxReceipt,
} from './types.ts'

const MIN_ELIGIBLE_YEN = 5_000
const MAX_RECEIPT_AGE_DAYS = 90

/**
 * Parses a structured QR receipt payload formatted as:
 * "TAXQR:v1|<merchantCode>|<receiptNo>|<YYYY-MM-DD>|<taxIncludedYen>|<taxRatePct>|<category>"
 */
export function parseTaxReceiptQrPayload(rawQr: string): ScannedTaxReceipt {
  const parts = rawQr.trim().split('|')
  if (parts.length !== 7 || parts[0] !== 'TAXQR:v1') {
    throw new Error('Unsupported tax-refund QR payload format')
  }

  const merchantCode = parts[1]!.trim()
  const receiptNo = parts[2]!.trim()
  const purchaseDateIso = parts[3]!.trim()
  const taxIncludedYen = Number.parseInt(parts[4]!, 10)
  const taxRate = Number.parseInt(parts[5]!, 10)
  const category = parts[6]!.trim() as ReceiptCategory

  if (!merchantCode || !receiptNo || !/^\d{4}-\d{2}-\d{2}$/.test(purchaseDateIso)) {
    throw new Error('Missing or malformed receipt identifiers/date')
  }
  if (!Number.isFinite(taxIncludedYen) || taxIncludedYen <= 0) {
    throw new Error('Receipt amount must be a positive integer')
  }
  if (taxRate !== 8 && taxRate !== 10) {
    throw new Error('Tax rate must be 8 or 10 percent')
  }
  if (category !== 'general' && category !== 'consumable') {
    throw new Error('Receipt category must be general or consumable')
  }

  return {
    merchantCode,
    receiptNo,
    purchaseDateIso,
    taxIncludedYen,
    taxRatePct: taxRate,
    category,
  }
}

export function evaluateTaxRefundEligibility(
  receipts: readonly ScannedTaxReceipt[],
  claimDateIso: string,
  handlingFeeBps = 150, // 1.5%
): RefundCalculation {
  if (receipts.length === 0) {
    return {
      eligible: false,
      ineligibleReason: 'At least one receipt is required',
      grossTaxIncludedYen: 0,
      estimatedTaxYen: 0,
      handlingFeeYen: 0,
      netRefundYen: 0,
    }
  }

  const claimMs = Date.parse(`${claimDateIso}T00:00:00Z`)
  for (const r of receipts) {
    const purchaseMs = Date.parse(`${r.purchaseDateIso}T00:00:00Z`)
    const ageDays = (claimMs - purchaseMs) / (1000 * 60 * 60 * 24)
    if (ageDays < 0 || ageDays > MAX_RECEIPT_AGE_DAYS) {
      return {
        eligible: false,
        ineligibleReason: `Receipt ${r.receiptNo} is outside the ${MAX_RECEIPT_AGE_DAYS}-day claim window`,
        grossTaxIncludedYen: 0,
        estimatedTaxYen: 0,
        handlingFeeYen: 0,
        netRefundYen: 0,
      }
    }
  }

  let grossTaxIncludedYen = 0
  let estimatedTaxYen = 0

  for (const r of receipts) {
    grossTaxIncludedYen += r.taxIncludedYen
    const taxPortion = Math.floor((r.taxIncludedYen * r.taxRatePct) / (100 + r.taxRatePct))
    estimatedTaxYen += taxPortion
  }

  if (grossTaxIncludedYen < MIN_ELIGIBLE_YEN) {
    return {
      eligible: false,
      ineligibleReason: `Combined receipt total must reach at least ${MIN_ELIGIBLE_YEN} JPY`,
      grossTaxIncludedYen,
      estimatedTaxYen,
      handlingFeeYen: 0,
      netRefundYen: 0,
    }
  }

  const handlingFeeYen = Math.floor((grossTaxIncludedYen * handlingFeeBps) / 10_000)
  const netRefundYen = Math.max(0, estimatedTaxYen - handlingFeeYen)

  return {
    eligible: true,
    grossTaxIncludedYen,
    estimatedTaxYen,
    handlingFeeYen,
    netRefundYen,
  }
}

export function advanceClaimWizard(
  state: ClaimWizardState,
  claimDateIso: string,
): ClaimWizardState {
  switch (state.step) {
    case 'scan_receipts': {
      const calc = evaluateTaxRefundEligibility(state.receipts, claimDateIso)
      if (!calc.eligible) {
        throw new Error(calc.ineligibleReason ?? 'Receipts are not eligible')
      }
      return { ...state, step: 'passport_details' }
    }
    case 'passport_details': {
      if (!state.passportNumberMasked || !state.nationalityCode) {
        throw new Error('Passport number and nationality code are required')
      }
      return { ...state, step: 'payout_method' }
    }
    case 'payout_method': {
      if (!state.payoutChannel) {
        throw new Error('Payout channel selection is required')
      }
      return { ...state, step: 'review_confirm' }
    }
    case 'review_confirm': {
      return {
        ...state,
        step: 'submitted',
        submittedRefId: `CLAIM-${claimDateIso.replaceAll('-', '')}-${state.receipts.length}`,
      }
    }
    case 'submitted':
      throw new Error('Claim has already been submitted')
  }
}
