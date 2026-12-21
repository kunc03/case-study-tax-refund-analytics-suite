import React, { useState } from 'react';
import { Box, Compass, QrCode, TrendingUp } from 'lucide-react';
import { TaxRefundTab } from './components/TaxRefundTab.tsx';
import { RiskAnalyticsTab } from './components/RiskAnalyticsTab.tsx';
import { Spatial3DTab } from './components/Spatial3DTab.tsx';

type ActiveTab = 'tax' | 'risk' | 'spatial';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('tax');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3">
          <img src="/logo-vortexpay.svg" alt="VortexPay Tax & Risk Suite" className="h-10 w-auto" />

          <nav className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('tax')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'tax'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" /> 1. Tax-Refund QR Wizard
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('risk')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'risk'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" /> 2. Portfolio Risk Analytics
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('spatial')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'spatial'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Compass className="h-3.5 w-3.5" /> 3. 3D Spatial Canvas
            </button>
          </nav>

          <div className="hidden md:flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-bold text-sky-800">
            <Box className="h-3.5 w-3.5" /> Local Synthetic Engine
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        {activeTab === 'tax' && <TaxRefundTab />}
        {activeTab === 'risk' && <RiskAnalyticsTab />}
        {activeTab === 'spatial' && <Spatial3DTab />}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-[11px] text-slate-500">
        VortexPay Tax &amp; Risk Suite &middot; Cross-Border Duty-Free Claims, Fund Analytics &amp; 3D Telemetry (Synthetic Demo)
      </footer>
    </div>
  );
};
