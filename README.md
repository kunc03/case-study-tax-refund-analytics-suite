# Tax-Refund QR App, Risk Analytics & 3D Interactive Suite

> **Architecture Case Study & Clean-Room Reference Implementation**  
> **NDA Notice:** This repository contains a clean-room reference implementation and architectural documentation written from scratch to illustrate multi-step QR tax-refund claim validation and deterministic investment risk analytics. No proprietary retail/financial client code or production datasets are included.

---

## Context & Engineering Problem

This suite covers three specialized frontend/full-stack application domains:
1. **Tourist Tax-Refund QR Claim Flow (Next.js + Motion/GSAP + `@zxing/browser`):** Multi-step mobile receipt scanning with strict step validation gates, minimum spend threshold checks, and payout estimation.
2. **Investment Risk Analytics Dashboard (Nuxt.js + PrimeVue + Chart.js + jsPDF):** Reproducible portfolio performance and downside risk computation (volatility, max drawdown, Sharpe ratio) feeding tables, charts, and PDF exports.
3. **Interactive 3D Portfolio & Offline PWA Showcases:** Asset caching strategies and WebGL scene optimization.

---

## Reference System Architecture

```mermaid
flowchart LR
  subgraph TaxRefund["Tourist Tax-Refund Flow (Next.js + Zustand + Zod)"]
    QR["QR Receipt Scanner"]
    GATE["Multi-Step Validation Gate"]
    CALC["Tax Tier & Fee Calculator"]
  end

  subgraph Analytics["Risk Analytics Pipeline (Nuxt + Chart.js + jsPDF)"]
    SERIES["Return Series Normalizer"]
    RISK["Volatility / Drawdown / Sharpe Engine"]
    PDF["Report Snapshot Exporter"]
  end

  QR --> GATE
  GATE --> CALC
  SERIES --> RISK
  RISK --> PDF
```

---

## Repository Structure

```text
├── README.md
├── package.json
├── tsconfig.json
└── src/
    ├── types.ts                 # Receipt, refund step, and financial risk metric contracts
    ├── taxRefundClaimEngine.ts  # QR receipt parser, threshold validator & claim wizard FSM
    └── riskAnalyticsEngine.ts   # Cumulative return, volatility, max drawdown & Sharpe math
└── tests/
    └── suite.test.ts            # Deterministic unit tests for QR claims and risk metrics
```

---

## Running Verification Locally

Requires **Node.js >= 22.6**:

```bash
npm test
npm run typecheck
```
