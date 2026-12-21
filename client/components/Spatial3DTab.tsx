import React, { useEffect, useRef, useState } from 'react';
import { Compass, Moon, Sun } from 'lucide-react';

interface Pillar {
  label: string;
  height: number;
  color: string;
}

const PILLARS: Pillar[] = [
  { label: 'Ginza Tax-Free', height: 1.45, color: '#38bdf8' },
  { label: 'Osaka Pharma', height: 0.95, color: '#10b981' },
  { label: 'Bond Reserve', height: 1.65, color: '#818cf8' },
  { label: 'Equity Yield', height: 1.25, color: '#f59e0b' },
];

export const Spatial3DTab: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [yaw, setYaw] = useState(0.55);
  const [pitch, setPitch] = useState(0.45);
  const [zoom, setZoom] = useState(1.0);
  const [nightMode, setNightMode] = useState(true);
  const [autoSpin, setAutoSpin] = useState(true);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let curYaw = yaw;

    const project = (x: number, y: number, z: number, curPitch: number) => {
      const cy = Math.cos(curYaw);
      const sy = Math.sin(curYaw);
      const cp = Math.cos(curPitch);
      const sp = Math.sin(curPitch);

      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;
      const y2 = y * cp - z1 * sp;
      const z2 = y * sp + z1 * cp;

      const scale = (260 * zoom) / (4.4 + z2);
      return {
        sx: canvas.width / 2 + x1 * scale,
        sy: canvas.height / 2 - y2 * scale,
      };
    };

    const drawBox = (cx: number, cz: number, w: number, h: number, color: string) => {
      const corners = [
        [cx - w, 0, cz - w],
        [cx + w, 0, cz - w],
        [cx + w, 0, cz + w],
        [cx - w, 0, cz + w],
        [cx - w, h, cz - w],
        [cx + w, h, cz - w],
        [cx + w, h, cz + w],
        [cx - w, h, cz + w],
      ].map(([x, y, z]) => project(x!, y! - 0.5, z!, pitch));

      const edges = [
        [0, 1], [1, 2], [2, 3], [3, 0],
        [4, 5], [5, 6], [6, 7], [7, 4],
        [0, 4], [1, 5], [2, 6], [3, 7],
      ];

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (const [a, b] of edges) {
        ctx.moveTo(corners[a!]!.sx, corners[a!]!.sy);
        ctx.lineTo(corners[b!]!.sx, corners[b!]!.sy);
      }
      ctx.stroke();

      ctx.fillStyle = `${color}33`;
      ctx.beginPath();
      ctx.moveTo(corners[4]!.sx, corners[4]!.sy);
      ctx.lineTo(corners[5]!.sx, corners[5]!.sy);
      ctx.lineTo(corners[6]!.sx, corners[6]!.sy);
      ctx.lineTo(corners[7]!.sx, corners[7]!.sy);
      ctx.closePath();
      ctx.fill();
    };

    const stars = Array.from({ length: 55 }, (_, i) => ({
      x: ((i * 97) % 680) + 10,
      y: ((i * 53) % 340) + 10,
      r: (i % 3) + 0.8,
    }));

    const frame = () => {
      if (autoSpin && !dragRef.current.active) {
        curYaw += 0.008;
      }

      ctx.fillStyle = nightMode ? '#090d16' : '#e0f2fe';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (nightMode) {
        ctx.fillStyle = '#bae6fd';
        for (const s of stars) {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Ground wireframe grid
      ctx.strokeStyle = nightMode ? '#1e293b' : '#94a3b8';
      ctx.lineWidth = 1;
      for (let g = -2; g <= 2; g += 1) {
        const a = project(g, -0.5, -2, pitch);
        const b = project(g, -0.5, 2, pitch);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();

        const c = project(-2, -0.5, g, pitch);
        const d = project(2, -0.5, g, pitch);
        ctx.beginPath();
        ctx.moveTo(c.sx, c.sy);
        ctx.lineTo(d.sx, d.sy);
        ctx.stroke();
      }

      const positions: [number, number][] = [
        [-0.9, -0.8],
        [0.9, -0.8],
        [-0.9, 0.8],
        [0.9, 0.8],
      ];
      PILLARS.forEach((p, idx) => {
        const [px, pz] = positions[idx]!;
        drawBox(px, pz, 0.34, p.height, p.color);
      });

      animId = window.requestAnimationFrame(frame);
    };

    animId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(animId);
  }, [yaw, pitch, zoom, nightMode, autoSpin]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-bold uppercase text-sky-300">
              <Compass className="h-3.5 w-3.5" /> Interactive 3D Spatial Allocation Showcase
            </span>
            <h2 className="mt-1.5 text-lg font-extrabold text-slate-900">
              Drag-Orbit 3D Volume Projection &amp; Dual-Sky Canvas Engine
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setNightMode((m) => !m)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {nightMode ? <Sun className="h-3.5 w-3.5 text-amber-500" /> : <Moon className="h-3.5 w-3.5 text-indigo-600" />}
              {nightMode ? 'Switch Daylight Sky' : 'Switch Night Starfield'}
            </button>
            <button
              type="button"
              onClick={() => setAutoSpin((s) => !s)}
              className="rounded-xl bg-slate-900 px-3 py-2 font-bold text-white cursor-pointer"
            >
              {autoSpin ? 'Pause Orbit' : 'Resume Orbit'}
            </button>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={720}
          height={360}
          className="w-full rounded-2xl border border-slate-200 cursor-grab active:cursor-grabbing"
          onMouseDown={(e) => {
            dragRef.current = { active: true, x: e.clientX, y: e.clientY };
          }}
          onMouseMove={(e) => {
            if (!dragRef.current.active) return;
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            dragRef.current = { active: true, x: e.clientX, y: e.clientY };
            setYaw((y) => y + dx * 0.01);
            setPitch((p) => Math.max(-1.1, Math.min(1.1, p + dy * 0.01)));
          }}
          onMouseUp={() => {
            dragRef.current.active = false;
          }}
          onMouseLeave={() => {
            dragRef.current.active = false;
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
          <div className="flex items-center gap-3">
            {PILLARS.map((p) => (
              <span key={p.label} className="inline-flex items-center gap-1.5 font-semibold">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                {p.label}
              </span>
            ))}
          </div>
          <label className="flex items-center gap-2 font-semibold">
            Camera Zoom ({zoom.toFixed(2)}x)
            <input
              type="range"
              min="0.7"
              max="1.5"
              step="0.05"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
            />
          </label>
        </div>
      </div>
    </div>
  );
};
