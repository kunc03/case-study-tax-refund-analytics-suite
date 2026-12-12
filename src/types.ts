export type ReceiptCategory = 'general' | 'consumable'

export interface ScannedTaxReceipt {
  merchantCode: string
  receiptNo: string
  purchaseDateIso: string
  taxIncludedYen: number
  taxRatePct: 8 | 10
  category: ReceiptCategory
}

export interface RefundCalculation {
  eligible: boolean
  ineligibleReason?: string
  grossTaxIncludedYen: number
  estimatedTaxYen: number
  handlingFeeYen: number
  netRefundYen: number
}

export type ClaimWizardStep =
  | 'scan_receipts'
  | 'passport_details'
  | 'payout_method'
  | 'review_confirm'
  | 'submitted'

export interface ClaimWizardState {
  step: ClaimWizardStep
  receipts: ScannedTaxReceipt[]
  passportNumberMasked: string | null
  nationalityCode: string | null
  payoutChannel: 'card' | 'ewallet' | null
  submittedRefId: string | null
}

export interface PortfolioRiskMetrics {
  observations: number
  cumulativeReturnPct: number
  annualizedReturnPct: number
  annualizedVolatilityPct: number
  maxDrawdownPct: number
  sharpeRatio: number
}
