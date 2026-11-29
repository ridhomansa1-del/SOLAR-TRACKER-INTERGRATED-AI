import React, { useRef, useState } from 'react';
import { Home, RotateCcw } from 'lucide-react';
import { TrackerMode, clampAngle } from '../lib/trackerLogic';

interface ServoControlPanelProps {
  mode: TrackerMode;
  az: number;
  rot: number;
  onControlAngles: (az: number, rot: number) => void;
  onToggleMode: (nextMode: TrackerMode) => void;
  onHome: () => void;
  isDraggingRef: React.MutableRefObject<boolean>;
}

export const ServoControlPanel: React.FC<ServoControlPanelProps> = ({
  mode,
  az,
  rot,
  onControlAngles,
  onToggleMode,
  onHome,
  isDraggingRef,
}) => {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const [localDragging, setLocalDragging] = useState(false);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = zoneRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, clientY - rect.top));
    const nextAz = clampAngle((x / rect.width) * 180);
    const nextRot = clampAngle(180 - (y / rect.height) * 180);
    onControlAngles(nextAz, nextRot);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = true;
    setLocalDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!localDragging) return;
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    isDraggingRef.current = false;
    setLocalDragging(false);
  };

  const xPct = 12 + (clampAngle(az) / 180) * 76;
  const yPct = 12 + ((180 - clampAngle(rot)) / 180) * 76;

  // Gimbal 2D projection angles
  const azRad = ((az - 90) * Math.PI) / 180;
  const rotTiltFactor = Math.cos(((rot - 90) * Math.PI) / 180);

  return (
    <section
      aria-labelledby="servo-control-heading"
      className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="servo-control-heading"
            className="text-xs font-semibold uppercase tracking-wider text-slate-400"
          >
            Kontrol Servo Dual-Axis
          </h2>
          <p className="mt-0.5 text-xs text-slate-400 font-mono tabular-nums">
            Mode:{' '}
            <span
              data-testid="servo-mode-label"
              className={
                mode === 'auto'
                  ? 'font-semibold text-emerald-400'
                  : 'font-semibold text-amber-400'
              }
            >
              {mode.toUpperCase()}
            </span>{' '}
            · Azimuth GPIO 13 · Rotation GPIO 12
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleMode(mode === 'auto' ? 'manual' : 'auto')}
            className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'auto'
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            {mode === 'auto' ? 'Switch ke Manual' : 'Switch ke Auto'}
          </button>

          <button
            type="button"
            onClick={onHome}
            aria-label="Reset posisi servo ke Home 90 derajat"
            className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Home (90°)</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
        {/* Interactive Touch Joystick */}
        <div className="flex flex-col items-center gap-3">
          <div
            ref={zoneRef}
            data-testid="joystick-zone"
            role="application"
            aria-label="Joystick sentuh 2 sumbu untuk Azimuth dan Rotation"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative h-48 w-48 rounded-full border-2 border-slate-700 bg-[#090d16] touch-none select-none cursor-crosshair"
          >
            {/* Crosshair axis lines */}
            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-slate-800" />
            <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-slate-800" />
            <div className="pointer-events-none absolute inset-6 rounded-full border border-dashed border-slate-800" />

            {/* Compass edge labels */}
            <span className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 font-mono text-[10px] text-slate-500">
              180°
            </span>
            <span className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 font-mono text-[10px] text-slate-500">
              0°
            </span>
            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-slate-500">
              0°
            </span>
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-slate-500">
              180°
            </span>

            {/* Joystick Knob */}
            <div
              data-testid="joystick-knob"
              style={{ left: `${xPct}%`, top: `${yPct}%` }}
              className={`pointer-events-none absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-transform ${
                localDragging
                  ? 'scale-110 border-amber-300 bg-blue-500'
                  : 'border-blue-300 bg-blue-600'
              }`}
            >
              <div className="flex h-full w-full items-center justify-center font-mono text-[10px] font-bold text-white tabular-nums">
                {az}°
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-400 text-center">
            Sentuh atau geser joystick untuk kendali cepat Azimuth &amp; Elevasi
          </div>
        </div>

        {/* Gimbal Orientation Visualizer + Precision Sliders */}
        <div className="flex flex-col gap-4">
          {/* Live 2D Solar Panel Gimbal SVG */}
          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#090d16] p-3">
            <svg
              viewBox="0 0 120 84"
              aria-label="Visualisasi orientasi panel surya"
              className="h-20 w-28 shrink-0"
            >
              <circle
                cx="60"
                cy="42"
                r="34"
                fill="none"
                stroke="#1e293b"
                strokeWidth="1"
              />
              <line
                x1="20"
                y1="42"
                x2="100"
                y2="42"
                stroke="#1e293b"
                strokeWidth="1"
              />
              <line
                x1="60"
                y1="8"
                x2="60"
                y2="76"
                stroke="#1e293b"
                strokeWidth="1"
              />
              <g
                transform={`translate(60, 42) rotate(${((az - 90) * 0.7).toFixed(1)})`}
              >
                <rect
                  x="-26"
                  y={(-14 * Math.max(0.35, Math.abs(rotTiltFactor))).toFixed(1)}
                  width="52"
                  height={(28 * Math.max(0.35, Math.abs(rotTiltFactor))).toFixed(1)}
                  rx="3"
                  fill="#0f172a"
                  stroke="#3b82f6"
                  strokeWidth="2"
                />
                <line
                  x1="-26"
                  y1="0"
                  x2="26"
                  y2="0"
                  stroke="#1d4ed8"
                  strokeWidth="1"
                />
                <line
                  x1="0"
                  y1={(-14 * Math.max(0.35, Math.abs(rotTiltFactor))).toFixed(1)}
                  x2="0"
                  y2={(14 * Math.max(0.35, Math.abs(rotTiltFactor))).toFixed(1)}
                  stroke="#1d4ed8"
                  strokeWidth="1"
                />
                <circle cx="0" cy="0" r="3" fill="#f59e0b" />
              </g>
              {/* Direction vector */}
              <line
                x1="60"
                y1="42"
                x2={(60 + Math.sin(azRad) * 28).toFixed(1)}
                y2={(42 - Math.cos(azRad) * 20).toFixed(1)}
                stroke="#f59e0b"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>

            <div className="flex flex-col gap-1.5 text-right font-mono tabular-nums">
              <div>
                <div className="text-[11px] text-slate-400">Azimuth (X)</div>
                <div
                  data-testid="readout-az"
                  className="text-lg font-semibold text-blue-400"
                >
                  {az}°
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Rotation (Y)</div>
                <div
                  data-testid="readout-rot"
                  className="text-lg font-semibold text-amber-400"
                >
                  {rot}°
                </div>
              </div>
            </div>
          </div>

          {/* Azimuth Slider & Numeric Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="slider-az" className="font-medium text-slate-300">
                Azimuth (Horizontal)
              </label>
              <span className="font-mono text-slate-400 tabular-nums">0° – 180°</span>
            </div>
            <div className="flex items-center gap-3">
              <input
                id="slider-az"
                type="range"
                min={0}
                max={180}
                value={az}
                onChange={(e) => onControlAngles(Number(e.target.value), rot)}
                className="telemetry-slider flex-1"
              />
              <input
                aria-label="Nilai Azimuth"
                type="number"
                min={0}
                max={180}
                value={az}
                onChange={(e) => onControlAngles(Number(e.target.value), rot)}
                className="min-h-[44px] w-20 rounded-lg border border-slate-700 bg-[#090d16] px-2.5 text-center font-mono text-sm text-slate-100 tabular-nums focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Rotation Slider & Numeric Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="slider-rot" className="font-medium text-slate-300">
                Rotation (Elevasi)
              </label>
              <span className="font-mono text-slate-400 tabular-nums">0° – 180°</span>
            </div>
            <div className="flex items-center gap-3">
              <input
                id="slider-rot"
                type="range"
                min={0}
                max={180}
                value={rot}
                onChange={(e) => onControlAngles(az, Number(e.target.value))}
                className="telemetry-slider flex-1"
              />
              <input
                aria-label="Nilai Rotation"
                type="number"
                min={0}
                max={180}
                value={rot}
                onChange={(e) => onControlAngles(az, Number(e.target.value))}
                className="min-h-[44px] w-20 rounded-lg border border-slate-700 bg-[#090d16] px-2.5 text-center font-mono text-sm text-slate-100 tabular-nums focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Quick presets for mobile usability */}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => onControlAngles(45, 60)}
              className="min-h-[40px] flex-1 rounded-lg border border-slate-800 bg-[#090d16] px-2.5 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white whitespace-nowrap"
            >
              Timur (45°/60°)
            </button>
            <button
              type="button"
              onClick={onHome}
              className="min-h-[40px] flex-1 rounded-lg border border-slate-800 bg-[#090d16] px-2.5 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white whitespace-nowrap inline-flex items-center justify-center gap-1"
            >
              <RotateCcw className="h-3 w-3" />
              Zenit (90°/90°)
            </button>
            <button
              type="button"
              onClick={() => onControlAngles(135, 60)}
              className="min-h-[40px] flex-1 rounded-lg border border-slate-800 bg-[#090d16] px-2.5 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white whitespace-nowrap"
            >
              Barat (135°/60°)
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
