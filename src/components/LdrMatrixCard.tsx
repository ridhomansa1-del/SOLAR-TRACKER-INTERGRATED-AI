import React from 'react';
import { ESP32_HARDWARE_SPEC, analyzeLdrMatrix } from '../lib/trackerLogic';

interface LdrMatrixCardProps {
  ldr: [number, number, number, number];
}

export const LdrMatrixCard: React.FC<LdrMatrixCardProps> = ({ ldr }) => {
  const analysis = analyzeLdrMatrix(ldr, ESP32_HARDWARE_SPEC.deadband);

  const sensors = [
    { label: 'Top-Left', pin: ESP32_HARDWARE_SPEC.ldrPins.tl, value: ldr[0] },
    { label: 'Top-Right', pin: ESP32_HARDWARE_SPEC.ldrPins.tr, value: ldr[1] },
    { label: 'Bot-Left', pin: ESP32_HARDWARE_SPEC.ldrPins.bl, value: ldr[2] },
    { label: 'Bot-Right', pin: ESP32_HARDWARE_SPEC.ldrPins.br, value: ldr[3] },
  ];

  return (
    <section
      aria-labelledby="ldr-matrix-heading"
      className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="ldr-matrix-heading"
          className="text-xs font-semibold uppercase tracking-wider text-slate-400"
        >
          Matriks 4 Sensor Cahaya (LDR)
        </h2>
        <span className="font-mono text-xs text-slate-400 tabular-nums">
          ADC 12-bit (0–4095) · Deadband ±{ESP32_HARDWARE_SPEC.deadband}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {sensors.map((sensor, idx) => {
          const pct = Math.min(100, Math.max(0, (sensor.value / 4095) * 100));
          return (
            <div
              key={sensor.label}
              className="rounded-lg border border-slate-800/80 bg-[#090d16] p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs text-slate-300 font-medium truncate">
                    {sensor.label}
                  </div>
                  <div className="font-mono text-[10px] text-slate-500">
                    GPIO {sensor.pin}
                  </div>
                </div>
                <span
                  data-testid={`ldr-val-${idx}`}
                  className="font-mono text-sm font-semibold text-slate-100 tabular-nums shrink-0"
                >
                  {sensor.value}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  style={{ width: `${pct.toFixed(1)}%` }}
                  className="h-full bg-amber-500 transition-all duration-200"
                />
              </div>
              <div className="mt-1 text-right font-mono text-[10px] text-slate-500 tabular-nums">
                {pct.toFixed(0)}% intensitas
              </div>
            </div>
          );
        })}
      </div>

      {/* Differential tracking readout */}
      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-800 pt-3 text-xs font-mono tabular-nums">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Δ Az (Kiri−Kanan)</span>
          <span
            className={
              analysis.azActive ? 'text-amber-400 font-semibold' : 'text-emerald-400'
            }
          >
            {analysis.diffAz > 0 ? `+${analysis.diffAz}` : analysis.diffAz}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Δ Rot (Atas−Bawah)</span>
          <span
            className={
              analysis.rotActive ? 'text-amber-400 font-semibold' : 'text-emerald-400'
            }
          >
            {analysis.diffRot > 0 ? `+${analysis.diffRot}` : analysis.diffRot}
          </span>
        </div>
      </div>
    </section>
  );
};
