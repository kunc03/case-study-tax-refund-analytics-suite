# VortexPay Tax & Risk Suite — Duty-Free QR Claims, Risk Analytics & 3D Spatial Telemetry

> **Production Architecture Case Study & Runnable Local Full-Stack Demo**  
> **NDA Notice:** All proprietary client identifiers, institutional fund records, merchant contracts, and personal data have been stripped and anonymized under **VortexPay Tax & Risk Suite** (`suite.vortexpay-demo.example`), backed by a **local synthetic Node dummy backend**.

---

## Context & Core Capabilities

1. **Duty-Free QR Refund Wizard (`src/taxRefundClaimEngine.ts` + `/api/tax-refund/*`):**
   - Parses structured `TAXQR:v1|...` receipts, splits `8%` consumable vs `10%` general tiers, deducts a `1.5%` clearing fee, enforces the `>= 5,000 JPY` minimum spend & `<= 90-day` window, and guards multi-step transitions (`scan_receipts -> passport_details -> payout_method -> review_confirm -> submitted`).
2. **Institutional Portfolio Risk Analytics (`src/riskAnalyticsEngine.ts` + `/api/analytics/*`):**
   - Computes deterministic cumulative return %, annualized return %, annualized volatility %, maximum drawdown %, and **Sharpe ratio** over daily return series or live custom scenarios, visualized via SVG NAV curves, fund allocation tables, printable snapshots, and CSV downloads.
3. **Interactive 3D Spatial Canvas Showcase (`client/components/Spatial3DTab.tsx`):**
   - 60fps HTML5 `<canvas>` 3D isometric wireframe & volumetric allocation visualizer supporting interactive pointer drag-orbit (`yaw`/`pitch`), camera zoom, and Day/Night starfield sky switching.

---

## Quick Start & Verification

Requires **Node.js >= 22.6** and **pnpm** (or npm):

```bash
# 1. Install dependencies
pnpm install

# 2. Run domain + dummy backend integration test suites
npm test

# 3. Verify strict TypeScript compilation across src/, server/, client/
npm run typecheck

# 4. Build Vite production bundle & start combined local server
pnpm build
npm start

# Or launch hot-reload frontend (:5175) + backend (:4200):
pnpm dev
```
